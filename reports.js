/* Звіти та експорт у CSV. Усе рахується SQL-агрегатами на запит; результат не кешується. */
import { json, bad, getSettings } from "./shared.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isoDay = (d) => d.toISOString().slice(0, 10);

/* Період: ?from=YYYY-MM-DD&to=YYYY-MM-DD (за замовчуванням — останні 30 днів) */
export function periodFrom(url) {
  const to = DATE_RE.test(url.searchParams.get("to") || "") ? url.searchParams.get("to") : isoDay(new Date());
  const fromDefault = isoDay(new Date(Date.parse(to + "T00:00:00Z") - 29 * 86400000));
  const from = DATE_RE.test(url.searchParams.get("from") || "") ? url.searchParams.get("from") : fromDefault;
  return { from, to };
}

const IN_RANGE = "created_at >= ?1 AND created_at < date(?2, '+1 day')";

export async function report(env, url) {
  const { from, to } = periodFrom(url);
  const q = (sql) => env.DB.prepare(sql).bind(from, to);

  const [totals, byDay, top, byPay, byStage, repeat, low, cod] = await env.DB.batch([
    q(
      "SELECT COUNT(*) AS orders, " +
      "COALESCE(SUM(CASE WHEN stage <> 'lost' THEN amount END),0) AS sales, " +
      "SUM(CASE WHEN stage <> 'lost' THEN 1 ELSE 0 END) AS sales_count, " +
      "SUM(CASE WHEN stage = 'won' THEN 1 ELSE 0 END) AS won_count, " +
      "COALESCE(SUM(CASE WHEN stage = 'won' THEN amount END),0) AS won_sum, " +
      "SUM(CASE WHEN stage = 'lost' THEN 1 ELSE 0 END) AS lost_count, " +
      "COALESCE(SUM(CASE WHEN stage = 'lost' THEN amount END),0) AS lost_sum, " +
      "SUM(CASE WHEN stage NOT IN ('won','lost') THEN 1 ELSE 0 END) AS open_count, " +
      "COALESCE(SUM(CASE WHEN stage NOT IN ('won','lost') THEN amount END),0) AS open_sum, " +
      "COUNT(DISTINCT contact_id) AS customers FROM deals WHERE " + IN_RANGE
    ),
    q(
      "SELECT substr(created_at,1,10) AS day, COUNT(*) AS orders, " +
      "COALESCE(SUM(CASE WHEN stage <> 'lost' THEN amount END),0) AS sales " +
      "FROM deals WHERE " + IN_RANGE + " GROUP BY day ORDER BY day"
    ),
    q(
      "SELECT COALESCE(di.slug, di.name, '—') AS k, MAX(di.name) AS name, SUM(di.quantity) AS qty, " +
      "SUM(di.quantity * di.unit_price_minor) AS sum_minor FROM deal_items di JOIN deals d ON d.id = di.deal_id " +
      "WHERE d.created_at >= ?1 AND d.created_at < date(?2, '+1 day') AND d.stage <> 'lost' " +
      "GROUP BY k ORDER BY sum_minor DESC LIMIT 10"
    ),
    q(
      "SELECT COALESCE(NULLIF(payment_method,''),'—') AS method, COUNT(*) AS orders, " +
      "COALESCE(SUM(CASE WHEN stage <> 'lost' THEN amount END),0) AS sales FROM deals WHERE " + IN_RANGE +
      " GROUP BY method ORDER BY orders DESC"
    ),
    q("SELECT stage, COUNT(*) AS orders, COALESCE(SUM(amount),0) AS sum FROM deals WHERE " + IN_RANGE + " GROUP BY stage"),
    q(
      "SELECT COUNT(DISTINCT d.contact_id) AS repeat_customers FROM deals d WHERE d.created_at >= ?1 AND d.created_at < date(?2, '+1 day') " +
      "AND d.contact_id IS NOT NULL AND EXISTS (SELECT 1 FROM deals p WHERE p.contact_id = d.contact_id AND p.id < d.id)"
    ),
    env.DB.prepare("SELECT slug, name, stock, min_stock FROM products WHERE track = 1 AND stock <= min_stock ORDER BY stock ASC LIMIT 20"),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(cod_amount),0) AS sum FROM shipments " +
      "WHERE cod_amount > 0 AND COALESCE(status_code,'') NOT IN ('11','102','103','2')"
    ),
  ]);

  const t = totals.results[0] || {};
  const salesCount = Number(t.sales_count) || 0;
  return {
    from, to,
    totals: {
      ...t,
      avg_check: salesCount ? Math.round(((Number(t.sales) || 0) / salesCount) * 100) / 100 : 0,
      repeat_customers: (repeat.results[0] || {}).repeat_customers || 0,
    },
    by_day: byDay.results,
    top_products: top.results,
    by_payment: byPay.results,
    by_stage: byStage.results,
    low_stock: low.results,
    cod_pending: cod.results[0] || { cnt: 0, sum: 0 },
  };
}

/* ---------- CSV ---------- */

const csvCell = (v) => {
  if (v == null) return "";
  let s;
  if (typeof v === "number") s = Number.isInteger(v) ? String(v) : String(v).replace(".", ",");
  else {
    s = String(v);
    // захист від виконання формул у Excel / Google Sheets
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  }
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export function toCsv(headers, keys, rows) {
  const lines = [headers.map(csvCell).join(";")];
  for (const r of rows) lines.push(keys.map((k) => csvCell(r[k])).join(";"));
  return "﻿" + lines.join("\r\n") + "\r\n"; // BOM — щоб Excel відкрив кирилицю
}

const LIMIT = 5000;

const EXPORTS = {
  deals: {
    file: "orders",
    cols: [
      ["id", "№"], ["created_at", "Дата"], ["client", "Клієнт"], ["phone", "Телефон"], ["email", "Email"],
      ["stage_label", "Статус"], ["amount", "Сума"], ["currency", "Валюта"], ["payment_method", "Оплата"],
      ["items", "Позиції"], ["ttn", "ТТН"], ["ttn_status", "Статус ТТН"], ["cod", "Накладений платіж"],
      ["city", "Місто"], ["warehouse", "Відділення / адреса"], ["notes", "Нотатки"],
    ],
    sql: () =>
      "SELECT d.id, d.created_at, TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')) AS client, c.phone, c.email, " +
      "d.stage, d.amount, d.currency, d.payment_method, " +
      "(SELECT group_concat(COALESCE(name, slug, '—') || ' ×' || quantity, '; ') FROM deal_items WHERE deal_id = d.id) AS items, " +
      "(SELECT number FROM shipments WHERE deal_id = d.id ORDER BY id DESC LIMIT 1) AS ttn, " +
      "(SELECT status FROM shipments WHERE deal_id = d.id ORDER BY id DESC LIMIT 1) AS ttn_status, " +
      "(SELECT cod_amount FROM shipments WHERE deal_id = d.id ORDER BY id DESC LIMIT 1) AS cod, " +
      "(SELECT city FROM shipments WHERE deal_id = d.id ORDER BY id DESC LIMIT 1) AS city, " +
      "(SELECT warehouse FROM shipments WHERE deal_id = d.id ORDER BY id DESC LIMIT 1) AS warehouse, d.notes " +
      "FROM deals d LEFT JOIN contacts c ON c.id = d.contact_id " +
      "WHERE d.created_at >= ?1 AND d.created_at < date(?2, '+1 day') ORDER BY d.id DESC LIMIT " + LIMIT,
    ranged: true,
  },
  contacts: {
    file: "contacts",
    cols: [
      ["id", "№"], ["first_name", "Імʼя"], ["last_name", "Прізвище"], ["phone", "Телефон"], ["email", "Email"],
      ["status", "Статус"], ["delivery_city", "Місто"], ["delivery_warehouse", "Відділення"],
      ["orders", "Замовлень"], ["won", "Виконано"], ["lost", "Відмов"], ["created_at", "Створено"],
    ],
    sql: () =>
      "SELECT c.id, c.first_name, c.last_name, c.phone, c.email, c.status, c.delivery_city, c.delivery_warehouse, " +
      "(SELECT COUNT(*) FROM deals WHERE contact_id = c.id) AS orders, " +
      "(SELECT COUNT(*) FROM deals WHERE contact_id = c.id AND stage = 'won') AS won, " +
      "(SELECT COUNT(*) FROM deals WHERE contact_id = c.id AND stage = 'lost') AS lost, c.created_at " +
      "FROM contacts c ORDER BY c.id DESC LIMIT " + LIMIT,
  },
  shipments: {
    file: "shipments",
    cols: [
      ["id", "№"], ["number", "ТТН"], ["deal_id", "Замовлення"], ["recipient", "Отримувач"], ["phone", "Телефон"],
      ["city", "Місто"], ["warehouse", "Відділення / адреса"], ["status", "Статус"], ["cod_amount", "Накладений платіж"],
      ["created_at", "Створено"], ["updated_at", "Оновлено"],
    ],
    sql: () =>
      "SELECT id, number, deal_id, recipient, phone, city, warehouse, status, cod_amount, created_at, updated_at " +
      "FROM shipments ORDER BY id DESC LIMIT " + LIMIT,
  },
  products: {
    file: "products",
    cols: [
      ["slug", "SKU / slug"], ["name", "Назва"], ["price", "Ціна"], ["stock", "Залишок"], ["min_stock", "Мінімум"], ["track", "Облік (1/0)"],
    ],
    sql: () => "SELECT slug, name, price_minor / 100.0 AS price, stock, min_stock, track FROM products ORDER BY name LIMIT " + LIMIT,
  },
  deal_items: {
    file: "order-items",
    cols: [
      ["deal_id", "Замовлення"], ["created_at", "Дата"], ["name", "Товар"], ["slug", "SKU / slug"],
      ["quantity", "К-ть"], ["price", "Ціна"], ["total", "Сума"],
    ],
    sql: () =>
      "SELECT di.deal_id, d.created_at, di.name, di.slug, di.quantity, di.unit_price_minor / 100.0 AS price, " +
      "di.quantity * di.unit_price_minor / 100.0 AS total FROM deal_items di JOIN deals d ON d.id = di.deal_id " +
      "WHERE d.created_at >= ?1 AND d.created_at < date(?2, '+1 day') ORDER BY di.id DESC LIMIT " + LIMIT,
    ranged: true,
  },
};

function stageLabels(settings) {
  const map = { new: "Новий", contacted: "Обговорення", qualified: "Пакування", proposal: "Відправленні", won: "Виконані", lost: "Відмовлено" };
  try {
    for (const s of JSON.parse(settings.stages || "[]")) if (s && s.key) map[s.key] = s.label || s.key;
  } catch (e) { /* стандартні назви */ }
  return map;
}

export async function exportCsv(env, url) {
  const resource = url.searchParams.get("resource") || "";
  const cfg = EXPORTS[resource];
  if (!cfg) return bad("Unknown export", 404);

  let stmt = env.DB.prepare(cfg.sql());
  if (cfg.ranged) {
    const all = url.searchParams.get("all") === "1";
    const { from, to } = all ? { from: "2000-01-01", to: isoDay(new Date()) } : periodFrom(url);
    stmt = stmt.bind(from, to);
  }
  const { results } = await stmt.all();
  if (resource === "deals") {
    const labels = stageLabels(await getSettings(env));
    for (const r of results) r.stage_label = labels[r.stage] || r.stage;
  }
  const csv = toCsv(cfg.cols.map((c) => c[1]), cfg.cols.map((c) => c[0]), results);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="' + cfg.file + "-" + isoDay(new Date()) + '.csv"',
      "cache-control": "no-store",
    },
  });
}

export const handleReports = async (env, url) => json(await report(env, url));
