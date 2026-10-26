import { Hono } from 'hono';
import { z } from 'zod';
import { createDb } from '../db.js';
import type { AppContext } from '../auth.js';
import { enrichDate, isValidRule, occurrenceInYear, toISODate } from '../recurrence.js';
import { visibleContactSql } from '../visibility.js';

export const datesRouter = new Hono<AppContext>();

const RecurrenceRuleSchema = z
  .string()
  .refine(isValidRule, 'Rule must be nth:<month>:<weekday>:<n>, after:<month>:<day>:<weekday>, or easter:<offset>');

const ImportantDateSchema = z.object({
  title: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  notes: z.string().optional(),
  // null = same month/day every year; otherwise a floating rule (see recurrence.ts)
  recurrence_rule: RecurrenceRuleSchema.nullable().optional(),
});

// With a rule, `date` is only a reference — store this year's occurrence so the raw column stays sensible.
function storedDate(date: string, rule: string | null | undefined): string {
  return rule ? toISODate(occurrenceInYear(date, rule, new Date().getFullYear())) : date;
}

// GET /api/dates — all important dates on contacts visible to the user (shared + own private)
datesRouter.get('/', async (c) => {
  const userId = c.get('userId');
  const db = createDb(c.env);
  const contactId = c.req.query('contact_id');

  let sql = `
    SELECT d.*, c.full_name as contact_name
    FROM important_dates d
    JOIN contacts c ON d.contact_id = c.id
    WHERE ${visibleContactSql('c')}
  `;
  const params: unknown[] = [userId];

  if (contactId) {
    sql += ` AND d.contact_id = ?`;
    params.push(contactId);
  }

  sql += ` ORDER BY extract(month FROM d.date), extract(day FROM d.date) ASC`;

  let dates: Record<string, unknown>[];
  try {
    dates = await db.query<Record<string, unknown>>(sql, params);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: 'Database error', detail: message }, 500);
  }

  // Normalize dates and compute the next occurrence (floating holidays resolve per year)
  const today = new Date();
  const enriched = dates.map((d) => enrichDate(d, today));
  // Soonest next occurrence first (SQL orders by calendar month/day, which puts January before October)
  enriched.sort((a, b) => a.days_until - b.days_until);

  // Split into upcoming (next 90 days) and all
  const upcoming = enriched.filter((d) => (d['days_until'] as number) <= 90);

  return c.json({ data: { upcoming, all: enriched } });
});

// GET /api/contacts/:id/dates
datesRouter.get('/contacts/:contactId/dates', async (c) => {
  const userId = c.get('userId');
  const contactId = c.req.param('contactId');
  const db = createDb(c.env);

  const contact = await db.queryOne<{ id: string }>(
    `SELECT id FROM contacts WHERE id = ? AND ${visibleContactSql()}`,
    [contactId, userId]
  );
  if (!contact) {
    return c.json({ error: 'Contact not found' }, 404);
  }

  const dates = await db.query<Record<string, unknown>>(
    `SELECT * FROM important_dates WHERE contact_id = ? ORDER BY date`,
    [contactId]
  );

  return c.json({ data: dates.map((d) => enrichDate(d)) });
});

// POST /api/contacts/:id/dates
datesRouter.post('/contacts/:contactId/dates', async (c) => {
  const userId = c.get('userId');
  const contactId = c.req.param('contactId');
  const body = await c.req.json().catch(() => null);
  const parsed = ImportantDateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid request body', details: parsed.error.flatten() }, 400);
  }

  const db = createDb(c.env);

  const contact = await db.queryOne<{ id: string }>(
    `SELECT id FROM contacts WHERE id = ? AND ${visibleContactSql()}`,
    [contactId, userId]
  );
  if (!contact) {
    return c.json({ error: 'Contact not found' }, 404);
  }

  const id = crypto.randomUUID();
  const { title, date, notes, recurrence_rule } = parsed.data;

  await db.execute(
    `INSERT INTO important_dates (id, contact_id, user_id, title, date, notes, recurrence_rule) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, contactId, userId, title, storedDate(date, recurrence_rule), notes ?? null, recurrence_rule ?? null]
  );

  const dateRecord = await db.queryOne<Record<string, unknown>>(
    'SELECT * FROM important_dates WHERE id = ?',
    [id]
  );

  return c.json({ data: dateRecord ? enrichDate(dateRecord) : null }, 201);
});

// PATCH /api/contacts/:id/dates/:dateId
datesRouter.patch('/contacts/:contactId/dates/:dateId', async (c) => {
  const userId = c.get('userId');
  const dateId = c.req.param('dateId');
  const body = await c.req.json().catch(() => null);
  const parsed = ImportantDateSchema.partial().safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid request body', details: parsed.error.flatten() }, 400);
  }

  const db = createDb(c.env);

  const existing = await db.queryOne<{ id: string; recurrence_rule: string | null }>(
    `SELECT d.id, d.recurrence_rule FROM important_dates d LEFT JOIN contacts c ON c.id = d.contact_id
     WHERE d.id = ? AND (d.user_id = ? OR ${visibleContactSql('c')})`,
    [dateId, userId, userId]
  );
  if (!existing) {
    return c.json({ error: 'Date not found' }, 404);
  }

  const rule = parsed.data.recurrence_rule !== undefined ? parsed.data.recurrence_rule : existing.recurrence_rule;
  const setClauses: string[] = [];
  const values: unknown[] = [];
  if (parsed.data.title !== undefined) { setClauses.push('title = ?'); values.push(parsed.data.title); }
  if (parsed.data.date !== undefined) { setClauses.push('date = ?'); values.push(storedDate(parsed.data.date, rule)); }
  if (parsed.data.notes !== undefined) { setClauses.push('notes = ?'); values.push(parsed.data.notes || null); }
  if (parsed.data.recurrence_rule !== undefined) { setClauses.push('recurrence_rule = ?'); values.push(parsed.data.recurrence_rule); }

  if (setClauses.length > 0) {
    values.push(dateId);
    await db.execute(`UPDATE important_dates SET ${setClauses.join(', ')} WHERE id = ?`, values);
  }

  const updated = await db.queryOne<Record<string, unknown>>(
    'SELECT * FROM important_dates WHERE id = ?',
    [dateId]
  );
  return c.json({ data: updated ? enrichDate(updated) : null });
});

// DELETE /api/contacts/:id/dates/:dateId
datesRouter.delete('/contacts/:contactId/dates/:dateId', async (c) => {
  const userId = c.get('userId');
  const dateId = c.req.param('dateId');
  const db = createDb(c.env);

  // Creator, or anyone who can see the contact. LEFT JOIN: contact_id may be stale
  // (e.g. contact recreated after import), and the creator can still clean those up.
  const dateRecord = await db.queryOne<{ id: string }>(
    `SELECT d.id FROM important_dates d LEFT JOIN contacts c ON c.id = d.contact_id
     WHERE d.id = ? AND (d.user_id = ? OR ${visibleContactSql('c')})`,
    [dateId, userId, userId]
  );
  if (!dateRecord) {
    return c.json({ error: 'Date not found' }, 404);
  }

  await db.execute('DELETE FROM important_dates WHERE id = ?', [dateId]);
  return c.json({ data: { success: true } });
});
