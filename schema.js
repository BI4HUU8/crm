/* Автоматична міграція бази.
   Джерело правди — schema.sql (його текст передає worker.js). Один раз на ізолят читається
   settings.schema_version; якщо версія актуальна — більше нічого не виконується (1 рядок читання). */
import { phoneKey } from "./shared.js";

/* Підніміть число, коли змінюєте schema.sql або ADDED_COLUMNS */
export const SCHEMA_VERSION = 26;

/* Колонки, які могли бути відсутні в уже створених базах (CREATE TABLE IF NOT EXISTS їх не додає) */
const ADDED_COLUMNS = {
  contacts: [
    ["delivery_city", "TEXT"], ["delivery_warehouse", "TEXT"],
    ["delivery_recipient", "TEXT"], ["delivery_phone", "TEXT"],
    ["phone_key", "TEXT"],
    ["tags", "TEXT"],
  ],
  deals: [
    ["payment_method", "TEXT"],
    ["stock_applied", "INTEGER NOT NULL DEFAULT 0"],
    ["order_id", "TEXT"],
    ["conversation_id", "INTEGER"],
    ["chat_token", "TEXT"],
    ["delivery", "TEXT"],
    ["consent_at", "TEXT"],
    ["consent_text", "TEXT"],
    ["lost_reason", "TEXT"],
    ["notified", "INTEGER NOT NULL DEFAULT 1"],
  ],
  // Пише crm-public (замовлення з сайту): ідентифікатор і посилання на товар
  deal_items: [
    ["crm_id", "TEXT"],
    ["full_slug", "TEXT"],
    ["client_price_minor", "INTEGER"],
    ["client_name", "TEXT"],
    ["taken", "INTEGER"],
    ["cost_minor", "INTEGER"],
  ],
  products: [["cost_minor", "INTEGER"]],
  media: [["conversation_id", "INTEGER"]],
  shipments: [
    ["service_type", "TEXT"],
    ["cod_amount", "REAL"],
    ["carrier", "TEXT"],
  ],
  service_entries: [["undo", "TEXT"]],
  deal_returns: [["stocked", "INTEGER"]],
};

/* Розбір schema.sql на окремі інструкції. Тригери містять «;» всередині BEGIN … END. */
export function splitSql(sql) {
  const out = [];
  let cur = "";
  for (const line of String(sql).split("\n")) {
    if (/^\s*--/.test(line)) continue;
    cur += line + "\n";
    const t = cur.trim();
    if (/;\s*$/.test(t) && (!/\bBEGIN\b/i.test(t) || /\bEND\s*;\s*$/i.test(t))) {
      out.push(t.replace(/;\s*$/, ""));
      cur = "";
    }
  }
  return out;
}

/* v18: contacts.phone_key рахує phoneKey, а не тригер. Телефон, який саме міняють, запише свій ключ сам */
async function refillPhoneKeys(env) {
  const { results } = await env.DB.prepare("SELECT id, phone, phone_key FROM contacts WHERE phone IS NOT NULL OR phone_key IS NOT NULL").all();
  const wrong = results.map((c) => ({ ...c, key: phoneKey(c.phone) })).filter((c) => c.key !== c.phone_key).map(({ id, phone, key }) => ({ id, phone, key }));
  if (!wrong.length) return;
  await env.DB.prepare("UPDATE contacts SET phone_key = j.value ->> 'key' FROM json_each(?) AS j WHERE contacts.id = j.value ->> 'id' AND contacts.phone IS j.value ->> 'phone'")
    .bind(JSON.stringify(wrong)).run();
}

/* Старі артикули «AS-0001» → «01» (товари й позиції замовлень; те саме робить crm-public із замовленнями сайту).
   Нуль попереду не дає збігтися зі звичайними номерами 1, 2, 3…, які CRM призначає сама. Якщо «01» уже зайнято іншим товаром,
   обидва лишаються як є: оновлення бази через це не падає, а позиції не переходять до чужого товару */
const legacy = (col) => col + " GLOB 'AS-[0-9]*' AND SUBSTR(" + col + ", 4) NOT GLOB '*[^0-9]*'";
const short = (col) => col + " = '0' || CAST(SUBSTR(" + col + ", 4) AS INTEGER)";
const renameItems = (col) => "UPDATE deal_items SET " + short(col) + " WHERE " + legacy(col) +
  " AND NOT EXISTS (SELECT 1 FROM products WHERE products.slug = deal_items." + col + ")";
const LEGACY_SKU_RENAME = [
  "UPDATE OR IGNORE products SET " + short("slug") + " WHERE " + legacy("slug"),
  renameItems("slug"),
  renameItems("crm_id"),
];

/* v16: помилка в типовій назві статусу. Назви, які власник вписав сам, не чіпаємо */
const STAGE_LABEL_FIX = "UPDATE settings SET value = REPLACE(value, '\"Відправленні\"', '\"Відправлені\"') WHERE key = 'stages'";

/* v13: нові замовлення більше не тримають товар — повертаємо на склад те, що вони вже списали */
const NEW_STAGE_RESTORE = [
  "UPDATE products SET stock = stock + (SELECT COALESCE(SUM(di.quantity),0) FROM deal_items di JOIN deals d ON d.id = di.deal_id " +
    "WHERE d.stage = 'new' AND d.stock_applied = 1 AND di.slug = products.slug) WHERE track = 1",
  "UPDATE deals SET stock_applied = 0 WHERE stage = 'new' AND stock_applied = 1",
];

/* v17: скільки штук кожної позиції справді списано. Для старих замовлень — за нинішнім «Обліком» товару */
const TAKEN_BACKFILL = "UPDATE deal_items SET taken = CASE WHEN deal_id IN (SELECT id FROM deals WHERE stock_applied = 1) " +
  "AND slug IN (SELECT slug FROM products WHERE track = 1) THEN quantity ELSE 0 END WHERE taken IS NULL";

/* v19: колишні ID товарів, перейменованих раніше, — з журналу дій (він зберігається рік) */
const ALIASES_BACKFILL = "INSERT OR IGNORE INTO product_aliases (slug, product_id) " +
  "SELECT changes ->> '$.slug[0]', CAST(entity_id AS INTEGER) FROM audit_log WHERE entity = 'products' AND action = 'update' " +
  "AND json_type(changes, '$.slug') = 'array' AND changes ->> '$.slug[0]' <> '' AND changes ->> '$.slug[0]' NOT IN (SELECT slug FROM products) " +
  "AND CAST(entity_id AS INTEGER) IN (SELECT id FROM products) ORDER BY id DESC";

/* v23: журнал складу починається з нинішнього залишку. payments_since — відколи ведемо оплати: про виконані раніше замовлення
   невідомо, чи вони оплачені, тож боргом їх не рахуємо */
const MONEY_START = [
  "INSERT INTO stock_moves (product_id, slug, name, qty, stock, reason) SELECT id, slug, name, stock, stock, 'start' FROM products p " +
    "WHERE stock <> 0 AND NOT EXISTS (SELECT 1 FROM stock_moves WHERE product_id = p.id)",
  "INSERT OR IGNORE INTO settings (key, value) VALUES ('payments_since', datetime('now'))",
];

/* Між запитами памʼятаємо лише те, що базу перевірено, а не проміс перевірки: запит, який його створив, можуть
   обірвати (закрили сторінку), і решта чекала б на відповідь, якої вже не буде. Тому, доки перевірки немає,
   кожен запит робить її сам */
let done = false;
let lastError = "";
let failedAt = 0;

export const schemaError = () => lastError;

export async function ensureSchema(env, sql) {
  // Після невдалої міграції не блокуємо весь API: пробуємо знову не частіше ніж раз на хвилину
  if (done || (lastError && Date.now() - failedAt < 60000)) return;
  try {
    await run(env, sql);
    done = true;
    lastError = "";
  } catch (e) {
    const error = String((e && e.message) || e);
    console.error("schema:", error);
    if (done) return; // інший запит тим часом усе зробив
    lastError = error;
    failedAt = Date.now();
  }
}

/* Кілька запитів можуть виконувати це водночас, а обірване починається спочатку: кожен крок має витримувати повтор */
async function run(env, sql) {
  const [, ver] = await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)"),
    env.DB.prepare("SELECT value FROM settings WHERE key = 'schema_version'"),
  ]);
  const current = Number(ver.results && ver.results[0] && ver.results[0].value) || 0;
  if (current >= SCHEMA_VERSION) return;

  const stmts = splitSql(sql).filter((s) => !/^PRAGMA/i.test(s));
  const tables = stmts.filter((s) => /^CREATE TABLE/i.test(s));
  const rest = stmts.filter((s) => !/^CREATE TABLE/i.test(s));

  await env.DB.batch(tables.map((s) => env.DB.prepare(s)));

  for (const [table, cols] of Object.entries(ADDED_COLUMNS)) {
    const info = await env.DB.prepare("PRAGMA table_info(" + table + ")").all();
    const have = new Set((info.results || []).map((r) => r.name));
    for (const [name, type] of cols) {
      if (have.has(name)) continue;
      try {
        await env.DB.prepare("ALTER TABLE " + table + " ADD COLUMN " + name + " " + type).run();
      } catch (e) {
        if (!/duplicate column/i.test(String(e.message || e))) throw e;
      }
    }
  }

  // Індекси й тригери — після колонок, на які вони посилаються
  await env.DB.batch(rest.map((s) => env.DB.prepare(s)));
  if (current < 26) await env.DB.batch(LEGACY_SKU_RENAME.map((s) => env.DB.prepare(s))); // далі — ні: товар «AS-7», заведений уже після цього, мовчки дістав би інший ID
  if (current < 13) await env.DB.batch(NEW_STAGE_RESTORE.map((s) => env.DB.prepare(s)));
  if (current < 16) await env.DB.prepare(STAGE_LABEL_FIX).run();
  if (current < 17) await env.DB.prepare(TAKEN_BACKFILL).run();
  if (current < 18) await refillPhoneKeys(env);
  if (current < 19) await env.DB.prepare(ALIASES_BACKFILL).run();
  if (current < 23) await env.DB.batch(MONEY_START.map((s) => env.DB.prepare(s)));

  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(String(SCHEMA_VERSION)).run();
}
