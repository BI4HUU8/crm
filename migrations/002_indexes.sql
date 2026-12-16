-- 002_indexes.sql
--
-- Індекси під запити, які реально виконуються:
--   STATS_SQL (shell + bootstrap), список посилок, картка замовлення.
--
-- Застосувати:
--   wrangler d1 execute <DB_BINDING_NAME> --remote --file=./migrations/002_indexes.sql
--
-- Усі — IF NOT EXISTS, тому повторний запуск безпечний.

-- Дві підзапити STATS_SQL: WHERE stage NOT IN ('won','lost') і WHERE stage = 'won'
CREATE INDEX IF NOT EXISTS idx_deals_stage ON deals(stage);

-- Частковий індекс: покриває рівно COUNT(*) FROM activities WHERE done = 0.
-- Індексує лише відкриті завдання, тому він менший за повний idx(done).
CREATE INDEX IF NOT EXISTS idx_activities_open ON activities(done) WHERE done = 0;

-- Сортування списку завдань: ORDER BY done ASC, due_date ASC, id DESC
CREATE INDEX IF NOT EXISTS idx_activities_due ON activities(due_date);

-- deal_items завжди вибираються за deal_id (картка замовлення, підрахунок позицій)
CREATE INDEX IF NOT EXISTS idx_deal_items_deal_id ON deal_items(deal_id);

-- Посилки шукаються за deal_id / contact_id (картка замовлення, контакт)
CREATE INDEX IF NOT EXISTS idx_shipments_deal_id ON shipments(deal_id);
CREATE INDEX IF NOT EXISTS idx_shipments_contact_id ON shipments(contact_id);

-- Контакти замовлення: deals.contact_id (історія покупок, contactStats)
CREATE INDEX IF NOT EXISTS idx_deals_contact_id ON deals(contact_id);

-- Завдання за контактом / замовленням
CREATE INDEX IF NOT EXISTS idx_activities_contact_id ON activities(contact_id);
CREATE INDEX IF NOT EXISTS idx_activities_deal_id ON activities(deal_id);
