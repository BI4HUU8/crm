import HTML from "./index.html";
import REPORTS_UI from "./reports.ui.js";
import SCHEMA_SQL from "./schema.sql";
import { json, bad, isForeignWrite, PAGE_HEADERS, getSettings, saveSettings, publicSettings, SERVER_KEYS, SECRET_KEYS, findContactByPhone, normSku, sameName, money } from "./shared.js";
import { ensureSchema, schemaError } from "./schema.js";
import { tgNotify, tgCheck, tgChats, sendTelegram, orderMessage, sampleOrder } from "./telegram.js";
import { handleNp, handleShipments, cronRefresh } from "./novaposhta.js";
import { handleWebhook, handleMessengersApi, messengersCron } from "./messengers.js";
import { handleReports, exportCsv } from "./reports.js";
import * as stock from "./stock.js";
import { handleCatalog } from "./catalog.js";

const RESOURCES = {
  companies: ["name", "domain", "industry", "notes"],
  contacts: ["first_name", "last_name", "email", "phone", "title", "company_id", "status", "notes",
    "delivery_city", "delivery_warehouse", "delivery_recipient", "delivery_phone"],
  deals: ["title", "company_id", "contact_id", "amount", "currency", "stage", "close_date", "notes", "payment_method", "conversation_id"],
  activities: ["type", "subject", "notes", "contact_id", "deal_id", "due_date", "done"],
  deal_items: ["deal_id", "slug", "name", "quantity", "unit_price_minor"],
  products: ["slug", "name", "price_minor", "stock", "min_stock", "track"],
};

function pick(resource, body) {
  const fields = RESOURCES[resource];
  const out = {};
  for (const f of fields) {
    if (body[f] === undefined) continue;
    let v = body[f];
    if (v === "" || v === null) {
      // Порожнє число у формі — це 0: ці колонки NOT NULL (сума нового замовлення рахується з товарів)
      out[f] = ["amount", "stock", "min_stock"].includes(f) ? 0 : null;
      continue;
    }
    if (["company_id", "contact_id", "deal_id", "conversation_id"].includes(f)) v = Number(v) || null;
    if (f === "amount") v = Number(v) || 0;
    if (f === "quantity") v = Math.max(1, Number(v) || 1);
    if (f === "unit_price_minor" || (f === "price_minor" && resource === "products")) v = Math.max(0, Math.round(Number(v)) || 0);
    if (f === "stock") v = Math.max(0, Math.trunc(Number(v)) || 0);
    if (f === "min_stock") v = Math.max(0, Math.trunc(Number(v)) || 0);
    if (f === "track") v = v === "0" || v === 0 || v === false || v === "false" ? 0 : 1;
    if (f === "done") v = v ? 1 : 0;
    if (f === "slug" && resource === "products") v = String(v).trim();
    out[f] = v;
  }
  return out;
}

const STATS_SQL =
  "SELECT " +
  "(SELECT COUNT(*) FROM contacts) AS contacts, " +
  "(SELECT COUNT(*) FROM companies) AS companies, " +
  "(SELECT COUNT(*) FROM deals WHERE stage = 'new') AS new_deals, " + // головна адмінки
  "(SELECT COUNT(*) FROM deals) AS deals, " +
  "(SELECT COUNT(*) FROM activities) AS activities, " +
  "(SELECT COUNT(*) FROM deal_items) AS deal_items, " +
  "(SELECT COUNT(*) FROM shipments) AS shipments, " +
  "(SELECT COUNT(*) FROM products) AS products, " +
  "(SELECT COUNT(*) FROM products WHERE track = 1 AND stock <= min_stock) AS low_stock, " +
  "(SELECT COUNT(*) FROM conversations) AS conversations, " +
  "(SELECT COUNT(*) FROM conversations WHERE unread > 0) AS unread_msgs, " +
  "(SELECT COALESCE(MAX(id),0) FROM messages) AS last_msg_id, " +
  "(SELECT COALESCE(MAX(id),0) FROM deals) AS last_deal_id";

/* ---------- Пагінація списків ---------- */

/* Скільки записів показувати, вирішує інтерфейс (налаштування list_limit): він гортає сторінками до MAX_LIMIT */
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 1000;

const ORDER_BY = {
  companies: "name COLLATE NOCASE, id",
  products: "name COLLATE NOCASE, id",
  activities: "done ASC, due_date ASC, id DESC",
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
  contacts: "id IN (SELECT contact_id FROM deals WHERE id >= ?)",
};

/* Без цих статусів не працюють нові замовлення з сайту, склад і звіти */
const REQUIRED_STAGES = ["new", "won", "lost"];
function stagesError(raw) {
  let list = null;
  try { list = JSON.parse(raw); } catch (e) { /* нижче */ }
  if (!Array.isArray(list)) return "Некоректний список статусів";
  return REQUIRED_STAGES.every((k) => list.some((s) => s && s.key === k)) ? null : "Статуси «Новий», «Виконані» і «Відмовлено» видаляти не можна";
}

/* Фаза 1: легкий каркас — settings + агрегати. Секрети месенджерів у браузер не йдуть. */
async function shell(env) {
  let statsError = "";
  const [settings, stats] = await Promise.all([
    getSettings(env),
    env.DB.prepare(STATS_SQL).first().catch((e) => { statsError = String((e && e.message) || e); return {}; }),
  ]);
  return { settings: publicSettings(settings), stats: stats || {}, schema_error: schemaError() || statsError };
}

/* Поллінг: три індексні читання (MAX(id) і частковий індекс непрочитаних) — майже нуль рядків */
async function poll(env) {
  const [d, m, u, c] = await env.DB.batch([
    env.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM deals"),
    env.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM messages"),
    env.DB.prepare("SELECT COUNT(*) AS v FROM conversations WHERE unread > 0"),
    env.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM shipments"),
  ]);
  return {
    last_deal_id: d.results[0].v,
    last_msg_id: m.results[0].v,
    unread_msgs: u.results[0].v,
    last_shipment_id: c.results[0].v,
  };
}

/* ---------- Замовлення з сайту ---------- */

/* Отримувач і адреса саме цього замовлення → deals.delivery (JSON). Контакт із тим самим телефоном може бути збережений
   на інше імʼя чи адресу, і публічна форма його не переписує, а посилка має йти тому, хто замовив.
   Дубль — у crm-public/worker.js: міняючи одне, міняйте й інше */
const DELIVERY_KEYS = ["method", "type", "city", "region", "cityRef", "branch", "branchRef", "street", "streetRef", "building", "flat", "address"];
function orderDelivery(buyer, d) {
  const out = { ...buyer };
  for (const k of DELIVERY_KEYS) out[k] = String(d[k] ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  return JSON.stringify(Object.fromEntries(Object.entries(out).filter(([, v]) => v)));
}

async function createOrder(request, env, ctx) {
  const body = await request.json().catch(() => null);
  if (!body || body.website) return bad("Invalid request");
  // Ліміти довжини й кількості — ті самі, що в crm-public (міняючи одне, міняйте й інше)
  const str = (v, max = 500) => (v == null ? "" : String(v).trim().slice(0, max));
  // Однорядкові поля: перенос рядка в імені чи телефоні підробив би рядки сповіщення в Telegram
  const line = (v, max) => str(v == null ? "" : String(v).replace(/\s+/g, " "), max);
  const name = line(body.name, 120);
  const phone = line(body.phone, 40);
  const email = line(body.email, 200) || null;
  if (!name) return bad("name is required");
  if (phone.replace(/\D/g, "").length < 10) return bad("phone must contain at least 10 digits");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad("Некоректний email");
  if (!Array.isArray(body.items) || !body.items.length) return bad("items are required");
  if (body.items.length > 50) return bad("too many items");
  if (body.items.some((i) => !i || typeof i !== "object")) return bad("Некоректна позиція");

  const s = await getSettings(env);

  // Ідемпотентність: повторна відправка того самого orderId не створює дубль.
  const orderId = str(body.orderId, 64);
  const duplicate = async () => {
    const dup = await env.DB.prepare("SELECT id FROM deals WHERE order_id = ?").bind(orderId).first();
    return dup ? json({ reference: String(dup.id), id: dup.id, duplicate: true }, 200) : null;
  };
  if (orderId) {
    const dup = await duplicate();
    if (dup) return dup;
  }

  const parts = name.split(/\s+/);
  const firstName = parts.shift() || "Customer";
  const lastName = parts.join(" ") || null;

  const items = body.items.map((item) => {
    const slug = normSku(str(item.crmId || item.sku || item.id || item.slug, 100));
    return {
      slug,
      name: line(item.title || item.name || item.slug, 300) || null,
      quantity: Math.max(1, Math.min(999, Math.floor(Number(item.quantity)) || 1)),
      fullSlug: str(item.fullSlug || item.url, 500) || null,
      // CRM рахує лише в гривнях: ціні з браузера в іншій валюті не довіряємо (як у crm-public)
      clientPriceMinor: (str(item.currency, 3) || "UAH").toUpperCase() === "UAH"
        ? Math.max(0, Math.round(Number(item.unitPriceMinor)) || 0) : 0,
      unitPriceMinor: 0,
    };
  });
  if (items.some((i) => !i.slug)) return bad("Позиція без ідентифікатора");

  // Ціна — лише зі «Складу», як у crm-public: ціні з браузера не довіряємо, невідомі товари не приймаємо.
  const slugs = [...new Set(items.map((i) => i.slug))];
  const { results: catalog } = await env.DB.prepare(
    "SELECT slug, name, price_minor FROM products WHERE slug IN (" + slugs.map(() => "?").join(",") + ")"
  ).bind(...slugs).all();
  const bySlug = new Map(catalog.map((p) => [p.slug, p]));
  const unknown = items.filter((i) => !bySlug.has(i.slug));
  if (unknown.length) {
    return json({
      error: "Товару вже немає в каталозі: " + [...new Set(unknown.map((i) => i.name || i.slug))].join("; ") + ". Приберіть з кошика або зв'яжіться з нами.",
      unknown_items: unknown.map((i) => i.slug),
    }, 409);
  }
  for (const i of items) {
    const p = bySlug.get(i.slug);
    i.unitPriceMinor = Math.max(0, p.price_minor || 0);
    // Назва — зі «Складу»; якщо на сайті інша, зберігаємо її поруч для звірки
    i.clientName = p.name && i.name && !sameName(i.name, p.name) ? i.name : null;
    i.name = p.name || i.name;
  }

  // Склад: не приймаємо замовлення, якщо товару з обліком не вистачає
  const short = await stock.shortages(env, stock.needFromItems(items));
  if (short.length) {
    return json({ error: stock.shortageText(short), out_of_stock: short.map((p) => ({ slug: p.slug, available: Math.max(0, p.stock) })) }, 409);
  }

  // Кошик просить звірити ціни (checkPrices): клієнт має побачити нову ціну до замовлення (як у crm-public)
  const changed = body.checkPrices ? items.filter((i) => i.clientPriceMinor > 0 && i.clientPriceMinor !== i.unitPriceMinor) : [];
  if (changed.length) {
    return json({
      error: "Ціна змінилася: " + changed.map((i) => (i.name || i.slug) + " — " + money(i.unitPriceMinor / 100) + " грн").join("; ") +
        ". Перевірте суму й надішліть замовлення ще раз.",
      price_changed: changed.map((i) => ({ index: items.indexOf(i), crmId: i.slug, unitPriceMinor: i.unitPriceMinor })),
    }, 409);
  }

  const amountMinor = items.reduce((sum, item) => sum + item.quantity * item.unitPriceMinor, 0);
  const currency = "UAH";

  const d = body.delivery && typeof body.delivery === "object" ? body.delivery : {};
  const pay = body.payment && typeof body.payment === "object" ? body.payment : {};
  const dCity = line(d.city);
  const dBranch = line(d.branch);
  const dAddress = line(d.address);
  const savedCity = [dCity, line(d.region)].filter(Boolean).join(", "); // з областю: однойменних сіл багато
  const messenger = line(body.messenger);
  const messengerContact = line(body.messengerContact);
  const payMethod = line(pay.method) || null;
  const delivery = orderDelivery({ name, phone, email }, d);

  const details = [
    orderId && "orderId: " + orderId,
    messenger && "Месенджер: " + messenger + (messengerContact ? " (" + messengerContact + ")" : ""),
    (line(d.method) || dCity || dBranch || dAddress) &&
      "Доставка: " + [line(d.method), dCity, line(d.region), dBranch, dAddress].filter(Boolean).join(", "),
    payMethod && "Оплата: " + payMethod,
    // Якщо окремих полів немає, уся інформація лежить у текстовому notes
    !body.delivery && !body.payment && str(body.notes, 2000) && str(body.notes, 2000),
    str(body.source) && "Джерело: " + str(body.source),
  ].filter(Boolean).join("\n");

  // Контакт з тим самим телефоном (у будь-якому форматі) використовуємо повторно — друга покупка
  let contact = await findContactByPhone(env, phone);
  if (contact) {
    // Як у crm-public: наявні дані контакта не перезаписуємо, лише заповнюємо порожні поля
    contact = await env.DB.prepare(
      "UPDATE contacts SET email=COALESCE(NULLIF(email,''),?), " +
      "delivery_city=COALESCE(NULLIF(delivery_city,''),NULLIF(?,'')), " +
      "delivery_warehouse=COALESCE(NULLIF(delivery_warehouse,''),NULLIF(?,'')), " +
      "delivery_recipient=COALESCE(NULLIF(delivery_recipient,''),?), " +
      "delivery_phone=COALESCE(NULLIF(delivery_phone,''),?) WHERE id=? RETURNING *"
    ).bind(email, savedCity, dBranch, name, phone, contact.id).first();
  } else {
    contact = await env.DB.prepare(
      "INSERT INTO contacts (first_name,last_name,email,phone,status,notes,delivery_city,delivery_warehouse,delivery_recipient,delivery_phone) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING *"
    ).bind(firstName, lastName, email, phone, "lead", "Created from web order",
      savedCity || null, dBranch || null, name, phone).first();
  }

  const title = items.length === 1 ? items[0].name || items[0].slug : "Web order (" + items.length + " items)";
  let deal;
  try {
    deal = await env.DB.prepare(
      "INSERT INTO deals (title,contact_id,amount,currency,stage,notes,payment_method,order_id,delivery) VALUES (?,?,?,?,?,?,?,?,?) RETURNING *"
    ).bind(title, contact.id, amountMinor / 100, currency, "new", "Website order\n" + details, payMethod, orderId || null, delivery).first();
  } catch (e) {
    // Одночасна повторна відправка: унікальний індекс по order_id не дав створити дубль
    if (orderId && /UNIQUE/i.test(String(e.message || e))) {
      const dup = await duplicate();
      if (dup) return dup;
    }
    throw e;
  }

  // Склад тут не чіпаємо: товар списується, коли замовлення виходить зі статусу «Новий» (stock.js).
  try {
    await env.DB.batch([
      ...items.map((item) =>
        env.DB.prepare("INSERT INTO deal_items (deal_id,slug,name,quantity,unit_price_minor,crm_id,full_slug,client_price_minor,client_name) VALUES (?,?,?,?,?,?,?,?,?)")
          .bind(deal.id, item.slug, item.name, item.quantity, item.unitPriceMinor, item.slug, item.fullSlug, item.clientPriceMinor > 0 ? item.clientPriceMinor : null, item.clientName)
      ),
    ]);
  } catch (e) {
    await env.DB.prepare("DELETE FROM deals WHERE id = ?").bind(deal.id).run().catch(() => {});
    throw e;
  }

  // Завдання при створенні замовлення НЕ створюється — додається вручну кнопкою «+ Створити завдання»
  const payload = { contact, deal, items: items.map((i) => ({ ...i, unit_price_minor: i.unitPriceMinor })), details };
  tgNotify(env, ctx, orderMessage(payload), "order", s);

  // Фронтенд бере номер з reference / orderNumber / number / id
  return json({ reference: String(deal.id), id: deal.id, contact, deal, items }, 201);
}

/* ---------- Маршрутизація ---------- */

const safely = async (label, fn) => {
  try { await fn(); } catch (e) { console.error(label + ":", e && e.message); }
};

async function handleApi(request, env, url, ctx) {
  const parts = url.pathname.split("/").filter(Boolean);
  const resource = parts[1];
  const method = request.method;

  if (resource === "orders" && method === "POST") return createOrder(request, env, ctx);
  if (resource === "catalog") return handleCatalog(request, env, url); // склад для адмінки сайту (/admin/)
  if (resource === "shell") return json(await shell(env));
  if (resource === "poll") return json(await poll(env));
  if (resource === "reports" && method === "GET") return handleReports(env, url);
  if (resource === "export" && method === "GET") return exportCsv(env, url);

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
    return bad("Unknown Telegram action", 404);
  }

  if (resource === "np") return handleNp(request, env, url, parts, ctx);
  if (resource === "shipments") return handleShipments(request, env, url, parts, ctx, pageParams);
  if (resource === "conversations" || resource === "messengers") return handleMessengersApi(request, env, url, parts);

  if (resource === "settings") {
    if (method === "GET") return json(publicSettings(await getSettings(env)));
    if (method === "PUT" || method === "POST" || method === "PATCH") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return bad("Invalid JSON");
      const values = {};
      for (const [k, v] of Object.entries(body)) {
        if (SERVER_KEYS.includes(k)) continue;
        // `<key>_set` — лише ознака з publicSettings, не налаштування; порожній секрет = «не змінювати»
        if (k.endsWith("_set") && SECRET_KEYS.includes(k.slice(0, -4))) continue;
        if (SECRET_KEYS.includes(k) && !String(v ?? "").trim()) continue;
        values[k] = v;
      }
      if (values.stages !== undefined) {
        const err = stagesError(values.stages);
        if (err) return bad(err);
      }
      // Новий токен — старі строк дії та назва бота вже не про нього
      if (values.ig_token) Object.assign(values, { ig_token_until: "", ig_refresh_at: "" });
      if (values.tgc_token) Object.assign(values, { tgc_username: "", tgc_name: "" });
      await saveSettings(env, values);
      return json(publicSettings(await getSettings(env)));
    }
    return bad("Method not allowed", 405);
  }

  if (resource === "products" && parts[2] === "import" && method === "POST") {
    return json({ ok: true, added: await stock.importProductsFromOrders(env) });
  }

  if (!RESOURCES[resource]) return bad("Unknown resource", 404);

  const id = parts[2] ? Number(parts[2]) : null;

  if (method === "GET") {
    const { limit, offset, fromDeal, before } = pageParams(url);
    const related = fromDeal && FROM_DEAL[resource];
    const { results } = await env.DB.prepare(
      "SELECT * FROM " + resource + (related ? " WHERE " + related + " AND id < ?" : "") + " ORDER BY " + orderBy(resource) + " LIMIT ? OFFSET ?"
    ).bind(...(related ? [fromDeal, before] : []), limit, offset).all();
    return json(results);
  }

  if (method === "POST") {
    const body = await request.json().catch(() => null);
    if (!body) return bad("Invalid JSON");
    const data = pick(resource, body);
    if (resource === "deal_items") await stock.fillItemFromProduct(env, data);
    const keys = Object.keys(data);
    if (!keys.length) return bad("No fields provided");
    if (resource === "deal_items") {
      if (!data.deal_id) return bad("Не вказано замовлення");
      const err = await stock.checkItemCreate(env, data);
      if (err) return bad(err, 409);
    }
    let row;
    if (resource === "products" && !data.slug) {
      // ID не вказано — видаємо наступний короткий числовий: 1, 2, 3, … (автоінкремент за максимумом).
      // Якщо одночасний запит узяв той самий номер, унікальний індекс відхилить вставку — пробуємо ще раз.
      keys.splice(0, keys.length, ...keys.filter((k) => k !== "slug")); // порожній slug (null) не передаємо
      const cols = ["slug", ...keys];
      const nextSku = "COALESCE((SELECT MAX(CAST(slug AS INTEGER)) FROM products WHERE slug NOT GLOB '*[^0-9]*'), 0) + 1";
      const sql = "INSERT INTO products (" + cols.join(",") + ") VALUES (" + [nextSku, ...keys.map(() => "?")].join(",") + ") RETURNING *";
      for (let attempt = 0; !row; attempt++) {
        try {
          row = await env.DB.prepare(sql).bind(...keys.map((k) => data[k])).first();
        } catch (e) {
          if (attempt >= 3 || !/UNIQUE/i.test(String(e.message || e))) throw e;
        }
      }
    } else {
      const sql = "INSERT INTO " + resource + " (" + keys.join(",") + ") VALUES (" + keys.map(() => "?").join(",") + ") RETURNING *";
      const stmt = env.DB.prepare(sql).bind(...keys.map((k) => data[k]));
      row = resource === "deal_items"
        ? (await env.DB.batch([stmt, stock.dealAmountStatement(env, data.deal_id)]))[0].results[0]
        : await stmt.first();
    }

    // Нове замовлення з CRM — сповіщення в Telegram (на сервері, не залежить від відкритого браузера)
    if (resource === "deals" && row) {
      const contact = row.contact_id
        ? await env.DB.prepare("SELECT * FROM contacts WHERE id = ?").bind(row.contact_id).first()
        : null;
      const itemsRes = await env.DB.prepare("SELECT * FROM deal_items WHERE deal_id = ?").bind(row.id).all();
      tgNotify(env, ctx, orderMessage({ contact, deal: row, items: (itemsRes && itemsRes.results) || [] }), "order");
    }
    if (resource === "deal_items" && row) await safely("stock", () => stock.onItemCreated(env, ctx, row));

    return json(row, 201);
  }

  if (method === "PUT" || method === "PATCH") {
    if (!id) return bad("Missing id");
    const body = await request.json().catch(() => null);
    if (!body) return bad("Invalid JSON");
    const data = pick(resource, body);
    const keys = Object.keys(data);
    if (!keys.length) return bad("No fields provided");
    if (resource === "products" && "slug" in data && !data.slug) return bad("Вкажіть ID товару");
    const pre = resource === "deal_items" || resource === "deals"
      ? await env.DB.prepare("SELECT * FROM " + resource + " WHERE id = ?").bind(id).first()
      : null;
    if (pre) {
      const err = resource === "deal_items"
        ? await stock.checkItemUpdate(env, pre, data)
        : await stock.checkDealUpdate(env, pre, data);
      if (err) return bad(err, 409);
    }
    const sql = "UPDATE " + resource + " SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ? RETURNING *";
    const stmt = env.DB.prepare(sql).bind(...keys.map((k) => data[k]), id);
    // Кількість або ціна позиції змінилась — разом із нею міняється й сума замовлення
    const reprice = pre && resource === "deal_items" && ("quantity" in data || "unit_price_minor" in data);
    // Зміна статусу і склад — одним пакетом: не вистачило товару (одночасне замовлення) — статус теж не міняється
    const moves = pre && resource === "deals" ? stock.stageStockStatements(env, pre, data.stage) : [];
    const stockFail = (e) => { if (stock.isStockError(e)) return false; throw e; };
    const row = reprice
      ? (await env.DB.batch([stmt, stock.dealAmountStatement(env, pre.deal_id)]))[0].results[0]
      : moves.length ? await env.DB.batch([...moves, stmt]).then((r) => r[moves.length].results[0], stockFail)
      : await stmt.first();
    if (row === false) return bad(stock.STOCK_ERROR, 409);
    if (!row) return bad("Not found", 404);
    if (pre && resource === "deal_items") await safely("stock", () => stock.onItemUpdated(env, ctx, pre, row));
    if (moves.length) await safely("stock", () => stock.notifyDealLowStock(env, ctx, row));
    return json(row);
  }

  if (method === "DELETE") {
    if (!id) return bad("Missing id");
    if (resource === "deals") await safely("stock", () => stock.beforeDealDelete(env, id));
    const pre = resource === "deal_items"
      ? await env.DB.prepare("SELECT * FROM deal_items WHERE id = ?").bind(id).first()
      : null;
    const del = env.DB.prepare("DELETE FROM " + resource + " WHERE id = ?").bind(id);
    if (pre) await env.DB.batch([del, stock.dealAmountStatement(env, pre.deal_id)]);
    else await del.run();
    if (pre) await safely("stock", () => stock.onItemDeleted(env, pre));
    return json({ ok: true });
  }

  return bad("Method not allowed", 405);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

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
      return res;
    }

    // Вебхуки Instagram / Telegram: їхні сервери звертаються до crm-public, а він передає запит сюди
    // через service binding (повз Access); справжність перевіряється підписом або секретом у messengers.js
    if (url.pathname.startsWith("/webhook/")) {
      try {
        await ensureSchema(env, SCHEMA_SQL);
        return await handleWebhook(request, env, url, ctx);
      } catch (err) {
        console.error("webhook:", err && err.message);
        return new Response("Error", { status: 500 });
      }
    }

    if (url.pathname.startsWith("/api/")) {
      if (isForeignWrite(request, url)) return bad("Запит не зі сторінки CRM", 403);
      try {
        await ensureSchema(env, SCHEMA_SQL);
        return await handleApi(request, env, url, ctx);
      } catch (err) {
        return json({ error: String(err.message || err) }, 500);
      }
    }

    // Інтерфейс «Звітів»: CRM довантажує його при вході в розділ
    if (url.pathname === "/ui/reports.js") {
      return new Response(REPORTS_UI, {
        headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
      });
    }

    return new Response(HTML, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...PAGE_HEADERS },
    });
  },

  /* Cron (wrangler.jsonc → triggers.crons): автооновлення статусів ТТН */
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        await ensureSchema(env, SCHEMA_SQL);
        await cronRefresh(env, ctx);
      } catch (err) {
        console.error("cron:", err && err.message);
      }
      try { await messengersCron(env, ctx); } catch (err) { console.error("cron messengers:", err && err.message); }
    })());
  },
};
