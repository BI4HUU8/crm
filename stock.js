/* Склад і зміна статусу замовлення.
   products.slug ↔ deal_items.slug. Нове замовлення (статус «new») склад не чіпає: залишки списуються,
   коли його переводять у будь-який інший статус, крім «lost» (deals.stock_applied = 1). Повертаються при
   поверненні в «new», статусі «lost», видаленні невиконаного замовлення і зменшенні кількості.
   Товари з track = 0 не обліковуються. Залишок не може піти в мінус: перед кожним списанням
   check*() перевіряють наявність (відповідь 409 з переліком), а тригер trg_products_no_negative
   у базі відхиляє будь-яке списання нижче нуля (страховка від одночасних замовлень). */
import { tgNotify, tgEsc } from "./telegram.js";
import { getSettings, doneStages } from "./shared.js";

/* У цих статусах товар замовлення списано зі складу */
export const holdsStock = (stage) => stage !== "new" && stage !== "lost";

/* Скільки штук позиції списано. NULL — рядок старіший за цю колонку: списано все */
const TAKEN = "COALESCE(di.taken, di.quantity)";
const TRACKED = "slug IN (SELECT slug FROM products WHERE track = 1)";

/* Запити «списати залишки за позиціями замовлення, запамʼятати списане в deal_items.taken, stock_applied = 1» для одного env.DB.batch
   зі зміною статусу: або все, або нічого. Умова на stock_applied не дає списати двічі. when — ще одна умова на замовлення */
const applySql = (id, when = "") => [
  "UPDATE products SET stock = stock - (SELECT COALESCE(SUM(di.quantity),0) FROM deal_items di WHERE di.deal_id = " + id + " AND di.slug = products.slug) " +
    "WHERE track = 1 AND slug IN (SELECT slug FROM deal_items WHERE deal_id = " + id + " AND slug IS NOT NULL) " +
    "AND EXISTS (SELECT 1 FROM deals WHERE id = " + id + " AND stock_applied = 0" + when + ")",
  "UPDATE deal_items SET taken = CASE WHEN " + TRACKED + " THEN quantity ELSE 0 END WHERE deal_id = " + id +
    " AND EXISTS (SELECT 1 FROM deals WHERE id = " + id + " AND stock_applied = 0" + when + ")",
  "UPDATE deals SET stock_applied = 1 WHERE id = " + id + when,
];
export const applyStockStatements = (env, dealId) => applySql("?1").map((sql) => env.DB.prepare(sql).bind(dealId));

/* Повернути залишки за всіма позиціями замовлення — рівно стільки, скільки списали: «Облік» могли ввімкнути пізніше */
function restoreStockStatements(env, dealId) {
  return [
    env.DB.prepare(
      "UPDATE products SET stock = stock + (SELECT COALESCE(SUM(" + TAKEN + "),0) FROM deal_items di WHERE di.deal_id = ?1 AND di.slug = products.slug) " +
      "WHERE track = 1 AND slug IN (SELECT slug FROM deal_items WHERE deal_id = ?1 AND slug IS NOT NULL) " +
      "AND EXISTS (SELECT 1 FROM deals WHERE id = ?1 AND stock_applied = 1)"
    ).bind(dealId),
    env.DB.prepare("UPDATE deal_items SET taken = 0 WHERE deal_id = ?").bind(dealId),
    env.DB.prepare("UPDATE deals SET stock_applied = 0 WHERE id = ?").bind(dealId),
  ];
}

export async function restoreDealStock(env, dealId) {
  await env.DB.batch(restoreStockStatements(env, dealId));
}

/* Що зробити зі складом, коли замовлення pre переходить у статус stage ([] — нічого) */
export function stageStockStatements(env, pre, stage) {
  if (!stage || stage === pre.stage) return [];
  if (holdsStock(stage)) return pre.stock_applied ? [] : applyStockStatements(env, pre.id);
  return pre.stock_applied ? restoreStockStatements(env, pre.id) : [];
}

/* Усі замовлення статусу from — у статус to (from видаляють у Налаштуваннях). У «Новий» чи «Відмовлено» — товари повертаються на склад;
   між іншими статусами склад не змінюється */
export function moveStageStatements(env, from, to) {
  if (holdsStock(to)) return [env.DB.prepare("UPDATE deals SET stage = ?2 WHERE stage = ?1").bind(from, to)];
  return [
    env.DB.prepare(
      "UPDATE products SET stock = stock + j.qty FROM (SELECT di.slug AS slug, SUM(" + TAKEN + ") AS qty FROM deals d JOIN deal_items di ON di.deal_id = d.id " +
      "WHERE d.stage = ? AND d.stock_applied = 1 AND di.slug IS NOT NULL GROUP BY di.slug) AS j WHERE products.slug = j.slug AND products.track = 1"
    ).bind(from),
    env.DB.prepare("UPDATE deal_items SET taken = 0 WHERE deal_id IN (SELECT id FROM deals WHERE stage = ?)").bind(from),
    env.DB.prepare("UPDATE deals SET stage = ?2, stock_applied = 0 WHERE stage = ?1").bind(from, to),
  ];
}

/* ---------- Заборона мінусових залишків ---------- */

export const STOCK_ERROR = "Недостатньо товару на складі";
export const isStockError = (e) => String((e && e.message) || e).includes(STOCK_ERROR);

/* need: Map slug → кількість, яку треба списати. Повертає товари, яких не вистачає. */
export async function shortages(env, need) {
  const slugs = [...need.keys()].filter((k) => k && need.get(k) > 0);
  if (!slugs.length) return [];
  const { results } = await env.DB.prepare(
    "SELECT slug, name, stock FROM products WHERE track = 1 AND slug IN (SELECT value FROM json_each(?))" // D1 бере до 100 параметрів, а товарів буває більше
  ).bind(JSON.stringify(slugs)).all();
  return results
    .filter((p) => p.stock < need.get(p.slug))
    .map((p) => ({ slug: p.slug, name: p.name, stock: p.stock, need: need.get(p.slug) }));
}

export function shortageText(list) {
  return STOCK_ERROR + ": " +
    list.map((p) => (p.name || p.slug) + " — є " + Math.max(0, p.stock) + ", потрібно " + p.need).join("; ");
}

const addNeed = (need, slug, qty) => {
  if (slug && qty > 0) need.set(String(slug), (need.get(String(slug)) || 0) + qty);
  return need;
};

export function needFromItems(items) {
  const need = new Map();
  for (const i of items || []) addNeed(need, i.slug, Number(i.quantity) || 0);
  return need;
}

async function dealNeed(env, dealId) {
  const { results } = await env.DB.prepare("SELECT slug, quantity FROM deal_items WHERE deal_id = ?").bind(dealId).all();
  return needFromItems(results);
}

const verdict = async (env, need) => {
  const list = await shortages(env, need);
  return list.length ? shortageText(list) : null;
};

/* Перед POST /api/deal_items. Повертає текст помилки або null. */
export async function checkItemCreate(env, data) {
  if (!data.deal_id || !data.slug) return null;
  const deal = await env.DB.prepare("SELECT id, stage, stock_applied FROM deals WHERE id = ?").bind(data.deal_id).first();
  if (!deal) return null;
  const qty = Number(data.quantity) || 1;
  if (deal.stock_applied) return verdict(env, addNeed(new Map(), data.slug, qty));
  if (deal.stage !== "lost") return verdict(env, addNeed(await dealNeed(env, deal.id), data.slug, qty));
  return null;
}

/* Перед PUT /api/deal_items/:id (pre — рядок до зміни, data — нові поля). Зменшити кількість можна завжди.
   У списаному замовленні чи вистачить товару, вирішує база (updateItem): pre міг уже застаріти. refused — вона відмовила, треба сказати чому */
export async function checkItemUpdate(env, pre, data, refused) {
  const deal = await env.DB.prepare("SELECT stage, stock_applied FROM deals WHERE id = ?").bind(pre.deal_id).first();
  if (!deal || (deal.stock_applied ? !refused : deal.stage === "lost")) return null;
  const row = { ...pre, ...data };
  const more = (Number(row.quantity) || 0) - ((row.slug || null) === (pre.slug || null) ? Number(pre.quantity) || 0 : 0);
  if (!row.slug || more <= 0) return null;
  // Нове замовлення ще нічого не списало: рахуємо весь цей товар у ньому, а не лише додане
  const had = deal.stock_applied ? 0 : (await dealNeed(env, pre.deal_id)).get(String(row.slug)) || 0;
  return verdict(env, addNeed(new Map(), row.slug, had + more));
}

/* Перед PUT /api/deals/:id: вихід із «Новий» або «Відмовлено» списує все замовлення */
export async function checkDealUpdate(env, pre, data) {
  if (!data.stage || data.stage === pre.stage || !holdsStock(data.stage) || pre.stock_applied) return null;
  return verdict(env, await dealNeed(env, pre.id));
}

/* Товари із залишком нижче мінімуму (для сповіщення) */
export async function lowStockFor(env, slugs) {
  const list = [...new Set((slugs || []).filter(Boolean))];
  if (!list.length) return [];
  const { results } = await env.DB.prepare(
    "SELECT slug, name, stock, min_stock FROM products WHERE track = 1 AND stock <= min_stock AND slug IN (SELECT value FROM json_each(?))"
  ).bind(JSON.stringify(list)).all();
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

/* Змінити позицію (PUT /api/deal_items/:id): change — сам запит, data — нові поля. Склад — тим самим пакетом, і різницю рахує база
   від нинішнього рядка: кілька змін водночас (швидкі ▲) від прочитаного раніше рахували б ту саму різницю двічі.
   Списано могло бути менше за кількість («Облік» увімкнули пізніше): тоді списується чи повертається лише додане й лише списане */
const NEW_SLUG = "(CASE WHEN ?2 THEN ?3 ELSE di.slug END)", NEW_QTY = "COALESCE(?4, di.quantity)";
const NEW_TAKEN = "CASE WHEN " + NEW_SLUG + " IS di.slug THEN MAX(" + TAKEN + " + " + NEW_QTY + " - di.quantity, 0) ELSE " + NEW_QTY + " END";
const APPLIED_ITEM = " FROM deal_items di JOIN deals d ON d.id = di.deal_id WHERE di.id = ?1 AND d.stock_applied = 1";
export const updateItem = (env, { id, deal_id }, data, change) => changeItem(env, deal_id, change, [
  "UPDATE products SET stock = stock - j.n FROM (SELECT slug, SUM(n) AS n FROM (SELECT di.slug AS slug, -" + TAKEN + " AS n" + APPLIED_ITEM +
    " UNION ALL SELECT " + NEW_SLUG + ", " + NEW_TAKEN + APPLIED_ITEM + ") GROUP BY slug) AS j WHERE products.slug = j.slug AND products.track = 1 AND j.n <> 0",
  "UPDATE deal_items AS di SET taken = CASE WHEN " + NEW_SLUG + " IN (SELECT slug FROM products WHERE track = 1) THEN " + NEW_TAKEN +
    " WHEN " + NEW_SLUG + " IS di.slug THEN MIN(" + TAKEN + ", " + NEW_QTY + ") ELSE 0 END WHERE di.id = ?1 AND EXISTS (SELECT 1 FROM deals WHERE id = di.deal_id AND stock_applied = 1)",
].map((sql) => env.DB.prepare(sql).bind(id, "slug" in data ? 1 : 0, data.slug ?? null, data.quantity ?? null)));

/* Нова позиція (POST /api/deal_items): вставка й склад — одним пакетом. Забракло товару, бо його щойно забрав інший запит, — база
   відхиляє все (isStockError), і позиції, якої немає на складі, у замовленні не буде.
   Списане замовлення бере лише цю позицію; ще не списане, але вже не «Новий», — усі разом; нове склад не чіпає */
export function createItem(env, data) {
  const keys = Object.keys(data), qty = data.quantity, slug = data.slug ?? null, id = data.deal_id;
  const insert = env.DB.prepare("INSERT INTO deal_items (" + keys.join(",") + ", taken) VALUES (" + keys.map(() => "?").join(",") +
    ", COALESCE((SELECT ? FROM deals d JOIN products p ON p.slug = ? AND p.track = 1 WHERE d.id = ? AND d.stock_applied = 1), 0)) RETURNING *").bind(...keys.map((k) => data[k]), qty, slug, id);
  return changeItem(env, id, insert,
    [env.DB.prepare("UPDATE products SET stock = stock - ? WHERE slug = ? AND track = 1 AND EXISTS (SELECT 1 FROM deals WHERE id = ? AND stock_applied = 1)").bind(qty, slug, id)],
    applySql("?1", " AND stage NOT IN ('new', 'lost')").map((sql) => env.DB.prepare(sql).bind(id)));
}

/* Нову позицію щойно списано — сповістити, якщо товар закінчується */
export async function onItemCreated(env, ctx, row) {
  const deal = await env.DB.prepare("SELECT stock_applied FROM deals WHERE id = ?").bind(row.deal_id).first();
  if (deal && deal.stock_applied) await notifyLowStock(env, ctx, [row.slug]);
}

/* Видалити позицію (DELETE /api/deal_items/:id). Товар повертається тим самим пакетом і лише за рядком, який ще є в базі:
   видалили двоє водночас — повернеться один раз. undefined — рядка вже не було */
export const deleteItem = (env, { id, deal_id }) => changeItem(env, deal_id,
  env.DB.prepare("DELETE FROM deal_items WHERE id = ? RETURNING id").bind(id),
  [env.DB.prepare(
    "UPDATE products SET stock = stock + j.qty FROM (SELECT di.slug AS slug, " + TAKEN + " AS qty FROM deal_items di JOIN deals d ON d.id = di.deal_id " +
    "WHERE di.id = ? AND d.stock_applied = 1) AS j WHERE products.slug = j.slug AND products.track = 1"
  ).bind(id)]);

/* Товари замовлення щойно списано — сповістити, якщо якийсь закінчується */
export async function notifyDealLowStock(env, ctx, deal) {
  if (!deal || !deal.stock_applied) return;
  const { results } = await env.DB.prepare("SELECT slug FROM deal_items WHERE deal_id = ?").bind(deal.id).all();
  await notifyLowStock(env, ctx, results.map((r) => r.slug));
}

/* Виконане замовлення («won» або власний завершальний статус, крім «lost»): товар уже в клієнта */
async function isSold(env, stage) {
  return stage === "won" || doneStages(await getSettings(env)).includes(stage);
}

/* Видалення замовлення: залишки повертаємо до того, як каскад прибере позиції.
   Проданий товар (виконане замовлення) на склад не повертається. */
export async function beforeDealDelete(env, dealId) {
  const deal = await env.DB.prepare("SELECT stage, stock_applied FROM deals WHERE id = ?").bind(dealId).first();
  if (deal && deal.stock_applied && !(await isSold(env, deal.stage))) await restoreDealStock(env, dealId);
}

/* Зміна позиції change (запит до бази) разом із сумою замовлення, одним пакетом; повертає змінений рядок. before і after — що зробити в тому ж пакеті до неї й після.
   Сума = сума позицій. Вписана руками відрізняється від неї на знижку чи доплату: ця різниця лишається й після зміни позицій.
   Доки позицій не було, сума — лише попередня, тож перший товар її замінює */
export async function changeItem(env, dealId, change, before = [], after = []) {
  const items = "(SELECT SUM(quantity * unit_price_minor) / 100.0 FROM deal_items WHERE deal_id = ?1)"; // NULL — позицій немає
  const out = await env.DB.batch([
    env.DB.prepare("UPDATE deals SET amount = COALESCE(amount - " + items + ", 0) WHERE id = ?1").bind(dealId),
    ...before,
    change,
    ...after,
    env.DB.prepare("UPDATE deals SET amount = MAX(0, ROUND(COALESCE(amount + " + items + ", 0), 2)) WHERE id = ?1").bind(dealId),
  ]);
  return out[1 + before.length].results[0];
}

/* Новий ID товару — і в позиціях замовлень: за ним товар списується й повертається. Лише якщо товар id його справді отримав */
const HAS_SLUG = "EXISTS (SELECT 1 FROM products WHERE id = ?1 AND slug = ?3)";
export const renameStatements = (env, id, from, to) => [
  env.DB.prepare("UPDATE deal_items SET slug = ?3 WHERE slug = ?2 AND " + HAS_SLUG).bind(id, from, to),
  // Старий ID памʼятаємо: сайт і адмінка ще якийсь час знають товар за ним
  env.DB.prepare("INSERT INTO product_aliases (slug, product_id) SELECT ?2, ?1 WHERE " + HAS_SLUG + " ON CONFLICT(slug) DO UPDATE SET product_id = excluded.product_id").bind(id, from, to),
  env.DB.prepare("DELETE FROM product_aliases WHERE slug = ?1").bind(to),
];

/* Товари за ID, серед яких можуть бути й колишні: рядок має asked — ID, за яким питали. Нинішній ID товару важливіший за чужий колишній */
export async function findProducts(env, slugs, cols) {
  const { results } = await env.DB.prepare(
    "SELECT " + cols + ", slug AS asked FROM products WHERE slug IN (SELECT value FROM json_each(?1)) " +
    "UNION ALL SELECT " + cols.split(", ").map((c) => "p." + c).join(", ") + ", a.slug AS asked FROM product_aliases a JOIN products p ON p.id = a.product_id " +
    "WHERE a.slug IN (SELECT value FROM json_each(?1)) AND a.slug NOT IN (SELECT slug FROM products)"
  ).bind(JSON.stringify(slugs)).all();
  return results;
}

/* Позиції з CRM: назву й ціну, яких бракує, беремо зі «Складу» — одним запитом на всі */
export async function fillItems(env, items) {
  const bare = items.filter((i) => i.slug && !(i.name && i.unit_price_minor != null));
  if (!bare.length) return;
  const { results } = await env.DB.prepare("SELECT slug, name, price_minor FROM products WHERE slug IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(bare.map((i) => String(i.slug)))).all();
  const bySlug = new Map(results.map((p) => [p.slug, p]));
  for (const i of bare) {
    const p = bySlug.get(String(i.slug));
    if (!p) continue;
    if (!i.name) i.name = p.name;
    if (i.unit_price_minor == null) i.unit_price_minor = p.price_minor;
  }
}

/* Нове замовлення разом із товарами — одним пакетом: або все, або нічого. Статус не «Новий» — товар одразу списується.
   Щойно створене замовлення в пакеті — те, що має найбільший id: номери лише зростають (AUTOINCREMENT) */
const CREATED = "(SELECT MAX(id) FROM deals)";
export async function createDealWithItems(env, insertDeal, items, stage) {
  const steps = [
    insertDeal,
    env.DB.prepare("INSERT INTO deal_items (deal_id, slug, name, quantity, unit_price_minor, taken) SELECT " + CREATED +
      ", value ->> 'slug', value ->> 'name', value ->> 'quantity', value ->> 'unit_price_minor', 0 FROM json_each(?) RETURNING *").bind(JSON.stringify(items)),
    ...(holdsStock(stage) ? applySql(CREATED).map((sql) => env.DB.prepare(sql)) : []),
    env.DB.prepare("SELECT * FROM deals WHERE id = " + CREATED),
  ];
  const out = await env.DB.batch(steps);
  return { row: out[steps.length - 1].results[0], items: out[1].results };
}

/* Зміна статусу з коду (автоматично за статусом ТТН) */
export async function setDealStage(env, ctx, dealId, stage) {
  const pre = await env.DB.prepare("SELECT * FROM deals WHERE id = ?").bind(dealId).first();
  if (!pre || pre.stage === stage) return pre;
  const move = env.DB.prepare("UPDATE deals SET stage = ? WHERE id = ? RETURNING *").bind(stage, dealId);
  const moves = stageStockStatements(env, pre, stage);
  try {
    const row = (await env.DB.batch([...moves, move]))[moves.length].results[0];
    if (moves.length) await notifyDealLowStock(env, ctx, row);
    return row;
  } catch (e) {
    if (!isStockError(e)) throw e;
    // Посилка вже поїхала, тож статус міняємо, хоча за обліком товару не вистачає
    tgNotify(env, ctx, "⚠️ <b>Замовлення #" + dealId + "</b>: за обліком товару не вистачає, залишок не списано. Перевірте «Склад».", "stock");
    return await move.first();
  }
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
