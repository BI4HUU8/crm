/* Автоматична міграція бази.
   Джерело правди — schema.sql (його текст передає worker.js). Один раз на ізолят читається
   settings.schema_version; якщо версія актуальна — більше нічого не виконується (1 рядок читання). */

/* Підніміть число, коли змінюєте schema.sql або ADDED_COLUMNS */
export const SCHEMA_VERSION = 15;

/* Колонки, які могли бути відсутні в уже створених базах (CREATE TABLE IF NOT EXISTS їх не додає) */
const ADDED_COLUMNS = {
  contacts: [
    ["delivery_city", "TEXT"], ["delivery_warehouse", "TEXT"],
    ["delivery_recipient", "TEXT"], ["delivery_phone", "TEXT"],
    ["phone_key", "TEXT"],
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
  ],
  // Пише crm-public (замовлення з сайту): ідентифікатор і посилання на товар
  deal_items: [
    ["crm_id", "TEXT"],
    ["full_slug", "TEXT"],
    ["client_price_minor", "INTEGER"],
    ["client_name", "TEXT"],
  ],
  shipments: [
    ["service_type", "TEXT"],
    ["cod_amount", "REAL"],
  ],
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

const digits = (col) =>
  "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(" + col +
  ",''),' ',''),'-',''),'(',''),')',''),'+',''),'.',''),'/',''),char(160),'')";

const BACKFILL_PHONE_KEY =
  "UPDATE contacts SET phone_key = substr(" + digits("phone") + ", -9) " +
  "WHERE phone_key IS NULL AND length(" + digits("phone") + ") >= 9";

/* v7: артикули «AS-0001» → «1» (товари й позиції замовлень) */
const LEGACY = "GLOB 'AS-[0-9]*' AND SUBSTR(%c, 4) NOT GLOB '*[^0-9]*'";
const LEGACY_SKU_RENAME = [
  "UPDATE products SET slug = CAST(SUBSTR(slug, 4) AS INTEGER) WHERE slug " + LEGACY.replace("%c", "slug"),
  "UPDATE deal_items SET slug = CAST(SUBSTR(slug, 4) AS INTEGER) WHERE slug " + LEGACY.replace("%c", "slug"),
  "UPDATE deal_items SET crm_id = CAST(SUBSTR(crm_id, 4) AS INTEGER) WHERE crm_id " + LEGACY.replace("%c", "crm_id"),
];

/* v13: нові замовлення більше не тримають товар — повертаємо на склад те, що вони вже списали */
const NEW_STAGE_RESTORE = [
  "UPDATE products SET stock = stock + (SELECT COALESCE(SUM(di.quantity),0) FROM deal_items di JOIN deals d ON d.id = di.deal_id " +
    "WHERE d.stage = 'new' AND d.stock_applied = 1 AND di.slug = products.slug) WHERE track = 1",
  "UPDATE deals SET stock_applied = 0 WHERE stage = 'new' AND stock_applied = 1",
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
  await env.DB.prepare(BACKFILL_PHONE_KEY).run();
  await env.DB.batch(LEGACY_SKU_RENAME.map((s) => env.DB.prepare(s)));
  if (current < 13) await env.DB.batch(NEW_STAGE_RESTORE.map((s) => env.DB.prepare(s)));

  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(String(SCHEMA_VERSION)).run();
}
