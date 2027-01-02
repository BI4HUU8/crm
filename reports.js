/* Звіти та експорт у CSV. Усе рахується SQL-агрегатами на запит; результат не кешується. */
import { json, bad, CONTACT_STATUS, getSettings, stageList, closedStages, doneStages, timeZone, localStamp, localDay, addDays, dayStartUtc } from "./shared.js";
import { note, AUDIT_ACTIONS, AUDIT_ENTITIES } from "./audit.js";
import { moveText } from "./stock.js";
import { purchaseSql, SOLD_DAYS } from "./purchase.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* Період: ?from=YYYY-MM-DD&to=YYYY-MM-DD (за замовчуванням — останні 30 днів). Дні — у часовому поясі tz. */
export function periodFrom(url, tz) {
  const day = (k) => {
    const v = url.searchParams.get(k) || "";
    return DATE_RE.test(v) && !isNaN(Date.parse(v)) ? v : "";
  };
  const to = day("to") || localDay(Date.now(), tz);
  const from = day("from") || addDays(to, -29);
  return { from, to };
}
/* Межі періоду в UTC: [початок from, початок дня після to) */
const utcRange = ({ from, to }, tz) => [dayStartUtc(from, tz), dayStartUtc(addDays(to, 1), tz)];

const EXPENSES = 100; // стільки витрат показує звіт, решта — у CSV
const IN_RANGE = "created_at >= ?1 AND created_at < ?2";

/* Групи по 15 хвилин UTC → місцеві дні (усі часові пояси кратні 15 хвилинам; SQLite поясів не знає) */
function groupByDay(slots, tz) {
  const days = new Map();
  for (const s of slots) {
    const day = localDay(s.slot * 900000, tz);
    const d = days.get(day) || { day, orders: 0, sales: 0 };
    d.orders += s.orders;
    d.sales += s.sales;
    days.set(day, d);
  }
  return [...days.values()];
}

export async function report(env, url) {
  const settings = await getSettings(env), tz = timeZone(settings);
  const { from, to } = periodFrom(url, tz);
  const range = utcRange({ from, to }, tz);
  const q = (sql, ...more) => env.DB.prepare(sql).bind(...range, ...more);
  const DONE = "stage IN (SELECT value FROM json_each(?3))", OPEN = "stage NOT IN (SELECT value FROM json_each(?4))"; // власні завершальні статуси — теж «Виконано»

  const done = JSON.stringify(doneStages(settings)), days = (sql) => env.DB.prepare(sql).bind(from, to);
  const SOLD = "d.created_at >= ?1 AND d.created_at < ?2 AND d.stage IN (SELECT value FROM json_each(?3))";

  const [totals, byDay, top, byPay, byStage, repeat, low, cod, paid, debt, goods, bare, lost, spent, spentRows, back, spoiled, refused] = await env.DB.batch([
    q(
      "SELECT COUNT(*) AS orders, " +
      "COALESCE(SUM(CASE WHEN stage <> 'lost' THEN amount END),0) AS sales, " +
      "SUM(CASE WHEN stage <> 'lost' THEN 1 ELSE 0 END) AS sales_count, " +
      "SUM(CASE WHEN " + DONE + " THEN 1 ELSE 0 END) AS won_count, " +
      "COALESCE(SUM(CASE WHEN " + DONE + " THEN amount END),0) AS won_sum, " +
      "SUM(CASE WHEN stage = 'lost' THEN 1 ELSE 0 END) AS lost_count, " +
      "COALESCE(SUM(CASE WHEN stage = 'lost' THEN amount END),0) AS lost_sum, " +
      "SUM(CASE WHEN " + OPEN + " THEN 1 ELSE 0 END) AS open_count, " +
      "COALESCE(SUM(CASE WHEN " + OPEN + " THEN amount END),0) AS open_sum, " +
      "COUNT(DISTINCT contact_id) AS customers FROM deals WHERE " + IN_RANGE,
      done, JSON.stringify(closedStages(settings))
    ),
    q(
      "SELECT CAST(strftime('%s', created_at) AS INTEGER) / 900 AS slot, COUNT(*) AS orders, " +
      "COALESCE(SUM(CASE WHEN stage <> 'lost' THEN amount END),0) AS sales " +
      "FROM deals WHERE " + IN_RANGE + " GROUP BY slot ORDER BY slot"
    ),
    q(
      // Назва — нинішня зі «Складу»; товару там немає — з найновішого замовлення (рядок, де MAX(di.id))
      "SELECT t.k, COALESCE(NULLIF(p.name,''), t.name, t.k) AS name, t.qty, t.sum_minor FROM (" +
      "SELECT COALESCE(di.slug, di.name, '—') AS k, di.slug, di.name, MAX(di.id) AS last, SUM(di.quantity) AS qty, " +
      "SUM(di.quantity * di.unit_price_minor) AS sum_minor FROM deal_items di JOIN deals d ON d.id = di.deal_id " +
      "WHERE d.created_at >= ?1 AND d.created_at < ?2 AND d.stage <> 'lost' " +
      "GROUP BY k ORDER BY sum_minor DESC LIMIT 10) t LEFT JOIN products p ON p.slug = t.slug ORDER BY t.sum_minor DESC"
    ),
    q(
      "SELECT COALESCE(NULLIF(payment_method,''),'—') AS method, COUNT(*) AS orders, " +
      "COALESCE(SUM(CASE WHEN stage <> 'lost' THEN amount END),0) AS sales FROM deals WHERE " + IN_RANGE +
      " GROUP BY method ORDER BY orders DESC"
    ),
    q("SELECT stage, COUNT(*) AS orders, COALESCE(SUM(amount),0) AS sum FROM deals WHERE " + IN_RANGE + " GROUP BY stage"),
    q(
      "SELECT COUNT(DISTINCT d.contact_id) AS repeat_customers FROM deals d WHERE d.created_at >= ?1 AND d.created_at < ?2 " +
      "AND d.contact_id IS NOT NULL AND EXISTS (SELECT 1 FROM deals p WHERE p.contact_id = d.contact_id AND p.id < d.id)"
    ),
    env.DB.prepare("SELECT slug, name, stock, min_stock FROM products WHERE track = 1 AND stock <= min_stock ORDER BY stock ASC LIMIT 20"),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(cod_amount),0) AS sum FROM shipments " +
      "WHERE cod_amount > 0 AND COALESCE(status_code,'') NOT IN ('11','102','103','2')"
    ),
    // Гроші: отримане — за днем оплати, решта — за замовленнями періоду
    days("SELECT COALESCE(SUM(amount_minor),0) AS sum_minor, COUNT(*) AS cnt FROM deal_payments WHERE paid_at >= ?1 AND paid_at <= ?2"),
    // Те саме правило — payState в index.html: виконане до початку обліку оплат (payments_since) і без жодної оплати — не борг
    q(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(rest),0) AS sum_minor FROM (SELECT ROUND(d.amount * 100) - COALESCE(p.paid, 0) AS rest FROM deals d " +
      "LEFT JOIN (SELECT deal_id, SUM(amount_minor) AS paid FROM deal_payments GROUP BY deal_id) p ON p.deal_id = d.id " +
      "WHERE d.created_at >= ?1 AND d.created_at < ?2 AND d.stage <> 'lost' " +
      "AND NOT (p.paid IS NULL AND d.created_at < ?4 AND d.stage IN (SELECT value FROM json_each(?3)))) WHERE rest > 0",
      done, settings.payments_since || ""
    ),
    q("SELECT COALESCE(SUM(di.quantity * di.cost_minor),0) AS cost, COALESCE(SUM(di.cost_minor IS NULL),0) AS unknown FROM deal_items di JOIN deals d ON d.id = di.deal_id WHERE " + SOLD, done),
    q("SELECT COUNT(*) AS cnt FROM deals d WHERE d.amount > 0 AND NOT EXISTS (SELECT 1 FROM deal_items WHERE deal_id = d.id) AND " + SOLD, done),
    q("SELECT COALESCE(SUM(-qty * COALESCE(cost_minor,0)),0) AS cost FROM stock_moves WHERE reason IN ('defect','out','count') AND " + IN_RANGE),
    days("SELECT category, SUM(amount_minor) AS sum_minor, COUNT(*) AS cnt FROM expenses WHERE spent_at >= ?1 AND spent_at <= ?2 GROUP BY category ORDER BY sum_minor DESC"),
    days("SELECT * FROM expenses WHERE spent_at >= ?1 AND spent_at <= ?2 ORDER BY spent_at DESC, id DESC LIMIT " + EXPENSES),
    // Повернення — за днем, коли їх записали; сума замовлень уже без них
    q("SELECT COALESCE(NULLIF(reason,''),'—') AS reason, SUM(qty) AS qty, SUM(amount_minor) AS sum_minor FROM deal_returns WHERE " + IN_RANGE + " GROUP BY 1 ORDER BY qty DESC, sum_minor DESC LIMIT 50"),
    q("SELECT COALESCE(SUM(qty * COALESCE(cost_minor,0)),0) AS cost FROM deal_returns WHERE restocked = 0 AND " + IN_RANGE),
    // Відмови — ті самі замовлення, що й у картці «Відмови»; порожня причина — не вказали
    q("SELECT COALESCE(lost_reason,'') AS reason, COUNT(*) AS orders, COALESCE(SUM(amount),0) AS sum FROM deals WHERE stage = 'lost' AND " + IN_RANGE + " GROUP BY 1 ORDER BY reason = '', orders DESC, sum DESC LIMIT 50"),
  ]);

  const t = totals.results[0] || {};
  const revenue = Math.round((Number(t.won_sum) || 0) * 100), cost = goods.results[0].cost, written = lost.results[0].cost + spoiled.results[0].cost;
  const expenses = spent.results.reduce((sum, e) => sum + e.sum_minor, 0);
  const salesCount = Number(t.sales_count) || 0;
  return {
    from, to,
    totals: {
      ...t,
      avg_check: salesCount ? Math.round(((Number(t.sales) || 0) / salesCount) * 100) / 100 : 0,
      repeat_customers: (repeat.results[0] || {}).repeat_customers || 0,
    },
    by_day: groupByDay(byDay.results, tz),
    top_products: top.results,
    by_payment: byPay.results,
    by_stage: byStage.results,
    low_stock: low.results,
    cod_pending: cod.results[0] || { cnt: 0, sum: 0 },
    paid: paid.results[0],
    debt: debt.results[0],
    // Прибуток — за виконаними замовленнями. unknown — скільки їхніх позицій без собівартості, bare — скільки замовлень без товарів: прибуток завищено
    profit: { revenue, cost, written, expenses, total: revenue - cost - written - expenses, unknown: goods.results[0].unknown, bare: bare.results[0].cnt },
    returns: back.results,
    refusals: refused.results,
    expenses: { by_category: spent.results, rows: spentRows.results, count: spent.results.reduce((n, e) => n + e.cnt, 0) },
  };
}

/* ---------- CSV ---------- */

const csvCell = (v) => {
  if (v == null) return "";
  let s;
  if (typeof v === "number") s = Number.isInteger(v) ? String(v) : String(v).replace(".", ",");
  else {
    s = String(v);
    // захист від виконання формул у Excel / Google Sheets; телефон із csvPhone — не формула
    if (/^[=+\-@\t\r]/.test(s) && !/^\+380 \d\d \d{3} \d\d \d\d$/.test(s)) s = "'" + s;
  }
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/* Телефон — «+380 67 123 45 67»: з пробілами таблиця бачить текст, а не число й не формулу. Інші номери й номер із приміткою («067… (Олена)») — як є, через csvCell */
function csvPhone(v) {
  if (/\p{L}/u.test(v)) return v;
  const m = /^(?:38)?0(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(String(v ?? "").replace(/\D/g, ""));
  return m ? "+380 " + m.slice(1).join(" ") : v;
}

/* headers = null — продовження файла: лише рядки */
export function toCsv(headers, keys, rows) {
  const lines = rows.map((r) => keys.map((k) => csvCell(r[k])).join(";") + "\r\n").join("");
  return headers ? "﻿" + headers.map(csvCell).join(";") + "\r\n" + lines : lines; // BOM — щоб Excel відкрив кирилицю
}

/* За раз — стільки рядків: більше не вкластися в 10 мс процесора. Є ще — заголовок x-csv-next: інтерфейс просить решту
   з ?after=… і складає один файл (downloadCsv в index.html). after — id останнього рядка; для товарів, які йдуть за назвою, — скільки вже віддано */
const LIMIT = 5000;

const EXPORTS = {
  deals: {
    file: "orders",
    cols: [
      ["id", "№"], ["created_at", "Дата"], ["client", "Клієнт"], ["phone", "Телефон"], ["email", "Email"],
      ["stage_label", "Статус"], ["lost_reason", "Причина відмови"], ["amount", "Сума"], ["currency", "Валюта"], ["payment_method", "Оплата"], ["paid", "Оплачено"],
      ["items", "Позиції"], ["ttn", "ТТН"], ["ttn_status", "Статус ТТН"], ["cod", "Накладений платіж"],
      ["city", "Місто"], ["warehouse", "Відділення / адреса"], ["notes", "Нотатки"],
    ],
    // У замовленні може бути кілька посилок: усі номери через кому, адреса — останньої
    sql: (where) =>
      "SELECT d.id, d.created_at, TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')) AS client, c.phone, c.email, " +
      "d.stage, d.lost_reason, d.amount, d.currency, d.payment_method, d.delivery, " +
      "(SELECT group_concat(COALESCE(name, slug, '—') || ' ×' || quantity, '; ') FROM deal_items WHERE deal_id = d.id) AS items, " +
      "(SELECT group_concat(number, ', ') FROM (SELECT number FROM shipments WHERE deal_id = d.id ORDER BY id)) AS ttn, " +
      "(SELECT group_concat(status, ', ') FROM (SELECT status FROM shipments WHERE deal_id = d.id AND status <> '' ORDER BY id)) AS ttn_status, " +
      "(SELECT SUM(amount_minor) / 100.0 FROM deal_payments WHERE deal_id = d.id) AS paid, " +
      "(SELECT SUM(cod_amount) FROM shipments WHERE deal_id = d.id) AS cod, " +
      "(SELECT city FROM shipments WHERE deal_id = d.id ORDER BY id DESC LIMIT 1) AS city, " +
      "(SELECT warehouse FROM shipments WHERE deal_id = d.id ORDER BY id DESC LIMIT 1) AS warehouse, d.notes " +
      "FROM deals d LEFT JOIN contacts c ON c.id = d.contact_id " +
      "WHERE " + (where || "d.created_at >= ?1 AND d.created_at < ?2 AND d.id < ?3") + " ORDER BY d.id DESC LIMIT " + (LIMIT + 1),
    ranged: true,
    chosen: "d.id",
  },
  contacts: {
    file: "contacts",
    cols: [
      ["id", "№"], ["first_name", "Імʼя"], ["last_name", "Прізвище"], ["phone", "Телефон"], ["email", "Email"],
      ["status", "Статус"], ["tags", "Позначки"], ["delivery_city", "Місто"], ["delivery_warehouse", "Відділення"],
      ["orders", "Замовлень"], ["won", "Виконано"], ["lost", "Відмов"], ["created_at", "Створено"],
    ],
    sql: (where) =>
      "SELECT c.id, c.first_name, c.last_name, c.phone, c.email, c.status, c.tags, c.delivery_city, c.delivery_warehouse, " +
      "(SELECT COUNT(*) FROM deals WHERE contact_id = c.id) AS orders, " +
      "(SELECT COUNT(*) FROM deals WHERE contact_id = c.id AND stage IN (SELECT value FROM json_each(?2))) AS won, " +
      "(SELECT COUNT(*) FROM deals WHERE contact_id = c.id AND stage = 'lost') AS lost, c.created_at " +
      "FROM contacts c WHERE " + (where || "c.id < ?1") + " ORDER BY c.id DESC LIMIT " + (LIMIT + 1),
    params: (settings) => [JSON.stringify(doneStages(settings))],
    chosen: "c.id",
  },
  shipments: {
    file: "shipments",
    cols: [
      ["id", "№"], ["number", "ТТН"], ["deal_id", "Замовлення"], ["recipient", "Отримувач"], ["phone", "Телефон"],
      ["city", "Місто"], ["warehouse", "Відділення / адреса"], ["status", "Статус"], ["cod_amount", "Накладений платіж"], ["carrier", "Перевізник"],
      ["created_at", "Створено"], ["updated_at", "Оновлено"],
    ],
    sql: (where) =>
      "SELECT s.id, s.number, s.deal_id, s.recipient, s.phone, s.city, s.warehouse, s.status, s.cod_amount, COALESCE(s.carrier, 'Нова Пошта') AS carrier, s.created_at, s.updated_at, d.delivery, " +
      "TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')) AS client, c.phone AS client_phone, " +
      "c.delivery_city, c.delivery_warehouse, c.delivery_recipient, c.delivery_phone " +
      "FROM shipments s LEFT JOIN deals d ON d.id = s.deal_id LEFT JOIN contacts c ON c.id = d.contact_id WHERE " + (where || "s.id < ?1") + " ORDER BY s.id DESC LIMIT " + (LIMIT + 1),
    chosen: "s.id",
  },
  products: {
    file: "products",
    cols: [
      ["slug", "ID"], ["name", "Назва"], ["price", "Ціна"], ["cost", "Собівартість"], ["stock", "Залишок"], ["min_stock", "Мінімум"], ["track", "Облік (1/0)"],
    ],
    sql: (where) => "SELECT slug, name, price_minor / 100.0 AS price, cost_minor / 100.0 AS cost, stock, min_stock, track FROM products " + (where ? "WHERE " + where : "") + " ORDER BY name, id LIMIT " + (LIMIT + 1) + (where ? "" : " OFFSET ?1"),
    offset: true,
    chosen: "id",
  },
  // Лише ids: рядки й кількість такі, як у вікні «Список закупівлі» (purchase.js)
  purchase: {
    file: "purchase",
    cols: [
      ["slug", "ID"], ["name", "Товар"], ["need", "Докупити"], ["stock", "Залишок"], ["reserved", "У нових замовленнях"], ["min_stock", "Мінімум"], ["sold", "Замовляли за " + SOLD_DAYS + " днів"], ["cost", "Собівартість за 1 шт."], ["total", "Сума"],
    ],
    sql: purchaseSql,
    chosen: "p.id",
    only: true,
  },
  deal_items: {
    file: "order-items",
    cols: [
      ["deal_id", "Замовлення"], ["created_at", "Дата"], ["name", "Товар"], ["slug", "ID"],
      ["quantity", "К-ть"], ["price", "Ціна"], ["total", "Сума"], ["cost", "Собівартість за 1 шт."],
    ],
    sql: () =>
      "SELECT di.id, di.deal_id, d.created_at, di.name, di.slug, di.quantity, di.unit_price_minor / 100.0 AS price, " +
      "di.quantity * di.unit_price_minor / 100.0 AS total, di.cost_minor / 100.0 AS cost FROM deal_items di JOIN deals d ON d.id = di.deal_id " +
      "WHERE d.created_at >= ?1 AND d.created_at < ?2 AND di.id < ?3 ORDER BY di.id DESC LIMIT " + (LIMIT + 1),
    ranged: true,
  },
  deal_payments: {
    file: "payments",
    cols: [["id", "№"], ["paid_at", "Дата"], ["deal_id", "Замовлення"], ["client", "Клієнт"], ["amount", "Сума"], ["method", "Спосіб"]],
    sql: () =>
      "SELECT p.id, p.paid_at, p.deal_id, TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')) AS client, d.delivery, p.amount_minor / 100.0 AS amount, p.method " +
      "FROM deal_payments p JOIN deals d ON d.id = p.deal_id LEFT JOIN contacts c ON c.id = d.contact_id WHERE p.paid_at >= ?1 AND p.paid_at <= ?2 AND p.id < ?3 ORDER BY p.id DESC LIMIT " + (LIMIT + 1),
    days: true,
  },
  deal_returns: {
    file: "returns",
    cols: [["id", "№"], ["created_at", "Час"], ["deal_id", "Замовлення"], ["name", "Товар"], ["slug", "ID"], ["qty", "К-ть"], ["amount", "Сума"], ["reason", "Причина"], ["where_to", "Куди"]],
    sql: () => "SELECT id, created_at, deal_id, name, slug, qty, amount_minor / 100.0 AS amount, reason, CASE restocked WHEN 1 THEN 'на склад' ELSE 'не на склад' END AS where_to FROM deal_returns " +
      "WHERE created_at >= ?1 AND created_at < ?2 AND id < ?3 ORDER BY id DESC LIMIT " + (LIMIT + 1),
    ranged: true,
  },
  expenses: {
    file: "expenses",
    cols: [["id", "№"], ["spent_at", "Дата"], ["category", "На що"], ["amount", "Сума"], ["note", "Примітка"]],
    sql: () => "SELECT id, spent_at, category, amount_minor / 100.0 AS amount, note FROM expenses WHERE spent_at >= ?1 AND spent_at <= ?2 AND id < ?3 ORDER BY id DESC LIMIT " + (LIMIT + 1),
    days: true,
  },
  stock_moves: {
    file: "stock-moves",
    cols: [["id", "№"], ["created_at", "Час"], ["name", "Товар"], ["slug", "ID"], ["what", "Що"], ["qty", "Зміна"], ["stock", "Залишок"], ["cost", "Собівартість за 1 шт."], ["note", "Примітка"], ["actor", "Хто"]],
    sql: () => "SELECT id, created_at, name, slug, reason, deal_id, qty, stock, cost_minor / 100.0 AS cost, note, actor FROM stock_moves WHERE id < ?1 ORDER BY id DESC LIMIT " + (LIMIT + 1),
  },
  services: {
    file: "services",
    cols: [
      ["id", "№"], ["name", "Назва"], ["client", "Клієнт"], ["phone", "Телефон"], ["url", "Посилання"], ["state", "Стан"], ["price", "Ціна"], ["period_months", "Період, міс."],
      ["started_at", "Початок"], ["next_pay", "Наступна оплата"], ["closed_at", "Завершено"], ["paid", "Отримано всього"], ["notes", "Нотатки"],
    ],
    sql: () =>
      "SELECT s.id, s.name, TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')) AS client, c.phone, s.url, " +
      "CASE s.state WHEN 'active' THEN 'Працює' WHEN 'paused' THEN 'Призупинено' WHEN 'closed' THEN 'Завершено' ELSE COALESCE(s.step, 'Готується') END AS state, " +
      "s.price_minor / 100.0 AS price, s.period_months, s.started_at, s.next_pay, s.closed_at, " +
      "(SELECT SUM(amount_minor) / 100.0 FROM service_entries WHERE service_id = s.id AND paid_at IS NOT NULL) AS paid, s.notes " +
      "FROM services s LEFT JOIN contacts c ON c.id = s.contact_id WHERE s.id < ?1 ORDER BY s.id DESC LIMIT " + (LIMIT + 1),
  },
  service_entries: {
    file: "service-payments",
    cols: [
      ["id", "№"], ["service_id", "Послуга №"], ["name", "Послуга"], ["client", "Клієнт"], ["what", "За що"], ["amount", "Сума"], ["paid_at", "Оплачено"], ["done", "Зроблено (1/0)"],
    ],
    sql: () =>
      "SELECT e.id, e.service_id, s.name, TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')) AS client, " +
      "COALESCE(e.title, 'Період ' || e.period_from || ' – ' || e.period_to) AS what, e.amount_minor / 100.0 AS amount, e.paid_at, e.done " +
      "FROM service_entries e JOIN services s ON s.id = e.service_id LEFT JOIN contacts c ON c.id = s.contact_id WHERE e.id < ?1 ORDER BY e.id DESC LIMIT " + (LIMIT + 1),
  },
  audit_log: {
    file: "audit",
    cols: [
      ["id", "№"], ["created_at", "Час"], ["actor", "Хто"], ["ip", "IP"], ["action", "Дія"], ["entity", "Розділ"], ["entity_id", "Запис"], ["changes", "Зміни"],
    ],
    sql: () => "SELECT id, created_at, actor, ip, action, entity, entity_id, changes FROM audit_log WHERE id < ?1 ORDER BY id DESC LIMIT " + (LIMIT + 1),
  },
};

/* Отримувач і адреса — як у CRM (dealBuyer в index.html): спершу дані самого замовлення, потім контакт.
   Місто й відділення — з посилки, а доки її немає — ті, що покупець обрав на сайті */
function fillBuyer(r) {
  let d = {};
  try { d = JSON.parse(r.delivery || "{}") || {}; } catch (e) { /* лишаються дані контакта */ }
  r.client = d.name || r.client;
  r.phone = d.phone || r.phone;
  r.email = d.email || r.email;
  if (r.city || r.warehouse) return;
  r.city = [d.city, d.region].filter(Boolean).join(", ");
  r.warehouse = d.branch || d.address;
}

/* Не вписане в посилці — із замовлення; те саме в «Посилках» (shipTo в index.html) */
function fillShipment(r) {
  let d = {};
  try { d = JSON.parse(r.delivery || "{}") || {}; } catch (e) { /* лишаються дані контакта */ }
  r.recipient = r.recipient || d.name || r.delivery_recipient || r.client;
  r.phone = r.phone || d.phone || r.delivery_phone || r.client_phone;
  if (r.city || r.warehouse) return;
  const own = d.city || d.branch || d.address;
  r.city = own ? [d.city, d.region].filter(Boolean).join(", ") : r.delivery_city;
  r.warehouse = own ? d.branch || d.address : r.delivery_warehouse;
}

const stageLabels = (settings) => Object.fromEntries([...stageList({}), ...stageList(settings)].map((s) => [s.key, s.label || s.key]));

/* ids — лише ці записи, де в розділу є chosen (POST: у списку ввімкнено пошук чи фільтри); інтерфейс ділить їх по LIMIT сам, after > 0 — не перша частина */
export async function exportCsv(env, url, ids = null, qty = null) {
  const resource = url.searchParams.get("resource") || "";
  const cfg = EXPORTS[resource];
  if (!cfg || (ids ? !cfg.chosen : cfg.only)) return bad("Такого вивантаження немає", 404);
  if (ids && !(Array.isArray(ids) && ids.length <= LIMIT && ids.every((id) => Number.isInteger(id) && id > 0))) return bad("Некоректний запит");

  const settings = await getSettings(env);
  const tz = timeZone(settings);
  const today = localDay(Date.now(), tz);
  const after = Math.max(0, Math.floor(Number(url.searchParams.get("after"))) || 0);
  const all = url.searchParams.get("all") === "1";
  const period = all ? { from: "2000-01-01", to: today } : periodFrom(url, tz);
  const range = cfg.days ? [period.from, period.to] : cfg.ranged ? utcRange(period, tz) : [];
  const params = cfg.params ? cfg.params(settings) : [];
  const { results } = await (ids ? env.DB.prepare(cfg.sql(cfg.chosen + " IN (SELECT value FROM json_each(?1))")).bind(JSON.stringify(ids), ...params)
    : env.DB.prepare(cfg.sql()).bind(...range, after || (cfg.offset ? 0 : Number.MAX_SAFE_INTEGER), ...params)).all();
  let next = 0;
  if (results.length > LIMIT) {
    results.length = LIMIT;
    next = cfg.offset ? after + LIMIT : results[LIMIT - 1].id;
  }
  note(env, { action: "export", entity: resource, id: null });
  if (after) note(env, { skip: true }); // продовження того самого файла: у журналі він уже є
  if (resource === "deals") {
    const labels = stageLabels(settings);
    for (const r of results) {
      r.stage_label = labels[r.stage] || r.stage;
      fillBuyer(r);
    }
  }
  if (resource === "purchase") for (const r of results) {
    const n = Number(Object(qty)[r.id]); // скільки менеджер вписав у вікні
    if (Number.isSafeInteger(n) && n >= 0) r.need = n;
    r.cost = r.cost_minor === null ? null : r.cost_minor / 100;
    r.total = r.cost_minor === null ? null : Math.round(r.need * r.cost_minor) / 100;
  }
  if (resource === "deal_payments") for (const r of results) { try { r.client = (JSON.parse(r.delivery || "{}") || {}).name || r.client; } catch (e) { /* лишається контакт */ } }
  if (resource === "stock_moves") for (const r of results) r.what = moveText(r);
  if (resource === "shipments") results.forEach(fillShipment);
  if (resource === "contacts") for (const r of results) r.status = CONTACT_STATUS[r.status] || r.status;
  if (resource === "audit_log") for (const r of results) {
    r.action = AUDIT_ACTIONS[r.action] || r.action;
    r.entity = r.entity === "session" ? "" : AUDIT_ENTITIES[r.entity] || r.entity; // вхід — не розділ
  }
  for (const r of results) {
    if (r.phone) r.phone = csvPhone(r.phone);
    for (const k of ["created_at", "updated_at"]) {
      const ts = r[k] ? Date.parse(String(r[k]).replace(" ", "T").replace(/Z?$/, "Z")) : NaN;
      if (!isNaN(ts)) r[k] = localStamp(ts, tz);
    }
  }
  const csv = toCsv(after ? null : cfg.cols.map((c) => c[1]), cfg.cols.map((c) => c[0]), results);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="' + cfg.file + "-" + today + '.csv"',
      "cache-control": "no-store",
      ...(next ? { "x-csv-next": String(next) } : {}),
    },
  });
}

export const handleReports = async (env, url) => json(await report(env, url));
