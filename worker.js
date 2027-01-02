import { WorkerEntrypoint } from "cloudflare:workers";
import HTML from "./index.html";
import REPORTS_UI from "./reports.ui.js";
import SERVICES_UI from "./services.ui.js";
import NP_LATER_UI from "./novaposhta-later.ui.js";
import SCHEMA_SQL from "./schema.sql";
import { json, bad, isForeignWrite, PAGE_HEADERS, scriptHashes, adminCsp, stageList, getSettings, saveSettings, settingStatement, publicSettings, cleanDelivery, phoneKey, CONTACT_STATUS, findContactByPhone, SERVER_KEYS, SECRET_KEYS, timeZone, localDay, addDays, money, cleanTags, tagsError } from "./shared.js";
import { ensureSchema, schemaError } from "./schema.js";
import { tgNotify, tgCheck, tgChats, tgConfig, sendTelegram, orderMessage, contactMessage, attackMessage, sampleOrder } from "./telegram.js";
import { handleNp, handleShipments } from "./novaposhta.js";
import * as npLaterCode from "./novaposhta-later.js";
import { handleWebhook, handleMessengersApi, messengersCron } from "./messengers.js";
import { handleReports, exportCsv } from "./reports.js";
import * as stock from "./stock.js";
import { returnItems, undoReturn } from "./returns.js";
import { listPurchase } from "./purchase.js";
import { handleCatalog } from "./catalog.js";
import { sendIndexNow } from "./indexnow.js";
import { placeOrder, saveMessage, orderTitle } from "./weborders.js";
import { guard } from "./access.js";
import { overLimit } from "./limits.js";
import { actorEnv, note, diff, writeAudit, writeAttack, ATTACKS_HOUR, logRequest, logSession, listAudit, purgeAudit } from "./audit.js";
import { eraseContact } from "./privacy.js";
import { mergeContacts, contactUsage, companyUsage } from "./contacts.js";
import { remindTasks } from "./tasks.js";
import { handleServices, remindServices, isDay } from "./services.js";
import { NOT_CHANGE, changeQueries, collectChanges } from "./changes.js";

/* Токен Нової Пошти, ТТН, статуси й друк. Пізніше. Вмикає NOVA_POSHTA = "on" у wrangler.jsonc */
const npLater = (env) => env.NOVA_POSHTA === "on" ? npLaterCode : null;

const RESOURCES = {
  companies: ["name", "domain", "industry", "notes"],
  contacts: ["first_name", "last_name", "email", "phone", "title", "company_id", "status", "tags", "notes",
    "delivery_city", "delivery_warehouse", "delivery_recipient", "delivery_phone"],
  deals: ["title", "company_id", "contact_id", "amount", "currency", "stage", "close_date", "notes", "payment_method", "conversation_id", "delivery", "lost_reason"],
  activities: ["type", "subject", "notes", "contact_id", "deal_id", "due_date", "done"],
  deal_items: ["deal_id", "slug", "name", "quantity", "unit_price_minor"],
  products: ["slug", "name", "price_minor", "stock", "min_stock", "track", "cost_minor"],
  deal_payments: ["deal_id", "amount_minor", "paid_at", "method"],
  deal_returns: ["deal_id", "slug", "name", "qty", "amount_minor", "restocked", "reason"], // лише читання: пише returns.js
  expenses: ["spent_at", "category", "amount_minor", "note"],
};

function pick(resource, body) {
  const fields = RESOURCES[resource];
  const out = {};
  for (const f of fields) {
    if (body[f] === undefined) continue;
    let v = body[f];
    if (v === "" || v === null) {
      // Порожнє число у формі — це 0: ці колонки NOT NULL
      out[f] = ["amount", "stock", "min_stock", "price_minor"].includes(f) ? 0 : null;
      continue;
    }
    if (["company_id", "contact_id", "deal_id", "conversation_id"].includes(f)) v = Number(v) || null;
    if (f === "amount") v = Number(v) || 0;
    if (f === "quantity") v = Math.max(1, Number(v) || 1);
    if (f === "unit_price_minor" || (f === "price_minor" && resource === "products")) v = Math.max(0, Math.round(Number(v)) || 0);
    if (f === "stock") v = Math.max(0, Math.trunc(Number(v)) || 0);
    if (f === "min_stock") v = Math.max(0, Math.trunc(Number(v)) || 0);
    if (f === "amount_minor" || f === "cost_minor") v = Math.round(Number(v)) || 0;
    if (["method", "category", "note", "lost_reason"].includes(f)) v = String(v).trim().slice(0, 200) || null;
    if (f === "track") v = v === "0" || v === 0 || v === false || v === "false" ? 0 : 1;
    if (f === "done") v = v ? 1 : 0;
    if ((f === "slug" || f === "name") && resource === "products") v = String(v).trim(); // так само в catalog.js
    if (f === "delivery") v = cleanDelivery(v) ?? null;
    if (f === "tags") v = cleanTags(v);
    out[f] = v;
  }
  return out;
}

/* Що не так із надісланим записом — або null. Без цього база мовчки взяла б суму −100 чи 1,5 штуки,
   а порожню назву відхилила б англійською. create — новий запис: обовʼязкове поле має бути; в наявному — лише не порожнє */
const REQUIRED = {
  companies: ["name", "Вкажіть назву компанії"],
  contacts: ["first_name", "Вкажіть імʼя контакту"],
  deals: ["title", "Вкажіть назву замовлення"],
  activities: ["subject", "Вкажіть тему завдання"],
  products: ["name", "Вкажіть назву товару"],
  deal_payments: ["amount_minor", "Вкажіть суму оплати"],
  expenses: ["category", "Вкажіть, на що витрачено"],
};
const isBlank = (v) => v === undefined || v === null || !String(v).trim();
const NUMBERS = { // поле: [ціле, найменше, найбільше, що сказати]; більших SQLite не додасть: переповнення
  amount: [false, 0, 1e12, "Сума — число від 0"],
  quantity: [true, 1, 1e5, "Кількість — ціле число від 1"],
  unit_price_minor: [false, 0, 1e11, "Ціна — число від 0"],
  price_minor: [false, 0, 1e11, "Ціна — число від 0"],
  cost_minor: [false, 0, 1e11, "Собівартість — число від 0"],
  amount_minor: [false, -1e11, 1e11, "Сума — число"], // оплата з мінусом — гроші повернено клієнту
  stock: [true, 0, 1e9, "Залишок — ціле число від 0"],
  min_stock: [true, 0, 1e9, "Мінімальний залишок — ціле число від 0"],
};
function fieldError(resource, body, create) {
  if (RESOURCES[resource].some((f) => f !== "delivery" && body[f] !== null && typeof body[f] === "object")) return "Некоректний запит"; // текст чи число, а не список
  const [field, message] = REQUIRED[resource] || [];
  if (field && (create || field in body) && isBlank(body[field])) return message;
  for (const f of RESOURCES[resource]) {
    if (!NUMBERS[f] || body[f] === undefined) continue;
    const [whole, min, max, error] = NUMBERS[f], v = Number(body[f]);
    if (isBlank(body[f])) {
      // У новій позиції — 1 шт. за ціною зі складу, решта порожніх чисел — 0. Стерта ціна товару — не «безплатно»: з нею сайт продавав би задарма
      if (!create && (resource === "deal_items" || f === "price_minor")) return error;
    } else if (!(whole ? Number.isSafeInteger(v) : Number.isFinite(v)) || v < min) return error;
    else if (v > max) return error.split(" — ")[0] + " — завелике число";
  }
  if (resource === "activities" && !isBlank(body.due_date) && !isDay(body.due_date)) return "Термін завдання — дата, наприклад 2026-12-31";
  if ("amount_minor" in body || create && resource === "expenses") {
    if (resource === "deal_payments" && !Math.round(Number(body.amount_minor))) return "Вкажіть суму оплати";
    if (resource === "expenses" && !(Math.round(Number(body.amount_minor)) > 0)) return "Вкажіть суму витрати";
  }
  for (const k of ["paid_at", "spent_at"]) if (RESOURCES[resource].includes(k) && !isBlank(body[k]) && !isDay(body[k])) return "Дата — наприклад 2026-12-31";
  if (resource === "deals" && !isBlank(body.close_date) && !isDay(body.close_date)) return "Дата закриття — дата, наприклад 2026-12-31";
  if (resource === "contacts" && tagsError(body.tags)) return tagsError(body.tags);
  if (resource === "contacts" && !isBlank(body.status) && !Object.hasOwn(CONTACT_STATUS, body.status)) return "Такого статусу контакту немає. Оновіть сторінку";
  return null;
}
const PAID = "(SELECT COALESCE(SUM(amount_minor), 0) FROM deal_payments WHERE deal_id = ?)"; // скільки за замовлення заплачено, копійки
/* Нова оплата чи витрата: без дати — сьогодні. Завтрашню приймаємо (годинник на компʼютері може поспішати), пізнішу — ні: це описка.
   Повернути клієнту можна не більше, ніж він заплатив */
async function moneyError(env, resource, data) {
  const day = resource === "expenses" ? "spent_at" : "paid_at", today = localDay(Date.now(), timeZone(await getSettings(env)));
  data[day] ||= today;
  if (data[day] > addDays(today, 1)) return "Дата — не пізніше за сьогодні";
  if (resource === "expenses") return null;
  if (!data.deal_id) return "Не вказано замовлення";
  if (data.amount_minor > 0) return null;
  const { paid } = await env.DB.prepare("SELECT " + PAID + " AS paid").bind(data.deal_id).first();
  return paid + data.amount_minor < 0 ? "Повернути можна не більше, ніж оплачено: " + money(paid / 100) + " ₴" : null;
}
/* Статус замовлення — лише з наявних. pre — замовлення до зміни: його власний статус, навіть давно видалений, не заважає правити решту */
async function stageError(env, stage, pre) {
  if (isBlank(stage) || (pre && pre.stage === stage)) return null;
  return stageList(await getSettings(env)).some((s) => s.key === stage) ? null : "Такого статусу немає. Оновіть сторінку";
}

/* Відмова бази — словами менеджера; решта помилок — збій, подробиці — у журналі воркера й полі detail */
function dbError(err) {
  const detail = String((err && err.message) || err);
  if (/UNIQUE.*products\.slug/.test(detail)) return bad("Товар із таким ID уже є", 409);
  if (/FOREIGN KEY/i.test(detail)) return bad("Повʼязаного запису (контакту, компанії чи замовлення) вже немає. Оновіть сторінку");
  if (/NOT NULL/i.test(detail)) return bad("Заповніть усі обовʼязкові поля");
  console.error("api:", detail);
  return json({ error: "CRM не виконала запит через збій. Спробуйте ще раз", detail }, 500);
}

const DELIVERY_ERROR = "Некоректні дані отримувача";

/* Остання зміна даних — з журналу дій: за нею CRM помічає зроблене в іншій вкладці, на телефоні чи сайтом */
const LAST_CHANGE = "SELECT COALESCE((SELECT id FROM audit_log WHERE " + NOT_CHANGE + " ORDER BY id DESC LIMIT 1), 0) AS v";

/* Останнє повідомлення від клієнта: дзвонимо лише на нього, а не на власну відповідь. Іде з кінця за номером, тож читає кілька рядків */
const LAST_IN = "SELECT COALESCE((SELECT id FROM messages WHERE direction = 'in' ORDER BY id DESC LIMIT 1), 0) AS v";

/* Лише для каркаса (відкриття сторінки): COUNT(*) читає всю таблицю. Після дій CRM бере зміни з /api/poll */
const STATS_SQL =
  "SELECT " +
  "(SELECT COUNT(*) FROM contacts) AS contacts, " +
  "(SELECT COUNT(*) FROM deals WHERE stage = 'new') AS new_deals, " + // головна адмінки
  "(SELECT COUNT(*) FROM deals) AS deals, " +
  "(SELECT COUNT(*) FROM activities) AS activities, " +
  "(SELECT COUNT(*) FROM activities WHERE type = 'note' AND done = 0) AS open_notes, " + // повідомлення з форми сайту
  "(SELECT COALESCE(MAX(id),0) FROM activities WHERE type = 'note' AND done = 0) AS last_note_id, " +
  "(SELECT COUNT(*) FROM shipments) AS shipments, " +
  "(SELECT COUNT(*) FROM conversations) AS conversations, " +
  "(SELECT COALESCE(MAX(id),0) FROM conversations) AS last_conv_id, " +
  "(SELECT COUNT(*) FROM conversations WHERE unread > 0) AS unread_msgs, " +
  "(SELECT COALESCE(MAX(id),0) FROM messages) AS last_msg_id, " +
  "(" + LAST_IN + ") AS last_in_id, " +
  "(SELECT COALESCE(MAX(id),0) FROM deals) AS last_deal_id, " +
  "(" + LAST_CHANGE + ") AS last_change_id";

/* ---------- Пагінація списків ---------- */

/* Скільки записів показувати, вирішує інтерфейс (налаштування list_limit): він гортає сторінками до MAX_LIMIT */
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 1000;

const ORDER_BY = {
  companies: "name COLLATE NOCASE, id",
  products: "name COLLATE NOCASE, id",
  expenses: "spent_at DESC, id DESC",
  activities: "done ASC, COALESCE(due_date, '') = '', due_date ASC, id DESC", // без терміну — після тих, що мають термін
};
const orderBy = (resource) => ORDER_BY[resource] || "id DESC";

function pageParams(url) {
  const rawLimit = Number(url.searchParams.get("limit"));
  const rawOffset = Number(url.searchParams.get("offset"));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), MAX_LIMIT) : DEFAULT_LIMIT;
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
  // from_deal — рядки, що стосуються замовлень з id >= from_deal; before — лише з id < before
  const fromDeal = Math.floor(Number(url.searchParams.get("from_deal"))) || 0;
  const before = Math.floor(Number(url.searchParams.get("before"))) || Number.MAX_SAFE_INTEGER;
  return { limit, offset, fromDeal, before };
}

/* Умова для from_deal: щоб показані замовлення завжди мали свої позиції й клієнта, навіть якщо ті старіші за ліміт */
const FROM_DEAL = {
  deal_items: "deal_id >= ?",
  deal_payments: "deal_id >= ?",
  deal_returns: "deal_id >= ?",
  contacts: "id IN (SELECT contact_id FROM deals WHERE id >= ?)",
  activities: "deal_id >= ?",
};

/* Без цих статусів не працюють нові замовлення з сайту, склад і звіти */
const REQUIRED_STAGES = ["new", "won", "lost"];
const REQUIRED_ERROR = "Статуси «Новий», «Виконані» і «Відмовлено» видаляти не можна";
function stagesError(raw) {
  let list = null;
  try { list = JSON.parse(raw); } catch (e) { /* нижче */ }
  if (!Array.isArray(list)) return "Некоректний список статусів";
  return REQUIRED_STAGES.every((k) => list.some((s) => s && s.key === k)) ? null : REQUIRED_ERROR;
}

/* Новий статус стає перед завершальними, а завершальний — перед «Відмовлено»: за порядком іде кнопка «→» у картці */
function placeStage(list, stage) {
  const at = list.findIndex((s) => stage.closed ? s.key === "lost" : s.closed || s.key === "won" || s.key === "lost");
  return at < 0 ? [...list, stage] : [...list.slice(0, at), stage, ...list.slice(at)];
}
/* Поміняти статус місцями із сусіднім: step −1 — вище, 1 — нижче */
function shiftStage(list, stage, step) {
  const from = list.indexOf(stage), to = from + step, next = [...list];
  if (to >= 0 && to < list.length) [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/* POST /api/stages — новий статус (key порожній), PUT /api/stages/<key> — змінити або { move: -1 | 1 } — пересунути. Браузер надсилає лише цей один статус, а решту беремо з бази:
   його список міг застаріти, і записаний цілком він стер би додане в іншій вкладці */
async function saveStage(env, key, body) {
  const move = key && body && body.move;
  if (move && move !== 1 && move !== -1) return bad("Некоректний запит");
  const label = String((body && body.label) || "").trim();
  if (!label && !move) return bad("Введіть назву статусу");
  if (key === "new" && body.closed) return bad("«Новий» не може бути завершальним: нові замовлення стали б продажами у звітах");
  for (let attempt = 0; attempt < 5; attempt++) {
    const { stages: raw = null } = await getSettings(env), list = stageList({ stages: raw });
    const old = list.find((s) => s.key === key);
    if (key && !old) return bad("Такого статусу вже немає", 404);
    const stage = move ? old : { ...old, key: key || "s" + crypto.randomUUID().slice(0, 8), label, menu: !!body.menu, closed: !!body.closed };
    const next = move ? shiftStage(list, old, move) : old ? list.map((s) => s === old ? stage : s) : placeStage(list, stage);
    const saved = await env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('stages', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE settings.value IS ?2 RETURNING key"
    ).bind(JSON.stringify(next), raw).first();
    if (!saved) continue; // список щойно змінив інший запит — беремо його знову
    note(env, { action: "update", entity: "settings", id: null, changes: { stages: [old && old.label !== stage.label ? old.label : null, stage.label] } });
    return json({ ok: true, stages: next });
  }
  return bad("Статуси саме змінюють в іншій вкладці. Спробуйте ще раз", 409);
}

/* /api/stages/<key>: видалити статус. Його замовлення переходять у перший із решти — разом зі складом і записом у журнал,
   одним пакетом: або все, або нічого. Рахує й переводить база, бо в браузері завантажено лише частину замовлень.
   GET — скільки їх і куди перейдуть (для запитання перед видаленням) */
async function handleStages(request, env, key, attempt = 0) {
  if (request.method === "PUT") return saveStage(env, key, await request.json().catch(() => null));
  const { stages: raw = null } = await getSettings(env), list = stageList({ stages: raw });
  const stage = list.find((s) => s.key === key), to = list.find((s) => s.key !== key);
  if (!stage || !to) return bad("Такого статусу вже немає", 404);
  if (request.method === "GET") {
    const { orders } = await env.DB.prepare("SELECT COUNT(*) AS orders FROM deals WHERE stage = ?").bind(key).first();
    return json({ orders, to: { key: to.key, label: to.label }, restock: !stock.holdsStock(to.key) });
  }
  if (request.method !== "DELETE") return bad("Така дія тут не підтримується", 405);
  if (REQUIRED_STAGES.includes(key)) return bad(REQUIRED_ERROR);
  const next = list.filter((s) => s.key !== key);
  const statements = [
    // Список статусів досі той, який прочитали: доданий чи перейменований щойно в іншій вкладці не затираємо. Ні — база відхиляє весь пакет (wasChanged)
    env.DB.prepare("INSERT INTO stock_context (id, reason) SELECT 1, NULL WHERE (SELECT value FROM settings WHERE key = 'stages') IS NOT ?").bind(raw),
    env.DB.prepare("SELECT COUNT(*) AS orders FROM deals WHERE stage = ?").bind(key),
    ...(env.audit ? [env.DB.prepare(
      "INSERT INTO audit_log (actor, ip, action, entity, entity_id, changes) " +
      "SELECT ?1, ?2, 'update', 'deals', id, json_object('stage', json_array(?3, ?4)) FROM deals WHERE stage = ?5"
    ).bind(env.audit.actor, env.audit.ip, stage.label || key, to.key, key)] : []),
    ...stock.withWhy(env, { reason: "order", text: "Статус «" + (stage.label || key) + "» видалено" }, stock.moveStageStatements(env, key, to.key)),
    settingStatement(env, "stages", JSON.stringify(next)),
  ];
  let done;
  try { done = await env.DB.batch(statements); }
  catch (e) {
    if (!stock.wasChanged(e)) throw e;
    return attempt < 4 ? handleStages(request, env, key, attempt + 1) : bad("Статуси саме змінюють в іншій вкладці. Спробуйте ще раз", 409);
  }
  const moved = done[1].results[0].orders;
  note(env, { action: "update", entity: "settings", id: null, changes: { stages: [stage.label || key, to.label || to.key], moved: [null, moved] } });
  return json({ ok: true, moved, stages: next });
}

/* Фаза 1: легкий каркас — settings + агрегати. Секрети месенджерів у браузер не йдуть. */
async function shell(env) {
  let statsError = "";
  const [settings, stats] = await Promise.all([
    getSettings(env),
    env.DB.prepare(STATS_SQL).first().catch((e) => { statsError = String((e && e.message) || e); return {}; }),
  ]);
  return { settings: publicSettings(settings), stats: stats || {}, schema_error: schemaError() || statsError, user: env.audit.actor, np_later: !npLater(env) };
}

/* Поллінг: лише індексні читання (MAX(id) і часткові індекси непрочитаних розмов та повідомлень із сайту) — майже нуль рядків.
   Із ?since= — ще й самі зміни (changes.js) */
async function poll(env, url) {
  const [d, m, i, u, n, a, ...log] = await env.DB.batch([
    env.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM deals"),
    env.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM messages"),
    env.DB.prepare(LAST_IN),
    env.DB.prepare("SELECT COUNT(*) AS v FROM conversations WHERE unread > 0"),
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(id),0) AS v FROM activities WHERE type = 'note' AND done = 0"),
    env.DB.prepare(LAST_CHANGE),
    ...changeQueries(env, url),
  ]);
  return {
    last_deal_id: d.results[0].v,
    last_msg_id: m.results[0].v,
    last_in_id: i.results[0].v,
    unread_msgs: u.results[0].v,
    open_notes: n.results[0].n,
    last_note_id: n.results[0].v,
    last_change_id: a.results[0].v,
    changes: await collectChanges(env, log),
  };
}

/* Телефон (у будь-якому форматі) уже є в іншому контакті — 409 із цим контактом. Це попередження, а не заборона: номер буває
   один на родину, тож із allow_duplicate контакт збережеться. pre — контакт до зміни */
async function duplicatePhone(env, phone, pre) {
  const key = phoneKey(phone);
  if (!key || (pre && phoneKey(pre.phone) === key)) return null;
  const c = await findContactByPhone(env, phone);
  if (!c) return null;
  const name = [c.first_name, c.last_name].filter(Boolean).join(" ");
  return json({ error: "Цей телефон уже є в контакті «" + name + "» (№" + c.id + ")", duplicate: { id: c.id, name } }, 409);
}

/* Замовлення, створене в CRM, — сповіщення в Telegram, коли в ньому вже є товар або сума: одразу або з першим доданим товаром.
   Шле сервер, тож відкритий браузер не потрібен; notified не дає надіслати двічі */
async function announceDeal(env, ctx, id) {
  const deal = await env.DB.prepare(
    "UPDATE deals SET notified = 1 WHERE id = ?1 AND notified = 0 AND (amount > 0 OR EXISTS (SELECT 1 FROM deal_items WHERE deal_id = ?1)) RETURNING *"
  ).bind(id).first();
  if (!deal) return;
  const [contacts, items] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM contacts WHERE id = ?").bind(deal.contact_id),
    env.DB.prepare("SELECT * FROM deal_items WHERE deal_id = ? ORDER BY id").bind(id),
  ]);
  tgNotify(env, ctx, orderMessage({ contact: contacts.results[0] || null, deal, items: items.results }), "order");
}

/* POST /api/activities/bulk { ids, action: "done" | "undone" | "delete" } — дія для вибраних завдань одним запитом
   (по одному вперлися б у API_LIMIT). У журналі — запис на кожне змінене завдання */
async function bulkActivities(env, body) {
  const ids = body && Array.isArray(body.ids) ? body.ids : [], action = body && body.action;
  if (!ids.length || !ids.every((id) => Number.isInteger(id) && id > 0) || !["done", "undone", "delete"].includes(action)) return bad("Некоректний запит");
  const gone = action === "delete", done = action === "done" ? 1 : 0;
  const chosen = " WHERE id IN (SELECT value FROM json_each(?1))";
  const { results } = await (gone
    ? env.DB.prepare("DELETE FROM activities" + chosen + " RETURNING *").bind(JSON.stringify(ids))
    : env.DB.prepare("UPDATE activities SET done = ?2" + chosen + " AND done IS NOT ?2 RETURNING *").bind(JSON.stringify(ids), done)).all();
  await writeAudit(env, results.map((r) => ({ action: gone ? "delete" : "update", entity: "activities", id: r.id,
    changes: gone ? diff("activities", RESOURCES.activities, r, {}) : { done: [1 - done, done] } })));
  note(env, { skip: true }); // уже записано
  return json({ ok: true, changed: results.length });
}

/* POST /api/deals. Поле items — товари нового замовлення: [{ slug, name, quantity, unit_price_minor }] */
const MAX_DEAL_ITEMS = 200;
async function createDeal(env, data, list) {
  if (list !== undefined && (!Array.isArray(list) || list.length > MAX_DEAL_ITEMS || list.some((i) => !i || typeof i !== "object"))) return bad("Некоректний список товарів");
  const wrong = (list || []).map((i) => fieldError("deal_items", i, true)).find(Boolean);
  if (wrong) return bad(wrong);
  const items = (list || []).map((i) => ({ slug: null, name: null, quantity: 1, ...pick("deal_items", i) }));
  await stock.fillItems(env, items);
  for (const i of items) {
    if (!i.name && !i.slug) return bad("Некоректний список товарів");
    i.quantity = i.quantity || 1;
    i.unit_price_minor = i.unit_price_minor || 0;
  }
  if (isBlank(data.title)) data.title = orderTitle(items); // без товарів порожню назву вже відхилив fieldError
  // Суми не вписали — це сума товарів; вписана руками лишається: і знижка, і 0 (подарунок, заміна)
  data.amount ??= items.reduce((sum, i) => sum + i.quantity * i.unit_price_minor, 0) / 100;
  data.notified = 0;
  data.currency = "UAH"; // угоди — завжди в гривнях, а в базі, створеній раніше, типове значення колонки — ще USD
  const keys = Object.keys(data);
  const insert = env.DB.prepare("INSERT INTO deals (" + keys.join(",") + ") VALUES (" + keys.map(() => "?").join(",") + ") RETURNING *").bind(...keys.map((k) => data[k]));
  if (!items.length) return { row: await insert.first(), items };
  const stage = data.stage || "new";
  if (stage !== "lost") {
    const short = await stock.shortages(env, stock.needFromItems(items));
    if (short.length) return bad(stock.shortageText(short), 409);
  }
  try {
    return await stock.createDealWithItems(env, insert, items, stage);
  } catch (e) {
    if (stock.isStockError(e)) return bad(stock.STOCK_ERROR, 409); // товар щойно забрало інше замовлення
    throw e;
  }
}

/* ---------- Маршрутизація ---------- */

const safely = async (label, fn) => {
  try { await fn(); } catch (e) { console.error(label + ":", e && e.message); }
};

async function handleApi(request, env, url, ctx) {
  const parts = url.pathname.split("/").filter(Boolean);
  const resource = parts[1];
  const method = request.method;

  if (resource === "catalog") return handleCatalog(request, env, url); // склад для адмінки сайту (/admin/)
  if (resource === "indexnow" && method === "POST") return sendIndexNow(request); // адреси сайту — пошуковикам
  if (resource === "shell") return json(await shell(env));
  if (resource === "poll") return json(await poll(env, url));
  if (resource === "reports" && method === "GET") return handleReports(env, url);
  if (resource === "export" && method === "GET") return exportCsv(env, url);
  if (resource === "export" && method === "POST") {
    const { ids, qty } = (await request.json().catch(() => null)) || {};
    return exportCsv(env, url, ids || [], qty);
  }
  if (resource === "audit" && method === "GET") return listAudit(env, url);

  /* ---- Telegram ---- */
  if (resource === "telegram") {
    const action = parts[2];
    if (action === "test" && method === "POST") {
      return json(await sendTelegram(env, "✅ <b>CRM</b>: тестове сповіщення. Telegram підключено.", "test"));
    }
    // Той самий шлях і той самий текст, що й справжнє замовлення
    if (action === "test-order" && method === "POST") {
      const sample = sampleOrder();
      sample.deal.id = "TEST";
      return json(await sendTelegram(env, orderMessage(sample), "order-test"));
    }
    if (action === "check" && method === "POST") return json(await tgCheck(env));
    if (action === "chats" && method === "GET") return json(await tgChats(env));
    return bad("Невідома дія", 404);
  }

  if (resource === "stages" && method === "POST" && !parts[2]) return saveStage(env, "", await request.json().catch(() => null));
  if (resource === "stages" && parts[2]) {
    let key;
    try { key = decodeURIComponent(parts[2]); } catch (e) { return bad("Такого статусу вже немає", 404); } // «%E0%A4%A» — не адреса
    return handleStages(request, env, key);
  }
  if (resource === "np") return handleNp(request, env, url, parts, ctx, npLater(env));
  if (resource === "shipments") return handleShipments(request, env, url, parts, ctx, pageParams, npLater(env));
  if (resource === "conversations" || resource === "messengers") return handleMessengersApi(request, env, url, parts);

  if (resource === "services") return handleServices(request, env, url, parts, pageParams); // додатковий розділ «Послуги»

  if (resource === "settings") {
    if (method === "GET") return json(publicSettings(await getSettings(env)));
    if (method === "PUT" || method === "POST" || method === "PATCH") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return bad("Некоректний запит");
      const values = {};
      for (const [k, v] of Object.entries(body)) {
        if (SERVER_KEYS.includes(k)) continue;
        // `<key>_set` — лише ознака з publicSettings, не налаштування; порожній секрет = «не змінювати»
        if (k.endsWith("_set") && SECRET_KEYS.includes(k.slice(0, -4))) continue;
        if (v !== null && typeof v === "object") return bad("Некоректне значення налаштування"); // у базі став би «[object Object]»
        if (SECRET_KEYS.includes(k) && !String(v ?? "").trim()) continue;
        values[k] = v;
      }
      if (values.list_limit !== undefined && values.list_limit !== "all" && !(Number.isSafeInteger(Number(values.list_limit)) && Number(values.list_limit) > 0)) return bad("Скільки записів показувати — ціле число від 1 або всі");
      if (values.stages !== undefined) {
        const err = stagesError(values.stages);
        if (err) return bad(err);
      }
      // Новий токен — старі строк дії та назва бота вже не про нього
      if (values.ig_token) Object.assign(values, { ig_token_until: "", ig_refresh_at: "" });
      if (values.tgc_token) Object.assign(values, { tgc_username: "", tgc_name: "" });
      const before = await getSettings(env);
      const changed = Object.keys(values).filter((k) => (before[k] ?? "") !== String(values[k]));
      note(env, { skip: !changed.length, changes: Object.fromEntries(changed.map((k) => [k, null])) });
      // Опис бота стерли: який саме прибрати в Telegram, знатиме tgProfile
      if (values.tgc_about !== undefined) values.tgc_about_was = String(values.tgc_about ?? "").trim() ? "" : before.tgc_about || before.tgc_about_was || "";
      // Новий токен Instagram може бути від іншого акаунта: кнопка після замовлення вела б у чат попереднього. Назву поверне «Перевірити», як і в бота
      if (values.ig_token && values.ig_token !== before.ig_token) Object.assign(values, { ig_account_name: "", ig_username: "", ig_account_id: "" });
      await saveSettings(env, values);
      // Уже збережено: не перечитались — віддаємо те, що записали, а не помилку
      return json(publicSettings(await getSettings(env).catch(() => ({ ...before, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])) }))));
    }
    return bad("Така дія тут не підтримується", 405);
  }

  if (resource === "products" && parts[2] === "import" && method === "POST") {
    const added = await stock.importProductsFromOrders(env);
    note(env, { action: "import", id: null, changes: { added: [null, added] }, skip: !added });
    return json({ ok: true, added });
  }

  if (resource === "products" && parts[2] === "moves" && method === "GET") return stock.listMoves(env, url);
  if (resource === "products" && parts[2] === "purchase" && method === "GET") return listPurchase(env);
  if (resource === "products" && parts[3] === "move" && method === "POST") return stock.moveStock(env, ctx, Number(parts[2]), await request.json().catch(() => null));
  if (resource === "deals" && parts[3] === "return" && method === "POST") return returnItems(env, ctx, Number(parts[2]), await request.json().catch(() => null));
  if (resource === "deal_returns" && method === "DELETE" && parts[2]) return undoReturn(env, ctx, Number(parts[2]));
  if (resource === "deal_returns" && method !== "GET") return bad("Повернення записують у картці замовлення", 405);
  if (resource === "deal_payments" && (method === "PUT" || method === "PATCH")) return bad("Оплату не редагують: приберіть її й додайте нову", 405);

  if (resource === "activities" && parts[2] === "bulk" && method === "POST") return bulkActivities(env, await request.json().catch(() => null));

  if (!RESOURCES[resource]) return bad("Такого розділу немає", 404);

  const id = parts[2] ? Number(parts[2]) : null;

  if (resource === "contacts" && parts[3] === "erase" && method === "POST") {
    note(env, { action: "erase" });
    return eraseContact(env, id);
  }
  if (resource === "contacts" && parts[3] === "merge" && method === "POST") return mergeContacts(env, id, await request.json().catch(() => null));
  if (resource === "contacts" && parts[3] === "usage" && method === "GET") return contactUsage(env, id);
  if (resource === "companies" && parts[3] === "usage" && method === "GET") return companyUsage(env, id);

  if (method === "GET" && parts[2]) {
    const row = id && await env.DB.prepare("SELECT * FROM " + resource + " WHERE id = ?").bind(id).first();
    return row ? json(row) : bad("Запису не знайдено: його могли видалити", 404);
  }
  if (method === "GET") {
    const { limit, offset, fromDeal, before } = pageParams(url);
    const related = fromDeal && FROM_DEAL[resource];
    const stage = resource === "deals" ? url.searchParams.get("stage") : null; // замовлення одного статусу: останні нові на головній адмінки
    const contact = resource === "deals" ? Math.floor(Number(url.searchParams.get("contact"))) || 0 : 0; // історія клієнта
    const where = [...(related ? [related, "id < ?"] : []), ...(stage ? ["stage = ?"] : []), ...(contact ? ["contact_id = ?"] : [])];
    const { results } = await env.DB.prepare(
      "SELECT * FROM " + resource + (where.length ? " WHERE " + where.join(" AND ") : "") + " ORDER BY " + orderBy(resource) + " LIMIT ? OFFSET ?"
    ).bind(...(related ? [fromDeal, before] : []), ...(stage ? [stage] : []), ...(contact ? [contact] : []), limit, offset).all();
    return json(results);
  }

  if (method === "POST") {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return bad("Некоректний запит");
    if (resource === "deals" && body.delivery && cleanDelivery(body.delivery) === undefined) return bad(DELIVERY_ERROR);
    const untitled = resource === "deals" && isBlank(body.title) && Array.isArray(body.items) && body.items.length > 0; // назву складе createDeal з товарів
    const wrong = fieldError(resource, untitled ? { ...body, title: "—" } : body, true) || (resource === "deals" && await stageError(env, body.stage));
    if (wrong) return bad(wrong);
    const data = pick(resource, body);
    if (untitled) data.title = null;
    if (data.lost_reason && data.stage !== "lost") delete data.lost_reason;
    if (resource === "deals" && isBlank(body.amount)) delete data.amount; // порожнє поле — не 0: суму порахує createDeal
    if (resource === "deal_items") {
      await stock.fillItems(env, [data]);
      data.quantity ??= 1;
      data.unit_price_minor ??= 0;
    }
    const keys = Object.keys(data);
    if (!keys.length) return bad("Немає що зберігати");
    if (resource === "contacts" && !body.allow_duplicate) {
      const same = await duplicatePhone(env, data.phone);
      if (same) return same;
    }
    if (resource === "deal_items") {
      if (!data.deal_id) return bad("Не вказано замовлення");
      const err = await stock.checkItemCreate(env, data);
      if (err) return bad(err, 409);
    }
    if (resource === "deal_payments" || resource === "expenses") {
      const err = await moneyError(env, resource, data);
      if (err) return bad(err);
      keys.splice(0, keys.length, ...Object.keys(data)); // дату могли не вписати
    }
    if (resource === "contacts") { keys.push("phone_key"); data.phone_key = phoneKey(data.phone); }
    let row;
    if (resource === "products" && !data.slug) {
      // ID не вказано — видаємо наступний короткий числовий: 1, 2, 3, … (NEXT_ID у stock.js).
      // Якщо одночасний запит узяв той самий номер, унікальний індекс відхилить вставку — пробуємо ще раз.
      keys.splice(0, keys.length, ...keys.filter((k) => k !== "slug")); // порожній slug (null) не передаємо
      const cols = ["slug", ...keys];
      const sql = "INSERT INTO products (" + cols.join(",") + ") VALUES (" + [stock.NEXT_ID, ...keys.map(() => "?")].join(",") + ") RETURNING *";
      for (let attempt = 0; !row; attempt++) {
        try {
          [{ results: [row] }] = await stock.stockBatch(env, { reason: "start" }, [env.DB.prepare(sql).bind(...keys.map((k) => data[k]))]);
        } catch (e) {
          if (attempt >= 3 || !/UNIQUE/i.test(String(e.message || e))) throw e;
        }
      }
    } else if (resource === "deals") {
      const made = await createDeal(env, data, body.items);
      if (made instanceof Response) return made;
      row = made.row;
      await writeAudit(env, made.items.map((i) => ({ action: "create", entity: "deal_items", id: i.id, changes: diff("deal_items", RESOURCES.deal_items, {}, i) })));
      if (row.stock_applied) await safely("stock", () => stock.notifyDealLowStock(env, ctx, row));
      await safely("order created", () => announceDeal(env, ctx, row.id));
    } else if (resource === "deal_items") {
      row = await stock.createItem(env, data).catch((e) => { if (stock.isStockError(e)) return null; throw e; });
      if (!row) return bad(await stock.checkItemCreate(env, data) || stock.STOCK_ERROR, 409); // товар щойно забрав інший запит
    } else if (resource === "deal_payments") {
      // paid_was — скільки оплат бачив менеджер. Звіряє й записує один запит: дві оплати водночас не пройдуть
      const was = body.paid_was ?? null;
      if (was !== null && !Number.isSafeInteger(was)) return bad("Некоректний запит");
      row = await env.DB.prepare("INSERT INTO deal_payments (" + keys.join(",") + ") SELECT " + keys.map(() => "?").join(",") + " WHERE ? IS NULL OR " + PAID + " = ? RETURNING *")
        .bind(...keys.map((k) => data[k]), was, data.deal_id, was).first();
      if (!row) return json({ error: "Оплати замовлення тим часом змінили", paid: (await env.DB.prepare("SELECT " + PAID + " AS paid").bind(data.deal_id).first()).paid }, 409);
    } else {
      const sql = "INSERT INTO " + resource + " (" + keys.join(",") + ") VALUES (" + keys.map(() => "?").join(",") + ") RETURNING *";
      const stmt = env.DB.prepare(sql).bind(...keys.map((k) => data[k]));
      row = resource === "products" ? (await stock.stockBatch(env, { reason: "start" }, [stmt]))[0].results[0] : await stmt.first();
    }

    if (resource === "deal_items" && row) {
      await safely("stock", () => stock.onItemCreated(env, ctx, row));
      await safely("order created", () => announceDeal(env, ctx, row.deal_id));
    }

    note(env, { id: row.id, changes: diff(resource, RESOURCES[resource], {}, row) });
    return json(row, 201);
  }

  if (method === "PUT" || method === "PATCH") {
    if (!id) return bad("Не вказано номер запису");
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return bad("Некоректний запит");
    if (resource === "deals" && body.delivery && cleanDelivery(body.delivery) === undefined) return bad(DELIVERY_ERROR);
    const wrong = fieldError(resource, body, false);
    if (wrong) return bad(wrong);
    const data = pick(resource, body);
    if (resource === "deal_items") delete data.deal_id; // в інше замовлення позиція не переходить: списане й сума лишилися б у попередньому
    const keys = Object.keys(data);
    if (!keys.length) return bad("Немає що зберігати");
    if (resource === "products" && "slug" in data && !data.slug) return bad("Вкажіть ID товару");
    const pre = await env.DB.prepare("SELECT * FROM " + resource + " WHERE id = ?").bind(id).first();
    if (!pre) return bad("Запису не знайдено: його могли видалити", 404);
    const wrongStage = resource === "deals" && await stageError(env, data.stage, pre);
    if (wrongStage) return bad(wrongStage);
    // Причина відмови живе лише у «Відмовлено»: вийшло з нього — її вже немає
    if (resource === "deals" && (data.stage || pre.stage) !== "lost" && (pre.lost_reason || "lost_reason" in data)) data.lost_reason = null;
    // was — поля запису, як їх бачив менеджер: доки він міняв, їх могли змінити деінде. Браузер покаже нинішнє (now) і перепитає
    const other = keys.find((k) => Object.hasOwn(Object(body.was), k) && body.was[k] !== pre[k] && data[k] !== pre[k]);
    if (other) return json({ error: "Це поле тим часом змінили деінде. Оновіть сторінку", changed: other, now: pre[other] }, 409);
    if (resource === "contacts" && !body.allow_duplicate) {
      const same = await duplicatePhone(env, data.phone, pre);
      if (same) return same;
    }
    const err = resource === "deal_items" ? await stock.checkItemUpdate(env, pre, data)
      : resource === "deals" ? await stock.checkDealUpdate(env, pre, data) : null;
    if (err) return bad(err, 409);
    // stock_was — залишок, який бачив менеджер: доки він вписував новий, товар могли продати
    const was = resource === "products" && "stock" in data && body.stock_was !== undefined ? [Number(body.stock_was) || 0] : [];
    // Ціну сайту CRM звіряє з ціною «Складу»: менеджер вписав свою — звіряти вже нема з чим, і «ціна на сайті інша» було б неправдою
    const priced = resource === "deal_items" && "unit_price_minor" in data && data.unit_price_minor !== pre.unit_price_minor;
    // Позицію перевели на інший товар — і собівартість його
    if (resource === "deal_items" && data.slug && data.slug !== pre.slug) data.cost_minor = (await env.DB.prepare("SELECT cost_minor FROM products WHERE slug = ?").bind(data.slug).first() || {}).cost_minor ?? null;
    const values = resource === "contacts" && "phone" in data ? { ...data, phone_key: phoneKey(data.phone) } : priced ? { ...data, client_price_minor: null } : data;
    const sql = "UPDATE " + resource + " SET " + Object.keys(values).map((k) => k + " = ?").join(", ") + " WHERE id = ?" + (was.length ? " AND stock = ?" : "") + " RETURNING *";
    const stmt = env.DB.prepare(sql).bind(...Object.values(values), id, ...was);
    const renamed = resource === "products" && "slug" in data && data.slug !== pre.slug;
    let moved = null; // зміна статусу замовлення (changeStage)
    const stockFail = (e) => { if (stock.isStockError(e)) return false; throw e; };
    const row = resource === "deal_items"
      ? await stock.updateItem(env, pre, data, stmt).catch(stockFail)
      : resource === "products" ? (await stock.stockBatch(env, { reason: "edit" }, [stmt, ...(renamed ? stock.renameStatements(env, id, pre.slug, data.slug) : [])]))[0].results[0]
      : resource === "deals" && data.stage ? (moved = await stock.changeStage(env, pre, data.stage, stmt).catch(stockFail)) && moved.row
      : await stmt.first();
    if (moved && moved.now) return json({ error: "Статус замовлення тим часом змінили деінде. Оновіть сторінку", changed: "stage", now: moved.now.stage }, 409);
    if (row === false) {
      const now = resource === "deal_items" && await env.DB.prepare("SELECT * FROM deal_items WHERE id = ?").bind(id).first();
      return bad(now && await stock.checkItemUpdate(env, now, data, true) || stock.STOCK_ERROR, 409);
    }
    if (!row && was.length) {
      const now = await env.DB.prepare("SELECT stock FROM products WHERE id = ?").bind(id).first();
      if (now) return json({ error: "Залишок тим часом змінився: зараз " + now.stock + ". Перевірте й збережіть ще раз", stock: now.stock }, 409);
    }
    if (!row) return bad("Запису не знайдено: його могли видалити", 404);
    if (resource === "deal_items" && row.taken) await safely("stock", () => stock.notifyLowStock(env, ctx, [row.slug]));
    if (moved && moved.moved) await safely("stock", () => stock.notifyDealLowStock(env, ctx, row));
    if (resource === "deals" && !pre.notified) await safely("order created", () => announceDeal(env, ctx, id));
    const changes = diff(resource, Object.keys(data), pre, row);
    note(env, { changes, skip: !Object.keys(changes).length });
    return json(row);
  }

  if (method === "DELETE") {
    if (!id) return bad("Не вказано номер запису");
    const pre = await env.DB.prepare("SELECT * FROM " + resource + " WHERE id = ?").bind(id).first();
    if (!pre) { note(env, { skip: true }); return json({ ok: true }); } // уже видалено
    const del = env.DB.prepare("DELETE FROM " + resource + " WHERE id = ?").bind(id);
    const changes = diff(resource, RESOURCES[resource], pre, {});
    if (resource === "deal_items") {
      if (!await stock.deleteItem(env, pre)) note(env, { skip: true }); // щойно видалив інший запит
    } else if (resource === "deals") {
      // Посилка без замовлення — лише імʼя й телефон, яких уже ніхто не знеособить
      const [ships] = await stock.deleteDeal(env, pre, [env.DB.prepare("DELETE FROM shipments WHERE deal_id = ? RETURNING number").bind(id), del]);
      if (ships.results.length) changes.number = [ships.results.map((s) => s.number).join(", "), null];
    } else if (resource === "deal_payments") {
      // Оплату не прибираємо, доки її повернення клієнту записане: вийшло б, що повернули більше, ніж отримали
      const gone = await env.DB.prepare("DELETE FROM deal_payments WHERE id = ? AND (amount_minor < 0 OR " + PAID + " >= amount_minor) RETURNING id").bind(id, pre.deal_id).first();
      if (!gone && await env.DB.prepare("SELECT 1 FROM deal_payments WHERE id = ?").bind(id).first()) return bad("Спершу приберіть повернення клієнту: без цієї оплати вийде, що повернули більше, ніж отримали", 409);
      if (!gone) note(env, { skip: true }); // щойно прибрав інший запит
    } else await del.run();
    note(env, { changes });
    return json({ ok: true });
  }

  return bad("Така дія тут не підтримується", 405);
}

const opened = async (env, actor, ip) => {
  await ensureSchema(env, SCHEMA_SQL);
  return actorEnv(env, actor, ip);
};

/* Сповіщення й запис у журнал про нове замовлення з сайту */
async function orderCreated(env, id) {
  const [deals, contacts, items] = (await env.DB.batch([
    env.DB.prepare("SELECT * FROM deals WHERE id = ?").bind(id),
    env.DB.prepare("SELECT * FROM contacts WHERE id = (SELECT contact_id FROM deals WHERE id = ?)").bind(id),
    env.DB.prepare("SELECT * FROM deal_items WHERE deal_id = ?").bind(id),
  ])).map((r) => r.results);
  const deal = deals[0];
  if (!deal) return;
  const details = String(deal.notes || "").replace(/^(Замовлення з сайту|Website order)(\n|$)/, "");
  await Promise.all([
    writeAudit(env, [{ action: "create", entity: "deals", id, changes: diff("deals", RESOURCES.deals, {}, deal) }]),
    sendTelegram(env, orderMessage({ contact: contacts[0], deal, items, details }), "order"),
  ]);
}

/* Сповіщення про лист із форми зв'язку; вимикається разом зі сповіщеннями про повідомлення клієнтів */
async function messageSaved(env, message, known) {
  const s = await getSettings(env);
  if (s.tg_notify_messages !== "0") await sendTelegram(env, contactMessage(message, known), "message", s);
}

/* Код країни від Cloudflare → назва: «UA» → «Україна»; T1 — мережа Tor, XX — невідома */
function countryName(code) {
  if (!code || code === "XX") return null;
  if (code === "T1") return "мережа Tor";
  try { return new Intl.DisplayNames(["uk"], { type: "region" }).of(code); } catch (e) { return code; }
}

/* Усе, що crm-public (публічний, без входу) може зробити з базою: він кличе ці методи через service binding CRM_ORDERS.
   З інтернету їх не викликати. Кожен метод класу доступний crm-public: допоміжне тримати поза класом,
   методів загального вигляду (запит, таблиця, поле) не додавати. */
export class Orders extends WorkerEntrypoint {
  /* Замовлення з кошика → { status, body } */
  async place(order) {
    const env = await opened(this.env, "Сайт");
    const { status, body, dealId } = await placeOrder(env, order);
    if (dealId) this.ctx.waitUntil(safely("order created", () => orderCreated(env, dealId))); // замовлення вже збережене
    return { status, body };
  }

  /* Повідомлення з контактної форми → { status, body } */
  async message(message) {
    const env = await opened(this.env, "Сайт");
    const { status, body, known } = await saveMessage(env, message);
    this.ctx.waitUntil(safely("message saved", () => messageSaved(env, message, known))); // повідомлення вже збережене
    return { status, body };
  }

  /* Спроба зламати форму, яку crm-public уже відхилив: { ip, country (код), provider, form, from, fragment } → журнал дій і Telegram.
     Полів форми тут не буває: у зламника вони вигадані, а якщо перевірка помилилась — це дані покупця, яких із журналу не стерти */
  async attack(a) {
    const text = (v, max) => String(v ?? "").trim().slice(0, max) || null;
    const env = await opened(this.env, "Сайт", text(a.ip, 45));
    const seen = { from: text(a.from, 100), fragment: text(a.fragment, 60), country: countryName(text(a.country, 2)), provider: text(a.provider, 100) };
    const changes = Object.fromEntries(Object.entries(seen).filter(([, v]) => v).map(([k, v]) => [k, [null, v]]));
    const s = await getSettings(env).catch(() => ({})), { token, chatIds } = await tgConfig(env, s); // без налаштувань — лише запис у журнал
    const saved = await writeAttack(env, a.form, changes, s.tg_notify_attacks !== "0" && token && chatIds.length);
    if (saved && saved.tell) {
      this.ctx.waitUntil(sendTelegram(env, attackMessage({ ...seen, form: a.form, ip: env.audit.ip }, saved.hour, ATTACKS_HOUR), "attack", s));
    }
  }

  /* Склад для адмінки поза доменом CRM (токен уже перевірив crm-public) → { status, body }. Те саме, що /api/catalog */
  async catalog(method, search, text) {
    const env = await opened(this.env, "Токен складу");
    const url = new URL("https://crm/api/catalog" + search);
    const request = new Request(url, method === "POST" ? { method, body: text } : undefined);
    const res = await handleCatalog(request, env, url);
    this.ctx.waitUntil(logRequest(env, request, url, res));
    return { status: res.status, body: await res.json() };
  }
}

/* Сторінка CRM виконує лише власні скрипти (за хешем) і файли з цього домену: вставлений у дані клієнта
   <script> чи onclick браузер не запустить. Тому обробники подій — тільки в коді, не атрибутами в розмітці */
let pageHeaders = null;
async function crmHeaders() {
  if (!pageHeaders) {
    const hashes = await scriptHashes(HTML);
    pageHeaders = {
      "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...PAGE_HEADERS,
      "content-security-policy": "default-src 'self'; script-src 'self' " + hashes + "; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' https: data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
    };
  }
  return pageHeaders;
}

/* Те саме для сторінок адмінки: вони в ASSETS, тож хеші рахуються з файла — раз на копію воркера.
   Окремий запит без If-None-Match потрібен і для відповіді 304: браузер оновлює з неї заголовки збереженої сторінки */
const adminPages = new Map();
async function adminPageCsp(env, assetUrl, base) {
  const key = base + assetUrl.pathname;
  if (!adminPages.has(key)) {
    const page = await env.ASSETS.fetch(new Request(assetUrl));
    if (!page.ok) return adminCsp("", base); // сторінки немає: хешів немає, памʼятати нічого
    adminPages.set(key, await adminCsp(await page.text(), base));
  }
  return adminPages.get(key);
}

/* Єдині адреси без входу. Вебхуки Instagram / Telegram: їхні сервери звертаються до crm-public, а він передає запит сюди
   через service binding (повз Access); справжність перевіряється підписом або секретом у messengers.js */
const OPEN = ["/webhook/instagram", "/webhook/telegram", "/webhook/media/"];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const open = OPEN.find((prefix) => url.pathname.startsWith(prefix));
    if (open) {
      // Ліміт щедрий і окремий від /api/: на 429 Telegram і Meta надсилають подію ще раз, а повтор не дублюється.
      // Рахуємо за каналом, а не за повною адресою: інакше перебір /webhook/media/<uuid> ніколи б у нього не вперся
      const over = await overLimit(env.WEBHOOK_LIMIT, request, open);
      if (over) return over;
      try {
        await ensureSchema(env, SCHEMA_SQL);
        return await handleWebhook(request, env, url, ctx);
      } catch (err) {
        console.error("webhook:", err && err.message);
        return new Response("Error", { status: 500 });
      }
    }

    // Решта, разом зі статикою /admin/, — лише для тих, хто увійшов через Cloudflare Access
    const who = await guard(request, env);
    if (who.denied) {
      // Спільний лічильник на всі адреси; несправне налаштування (503) не ховаємо за 429
      return who.denied.status === 403 && await overLimit(env.AUTH_FAIL_LIMIT, request, "auth") || who.denied;
    }
    env = actorEnv(env, who.name, request.headers.get("cf-connecting-ip"));

    // Адмінка сайту: статика з admin/ (binding ASSETS) під префіксом /admin/
    if (url.pathname === "/admin") {
      return Response.redirect(url.origin + "/admin/" + url.search, 301);
    }
    if (url.pathname.startsWith("/admin/") && env.ASSETS && (request.method === "GET" || request.method === "HEAD")) {
      const assetUrl = new URL(request.url);
      // "/index.html" ASSETS перенаправив би на "/", а це вже CRM
      assetUrl.pathname = url.pathname.slice("/admin".length).replace(/^\/index\.html$/, "/");
      const asset = await env.ASSETS.fetch(new Request(assetUrl, request));
      const res = new Response(asset.body, asset);
      for (const [k, v] of Object.entries(PAGE_HEADERS)) res.headers.set(k, v);
      // ASSETS не знає про /admin: «/redector.html» він перенаправляє на «/redector», а там уже CRM
      const to = res.headers.get("location") && new URL(res.headers.get("location"), assetUrl);
      if (to && to.origin === url.origin) res.headers.set("location", "/admin" + to.pathname + to.search);
      const isPage = !/\.[a-z0-9]+$/i.test(assetUrl.pathname) || assetUrl.pathname.endsWith(".html");
      if (isPage) res.headers.set("content-security-policy", await adminPageCsp(env, assetUrl, url.origin + "/admin/"));
      return res;
    }

    if (url.pathname.startsWith("/api/")) {
      if (isForeignWrite(request, url)) return bad("Запит не зі сторінки CRM", 403);
      const over = await overLimit(env.API_LIMIT, request, url.pathname);
      if (over) return over;
      try {
        await ensureSchema(env, SCHEMA_SQL);
        const res = await handleApi(request, env, url, ctx);
        await logRequest(env, request, url, res); // до відповіді: одразу після неї CRM питає в журналу, що змінилося
        return res;
      } catch (err) {
        return dbError(err);
      }
    }

    // Частини інтерфейсу, які CRM довантажує: «Звіти» — при вході в розділ, «Послуги» — коли їх увімкнено, Нова Пошта за токеном — коли її ввімкнено
    const ui = { "/ui/reports.js": REPORTS_UI, "/ui/services.js": SERVICES_UI, "/ui/novaposhta-later.js": NP_LATER_UI }[url.pathname];
    if (ui) {
      return new Response(ui, {
        headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
      });
    }

    ctx.waitUntil(ensureSchema(env, SCHEMA_SQL).then(() => logSession(env, who.since)).catch((e) => console.error("audit:", e && e.message)));
    return new Response(HTML, { headers: await crmHeaders() });
  },

  /* Cron (wrangler.jsonc → triggers.crons): нагадування про завдання, оплати й строки послуг, токен Instagram, журнал дій; статуси ТТН — коли ввімкнено npLater */
  async scheduled(event, env, ctx) {
    env = actorEnv(env, "Система");
    ctx.waitUntil((async () => {
      try {
        await ensureSchema(env, SCHEMA_SQL);
        await npLater(env)?.cronRefresh(env, ctx);
      } catch (err) {
        console.error("cron:", err && err.message);
      }
      try { await remindTasks(env); } catch (err) { console.error("cron tasks:", err && err.message); }
      try { await remindServices(env); } catch (err) { console.error("cron services:", err && err.message); }
      try { await messengersCron(env, ctx); } catch (err) { console.error("cron messengers:", err && err.message); }
      try { await purgeAudit(env); } catch (err) { console.error("cron audit:", err && err.message); }
    })());
  },
};
