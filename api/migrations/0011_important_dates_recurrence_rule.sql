-- Migration 0011: Floating annual dates (Thanksgiving, Mother's Day, Easter...)
--
-- NULL keeps the existing behavior: the stored DATE's month/day repeats every year.
-- Otherwise the rule decides the date each year (see api/src/recurrence.ts):
--   nth:<month>:<weekday>:<n>      e.g. nth:11:thu:4 (Thanksgiving), nth:5:mon:-1 (Memorial Day)
--   after:<month>:<day>:<weekday>  e.g. after:11:2:tue (US Election Day)
--   easter:<offset>                e.g. easter:-2 (Good Friday)

ALTER TABLE important_dates ADD COLUMN IF NOT EXISTS recurrence_rule TEXT;
