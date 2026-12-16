-- 001_contact_delivery_columns.sql
--
-- Колонки адреси доставки в contacts.
-- Раніше вони створювалися через ALTER TABLE у ensureSchema() на КОЖНОМУ
-- /api/* запиті: чотири гарантовано невдалі round-trip'и + чотири винятки
-- на перший запит кожного ізолята. Тепер це одноразова міграція.
--
-- Застосувати (один раз):
--   wrangler d1 execute <DB_BINDING_NAME> --remote --file=./migrations/001_contact_delivery_columns.sql
--
-- УВАГА: SQLite не має "ADD COLUMN IF NOT EXISTS". Якщо колонка вже є,
-- команда впаде з "duplicate column name" — це очікувано і безпечно,
-- просто виконайте наступну.

ALTER TABLE contacts ADD COLUMN delivery_city TEXT;
ALTER TABLE contacts ADD COLUMN delivery_warehouse TEXT;
ALTER TABLE contacts ADD COLUMN delivery_recipient TEXT;
ALTER TABLE contacts ADD COLUMN delivery_phone TEXT;
