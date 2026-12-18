import HTML from "./index.html";

const RESOURCES = {
  companies: ["name", "domain", "industry", "notes"],
  contacts: ["first_name", "last_name", "email", "phone", "title", "company_id", "status", "notes",
    "delivery_city", "delivery_warehouse", "delivery_recipient", "delivery_phone"],
  deals: ["title", "company_id", "contact_id", "amount", "currency", "stage", "close_date", "notes"],
  activities: ["type", "subject", "notes", "contact_id", "deal_id", "due_date", "done"],
  deal_items: ["deal_id", "slug", "name", "quantity", "unit_price_minor"],
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "Content-Type,Accept",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
  });

const bad = (message, status = 400) => json({ error: message }, status);

function pick(resource, body) {
  const fields = RESOURCES[resource];
  const out = {};
  for (const f of fields) {
    if (body[f] === undefined) continue;
    let v = body[f];
    if (v === "" || v === null) {
      out[f] = null;
      continue;
    }
    if (["company_id", "contact_id", "deal_id"].includes(f)) v = Number(v) || null;
    if (f === "amount") v = Number(v) || 0;
    if (f === "quantity") v = Math.max(1, Number(v) || 1);
    if (f === "unit_price_minor") v = Math.max(0, Number(v) || 0);
    if (f === "done") v = v ? 1 : 0;
    out[f] = v;
  }
  return out;
}

async function getSettings(env) {
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
    const out = {};
    for (const row of results) out[row.key] = row.value;
    return out;
  } catch (e) {
    return {};
  }
}

/* ---------- Нова Пошта ---------- */

const NP_URL = "https://api.novaposhta.ua/v2.0/json/";

async function npCall(token, modelName, calledMethod, methodProperties) {
  const res = await fetch(NP_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: token, modelName, calledMethod, methodProperties }),
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new Error("Нова Пошта: некоректна відповідь");
  return data;
}

const npError = (data) => {
  const errs = (data && data.errors) || [];
  return errs.length ? errs.join("; ") : "Помилка Нової Пошти";
};

async function npTrackOne(token, number) {
  const data = await npCall(token, "TrackingDocument", "getStatusDocuments", {
    Documents: [{ DocumentNumber: String(number).trim() }],
  });
  if (!data.success) throw new Error(npError(data));
  const d = (data.data || [])[0];
  if (!d) return null;
  return {
    number: d.Number || String(number).trim(),
    status: d.Status || "",
    status_code: d.StatusCode || "",
    city: d.CityRecipient || "",
    warehouse: d.WarehouseRecipient || "",
    recipient: d.RecipientFullName || "",
    phone: d.RecipientPhone || "",
    cost: Number(d.DocumentCost) || 0,
    date: d.RecipientDateTime || d.ScheduledDeliveryDate || "",
  };
}

/* Гарячий шлях: рівно один ідемпотентний round-trip на ізолят.
   Міграції колонок (ALTER TABLE contacts ADD COLUMN ...) звідси прибрані —
   вони виконуються окремо, див. migrations/001_contact_delivery_columns.sql. */
let schemaReady = null;
function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS shipments (" +
      "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
      "deal_id INTEGER, contact_id INTEGER, " +
      "number TEXT NOT NULL, status TEXT, status_code TEXT, " +
      "city TEXT, warehouse TEXT, recipient TEXT, phone TEXT, " +
      "cost REAL, raw TEXT, " +
      "created_at TEXT DEFAULT CURRENT_TIMESTAMP, " +
      "updated_at TEXT DEFAULT CURRENT_TIMESTAMP)"
    ).run().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

async function listShipments(env, limit = DEFAULT_LIMIT, offset = 0) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM shipments ORDER BY id DESC LIMIT ? OFFSET ?"
  ).bind(limit, offset).all();
  return results;
}

/* Запис посилки в БД + збереження адреси доставки в контакті */
async function persistShipment(env, data) {
  const number = String(data.number).trim();
  const city = data.city || null;
  const warehouse = data.warehouse || null;
  const recipient = data.recipient || null;
  const phone = data.phone || null;
  const tracked = data.tracked || null;
  const status = tracked ? tracked.status : null;
  const statusCode = tracked ? tracked.status_code : null;
  const raw = JSON.stringify(tracked || {});

  const existing = await env.DB.prepare("SELECT * FROM shipments WHERE number = ?").bind(number).first();
  let row;
  if (existing) {
    row = await env.DB.prepare(
      "UPDATE shipments SET deal_id=?, contact_id=?, status=?, status_code=?, city=?, warehouse=?, recipient=?, phone=?, raw=?, updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING *"
    ).bind(
      Number(data.deal_id) || existing.deal_id,
      Number(data.contact_id) || existing.contact_id,
      status, statusCode, city, warehouse, recipient, phone, raw, existing.id
    ).first();
  } else {
    row = await env.DB.prepare(
      "INSERT INTO shipments (deal_id,contact_id,number,status,status_code,city,warehouse,recipient,phone,raw) VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING *"
    ).bind(
      Number(data.deal_id) || null, Number(data.contact_id) || null,
      number, status, statusCode, city, warehouse, recipient, phone, raw
    ).first();
  }

  const contactId = Number(data.contact_id) || (row && row.contact_id);
  if (contactId && (city || warehouse || recipient || phone)) {
    await env.DB.prepare(
      "UPDATE contacts SET " +
      "delivery_city=COALESCE(NULLIF(?,''),delivery_city), " +
      "delivery_warehouse=COALESCE(NULLIF(?,''),delivery_warehouse), " +
      "delivery_recipient=COALESCE(NULLIF(?,''),delivery_recipient), " +
      "delivery_phone=COALESCE(NULLIF(?,''),delivery_phone) WHERE id=?"
    ).bind(city || "", warehouse || "", recipient || "", phone || "", contactId).run();
  }

  return row;
}

async function saveShipment(request, env) {
  const body = await request.json().catch(() => null);
  if (!body || !body.number) return bad("Вкажіть номер посилки");
  const number = String(body.number).trim();
  const token = (await getSettings(env)).np_token || "";

  let tracked = null;
  let trackError = null;
  if (token) {
    try { tracked = await npTrackOne(token, number); }
    catch (e) { trackError = e.message; }
  }

  const row = await persistShipment(env, {
    deal_id: body.deal_id,
    contact_id: body.contact_id,
    number,
    city: body.city || (tracked && tracked.city),
    warehouse: body.warehouse || (tracked && tracked.warehouse),
    recipient: body.recipient || (tracked && tracked.recipient),
    phone: body.phone || (tracked && tracked.phone),
    tracked,
  });

  return json({ shipment: row, tracked, error: trackError }, 201);
}

/* ---------- Довідники Нової Пошти ---------- */

async function npCities(env, q) {
  const token = (await getSettings(env)).np_token || "";
  if (!token) throw new Error("Не задано API-токен Нової Пошти");
  const data = await npCall(token, "Address", "getCities", { FindByString: q, Limit: 20 });
  if (!data.success) throw new Error(npError(data));
  return (data.data || []).map((c) => ({
    ref: c.Ref,
    name: c.Description || "",
    area: c.AreaDescription || "",
  }));
}

async function npWarehouses(env, cityRef, q) {
  const token = (await getSettings(env)).np_token || "";
  if (!token) throw new Error("Не задано API-токен Нової Пошти");
  const data = await npCall(token, "Address", "getWarehouses", {
    CityRef: cityRef,
    FindByString: q || "",
    Limit: 50,
    Page: 1,
  });
  if (!data.success) throw new Error(npError(data));
  return (data.data || []).map((w) => ({
    ref: w.Ref,
    name: w.Description || "",
    number: w.Number || "",
  }));
}

/* Автовизначення контрагента-відправника з кабінету */
async function npResolveSender(env) {
  const token = (await getSettings(env)).np_token || "";
  if (!token) throw new Error("Не задано API-токен Нової Пошти");
  const cp = await npCall(token, "Counterparty", "getCounterparties", {
    CounterpartyProperty: "Sender",
    Page: 1,
  });
  if (!cp.success) throw new Error(npError(cp));
  const sender = (cp.data || [])[0];
  if (!sender) throw new Error("У кабінеті Нової Пошти не знайдено жодного відправника");
  const contacts = await npCall(token, "Counterparty", "getCounterpartyContactPersons", {
    Ref: sender.Ref,
    Page: 1,
  });
  const contact = (contacts.data || [])[0];
  return {
    counterparty_ref: sender.Ref,
    counterparty_name: sender.Description || "",
    contact_ref: contact ? contact.Ref : "",
    contact_name: contact ? contact.Description || "" : "",
  };
}

const npPhone = (v) => {
  let d = String(v || "").replace(/[^\d]/g, "");
  if (d.length === 10) d = "38" + d;
  if (d.length === 11 && d[0] === "0") d = "3" + d;
  return d;
};

/* Створення накладної (InternetDocument.save) */
async function npCreateTtn(env, body) {
  const token = (await getSettings(env)).np_token || "";
  if (!token) return { error: "Не задано API-токен Нової Пошти" };

  let s = {};
  try { s = JSON.parse((await getSettings(env)).np_sender || "{}"); } catch (e) { s = {}; }
  if (!s.city_ref || !s.warehouse_ref || !s.counterparty_ref || !s.contact_ref) {
    return { error: "Спочатку налаштуйте відправника: Налаштування → Нова Пошта → Відправник" };
  }

  const firstName = String(body.first_name || "").trim();
  const lastName = String(body.last_name || "").trim();
  const phone = npPhone(body.phone);
  if (!lastName) return { error: "Вкажіть прізвище отримувача" };
  if (phone.length < 12) return { error: "Вкажіть коректний телефон отримувача (380…)" };
  if (!body.city_ref) return { error: "Оберіть місто отримувача" };
  if (!body.warehouse_ref) return { error: "Оберіть відділення отримувача" };

  // 1. Контрагент-отримувач (створюється автоматично)
  const cp = await npCall(token, "Counterparty", "save", {
    FirstName: firstName || lastName,
    MiddleName: "",
    LastName: lastName,
    Phone: phone,
    Email: String(body.email || ""),
    CounterpartyType: "PrivatePerson",
    CounterpartyProperty: "Recipient",
  });
  if (!cp.success) return { error: npError(cp) };
  const rec = (cp.data || [])[0];
  if (!rec || !rec.Ref) return { error: "Не вдалося створити отримувача" };
  const recContact = rec.ContactPerson && (rec.ContactPerson.data || [])[0];

  // 2. Накладна
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const dt = pad(now.getDate()) + "." + pad(now.getMonth() + 1) + "." + now.getFullYear();

  const cost = Math.max(1, Number(body.cost) || 500);
  const props = {
    PayerType: s.payer_type || "Sender",
    PaymentMethod: s.payment_method || "Cash",
    DateTime: dt,
    CargoType: "Cargo",
    Weight: String(Number(body.weight) || Number(s.weight) || 0.5),
    ServiceType: "WarehouseWarehouse",
    SeatsAmount: String(Number(body.seats) || Number(s.seats) || 1),
    Description: String(body.description || s.description || "Товари"),
    Cost: String(cost),
    CitySender: s.city_ref,
    Sender: s.counterparty_ref,
    SenderAddress: s.warehouse_ref,
    ContactSender: s.contact_ref,
    SendersPhone: npPhone(s.phone),
    CityRecipient: body.city_ref,
    Recipient: rec.Ref,
    RecipientAddress: body.warehouse_ref,
    ContactRecipient: recContact ? recContact.Ref : "",
    RecipientsPhone: phone,
    NewAddress: "1",
  };

  const doc = await npCall(token, "InternetDocument", "save", props);
  if (!doc.success) return { error: npError(doc) };
  const created = (doc.data || [])[0];
  if (!created || !created.IntDocNumber) return { error: "Нова Пошта не повернула номер накладної" };

  return {
    number: created.IntDocNumber,
    ref: created.Ref,
    cost: Number(created.Cost) || cost,
    city: body.city_name || "",
    warehouse: body.warehouse_name || "",
    recipient: [firstName, lastName].filter(Boolean).join(" "),
    phone,
  };
}

async function refreshShipment(env, id) {
  const token = (await getSettings(env)).np_token || "";
  if (!token) return bad("Не задано API-токен Нової Пошти");
  const row = await env.DB.prepare("SELECT * FROM shipments WHERE id = ?").bind(id).first();
  if (!row) return bad("Not found", 404);
  const t = await npTrackOne(token, row.number);
  if (!t) return bad("Номер не знайдено");
  const updated = await env.DB.prepare(
    "UPDATE shipments SET status=?, status_code=?, " +
    "city=COALESCE(NULLIF(?,''),city), warehouse=COALESCE(NULLIF(?,''),warehouse), " +
    "recipient=COALESCE(NULLIF(?,''),recipient), raw=?, updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING *"
  ).bind(t.status, t.status_code, t.city, t.warehouse, t.recipient, JSON.stringify(t), id).first();
  return json(updated);
}

const STATS_SQL =
  "SELECT " +
  "(SELECT COUNT(*) FROM contacts) AS contacts, " +
  "(SELECT COUNT(*) FROM companies) AS companies, " +
  "(SELECT COUNT(*) FROM deals WHERE stage NOT IN ('won','lost')) AS open_deals, " +
  "(SELECT COALESCE(SUM(amount),0) FROM deals WHERE stage NOT IN ('won','lost')) AS pipeline, " +
  "(SELECT COALESCE(SUM(amount),0) FROM deals WHERE stage = 'won') AS won, " +
  "(SELECT COUNT(*) FROM activities WHERE done = 0) AS open_tasks, " +
  "(SELECT COUNT(*) FROM deals) AS deals, " +
  "(SELECT COUNT(*) FROM activities) AS activities, " +
  "(SELECT COUNT(*) FROM deal_items) AS deal_items, " +
  "(SELECT COUNT(*) FROM shipments) AS shipments, " +
  "(SELECT COALESCE(MAX(id),0) FROM deals) AS last_deal_id";

/* ---------- Пагінація списків ---------- */

const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 1000;

/* Порядок сортування зберігає ту саму семантику, що була в bootstrap() */
const ORDER_BY = {
  companies: "name COLLATE NOCASE",
  activities: "done ASC, due_date ASC, id DESC",
};
const orderBy = (resource) => ORDER_BY[resource] || "id DESC";

function pageParams(url) {
  const rawLimit = Number(url.searchParams.get("limit"));
  const rawOffset = Number(url.searchParams.get("offset"));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.min(Math.floor(rawLimit), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
  return { limit, offset };
}

/* ---------- Фаза 1: легкий каркас ---------- */

/* Фіксована вартість CPU: settings + агрегати. Не залежить від кількості рядків. */
async function shell(env) {
  const [settings, stats] = await Promise.all([
    getSettings(env),
    env.DB.prepare(STATS_SQL).first(),
  ]);
  return { settings, stats: stats || {} };
}

/* ЗАСТАРІЛЕ: тягне всю базу одним JSON. Залишено лише як сумісність зі старим
   index.html у кеші. Після виїзду нового фронтенду ендпоінт можна видалити. */
async function bootstrap(env) {
  const [companies, contacts, deals, activities, deal_items, shipments, settings, stats] = await Promise.all([
    env.DB.prepare("SELECT * FROM companies ORDER BY name COLLATE NOCASE").all(),
    env.DB.prepare("SELECT * FROM contacts ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM deals ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM activities ORDER BY done ASC, due_date ASC, id DESC").all(),
    env.DB.prepare("SELECT * FROM deal_items ORDER BY id").all(),
    env.DB.prepare("SELECT * FROM shipments ORDER BY id DESC").all(),
    getSettings(env),
    env.DB.prepare(STATS_SQL).first(),
  ]);
  return {
    companies: companies.results,
    contacts: contacts.results,
    deals: deals.results,
    activities: activities.results,
    deal_items: deal_items.results,
    shipments: shipments.results,
    settings,
    stats,
  };
}

/* ---------- Сповіщення в Telegram ---------- */

const tgEsc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const money = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
};

async function tgConfig(env) {
  const s = await getSettings(env);
  return { token: String(s.tg_token || "").trim(), chatId: String(s.tg_chat_id || "").trim() };
}

async function sendTelegram(env, text) {
  const { token, chatId } = await tgConfig(env);
  if (!token) return { ok: false, error: "Не задано токен бота" };
  if (!chatId) return { ok: false, error: "Не задано chat_id" };
  try {
    const res = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) return { ok: false, error: (data && data.description) || ("HTTP " + res.status) };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

function orderMessage({ contact, deal, items, details }) {
  const name = [contact && contact.first_name, contact && contact.last_name].filter(Boolean).join(" ") || "—";
  const lines = (items || []).map((i) =>
    "• " + tgEsc(i.name || i.slug || "—") + " × " + (Number(i.quantity) || 0) +
    " — " + money(((Number(i.quantity) || 0) * (Number(i.unit_price_minor) || 0)) / 100) + " ₴"
  );
  return "🛒 <b>Нове замовлення #" + deal.id + "</b>\n" +
    tgEsc(deal.title || "") + "\n\n" +
    "👤 " + tgEsc(name) + "\n" +
    (contact && contact.phone ? "📞 " + tgEsc(contact.phone) + "\n" : "") +
    (contact && contact.email ? "✉️ " + tgEsc(contact.email) + "\n" : "") +
    (lines.length ? "\n" + lines.join("\n") + "\n" : "") +
    (details ? "\n" + tgEsc(details.replace(/^orderId: .*\n?/m, "")) + "\n" : "") +
    "\n💰 <b>" + money(deal.amount) + " ₴</b>";
}

async function notifyTelegram(env, order) {
  try {
    const { token, chatId } = await tgConfig(env);
    if (!token || !chatId) return { ok: false, error: "not_configured" };
    return await sendTelegram(env, orderMessage(order));
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

/* Чати, які писали боту — щоб не шукати chat_id вручну */
async function tgChats(env) {
  const { token } = await tgConfig(env);
  if (!token) return { ok: false, error: "Не задано токен бота", chats: [] };
  try {
    const res = await fetch("https://api.telegram.org/bot" + token + "/getUpdates?limit=100");
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) return { ok: false, error: (data && data.description) || ("HTTP " + res.status), chats: [] };
    const seen = new Map();
    for (const u of data.result || []) {
      const msg = u.message || u.channel_post || u.edited_message;
      const chat = msg && msg.chat;
      if (!chat) continue;
      const title = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(" ") || chat.username || String(chat.id);
      seen.set(String(chat.id), { id: String(chat.id), title, type: chat.type });
    }
    return { ok: true, chats: Array.from(seen.values()) };
  } catch (e) {
    return { ok: false, error: String(e.message || e), chats: [] };
  }
}

async function createOrder(request, env, ctx) {
  const body = await request.json().catch(() => null);
  if (!body || body.website) return bad("Invalid request");
  const str = (v) => (v == null ? "" : String(v).trim());
  const name = str(body.name);
  const phone = str(body.phone);
  const email = str(body.email) || null;
  if (!name) return bad("name is required");
  if (phone.replace(/\D/g, "").length < 10) return bad("phone must contain at least 10 digits");
  if (!Array.isArray(body.items) || !body.items.length) return bad("items are required");

  // Ідемпотентність: повторна відправка того самого orderId не створює дубль.
  const orderId = str(body.orderId).slice(0, 64);
  if (orderId) {
    const dup = await env.DB.prepare("SELECT id FROM deals WHERE notes LIKE ? LIMIT 1")
      .bind("%orderId: " + orderId + "%").first();
    if (dup) return json({ reference: String(dup.id), id: dup.id, duplicate: true }, 200);
  }

  const parts = name.split(/\s+/);
  const firstName = parts.shift() || "Customer";
  const lastName = parts.join(" ") || null;

  // Ціни приходять із браузера. Каталогу на сервері немає, тому лише санітизуємо;
  // для перерахунку за каталогом (і 409 «ціна змінилася») потрібне джерело цін.
  const items = body.items.map((item) => ({
    slug: str(item.slug) || null,
    name: str(item.title || item.name || item.slug) || null,
    quantity: Math.max(1, Math.floor(Number(item.quantity)) || 1),
    unitPriceMinor: Math.max(0, Math.round(Number(item.unitPriceMinor)) || 0),
    currency: str(item.currency),
  }));
  const amountMinor = items.reduce((sum, item) => sum + item.quantity * item.unitPriceMinor, 0);
  const currency = items.find((i) => i.currency)?.currency
    || str(body.totals && body.totals[0] && body.totals[0].currency) || "UAH";

  const d = body.delivery && typeof body.delivery === "object" ? body.delivery : {};
  const pay = body.payment && typeof body.payment === "object" ? body.payment : {};
  const dCity = str(d.city);
  const dBranch = str(d.branch);
  const dAddress = str(d.address);
  const messenger = str(body.messenger);
  const messengerContact = str(body.messengerContact);

  const details = [
    orderId && "orderId: " + orderId,
    messenger && "Месенджер: " + messenger + (messengerContact ? " (" + messengerContact + ")" : ""),
    (str(d.method) || dCity || dBranch || dAddress) &&
      "Доставка: " + [str(d.method), dCity, dBranch, dAddress].filter(Boolean).join(", "),
    str(pay.method) && "Оплата: " + str(pay.method),
    // Якщо окремих полів немає, уся інформація лежить у текстовому notes
    !body.delivery && !body.payment && str(body.notes) && str(body.notes),
    str(body.source) && "Джерело: " + str(body.source),
  ].filter(Boolean).join("\n");

  // Контакт з тим самим телефоном використовуємо повторно (друга покупка)
  let contact = await env.DB.prepare("SELECT * FROM contacts WHERE phone = ? ORDER BY id DESC LIMIT 1")
    .bind(phone).first();
  if (contact) {
    contact = await env.DB.prepare(
      "UPDATE contacts SET email=COALESCE(?,email), " +
      "delivery_city=COALESCE(NULLIF(?,''),delivery_city), " +
      "delivery_warehouse=COALESCE(NULLIF(?,''),delivery_warehouse), " +
      "delivery_recipient=COALESCE(delivery_recipient,?), " +
      "delivery_phone=COALESCE(delivery_phone,?) WHERE id=? RETURNING *"
    ).bind(email, dCity, dBranch, name, phone, contact.id).first();
  } else {
    contact = await env.DB.prepare(
      "INSERT INTO contacts (first_name,last_name,email,phone,status,notes,delivery_city,delivery_warehouse,delivery_recipient,delivery_phone) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING *"
    ).bind(firstName, lastName, email, phone, "lead", "Created from web order",
      dCity || null, dBranch || null, name, phone).first();
  }

  const title = items.length === 1 ? items[0].name || items[0].slug : "Web order (" + items.length + " items)";
  const deal = await env.DB.prepare(
    "INSERT INTO deals (title,contact_id,amount,currency,stage,notes) VALUES (?,?,?,?,?,?) RETURNING *"
  ).bind(title, contact.id, amountMinor / 100, currency, "new", "Website order\n" + details).first();

  for (const item of items) {
    await env.DB.prepare(
      "INSERT INTO deal_items (deal_id,slug,name,quantity,unit_price_minor) VALUES (?,?,?,?,?)"
    ).bind(deal.id, item.slug, item.name, item.quantity, item.unitPriceMinor).run();
  }

  // Завдання при створенні замовлення НЕ створюється — додається вручну кнопкою «+ Створити завдання»
  const payload = { contact, deal, items: items.map((i) => ({ ...i, unit_price_minor: i.unitPriceMinor })), details };

  // Сповіщення — поза критичним шляхом відповіді: замовлення повертається одразу,
  // а помилка Telegram ніколи не ламає створення замовлення.
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(notifyTelegram(env, payload));
  else notifyTelegram(env, payload).catch(() => {});

  // Фронтенд бере номер з reference / orderNumber / number / id
  return json({ reference: String(deal.id), id: deal.id, contact, deal, items }, 201);
}

async function handleApi(request, env, url, ctx) {
  const parts = url.pathname.split("/").filter(Boolean);
  const resource = parts[1];

  if (resource === "orders" && request.method === "POST") return createOrder(request, env, ctx);
  if (resource === "shell") return json(await shell(env));
  if (resource === "bootstrap") return json(await bootstrap(env)); // legacy

  /* ---- Telegram ---- */
  if (resource === "telegram") {
    const action = parts[2];
    if (action === "test" && request.method === "POST") {
      return json(await sendTelegram(env, "✅ <b>CRM</b>: тестове сповіщення. Telegram підключено."));
    }
    if (action === "chats" && request.method === "GET") return json(await tgChats(env));
    return bad("Unknown Telegram action", 404);
  }

  /* ---- Нова Пошта ---- */
  if (resource === "np") {
    const action = parts[2];
    if (action === "track" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) || {};
      const token = (await getSettings(env)).np_token || "";
      if (!token) return json({ error: "Не задано API-токен Нової Пошти. Додайте його в Налаштуваннях." });
      const numbers = Array.isArray(body.numbers) ? body.numbers : body.number ? [body.number] : [];
      if (!numbers.length) return json({ error: "Вкажіть номер посилки" });
      try {
        const documents = [];
        for (const n of numbers) {
          const t = await npTrackOne(token, n);
          if (t) documents.push(t);
        }
        return json({ documents });
      } catch (e) {
        return json({ error: String(e.message || e) });
      }
    }
    if (action === "cities" && request.method === "GET") {
      try {
        const q = url.searchParams.get("q") || "";
        return json({ cities: await npCities(env, q) });
      } catch (e) { return json({ error: String(e.message || e), cities: [] }); }
    }
    if (action === "warehouses" && request.method === "GET") {
      try {
        const cityRef = url.searchParams.get("city") || "";
        const q = url.searchParams.get("q") || "";
        if (!cityRef) return json({ warehouses: [] });
        return json({ warehouses: await npWarehouses(env, cityRef, q) });
      } catch (e) { return json({ error: String(e.message || e), warehouses: [] }); }
    }
    if (action === "sender" && request.method === "POST") {
      try {
        const found = await npResolveSender(env);
        const cur = (await getSettings(env)).np_sender || "{}";
        let merged = {};
        try { merged = JSON.parse(cur); } catch (e) { merged = {}; }
        Object.assign(merged, found);
        await env.DB.prepare(
          "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        ).bind("np_sender", JSON.stringify(merged)).run();
        return json({ ok: true, sender: merged });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }); }
    }
    if (action === "create" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) || {};
      try {
        const created = await npCreateTtn(env, body);
        if (created.error) return json({ error: created.error });
        let tracked = null;
        try { tracked = await npTrackOne((await getSettings(env)).np_token || "", created.number); }
        catch (e) { tracked = null; }
        const row = await persistShipment(env, {
          deal_id: body.deal_id,
          contact_id: body.contact_id,
          number: created.number,
          city: created.city,
          warehouse: created.warehouse,
          recipient: created.recipient,
          phone: created.phone,
          tracked,
        });
        return json({ shipment: row, created }, 201);
      } catch (e) {
        return json({ error: String(e.message || e) });
      }
    }
    if (action === "check" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) || {};
      const token = String(body.token || (await getSettings(env)).np_token || "").trim();
      if (!token) return json({ ok: false, error: "Токен порожній" });
      try {
        const data = await npCall(token, "TrackingDocument", "getStatusDocuments", {
          Documents: [{ DocumentNumber: "20450000000000" }],
        });
        const errs = (data.errors || []).join(" ");
        if (!data.success && /api|key|ключ|token/i.test(errs)) return json({ ok: false, error: errs || "Токен недійсний" });
        return json({ ok: true });
      } catch (e) {
        return json({ ok: false, error: String(e.message || e) });
      }
    }
    return bad("Unknown NP action", 404);
  }

  /* ---- Посилки ---- */
  if (resource === "shipments") {
    if (request.method === "GET") {
      const { limit, offset } = pageParams(url);
      return json(await listShipments(env, limit, offset));
    }
    if (request.method === "POST") return saveShipment(request, env);
    const shipId = parts[2] ? Number(parts[2]) : null;
    if (!shipId) return bad("Missing id");
    if (request.method === "PUT" || request.method === "PATCH") return refreshShipment(env, shipId);
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM shipments WHERE id = ?").bind(shipId).run();
      return json({ ok: true });
    }
    return bad("Method not allowed", 405);
  }

  if (resource === "settings") {
    if (request.method === "GET") return json(await getSettings(env));
    if (request.method === "PUT" || request.method === "POST" || request.method === "PATCH") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return bad("Invalid JSON");
      const stmt = env.DB.prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      );
      for (const [k, v] of Object.entries(body)) await stmt.bind(String(k), String(v)).run();
      return json(await getSettings(env));
    }
    return bad("Method not allowed", 405);
  }

  if (!RESOURCES[resource]) return bad("Unknown resource", 404);

  const id = parts[2] ? Number(parts[2]) : null;
  const method = request.method;

  if (method === "GET") {
    const { limit, offset } = pageParams(url);
    const { results } = await env.DB.prepare(
      "SELECT * FROM " + resource + " ORDER BY " + orderBy(resource) + " LIMIT ? OFFSET ?"
    ).bind(limit, offset).all();
    return json(results);
  }

  if (method === "POST") {
    const body = await request.json().catch(() => null);
    if (!body) return bad("Invalid JSON");
    const data = pick(resource, body);
    const keys = Object.keys(data);
    if (!keys.length) return bad("No fields provided");
    const sql = "INSERT INTO " + resource + " (" + keys.join(",") + ") VALUES (" + keys.map(() => "?").join(",") + ") RETURNING *";
    const row = await env.DB.prepare(sql).bind(...keys.map((k) => data[k])).first();

    // Нове замовлення з CRM — сповіщення в Telegram.
    // Працює на сервері (ctx.waitUntil), тому не залежить від відкритого браузера.
    if (resource === "deals" && row) {
      const contact = row.contact_id
        ? await env.DB.prepare("SELECT * FROM contacts WHERE id = ?").bind(row.contact_id).first()
        : null;
      const itemsRes = await env.DB.prepare("SELECT * FROM deal_items WHERE deal_id = ?").bind(row.id).all();
      const payload = { contact, deal: row, items: (itemsRes && itemsRes.results) || [] };
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(notifyTelegram(env, payload));
      else notifyTelegram(env, payload).catch(() => {});
    }

    return json(row, 201);
  }

  if (method === "PUT" || method === "PATCH") {
    if (!id) return bad("Missing id");
    const body = await request.json().catch(() => null);
    if (!body) return bad("Invalid JSON");
    const data = pick(resource, body);
    const keys = Object.keys(data);
    if (!keys.length) return bad("No fields provided");
    const sql = "UPDATE " + resource + " SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ? RETURNING *";
    const row = await env.DB.prepare(sql).bind(...keys.map((k) => data[k]), id).first();
    if (!row) return bad("Not found", 404);
    return json(row);
  }

  if (method === "DELETE") {
    if (!id) return bad("Missing id");
    await env.DB.prepare("DELETE FROM " + resource + " WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return bad("Method not allowed", 405);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    if (url.pathname.startsWith("/api/")) {
      try {
        await ensureSchema(env);
        return await handleApi(request, env, url, ctx);
      } catch (err) {
        return json({ error: String(err.message || err) }, 500);
      }
    }

    return new Response(HTML, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  },
};
