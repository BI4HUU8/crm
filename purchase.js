/* Список закупівлі: що закінчується й скільки докупити. Рахує база: у браузері завантажено не всі товари й замовлення.
   Нове замовлення складу ще не чіпає, але товар уже обіцяно, тож його віднімаємо (reserved). «Докупити» (need) — мінімум і стільки,
   скільки замовили за SOLD_DAYS днів (sold, без відмов), мінус те, що лишається. Товар без обліку сюди не йде: скільки його є, невідомо */
import { json } from "./shared.js";

export const SOLD_DAYS = 30;
const MAX = 1000; // стільки товарів показує вікно
const LEFT = "p.stock - COALESCE(r.qty, 0)";
const ITEMS = "FROM deals d JOIN deal_items di ON di.deal_id = d.id WHERE di.slug IS NOT NULL AND ";

/* Один запит і для вікна, і для CSV. where — які товари; типово ті, яких лишається не більше за мінімум */
export const purchaseSql = (where = "p.track = 1 AND " + LEFT + " <= p.min_stock") =>
  "SELECT p.id, p.slug, p.name, p.stock, p.min_stock, p.cost_minor, COALESCE(r.qty, 0) AS reserved, COALESCE(s.qty, 0) AS sold, " +
  "MAX(0, p.min_stock + COALESCE(s.qty, 0) - (" + LEFT + ")) AS need FROM products p " +
  "LEFT JOIN (SELECT di.slug, SUM(di.quantity) AS qty " + ITEMS + "d.stage = 'new' AND d.stock_applied = 0 GROUP BY di.slug) r ON r.slug = p.slug " +
  "LEFT JOIN (SELECT di.slug, SUM(di.quantity) AS qty " + ITEMS + "d.stage <> 'lost' AND d.created_at >= datetime('now', '-" + SOLD_DAYS + " days') GROUP BY di.slug) s ON s.slug = p.slug " +
  "WHERE " + where + " ORDER BY need = 0, p.name COLLATE NOCASE, p.id";

/* GET /api/products/purchase */
export async function listPurchase(env) {
  const { results } = await env.DB.prepare(purchaseSql() + " LIMIT " + (MAX + 1)).all();
  return json({ days: SOLD_DAYS, rows: results.slice(0, MAX), more: results.length > MAX });
}
