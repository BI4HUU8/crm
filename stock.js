/* Склад і зміна статусу замовлення.
   products.slug ↔ deal_items.slug. Залишки списуються при створенні веб-замовлення
   (deals.stock_applied = 1), повертаються при статусі «lost» / видаленні замовлення /
   зменшенні кількості, і списуються знову, якщо замовлення виводять зі статусу «lost».
   Товари з track = 0 не обліковуються. Залишок може піти в мінус — це видно в інтерфейсі. */
import { tgNotify, tgEsc } from "./telegram.js";

/* Списати залишки за всіма позиціями замовлення і позначити замовлення як «списано» */
export async function applyDealStock(env, dealId) {
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE products SET stock = stock - (SELECT COALESCE(SUM(di.quantity),0) FROM deal_items di WHERE di.deal_id = ?1 AND di.slug = products.slug) " +
      "WHERE track = 1 AND slug IN (SELECT slug FROM deal_items WHERE deal_id = ?1 AND slug IS NOT NULL)"
    ).bind(dealId),
    env.DB.prepare("UPDATE deals SET stock_applied = 1 WHERE id = ?").bind(dealId),
  ]);
}

/* Повернути залишки за всіма позиціями замовлення */
export async function restoreDealStock(env, dealId) {
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE products SET stock = stock + (SELECT COALESCE(SUM(di.quantity),0) FROM deal_items di WHERE di.deal_id = ?1 AND di.slug = products.slug) " +
      "WHERE track = 1 AND slug IN (SELECT slug FROM deal_items WHERE deal_id = ?1 AND slug IS NOT NULL)"
    ).bind(dealId),
    env.DB.prepare("UPDATE deals SET stock_applied = 0 WHERE id = ?").bind(dealId),
  ]);
}

const adjust = (env, slug, delta) =>
  slug && delta
    ? env.DB.prepare("UPDATE products SET stock = stock - ? WHERE slug = ? AND track = 1").bind(delta, slug).run()
    : null;

/* Товари із залишком нижче мінімуму (для сповіщення) */
export async function lowStockFor(env, slugs) {
  const list = [...new Set((slugs || []).filter(Boolean))];
  if (!list.length) return [];
  const { results } = await env.DB.prepare(
    "SELECT slug, name, stock, min_stock FROM products WHERE track = 1 AND stock <= min_stock AND slug IN (" +
    list.map(() => "?").join(",") + ")"
  ).bind(...list).all();
  return results;
}

export function lowStockMessage(rows) {
  if (!rows.length) return "";
  return "⚠️ <b>Закінчується товар</b>\n" +
    rows.map((p) => "• " + tgEsc(p.name || p.slug) + " — залишок <b>" + p.stock + "</b> (мін. " + p.min_stock + ")").join("\n");
}

export async function notifyLowStock(env, ctx, slugs) {
  const msg = lowStockMessage(await lowStockFor(env, slugs));
  if (msg) tgNotify(env, ctx, msg, "stock");
}

/* ---------- Хуки для універсального CRUD ---------- */

/* Позиція змінена (PUT /api/deal_items/:id): pre — рядок до зміни, row — після */
export async function onItemUpdated(env, ctx, pre, row) {
  const deal = await env.DB.prepare("SELECT stock_applied FROM deals WHERE id = ?").bind(row.deal_id).first();
  if (!deal || !deal.stock_applied) return;
  const sameSlug = (pre.slug || null) === (row.slug || null);
  if (sameSlug) await adjust(env, row.slug, (Number(row.quantity) || 0) - (Number(pre.quantity) || 0));
  else {
    await adjust(env, pre.slug, -(Number(pre.quantity) || 0));
    await adjust(env, row.slug, Number(row.quantity) || 0);
  }
  await notifyLowStock(env, ctx, [row.slug]);
}

/* Нова позиція (POST /api/deal_items) */
export async function onItemCreated(env, ctx, row) {
  const deal = await env.DB.prepare("SELECT id, stage, stock_applied FROM deals WHERE id = ?").bind(row.deal_id).first();
  if (!deal) return;
  if (deal.stock_applied) await adjust(env, row.slug, Number(row.quantity) || 0);
  else if (deal.stage !== "lost") await applyDealStock(env, deal.id);
  await notifyLowStock(env, ctx, [row.slug]);
}

/* Позиція видалена — викликати ПІСЛЯ видалення з даними видаленого рядка */
export async function onItemDeleted(env, pre) {
  const deal = await env.DB.prepare("SELECT stock_applied FROM deals WHERE id = ?").bind(pre.deal_id).first();
  if (deal && deal.stock_applied) await adjust(env, pre.slug, -(Number(pre.quantity) || 0));
}

/* Статус замовлення змінився: «lost» повертає залишки, вихід із «lost» списує знову */
export async function onDealUpdated(env, ctx, pre, row) {
  if (pre.stage === row.stage) return;
  if (row.stage === "lost" && row.stock_applied) await restoreDealStock(env, row.id);
  else if (pre.stage === "lost" && row.stage !== "lost" && !row.stock_applied) {
    await applyDealStock(env, row.id);
    const { results } = await env.DB.prepare("SELECT slug FROM deal_items WHERE deal_id = ?").bind(row.id).all();
    await notifyLowStock(env, ctx, results.map((r) => r.slug));
  }
}

/* Видалення замовлення: залишки повертаємо до того, як каскад прибере позиції */
export async function beforeDealDelete(env, dealId) {
  const deal = await env.DB.prepare("SELECT stock_applied FROM deals WHERE id = ?").bind(dealId).first();
  if (deal && deal.stock_applied) await restoreDealStock(env, dealId);
}

/* Зміна статусу з коду (автоматично за статусом ТТН) */
export async function setDealStage(env, ctx, dealId, stage) {
  const pre = await env.DB.prepare("SELECT * FROM deals WHERE id = ?").bind(dealId).first();
  if (!pre || pre.stage === stage) return pre;
  const row = await env.DB.prepare("UPDATE deals SET stage = ? WHERE id = ? RETURNING *").bind(stage, dealId).first();
  await onDealUpdated(env, ctx, pre, row);
  return row;
}

/* Створити товари з тих slug, що вже є в замовленнях (без обліку: track = 0) */
export async function importProductsFromOrders(env) {
  const res = await env.DB.prepare(
    "INSERT OR IGNORE INTO products (slug, name, price_minor, stock, min_stock, track) " +
    "SELECT slug, MAX(name), MAX(unit_price_minor), 0, 0, 0 FROM deal_items " +
    "WHERE slug IS NOT NULL AND slug <> '' GROUP BY slug"
  ).run();
  return (res.meta && res.meta.changes) || 0;
}
