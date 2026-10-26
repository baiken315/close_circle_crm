import type { Database } from '../db.js';
import { enrichDate, isValidRule, occurrenceInYear, toISODate } from '../recurrence.js';
import { visibleContactSql } from '../visibility.js';

export async function listImportantDates(
  input: { contact_id?: string },
  db: Database,
  userId: string
) {
  let sql = `
    SELECT d.*, c.full_name as contact_name
    FROM important_dates d
    JOIN contacts c ON d.contact_id = c.id
    WHERE ${visibleContactSql('c')}
  `;
  const params: unknown[] = [userId];

  if (input.contact_id) {
    sql += ` AND d.contact_id = ?`;
    params.push(input.contact_id);
  }

  sql += ` ORDER BY extract(month FROM d.date), extract(day FROM d.date) ASC`;

  const dates = await db.query<Record<string, unknown>>(sql, params);

  // Add next_date + days_until (floating holidays resolve per year)
  const today = new Date();
  const enriched = dates.map((d) => enrichDate(d, today));
  return enriched.sort((a, b) => a.days_until - b.days_until);
}

export async function addImportantDate(
  input: {
    contact_id: string;
    title: string;
    date?: string; // YYYY-MM-DD; optional when recurrence_rule is given
    notes?: string;
    recurrence_rule?: string;
  },
  db: Database,
  userId: string
) {
  const contact = await db.queryOne<{ id: string; full_name: string }>(
    `SELECT id, full_name FROM contacts WHERE id = ? AND ${visibleContactSql()}`,
    [input.contact_id, userId]
  );
  if (!contact) {
    throw new Error(`Contact ${input.contact_id} not found`);
  }

  const rule = input.recurrence_rule || null;
  if (rule && !isValidRule(rule)) {
    throw new Error(`Invalid recurrence_rule "${rule}". Use nth:<month>:<weekday>:<n>, after:<month>:<day>:<weekday>, or easter:<offset>`);
  }
  if (!rule && !input.date) {
    throw new Error('date is required unless recurrence_rule is given');
  }
  // With a rule, store this year's occurrence; the rule drives every later year
  const date = rule ? toISODate(occurrenceInYear(input.date ?? '', rule, new Date().getFullYear())) : input.date;

  const id = crypto.randomUUID();

  await db.execute(
    `INSERT INTO important_dates (id, contact_id, user_id, title, date, notes, recurrence_rule) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, input.contact_id, userId, input.title, date, input.notes ?? null, rule]
  );

  const row = await db.queryOne<Record<string, unknown>>(
    'SELECT * FROM important_dates WHERE id = ?',
    [id]
  );

  return { ...(row ? enrichDate(row) : {}), contact_name: contact.full_name };
}

export async function updateImportantDate(
  input: {
    id: string;
    title?: string;
    date?: string; // YYYY-MM-DD
    notes?: string;
    recurrence_rule?: string | null; // null or "" clears the rule (back to a fixed date)
  },
  db: Database,
  userId: string
) {
  const existing = await db.queryOne<{ id: string; date: unknown; recurrence_rule: string | null }>(
    `SELECT d.id, d.date, d.recurrence_rule FROM important_dates d LEFT JOIN contacts c ON c.id = d.contact_id
     WHERE d.id = ? AND (d.user_id = ? OR ${visibleContactSql('c')})`,
    [input.id, userId, userId]
  );
  if (!existing) {
    throw new Error(`Important date ${input.id} not found`);
  }

  const ruleChanged = input.recurrence_rule !== undefined;
  const rule = ruleChanged ? input.recurrence_rule || null : existing.recurrence_rule;
  if (rule && !isValidRule(rule)) {
    throw new Error(`Invalid recurrence_rule "${rule}". Use nth:<month>:<weekday>:<n>, after:<month>:<day>:<weekday>, or easter:<offset>`);
  }

  const setClauses: string[] = [];
  const values: unknown[] = [];
  if (input.title !== undefined) { setClauses.push('title = ?'); values.push(input.title); }
  if (input.notes !== undefined) { setClauses.push('notes = ?'); values.push(input.notes || null); }
  if (ruleChanged) { setClauses.push('recurrence_rule = ?'); values.push(rule); }
  if (input.date !== undefined || (ruleChanged && rule)) {
    const date = rule
      ? toISODate(occurrenceInYear(input.date ?? '', rule, new Date().getFullYear()))
      : input.date;
    setClauses.push('date = ?');
    values.push(date);
  }

  if (setClauses.length > 0) {
    values.push(input.id);
    await db.execute(`UPDATE important_dates SET ${setClauses.join(', ')} WHERE id = ?`, values);
  }

  const row = await db.queryOne<Record<string, unknown>>(
    'SELECT * FROM important_dates WHERE id = ?',
    [input.id]
  );
  return row ? enrichDate(row) : null;
}
