/* Склад і зміна статусу замовлення.
   products.slug ↔ deal_items.slug. Нове замовлення (статус «new») склад не чіпає: залишки списуються,
   коли його переводять у будь-який інший статус, крім «lost» (deals.stock_applied = 1). Повертаються при
   поверненні в «new», статусі «lost», видаленні невиконаного замовлення і зменшенні кількості.
   Товари з track = 0 не обліковуються. Залишок не може піти в мінус: перед кожним списанням
   check*() перевіряють наявність (відповідь 409 з переліком), а тригер trg_products_no_negative
   у базі відхиляє будь-яке списання нижче нуля (страховка від одночасних замовлень). */
import { tgNotify, tgEsc } from "./telegram.js";
import { json, bad, getSettings, doneStages, NOT_TAKEN } from "./shared.js";
import { note } from "./audit.js";

/* ---------- Журнал складу (stock_moves) ----------
   Рядок журналу пише база — тригер на products.stock, хоч би звідки прийшла зміна. Чому вона сталася (замовлення, прихід …), каже
   stock_context: його заповнюємо на початку пакета й прибираємо в кінці, тож інші запити чужої причини не бачать.
   Новий код, що міняє залишок, — через stockBatch або withWhy; без них у журналі буде «Змінено вручну» без імені */
export const MOVES = { order: "Замовлення", in: "Прихід", defect: "Брак", out: "Списання", count: "Інвентаризація", edit: "Змінено вручну", sync: "З адмінки сайту", start: "Початковий залишок" };
const NO_WHY = "DELETE FROM stock_context";
const whyStatement = (env, { reason, deal, cost, text }) => env.DB.prepare(
  "INSERT OR REPLACE INTO stock_context (id, reason, deal_id, cost_minor, note, actor) VALUES (1, ?, ?, ?, ?, ?)"
).bind(reason, deal ?? null, cost ?? null, text ?? null, env.audit ? env.audit.actor : null);
export const withWhy = (env, why, list) => [whyStatement(env, why), ...list, env.DB.prepare(NO_WHY)];
export const stockBatch = async (env, why, list) => (await env.DB.batch(withWhy(env, why, list))).slice(1, -1);

/* За що: «Замовлення №5», «Повернення із замовлення №5», «Прихід» */
export function moveText(m) {
  if (m.reason !== "order") return MOVES[m.reason] || m.reason;
  const no = m.deal_id ? " №" + m.deal_id : "";
  return m.qty < 0 ? "Замовлення" + no : m.deal_id ? "Повернення із замовлення" + no : "Повернення із замовлень";
}

/* GET /api/products/moves[?product=<id>][&before=<id>] — 50 записів, найновіші перші */
export async function listMoves(env, url) {
  const product = Math.floor(Number(url.searchParams.get("product"))) || 0;
  const before = Math.floor(Number(url.searchParams.get("before"))) || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare("SELECT * FROM stock_moves WHERE id < ?" + (product ? " AND product_id = ?" : "") + " ORDER BY id DESC LIMIT 50")
    .bind(before, ...(product ? [product] : [])).all();
  return json(results.map((m) => ({ ...m, what: moveText(m) })));
}

/* POST /api/products/<id>/move { kind, qty, cost_minor, note, stock_was } — прихід, брак, списання чи інвентаризація.
   qty — скільки штук, а в інвентаризації — скільки їх насправді (stock_was — скільки бачив менеджер).
   cost_minor — ціна закупівлі штуки: собівартість товару стає середньою між тим, що вже лежить, і новим */
const AVERAGE = "CASE WHEN ?3 IS NULL THEN cost_minor WHEN cost_minor IS NULL OR stock <= 0 OR track = 0 THEN ?3 ELSE CAST(ROUND((1.0 * stock * cost_minor + 1.0 * ?2 * ?3) / (stock + ?2)) AS INTEGER) END";
export async function moveStock(env, ctx, id, body) {
  const kind = body && body.kind, qty = Number(body && body.qty), cost = body && body.cost_minor;
  if (!["in", "defect", "out", "count"].includes(kind)) return bad("Некоректний запит");
  const blank = body.qty === undefined || body.qty === null || !String(body.qty).trim();
  if (blank || !Number.isSafeInteger(qty) || qty < (kind === "count" ? 0 : 1)) return bad(kind === "count" ? "Фактичний залишок — ціле число від 0" : "Кількість — ціле число від 1");
  if (qty > 1e6) return bad("Кількість — завелике число");
  const price = kind !== "in" || cost === undefined || cost === null || cost === "" ? null : Math.round(Number(cost));
  if (price !== null && !(price >= 0 && price <= 1e11)) return bad("Ціна закупівлі — число від 0");
  const pre = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(id).first();
  if (!pre) return bad("Товару не знайдено: його могли видалити", 404);

  const change = kind === "in"
    ? env.DB.prepare("UPDATE products SET cost_minor = " + AVERAGE + ", stock = stock + ?2 WHERE id = ?1 RETURNING *").bind(id, qty, price)
    : kind === "count"
      ? env.DB.prepare("UPDATE products SET stock = ?2 WHERE id = ?1 AND stock = ?3 RETURNING *").bind(id, qty, Number(body.stock_was ?? pre.stock))
      : env.DB.prepare("UPDATE products SET stock = stock - ?2 WHERE id = ?1 AND stock >= ?2 RETURNING *").bind(id, qty);
  const [{ results: [row] }] = await stockBatch(env, { reason: kind, cost: price, text: String(body.note ?? "").trim().slice(0, 200) || null }, [change]);
  if (!row) {
    const now = await env.DB.prepare("SELECT stock FROM products WHERE id = ?").bind(id).first();
    if (!now) return bad("Товару не знайдено: його могли видалити", 404);
    return json({ error: kind === "count" ? "Залишок тим часом змінився: зараз " + now.stock + ". Перевірте й збережіть ще раз" : "На складі лише " + now.stock + " шт.", stock: now.stock }, 409);
  }
  const changes = {};
  for (const k of ["stock", "cost_minor"]) if (row[k] !== pre[k]) changes[k] = [pre[k], row[k]];
  note(env, { action: "update", entity: "products", id, changes, skip: !Object.keys(changes).length });
  if (row.stock < pre.stock) await notifyLowStock(env, ctx, [row.slug]);
  return json(row);
}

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

/* Що зробити зі складом, коли замовлення pre переходить у статус stage ([] — нічого) */
export function stageStockStatements(env, pre, stage) {
  if (!stage || stage === pre.stage) return [];
  if (holdsStock(stage)) return pre.stock_applied ? [] : applyStockStatements(env, pre.id);
  return pre.stock_applied ? restoreStockStatements(env, pre.id) : [];
}

/* Замовлення досі таке, яким його прочитали: що робити зі складом, рахували від його статусу. Інший запит щойно змінив статус чи списання —
   reason стає NULL, і база відхиляє весь пакет (wasChanged) */
export const stillSame = (env, deal) => env.DB.prepare("INSERT INTO stock_context (id, reason) SELECT 1, NULL WHERE NOT EXISTS " +
  "(SELECT 1 FROM deals WHERE id = ? AND stage = ? AND stock_applied = ?)").bind(deal.id, deal.stage, deal.stock_applied);
export const wasChanged = (e) => /NOT NULL.*stock_context/i.test(String((e && e.message) || e));

/* Перевести замовлення pre у статус stage: change — сам UPDATE … RETURNING *. Склад і статус — одним пакетом, тож не вистачило товару — статус теж не міняється.
   → { row, moved } (moved — склад рухався; row немає — замовлення видалили) або { now } — статус тим часом змінили, нічого не записано */
export async function changeStage(env, pre, stage, change) {
  for (let deal = pre, attempt = 0; ; attempt++) {
    const moves = stageStockStatements(env, deal, stage), list = [stillSame(env, deal), ...moves, change];
    try {
      const out = moves.length ? await stockBatch(env, { reason: "order", deal: pre.id }, list) : await env.DB.batch(list);
      return { row: out[list.length - 1].results[0], moved: moves.length > 0 };
    } catch (e) {
      if (!wasChanged(e)) throw e;
      deal = await env.DB.prepare("SELECT * FROM deals WHERE id = ?").bind(pre.id).first();
      if (!deal) return { row: undefined, moved: false };
      if (deal.stage !== pre.stage || attempt > 2) return { now: deal };
    }
  }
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

/* Видалити замовлення: list — самі запити, їхні відповіді й повертає. Залишки йдуть на склад тим самим пакетом, до того, як каскад прибере позиції:
   збій не може видалити замовлення, а товару не повернути. Проданий товар (виконане замовлення) на склад не повертається */
export async function deleteDeal(env, deal, list) {
  const back = await isSold(env, deal.stage) ? [] : restoreStockStatements(env, deal.id).slice(0, 1); // решта — позначки в самому замовленні, а його вже не буде
  return (await stockBatch(env, { reason: "order", deal: deal.id, text: "Замовлення видалено" }, [...back, ...list])).slice(back.length);
}

/* Зміна позиції change (запит до бази) разом із сумою замовлення, одним пакетом; повертає змінений рядок. before і after — що зробити в тому ж пакеті до неї й після.
   Сума = сума позицій. Вписана руками відрізняється від неї на знижку чи доплату: ця різниця лишається й після зміни позицій.
   Доки позицій не було, сума — лише попередня, тож перший товар її замінює. Повернули все — те, що лишилось (доставка, доплата), не попереднє:
   новий товар до нього додається, а прибраний його не стирає */
export async function changeItem(env, dealId, change, before = [], after = []) {
  const items = "(SELECT SUM(quantity * unit_price_minor) / 100.0 FROM deal_items WHERE deal_id = ?1)"; // NULL — позицій немає
  const bare = "CASE WHEN EXISTS (SELECT 1 FROM deal_returns WHERE deal_id = ?1) THEN amount ELSE 0 END";
  const out = await stockBatch(env, { reason: "order", deal: dealId }, [
    env.DB.prepare("UPDATE deals SET amount = COALESCE(amount - " + items + ", " + bare + ") WHERE id = ?1").bind(dealId),
    ...before,
    change,
    ...after,
    env.DB.prepare("UPDATE deals SET amount = MAX(0, ROUND(COALESCE(amount + " + items + ", " + bare + "), 2)) WHERE id = ?1").bind(dealId),
  ]);
  return out[1 + before.length].results[0];
}

/* Наступний короткий ID: 1, 2, 3… Рахуємо й від ID, яких у «Складі» вже немає: за ними товар ще знають сайт, старі замовлення й журнал складу,
   і новому товару дісталися б чужі продажі. Видалені й перейменовані без замовлень і залишку памʼятає лише журнал дій (рік).
   Довші за SHORT_ID — штрихкоди: від них не рахуємо. Підзапити в MAX(), а не UNION: D1 не приймає довгих UNION */
const SHORT_ID = 6;
export const NEXT_ID = "MAX(" + ["products", "product_aliases", "deal_items", "deal_returns", "stock_moves",
  "(SELECT changes ->> '$.slug[0]' AS slug FROM audit_log WHERE entity = 'products' AND action IN ('update', 'delete'))"]
  .map((from) => "COALESCE((SELECT MAX(CAST(slug AS INTEGER)) FROM " + from + " WHERE slug NOT GLOB '*[^0-9]*' AND LENGTH(slug) <= " + SHORT_ID + "), 0)").join(", ") + ") + 1";

/* Новий ID товару — і в позиціях замовлень: за ним товар списується й повертається. Лише якщо товар id його справді отримав */
const HAS_SLUG = "EXISTS (SELECT 1 FROM products WHERE id = ?1 AND slug = ?3)";
export const renameStatements = (env, id, from, to) => [
  env.DB.prepare("UPDATE deal_items SET slug = ?3 WHERE slug = ?2 AND " + HAS_SLUG).bind(id, from, to),
  env.DB.prepare("UPDATE deal_returns SET slug = ?3 WHERE slug = ?2 AND " + HAS_SLUG).bind(id, from, to),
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
  // Артикул «AS-7» crm-public надсилає як «07»: так оновлення бази перейменувало давні (schema.js). Але товар із таким артикулом могли завести й пізніше
  const lost = slugs.filter((s) => /^0\d+$/.test(s) && !results.some((p) => p.asked === s)), no = "'0' || CAST(SUBSTR(slug, 4) AS INTEGER)";
  if (!lost.length) return results;
  const late = await env.DB.prepare("SELECT " + cols + ", " + no + " AS asked FROM products WHERE slug LIKE 'AS-_%' AND SUBSTR(slug, 4) NOT GLOB '*[^0-9]*' AND " + no +
    " IN (SELECT value FROM json_each(?)) ORDER BY id DESC").bind(JSON.stringify(lost)).all();
  return [...results, ...late.results];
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
    ...(holdsStock(stage) ? withWhy(env, { reason: "order" }, ["UPDATE stock_context SET deal_id = " + CREATED, ...applySql(CREATED)].map((sql) => env.DB.prepare(sql))) : []),
    env.DB.prepare("SELECT * FROM deals WHERE id = " + CREATED),
  ];
  const out = await env.DB.batch(steps);
  return { row: out[steps.length - 1].results[0], items: out[1].results };
}

/* Зміна статусу з коду (автоматично за статусом ТТН). «Відмовлено» тут — завжди посилка, яку не забрали */
export async function setDealStage(env, ctx, dealId, stage) {
  const pre = await env.DB.prepare("SELECT * FROM deals WHERE id = ?").bind(dealId).first();
  if (!pre || pre.stage === stage) return pre;
  const move = env.DB.prepare("UPDATE deals SET stage = ?1, lost_reason = CASE WHEN ?1 = 'lost' THEN ?3 END WHERE id = ?2 RETURNING *").bind(stage, dealId, NOT_TAKEN);
  try {
    const { row, moved, now } = await changeStage(env, pre, stage, move);
    if (now) return setDealStage(env, ctx, dealId, stage); // статус щойно змінили: рахуємо від нинішнього
    if (moved) await notifyDealLowStock(env, ctx, row);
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
