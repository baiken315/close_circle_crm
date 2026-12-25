import type { Database } from '../db.js';

// Per-user push notification choices, stored in user_preferences.settings.notifications.
//   dates:     'all'  = every date the user can see (shared contacts + their own private ones)
//              'mine' = only dates the user added
//              'off'
//   reminders: push for reminders the user created (reminders are always per-user)
export type DateNotifyMode = 'all' | 'mine' | 'off';

export interface NotificationPrefs {
  dates: DateNotifyMode;
  reminders: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = { dates: 'all', reminders: true };

// user_preferences.settings is a DuckDB JSON column — it comes back as a string.
export function parseSettings(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw !== 'string' || raw === '') return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

export function notificationPrefsFrom(settingsRaw: unknown): NotificationPrefs {
  const n = parseSettings(settingsRaw)['notifications'] as Partial<NotificationPrefs> | undefined;
  return {
    dates: n?.dates === 'all' || n?.dates === 'mine' || n?.dates === 'off' ? n.dates : DEFAULT_NOTIFICATION_PREFS.dates,
    reminders: typeof n?.reminders === 'boolean' ? n.reminders : DEFAULT_NOTIFICATION_PREFS.reminders,
  };
}

// Prefs for every user (users without a preferences row get the defaults).
export async function loadAllNotificationPrefs(db: Database): Promise<Map<string, NotificationPrefs>> {
  const rows = await db.query<{ id: string; settings: unknown }>(
    `SELECT u.id, p.settings FROM users u LEFT JOIN user_preferences p ON p.user_id = u.id`
  );
  return new Map(rows.map((r) => [r.id, notificationPrefsFrom(r.settings)]));
}
