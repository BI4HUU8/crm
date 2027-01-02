/* Повернення й обмін товару в уже виданому замовленні (статус не «Новий» і не «Відмовлено»).
   Повернуте зникає з позицій замовлення, сума зменшується, а що, чому й на скільки повернули — лишається в deal_returns.
   Товар іде назад на склад (рівно стільки, скільки було списано) або ні: брак, пошкоджене — тоді його собівартість зменшує прибуток (reports.js).
   Обмін — те саме, але натомість у замовлення одразу додаються інші товари.
   Усе одним пакетом: або все, або нічого. Кількість запитів від числа товарів не залежить (D1 Free) */
import { json, bad, getSettings, timeZone, localDay, money } from "./shared.js";
import { writeAudit, note, diff } from "./audit.js";
import { stockBatch, notifyLowStock, isStockError, shortages, shortageText, STOCK_ERROR, stillSame, wasChanged } from "./stock.js";

const MAX_ITEMS = 200;
const AUDIT = ["deal_id", "slug", "name", "qty", "amount_minor", "restocked", "reason"];
const CHANGED = "Замовлення тим часом змінили. Відкрийте картку ще раз";
const isCount = (v) => Number.isSafeInteger(v) && v >= 1 && v <= 1e5;
const TAKEN = "COALESCE(di.taken, di.quantity)";
const TRACKED = "di.slug IN (SELECT slug FROM products WHERE track = 1)";

/* Суму повернення ділимо між товарами за їхньою вартістю; копійки від округлення — в останньому */
function shares(items, refund) {
  const all = items.reduce((sum, i) => sum + i.n * i.price, 0);
  let left = refund;
  return items.map((i, k) => {
    const part = k === items.length - 1 ? left : Math.min(left, all ? Math.round(refund * i.n * i.price / all) : 0);
    left -= part;
    return { id: i.id, n: i.n, was: i.was, amount: part };
  });
}

/* POST /api/deals/<id>/return { items: [{ id, n, was }], refund_minor, reason, restock, swap: [{ slug, quantity, unit_price_minor }], money_back }
   n — скільки штук повернули, was — скільки їх бачив менеджер: інша вкладка чи повтор запиту вдруге те саме не поверне.
   amount_was — сума замовлення, яку бачив менеджер, копійки: від неї він рахував суму повернення. Змінили деінде — 409 з нинішньою (amount).
   refund_minor — на скільки дешевшає замовлення; money_back — зайве сплачене вже віддали клієнту, записати це в оплати */
export async function returnItems(env, ctx, dealId, body) {
  const list = body && body.items, swap = body && body.swap || [], reason = String(body && body.reason || "").trim().slice(0, 100);
  if (!Array.isArray(list) || !Array.isArray(swap) || list.length > MAX_ITEMS || swap.length > MAX_ITEMS) return bad("Некоректний запит");
  if (!list.length) return bad("Вкажіть, скільки штук повернули");
  if (!list.every((i) => i && Number.isSafeInteger(i.id) && isCount(i.n) && isCount(i.was) && i.n <= i.was) || new Set(list.map((i) => i.id)).size !== list.length) return bad("Повернути можна від 1 штуки й не більше, ніж є в замовленні");
  if (!swap.every((i) => i && typeof i.slug === "string" && isCount(i.quantity) && (i.unit_price_minor == null || Number.isSafeInteger(i.unit_price_minor) && i.unit_price_minor >= 0 && i.unit_price_minor <= 1e11))) return bad("Некоректний список товарів для обміну");
  if (!reason) return bad("Вкажіть причину повернення");

  const [deals, found, goods] = (await env.DB.batch([
    env.DB.prepare("SELECT * FROM deals WHERE id = ?").bind(dealId),
    env.DB.prepare("SELECT * FROM deal_items WHERE deal_id = ?").bind(dealId),
    env.DB.prepare("SELECT slug, name, price_minor FROM products WHERE slug IN (SELECT value FROM json_each(?))").bind(JSON.stringify(swap.map((i) => i.slug))),
  ])).map((r) => r.results);
  const deal = deals[0];
  if (!deal) return bad("Замовлення не знайдено: його могли видалити", 404);
  if (deal.stage === "new") return bad("Замовлення ще «Новий»: товар зі складу не списано. Просто змініть кількість у картці", 409);
  if (deal.stage === "lost") return bad("Замовлення у «Відмовлено»: його товари вже повернуто на склад", 409);
  const items = list.map((i) => ({ ...i, price: (found.find((x) => x.id === i.id) || {}).unit_price_minor || 0 }));
  if (list.some((i) => (found.find((x) => x.id === i.id) || {}).quantity !== i.was)) return bad(CHANGED, 409);
  const total = Math.round(deal.amount * 100), refund = Number(body.refund_minor);
  if (!Number.isSafeInteger(refund) || refund < 0) return bad("Сума повернення — число від 0");
  if (body.amount_was !== undefined && body.amount_was !== total) return json({ error: "Суму замовлення тим часом змінили: зараз " + money(total / 100) + " ₴. Перевірте суму повернення й збережіть ще раз", amount: deal.amount }, 409);
  if (refund > total) return bad("Сума повернення більша за суму замовлення: " + money(total / 100) + " ₴");
  const bySlug = new Map(goods.map((p) => [p.slug, p])), lost = swap.find((i) => !bySlug.has(i.slug));
  if (lost) return bad("Товару «" + lost.slug.slice(0, 100) + "» немає у «Складі»", 409);
  const given = swap.map((i) => ({ slug: i.slug, name: bySlug.get(i.slug).name || i.slug, quantity: i.quantity, unit_price_minor: i.unit_price_minor ?? bySlug.get(i.slug).price_minor }));

  const back = JSON.stringify(shares(items, refund)), added = JSON.stringify(given), restock = body.restock === false ? 0 : 1, today = localDay(Date.now(), timeZone(await getSettings(env)));
  const S = "(SELECT value ->> 'id' AS id, value ->> 'n' AS n, value ->> 'was' AS was, value ->> 'amount' AS amount FROM json_each(?1)) AS s";
  const APPLIED = "EXISTS (SELECT 1 FROM deals WHERE id = ?2 AND stock_applied = 1)";
  const run = (sql, ...args) => env.DB.prepare(sql).bind(...args);
  const steps = [
    // Позицію, статус чи суму щойно змінили — qty стає NULL, і база відхиляє весь пакет
    run("INSERT INTO deal_returns (deal_id, item_id, slug, name, qty, unit_price_minor, amount_minor, cost_minor, taken, restocked, reason, stocked) " +
      "SELECT ?2, s.id, di.slug, di.name, CASE WHEN di.id IS NOT NULL AND d.stage NOT IN ('new', 'lost') AND ROUND(COALESCE(d.amount, 0) * 100) = ?5 THEN s.n END, di.unit_price_minor, s.amount, di.cost_minor, " +
      "CASE WHEN d.stock_applied = 1 THEN MIN(s.n, " + TAKEN + ") ELSE 0 END, ?3, ?4, " +
      "CASE WHEN ?3 = 1 AND d.stock_applied = 1 AND " + TRACKED + " THEN MIN(s.n, " + TAKEN + ") ELSE 0 END " +
      "FROM " + S + " LEFT JOIN deals d ON d.id = ?2 LEFT JOIN deal_items di ON di.id = s.id AND di.deal_id = ?2 AND di.quantity = s.was RETURNING *", back, dealId, restock, reason, total),
    ...(restock ? [run("UPDATE products SET stock = stock + j.n FROM (SELECT di.slug AS slug, SUM(MIN(s.n, " + TAKEN + ")) AS n FROM " + S + " JOIN deal_items di ON di.id = s.id GROUP BY di.slug) AS j " +
      "WHERE products.slug = j.slug AND products.track = 1 AND j.n > 0 AND " + APPLIED, back, dealId)] : []),
    run("DELETE FROM deal_items WHERE id IN (SELECT s.id FROM " + S + " WHERE s.n = s.was)", back),
    run("UPDATE deal_items AS di SET taken = MAX(" + TAKEN + " - s.n, 0), quantity = di.quantity - s.n FROM " + S + " WHERE di.id = s.id", back),
    ...(given.length ? [
      run("INSERT INTO deal_items (deal_id, slug, name, quantity, unit_price_minor, taken) SELECT ?2, value ->> 'slug', value ->> 'name', value ->> 'quantity', value ->> 'unit_price_minor', " +
        "CASE WHEN " + APPLIED + " AND value ->> 'slug' IN (SELECT slug FROM products WHERE track = 1) THEN value ->> 'quantity' ELSE 0 END FROM json_each(?1) RETURNING *", added, dealId),
      run("UPDATE products SET stock = stock - j.n FROM (SELECT value ->> 'slug' AS slug, SUM(value ->> 'quantity') AS n FROM json_each(?1) GROUP BY 1) AS j WHERE products.slug = j.slug AND products.track = 1 AND " + APPLIED, added, dealId),
    ] : []),
    run("UPDATE deals SET amount = MAX(0, ROUND(amount + ?2 / 100.0, 2)) WHERE id = ?1", dealId, given.reduce((sum, i) => sum + i.quantity * i.unit_price_minor, 0) - refund),
    // Заплачено більше, ніж замовлення тепер коштує, — різницю повернуто клієнту
    ...(body.money_back ? [run("INSERT INTO deal_payments (deal_id, amount_minor, paid_at, method) SELECT d.id, ROUND(d.amount * 100) - p.paid, ?2, ?3 FROM deals d, (SELECT COALESCE(SUM(amount_minor), 0) AS paid FROM deal_payments WHERE deal_id = ?1) p " +
      "WHERE d.id = ?1 AND p.paid > ROUND(d.amount * 100) RETURNING *", dealId, today, String(body.method || "").trim().slice(0, 200) || null)] : []),
    run("SELECT * FROM deals WHERE id = ?", dealId),
  ];
  let out;
  try { out = (await stockBatch(env, { reason: "order", deal: dealId, text: (given.length ? "Обмін: " : "") + reason }, steps)).map((r) => r.results); }
  catch (e) {
    if (/NOT NULL.*deal_returns/i.test(String((e && e.message) || e))) return bad(CHANGED, 409);
    if (!isStockError(e)) throw e;
    const need = new Map();
    for (const i of given) need.set(i.slug, (need.get(i.slug) || 0) + i.quantity);
    const short = await shortages(env, need);
    return bad(short.length ? shortageText(short) : STOCK_ERROR, 409); // повернуте сюди не рахується: його ще немає на складі
  }
  const returned = out[0], row = out[out.length - 1][0];
  const news = given.length ? out[restock ? 4 : 3] : [], paid = body.money_back ? out[out.length - 2] : [];
  await writeAudit(env, [
    ...returned.map((r) => ({ action: "create", entity: "deal_returns", id: r.id, changes: diff("deal_returns", AUDIT, {}, r) })),
    ...news.map((i) => ({ action: "create", entity: "deal_items", id: i.id, changes: diff("deal_items", ["deal_id", "slug", "name", "quantity", "unit_price_minor"], {}, i) })),
    ...paid.map((p) => ({ action: "create", entity: "deal_payments", id: p.id, changes: diff("deal_payments", ["deal_id", "amount_minor", "paid_at", "method"], {}, p) })),
  ]);
  note(env, { skip: true }); // уже записано, кожне своїм рядком
  if (given.length) await notifyLowStock(env, ctx, given.map((i) => i.slug)).catch((e) => console.error("stock:", e && e.message)); // повернення вже записано
  return json({ deal: row, returns: returned, items: news, payments: paid }, 201);
}

/* DELETE /api/deal_returns/<id> — повернення записали помилково: товар і сума знову в замовленні, зі складу — стільки, скільки туди повернулося (stocked).
   «Облік» між тим вмикали чи вимикали: чого зі складу не списали, те не рахуємо й списаним за позицією, інакше відмова повернула б зайве.
   Додане в обмін і записане повернення грошей лишаються: їх прибирають у картці самі */
export async function undoReturn(env, ctx, id) {
  const r = await env.DB.prepare("SELECT r.*, d.stage, d.stock_applied FROM deal_returns r JOIN deals d ON d.id = r.deal_id WHERE r.id = ?").bind(id).first();
  if (!r) { note(env, { skip: true }); return json({ ok: true }); } // уже скасовано
  if (r.stage === "new" || r.stage === "lost") return bad("Спершу переведіть замовлення в робочий статус: зараз його товари на складі", 409);
  const HERE = "EXISTS (SELECT 1 FROM deal_returns WHERE id = ?1)", R = "FROM deal_returns r WHERE r.id = ?1";
  const BACK = "COALESCE(r.stocked, r.restocked * r.taken)", ON = "r.slug IN (SELECT slug FROM products WHERE track = 1)";
  const GIVEN = "(r.taken - CASE WHEN " + ON + " THEN 0 ELSE " + BACK + " END)";
  const run = (sql) => env.DB.prepare(sql).bind(id);
  let gone;
  try {
    gone = (await stockBatch(env, { reason: "order", deal: r.deal_id, text: "Повернення скасовано" }, [
      stillSame(env, { id: r.deal_id, stage: r.stage, stock_applied: r.stock_applied }),
      run("UPDATE products SET stock = stock - " + BACK + " FROM deal_returns r WHERE r.id = ?1 AND products.slug = r.slug AND products.track = 1 AND " + BACK + " > 0"),
      run("UPDATE deals SET amount = ROUND(amount + (SELECT amount_minor " + R + ") / 100.0, 2) WHERE id = (SELECT deal_id " + R + ") AND " + HERE),
      // Спершу — чи є ще позиція: вставлена тут, вона б подвоїлась. Її могли перевести на інший товар — тоді повернуте стає окремою позицією
      run("UPDATE deal_items AS di SET taken = " + TAKEN + " + " + GIVEN + ", quantity = di.quantity + r.qty FROM deal_returns r WHERE r.id = ?1 AND di.id = r.item_id AND di.deal_id = r.deal_id AND di.slug IS r.slug"),
      run("INSERT INTO deal_items (id, deal_id, slug, name, quantity, unit_price_minor, taken, cost_minor) SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM deal_items WHERE id = r.item_id) THEN r.item_id END, r.deal_id, r.slug, r.name, r.qty, r.unit_price_minor, " + GIVEN + ", r.cost_minor " + R +
        " AND NOT EXISTS (SELECT 1 FROM deal_items WHERE id = r.item_id AND slug IS r.slug)"),
      run("DELETE FROM deal_returns WHERE id = ?1 RETURNING id"),
    ])).pop().results;
  } catch (e) {
    if (wasChanged(e)) return bad("Не скасовано: статус замовлення щойно змінили. Перевірте його й спробуйте ще раз", 409);
    if (isStockError(e)) return bad("Не скасовано: повернутий товар уже забрало інше замовлення, на складі його не вистачає", 409);
    throw e;
  }
  note(env, { skip: !gone.length, changes: diff("deal_returns", AUDIT, r, {}) });
  if (r.restocked) await notifyLowStock(env, ctx, [r.slug]).catch((e) => console.error("stock:", e && e.message));
  return json({ ok: true });
}
