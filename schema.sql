-- CRM schema (Cloudflare D1 / SQLite) — ЄДИНЕ ДЖЕРЕЛО ПРАВДИ.
--
-- Воркер сам застосовує цей файл при першому запиті після деплою (schema.js):
--   1) CREATE TABLE IF NOT EXISTS … — нові таблиці;
--   2) додає колонки, яких бракує в уже існуючих таблицях (список ADDED_COLUMNS у schema.js);
--   3) CREATE INDEX / TRIGGER IF NOT EXISTS …;
--   4) одноразово перераховує contacts.phone_key.
-- Стан зберігається в settings.schema_version, тож повторні запити нічого не виконують.
--
-- Ручне застосування (за потреби, наприклад для нової бази):
--   wrangler d1 execute crm-db --remote --file=./schema.sql
-- Якщо wrangler не розбере тригери з BEGIN…END, просто задеплойте воркер — він створить усе сам.
--
-- Порівняти з реальною базою:
--   wrangler d1 execute crm-db --remote --command "SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name"

CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       TEXT
);

CREATE TABLE IF NOT EXISTS companies (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  domain      TEXT,
  industry    TEXT,
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contacts (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name          TEXT NOT NULL,
  last_name           TEXT,
  email               TEXT,
  phone               TEXT,
  title               TEXT,
  company_id          INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  status              TEXT NOT NULL DEFAULT 'lead',
  notes               TEXT,
  delivery_city       TEXT,
  delivery_warehouse  TEXT,
  delivery_recipient  TEXT,
  delivery_phone      TEXT,
  phone_key           TEXT,                    -- останні 9 цифр phone; пише код (phoneKey у shared.js)
  tags                TEXT,                    -- позначки через кому: «Постійний, Опт» (cleanTags у shared.js)
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deals (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT NOT NULL,
  company_id      INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  amount          REAL NOT NULL DEFAULT 0,
  currency        TEXT NOT NULL DEFAULT 'UAH',
  stage           TEXT NOT NULL DEFAULT 'new',
  close_date      TEXT,
  notes           TEXT,
  payment_method  TEXT,                        -- «Накладений платіж», «Картка» …
  stock_applied   INTEGER NOT NULL DEFAULT 0,  -- 1 — залишки списані (статус не «Новий» і не «Відмовлено»)
  order_id        TEXT,                        -- orderId із сайту: повторна відправка не створює дубль
  conversation_id INTEGER,                     -- розмова Instagram/Telegram, привʼязана до замовлення
  chat_token      TEXT,                        -- випадковий код для кнопок месенджерів після замовлення на сайті
  delivery        TEXT,                        -- JSON: отримувач і адреса саме цього замовлення (name, phone, email, type, city, cityRef, branch …)
  consent_at      TEXT,                        -- коли покупець погодився на обробку персональних даних (замовлення з сайту)
  consent_text    TEXT,                        -- на що саме погодився: текст біля галочки й адреса політики
  lost_reason     TEXT,                        -- чому відмовились; лише у статусі «Відмовлено», вихід із нього причину стирає
  notified        INTEGER NOT NULL DEFAULT 1,  -- 0 — створене в CRM ще порожнє: сповіщення в Telegram піде з першим товаром або сумою
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT NOT NULL DEFAULT 'task',
  subject     TEXT NOT NULL,
  notes       TEXT,
  contact_id  INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  deal_id     INTEGER REFERENCES deals(id) ON DELETE SET NULL,
  due_date    TEXT,
  done        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deal_items (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id           INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  slug              TEXT,
  name              TEXT,
  quantity          INTEGER NOT NULL DEFAULT 1,
  unit_price_minor  INTEGER NOT NULL DEFAULT 0,
  crm_id            TEXT,                        -- crm-public: ідентифікатор товару із сайту (= slug)
  full_slug         TEXT,                        -- crm-public: посилання на товар
  client_price_minor INTEGER,                    -- ціна, яку надіслав сайт (копійки); відрізняється від unit_price_minor — сайт не оновив ціну
  client_name       TEXT,                        -- назва на сайті, якщо вона інша, ніж у «Складі»
  taken             INTEGER,                     -- скільки штук справді списано зі складу (товар без обліку — 0); саме стільки й повертається
  cost_minor        INTEGER,                     -- собівартість штуки на час продажу, копійки: пише trg_item_cost; порожньо — невідома
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shipments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id       INTEGER,
  contact_id    INTEGER,
  number        TEXT NOT NULL,
  status        TEXT,
  status_code   TEXT,
  city          TEXT,
  warehouse     TEXT,
  recipient     TEXT,
  phone         TEXT,
  cost          REAL,
  raw           TEXT,
  service_type  TEXT,                          -- WarehouseWarehouse / WarehousePostomat / WarehouseDoors
  cod_amount    REAL,                          -- сума накладеного платежу
  carrier       TEXT,                          -- перевізник (Delivery, Meest…); порожньо — Нова Пошта
  created_at    TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at    TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Склад: slug збігається з deal_items.slug. track = 0 — товар не обліковується.
CREATE TABLE IF NOT EXISTS products (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,
  name         TEXT,
  price_minor  INTEGER NOT NULL DEFAULT 0,
  stock        INTEGER NOT NULL DEFAULT 0,
  min_stock    INTEGER NOT NULL DEFAULT 0,
  track        INTEGER NOT NULL DEFAULT 1,
  cost_minor   INTEGER,                          -- собівартість штуки, копійки (середня за приходами); порожньо — невідома. На сайт не віддавати
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Оплати замовлення: їх відмічають руками. Скільки ще має надійти — deals.amount мінус їхня сума
CREATE TABLE IF NOT EXISTS deal_payments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id       INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  amount_minor  INTEGER NOT NULL,                -- копійки; з мінусом — гроші повернено клієнту
  paid_at       TEXT NOT NULL,                   -- день оплати
  method        TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Повернення й обмін (returns.js): повернуте вже прибрано з deal_items, а сума замовлення зменшена
CREATE TABLE IF NOT EXISTS deal_returns (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id           INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  item_id           INTEGER NOT NULL,            -- з якої позиції: скасоване повернення вертається в неї ж
  slug              TEXT,
  name              TEXT,
  qty               INTEGER NOT NULL,
  unit_price_minor  INTEGER NOT NULL DEFAULT 0,
  amount_minor      INTEGER NOT NULL DEFAULT 0,  -- на скільки через нього подешевшало замовлення, копійки
  cost_minor        INTEGER,                     -- собівартість штуки; порожньо — невідома
  taken             INTEGER NOT NULL DEFAULT 0,  -- скільки з цих штук було списано зі складу (товар без обліку — 0)
  restocked         INTEGER NOT NULL DEFAULT 1,  -- 1 — товар повернувся на склад, 0 — ні (брак): його собівартість — збиток
  stocked           INTEGER,                     -- на скільки справді виріс залишок («Облік» вимкнено — 0): стільки ж спише скасування; порожньо — запис до v26
  reason            TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Витрати магазину (реклама, пакування, доставка …) — для прибутку у «Звітах»
CREATE TABLE IF NOT EXISTS expenses (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  spent_at      TEXT NOT NULL,                   -- день витрати
  category      TEXT NOT NULL,
  amount_minor  INTEGER NOT NULL,
  note          TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Журнал складу: кожна зміна products.stock. Пишуть лише тригери trg_stock_*, тож повз нього залишок не змінити
CREATE TABLE IF NOT EXISTS stock_moves (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id    INTEGER NOT NULL,                -- товар могли видалити: історія лишається
  slug          TEXT,
  name          TEXT,
  qty           INTEGER NOT NULL,                -- на скільки змінився залишок: + прихід, − видача
  stock         INTEGER NOT NULL,                -- яким став
  reason        TEXT NOT NULL,                   -- order, in, defect, out, count, edit, sync, start (MOVES у stock.js)
  deal_id       INTEGER,
  cost_minor    INTEGER,                         -- собівартість штуки; у приходу — ціна закупівлі
  note          TEXT,
  actor         TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Чому саме зараз міняється залишок: один рядок на час пакета запитів (withWhy у stock.js), звідси його беруть тригери
CREATE TABLE IF NOT EXISTS stock_context (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  reason        TEXT NOT NULL,
  deal_id       INTEGER,
  cost_minor    INTEGER,
  note          TEXT,
  actor         TEXT
);

-- Колишні ID товарів: сайт і адмінка знають товар за старим ID, доки їх не оновлять (stock.js: renameStatements, findProducts)
CREATE TABLE IF NOT EXISTS product_aliases (
  slug        TEXT PRIMARY KEY,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE
);

-- Месенджери (Instagram / Telegram)
CREATE TABLE IF NOT EXISTS conversations (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  channel      TEXT NOT NULL,
  external_id  TEXT NOT NULL,
  name         TEXT,
  username     TEXT,
  avatar       TEXT,
  phone        TEXT,
  contact_id   INTEGER,
  last_message TEXT,
  last_at      TEXT,
  last_in_at   TEXT,
  unread       INTEGER DEFAULT 0,
  subscribed   INTEGER DEFAULT 1,
  created_at   TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(channel, external_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id  INTEGER NOT NULL,
  direction        TEXT NOT NULL,
  text             TEXT,
  attachments      TEXT,
  external_id      TEXT,
  status           TEXT,
  created_at       TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Фото, надіслані клієнтам з CRM (JPEG у base64). Instagram і Telegram забирають їх за адресою /webhook/media/<id>.jpeg
CREATE TABLE IF NOT EXISTS media (
  id          TEXT PRIMARY KEY,
  data        TEXT NOT NULL,
  conversation_id INTEGER,                       -- кому надіслано: зникає разом із розмовою
  created_at  TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Послуги: додатковий розділ, вмикає settings.services (services.js). Те, за що клієнт платить регулярно: сайт, абонемент, оренда, обслуговування
CREATE TABLE IF NOT EXISTS services (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  contact_id     INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  url            TEXT,
  state          TEXT NOT NULL DEFAULT 'prep',   -- prep — готується, active — працює, paused — призупинено, closed — завершено
  step           TEXT,                           -- етап підготовки (назва з settings.services_steps), лише для prep
  price_minor    INTEGER NOT NULL DEFAULT 0,     -- ціна за один період, копійки
  period_months  INTEGER NOT NULL DEFAULT 1,     -- період оплати в місяцях; 0 — без регулярної оплати
  started_at     TEXT,                           -- день, коли почала працювати
  next_pay       TEXT,                           -- день наступної оплати; минув — борг
  pay_day        INTEGER,                        -- число місяця для оплати: 31 січня → 28 лютого → 31 березня
  stopped_at     TEXT,                           -- відколи призупинено чи завершено: ці дні не оплачуються
  closed_at      TEXT,
  deadlines      TEXT,                           -- JSON [{ label, date, told }]: домен, договір, гарантія …; told — у Telegram уже нагадали
  fields         TEXT,                           -- JSON [{ label, value }]: власні поля
  checklist      TEXT,                           -- JSON [{ text, done }]
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Оплати послуги за період (kind = period) і разові роботи (work): що зробити, скільки коштує, чи зроблено, чи оплачено
CREATE TABLE IF NOT EXISTS service_entries (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id    INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  title         TEXT,
  amount_minor  INTEGER NOT NULL DEFAULT 0,
  paid_at       TEXT,                            -- день оплати; порожньо — ще не оплачено
  done          INTEGER NOT NULL DEFAULT 0,
  period_from   TEXT,                            -- за який час заплачено: services.next_pay до оплати …
  period_to     TEXT,                            -- … і після неї
  undo          TEXT,                            -- JSON [next_pay, pay_day, stopped_at, counted] — послуга до цієї оплати (withoutPay у services.js): повертає видалення; порожньо — оплата, записана до v22
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Журнал дій: хто, коли і що змінив у CRM (audit.js). Лише додавання — див. тригери trg_audit_*
CREATE TABLE IF NOT EXISTS audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  actor       TEXT NOT NULL,                   -- email із Cloudflare Access, «Сайт» або «Система»
  action      TEXT NOT NULL,                   -- create, update, delete, erase, export, send, import, sync, login
  entity      TEXT NOT NULL,                   -- розділ: deals, contacts, settings …
  entity_id   TEXT,
  changes     TEXT,                            -- JSON {"поле": ["було", "стало"]}; персональні поля й секрети — {"поле": null}
  ip          TEXT
);

-- ---------- Індекси ----------
CREATE INDEX IF NOT EXISTS idx_contacts_company     ON contacts(company_id);
CREATE INDEX IF NOT EXISTS idx_contacts_phone_key   ON contacts(phone_key);
CREATE INDEX IF NOT EXISTS idx_deals_company        ON deals(company_id);
CREATE INDEX IF NOT EXISTS idx_deals_contact_id     ON deals(contact_id);
CREATE INDEX IF NOT EXISTS idx_deals_stage          ON deals(stage);
CREATE INDEX IF NOT EXISTS idx_deals_created        ON deals(created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_deals_order_id ON deals(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_activities_open      ON activities(done) WHERE done = 0;
-- Повідомлення з форми сайту, ще не позначені виконаними
CREATE INDEX IF NOT EXISTS idx_activities_site      ON activities(id) WHERE type = 'note' AND done = 0;
CREATE INDEX IF NOT EXISTS idx_activities_due       ON activities(due_date);
CREATE INDEX IF NOT EXISTS idx_activities_contact_id ON activities(contact_id);
CREATE INDEX IF NOT EXISTS idx_activities_deal_id   ON activities(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_items_deal_id   ON deal_items(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_items_slug      ON deal_items(slug);
CREATE INDEX IF NOT EXISTS idx_payments_deal       ON deal_payments(deal_id);
CREATE INDEX IF NOT EXISTS idx_payments_day        ON deal_payments(paid_at);
CREATE INDEX IF NOT EXISTS idx_returns_deal        ON deal_returns(deal_id);
CREATE INDEX IF NOT EXISTS idx_returns_created     ON deal_returns(created_at);
CREATE INDEX IF NOT EXISTS idx_returns_slug        ON deal_returns(slug);
CREATE INDEX IF NOT EXISTS idx_expenses_day        ON expenses(spent_at);
CREATE INDEX IF NOT EXISTS idx_moves_product       ON stock_moves(product_id, id);
CREATE INDEX IF NOT EXISTS idx_moves_created       ON stock_moves(created_at);
CREATE INDEX IF NOT EXISTS idx_aliases_product      ON product_aliases(product_id);
CREATE INDEX IF NOT EXISTS idx_shipments_deal_id    ON shipments(deal_id);
CREATE INDEX IF NOT EXISTS idx_shipments_contact_id ON shipments(contact_id);
CREATE INDEX IF NOT EXISTS idx_shipments_number     ON shipments(number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_deals_chat_token ON deals(chat_token) WHERE chat_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deals_conversation   ON deals(conversation_id) WHERE conversation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_conv_unread          ON conversations(unread) WHERE unread > 0;
CREATE INDEX IF NOT EXISTS messages_conv            ON messages(conversation_id, id);
-- Повторна доставка вебхука не створює дубль (NULL-и індекс не обмежує)
CREATE UNIQUE INDEX IF NOT EXISTS messages_ext      ON messages(conversation_id, external_id);

CREATE INDEX IF NOT EXISTS idx_services_contact     ON services(contact_id);
CREATE INDEX IF NOT EXISTS idx_service_entries      ON service_entries(service_id);
CREATE INDEX IF NOT EXISTS idx_service_paid         ON service_entries(paid_at);
-- Роботи, ще не зроблені або не оплачені (WORKS у services.js)
CREATE INDEX IF NOT EXISTS idx_service_works        ON service_entries(service_id) WHERE kind = 'work' AND (paid_at IS NULL OR done = 0);

CREATE INDEX IF NOT EXISTS idx_audit_created        ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_entity         ON audit_log(entity, entity_id);

-- Дублі старих індексів (є в уже створених базах)
DROP INDEX IF EXISTS idx_deal_items_deal;
DROP INDEX IF EXISTS idx_activities_done;

-- contacts.phone_key вели тригери, але SQLite не вміє відділити номер від примітки: тепер його пише код (phoneKey у shared.js)
DROP TRIGGER IF EXISTS trg_contacts_phone_key_ins;
DROP TRIGGER IF EXISTS trg_contacts_phone_key_upd;

-- Склад: залишок товару з обліком не може піти в мінус. Блокується лише зменшення нижче нуля,
-- тож повернення на товар, який уже був у мінусі (старі дані), проходить.
CREATE TRIGGER IF NOT EXISTS trg_products_no_negative BEFORE UPDATE OF stock ON products
WHEN NEW.track = 1 AND NEW.stock < 0 AND NEW.stock < OLD.stock
BEGIN
  SELECT RAISE(ABORT, 'Недостатньо товару на складі');
END;

-- Журнал складу
CREATE TRIGGER IF NOT EXISTS trg_stock_move AFTER UPDATE OF stock ON products
WHEN NEW.stock <> OLD.stock
BEGIN
  INSERT INTO stock_moves (product_id, slug, name, qty, stock, reason, deal_id, cost_minor, note, actor)
  SELECT NEW.id, NEW.slug, NEW.name, NEW.stock - OLD.stock, NEW.stock, COALESCE(c.reason, 'edit'), c.deal_id, COALESCE(c.cost_minor, NEW.cost_minor), c.note, c.actor
  FROM (SELECT 1) LEFT JOIN stock_context c ON c.id = 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_stock_start AFTER INSERT ON products
WHEN NEW.stock <> 0
BEGIN
  INSERT INTO stock_moves (product_id, slug, name, qty, stock, reason, cost_minor, note, actor)
  SELECT NEW.id, NEW.slug, NEW.name, NEW.stock, NEW.stock, COALESCE(c.reason, 'start'), NEW.cost_minor, c.note, c.actor
  FROM (SELECT 1) LEFT JOIN stock_context c ON c.id = 1;
END;

-- Собівартість запамʼятовує кожен продаж: нова закупівля минулих звітів не міняє
CREATE TRIGGER IF NOT EXISTS trg_item_cost AFTER INSERT ON deal_items
WHEN NEW.cost_minor IS NULL AND NEW.slug IS NOT NULL
BEGIN
  UPDATE deal_items SET cost_minor = (SELECT cost_minor FROM products WHERE slug = NEW.slug) WHERE id = NEW.id;
END;

-- Собівартість вписали пізніше за продаж: підставляємо туди, де її ще не було. OLD.slug — разом із нею змінили й ID товару
DROP TRIGGER IF EXISTS trg_cost_known;
CREATE TRIGGER IF NOT EXISTS trg_cost_filled AFTER UPDATE OF cost_minor ON products
WHEN NEW.cost_minor IS NOT NULL
BEGIN
  UPDATE deal_items SET cost_minor = NEW.cost_minor WHERE slug IN (OLD.slug, NEW.slug) AND cost_minor IS NULL;
  UPDATE deal_returns SET cost_minor = NEW.cost_minor WHERE slug IN (OLD.slug, NEW.slug) AND cost_minor IS NULL;
END;

-- Журнал дій: записи не правлять, а видалити можна лише старіші за рік (їх прибирає cron)
CREATE TRIGGER IF NOT EXISTS trg_audit_no_update BEFORE UPDATE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'Журнал дій не редагують');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_no_delete BEFORE DELETE ON audit_log
WHEN OLD.created_at >= datetime('now', '-365 days')
BEGIN
  SELECT RAISE(ABORT, 'Записи журналу дій зберігаються рік');
END;
