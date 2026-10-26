-- Migration 0010: Drop all secondary (non-primary-key) indexes
--
-- DuckDB's ART indexes on these tables keep drifting out of sync with the table data
-- after ordinary UPDATE/DELETE traffic. A stale index makes "WHERE col = ?" lookups
-- silently return a subset of rows, while full scans (e.g. JOINs) still see everything.
-- Found Oct 2026: user_id lookups returned 127 of 721 reminders and 46 of 104 important
-- dates, and the Holidays contact showed 1 of its 19 dates. Rebuilding the index
-- (migration 0005) did not stop it recurring.
--
-- Every table here is small (hundreds of rows), so a full scan costs nothing. Dropping
-- the indexes trades a negligible speedup for always-correct results. Primary keys are
-- unaffected (verified consistent) and kept. Do not re-add these indexes.

DROP INDEX IF EXISTS contacts_user_id_idx;
DROP INDEX IF EXISTS contacts_full_name_idx;
DROP INDEX IF EXISTS contact_methods_contact_id_idx;
DROP INDEX IF EXISTS relationships_contact_id_idx;
DROP INDEX IF EXISTS interactions_contact_id_idx;
DROP INDEX IF EXISTS interactions_user_id_idx;
DROP INDEX IF EXISTS important_dates_contact_id_idx;
DROP INDEX IF EXISTS important_dates_user_id_idx;
DROP INDEX IF EXISTS reminders_user_id_idx;
DROP INDEX IF EXISTS reminders_contact_id_idx;
DROP INDEX IF EXISTS reminders_due_date_idx;
DROP INDEX IF EXISTS chat_sessions_user_id_idx;
DROP INDEX IF EXISTS chat_messages_session_id_idx;
DROP INDEX IF EXISTS device_tokens_user_id_idx;
