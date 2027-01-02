/* Нова Пошта без токена: довідник міст, відділень і вулиць (адреса замовлення) та посилки, внесені руками, — запис у базу.
   Усе, чому потрібен токен (створення ТТН, статуси, друк, відправник), — у novaposhta-later.js. Пізніше.
   later — той модуль або null, доки його вимкнено; передає worker.js */
import { json, bad, CARRIERS } from "./shared.js";
import { note } from "./audit.js";
import { sendTtnToClient } from "./messengers.js";

const NP_URL = "https://api.novaposhta.ua/v2.0/json/";

export async function npCall(token, modelName, calledMethod, methodProperties) {
  const res = await fetch(NP_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: token, modelName, calledMethod, methodProperties }),
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new Error("Нова Пошта: некоректна відповідь");
  return data;
}

export const npError = (data) => {
  const errs = ((data && data.errors) || []).concat((data && data.warnings) || []);
  return errs.length ? errs.join("; ") : "Помилка Нової Пошти";
};

/* ---------- Посилки, за якими ще стежимо ---------- */

export const FINAL = ["2", "9", "10", "11", "102", "103", "105"]; // далі не опитуємо (крім COD_WAIT)
/* Накладений платіж: посилку вже отримано (9, 10), але гроші ще не видано (11) — опитуємо далі, після всіх інших */
export const COD_WAIT = "(cod_amount > 0 AND status_code IN ('9','10'))";
/* Посилки Нової Пошти в роботі: їх оновлює cron (novaposhta-later.js), а контакт із такою посилкою не знеособити (privacy.js) */
export const ACTIVE_SHIPMENT =
  "carrier IS NULL AND (status_code IS NULL OR status_code NOT IN (" + FINAL.map((c) => "'" + c + "'").join(",") + ") OR " + COD_WAIT + ") " +
  "AND created_at >= datetime('now','-60 days')";

/* ---------- Довідники (відкриті, токен не потрібен) ---------- */

/* Населений пункт завжди з областю: однойменних сіл багато. ref — DeliveryCity, саме його Нова Пошта чекає в накладній */
async function npCities(q) {
  if (q.trim().length < 2) return [];
  const data = await npCall("", "Address", "searchSettlements", { CityName: q.trim(), Limit: 20, Page: 1 });
  if (!data.success) throw new Error(npError(data));
  const found = (data.data || [])[0];
  return ((found && found.Addresses) || []).filter((a) => a.DeliveryCity)
    .map((a) => ({ ref: a.DeliveryCity, name: a.MainDescription || "", label: a.Present || a.MainDescription || "" }));
}

/* Відділення й поштомати міста за номером або адресою (у Києві їх тисячі, тож усі одразу не показуємо);
   ref — одне, вже відоме: його обрав покупець на сайті. kind=postomat чи branch — лише поштомати чи лише відділення:
   серед перших 50 точок міста потрібних може не бути. Те саме — у кошику (handleNp у crm-public) */
const NP_TYPES = { // типи точок у довіднику НП
  postomat: ["f9316480-5f2d-425d-bc2c-ac7cd29decf0"],
  branch: ["841339c7-591a-42e2-8233-7a0a00f0ed6f", "9a68df70-0267-42a8-bb5c-37f427e36ee4"], // поштові разом із пунктами; вантажні
};
const NP_CLOSED = ["Fulfillment", "OtherOperating"]; // склади для продавців і чужих фірм серед вантажних: посилку там не видають, а довідник цього не каже
async function npWarehouses({ city, q, ref, kind }) {
  const lists = await Promise.all((!ref && NP_TYPES[kind] || [""]).map(async (type) => {
    const data = await npCall("", "Address", "getWarehouses",
      ref ? { Ref: ref } : { CityRef: city, FindByString: q || "", Limit: 50, Page: 1, ...(type ? { TypeOfWarehouseRef: type } : {}) });
    if (!data.success) throw new Error(npError(data));
    return data.data || [];
  }));
  return lists.flat().filter((w) => (!w.WarehouseStatus || w.WarehouseStatus === "Working") && !(kind === "branch" && NP_CLOSED.includes(w.CategoryOfWarehouse))).map((w) => ({
    ref: w.Ref, name: w.Description || "", number: w.Number || "",
    postomat: w.CategoryOfWarehouse === "Postomat", max_cost: Number(w.MaxDeclaredCost) || 0,
  })).sort((a, b) => (b.number === q) - (a.number === q) || a.number - b.number); // «3» — спершу №3, а не всі, де є «до 30 кг»; далі — за номером, як і в Нової Пошти
}

async function npStreets(cityRef, q) {
  const data = await npCall("", "Address", "getStreet", { CityRef: cityRef, FindByString: q, Limit: 20, Page: 1 });
  if (!data.success) throw new Error(npError(data));
  return (data.data || []).map((x) => ({
    ref: x.Ref,
    name: [x.StreetsType, x.Description].filter(Boolean).join(" "),
  }));
}

/* ---------- Запис посилки ---------- */

/* Перевізник посилки (shipments.carrier): порожньо — Нова Пошта */
export const NP_NAME = "Нова Пошта";
function carrierName(v) {
  const name = String(v || "").replace(/\s+/g, " ").trim().slice(0, 40).trim();
  return name.toLowerCase() === NP_NAME.toLowerCase() ? null : name || null;
}

/* Запис посилки в БД + збереження адреси доставки в контакті. Адреса й отримувач: немає значення — лишається записане, "" — стерти */
export async function persistShipment(env, data) {
  const number = String(data.number).trim();
  const existing = await env.DB.prepare("SELECT * FROM shipments WHERE number = ?").bind(number).first();
  const [city, warehouse, recipient, phone] = ["city", "warehouse", "recipient", "phone"].map((k) => (data[k] ?? (existing && existing[k])) || null);
  // Перенесена з іншого замовлення посилка не тягне за собою його клієнта
  const moved = existing && existing.deal_id && Number(data.deal_id) && existing.deal_id !== Number(data.deal_id);
  const tracked = data.tracked || null;
  const status = tracked ? tracked.status : null;
  const statusCode = tracked ? tracked.status_code : null;
  const raw = JSON.stringify(tracked || {});
  const service = data.service_type || null, carrier = data.carrier || null;
  const cod = data.cod_amount == null || data.cod_amount === "" ? null : Number(data.cod_amount) || null;

  let row;
  if (existing) {
    row = await env.DB.prepare(
      "UPDATE shipments SET deal_id=?, contact_id=?, status=COALESCE(?,CASE WHEN carrier IS ? THEN status END), status_code=COALESCE(?,CASE WHEN carrier IS ? THEN status_code END), carrier=?, city=?, warehouse=?, recipient=?, phone=?, " +
      "service_type=COALESCE(?,service_type), cod_amount=COALESCE(?,cod_amount), raw=?, updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING *"
    ).bind(
      Number(data.deal_id) || existing.deal_id,
      Number(data.contact_id) || (moved ? null : existing.contact_id),
      status, carrier, statusCode, carrier, carrier, city, warehouse, recipient, phone, service, cod, raw, existing.id
    ).first();
  } else {
    row = await env.DB.prepare(
      "INSERT INTO shipments (deal_id,contact_id,number,status,status_code,city,warehouse,recipient,phone,service_type,cod_amount,raw,carrier) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *"
    ).bind(
      Number(data.deal_id) || null, Number(data.contact_id) || null,
      number, status, statusCode, city, warehouse, recipient, phone, service, cod, raw, carrier
    ).first();
  }

  const contactId = Number(data.contact_id) || (row && row.contact_id);
  if (contactId && !data.keep_contact && (data.city || data.warehouse || data.recipient || data.phone)) { // лише внесене зараз: записане раніше могло бути про іншого клієнта
    // Парами: нове місто без відділення стирає й старе відділення, інакше в контакті лишилася б адреса, якої не буває
    const set = [["city", "warehouse"], ["recipient", "phone"]].filter((pair) => pair.some((k) => data[k])).flat();
    await env.DB.prepare("UPDATE contacts SET " + set.map((k) => "delivery_" + k + " = ?").join(", ") + " WHERE id = ?")
      .bind(...set.map((k) => data[k] || null), contactId).run();
  }
  return row;
}

/* body.carrier — перевізник: порожньо — Нова Пошта (номер — 14 цифр), в інших номер у кожного свій.
   body.replace — id посилки цього замовлення, у якій виправляють номер: друга посилка не зʼявляється.
   body.second — навпаки, ще одна посилка: номер уже внесеної в це замовлення — 409.
   ТТН уже в іншому замовленні — 409 з його номером (taken); перенести її можна лише з body.move */
async function saveShipment(request, env, ctx, later) {
  const body = await request.json().catch(() => null);
  if (!body || !body.number) return bad("Вкажіть номер посилки");
  // Номер одразу йде клієнту, а копіюють його й з пробілами: «2045 0000 0000 63»
  const carrier = carrierName(body.carrier);
  const number = String(body.number).replace(carrier ? /\s/g : /[\s-]/g, "");
  if (carrier && !/^(?=.*\d)[\p{L}\d/-]{4,40}$/u.test(number)) return bad("Номер накладної — від 4 до 40 цифр і літер");
  if (!carrier && !/^\d{14}$/.test(number)) return bad("Номер ТТН Нової Пошти — 14 цифр" + (/^\d+$/.test(number) ? ", а тут " + number.length : ""));
  const dealId = Number(body.deal_id) || null;
  if (dealId && !await env.DB.prepare("SELECT 1 AS x FROM deals WHERE id = ?").bind(dealId).first()) return bad("Замовлення №" + dealId + " немає: його могли видалити", 404);
  const known = await env.DB.prepare("SELECT deal_id, status_code, carrier FROM shipments WHERE number = ?").bind(number).first();
  const old = body.replace ? await env.DB.prepare("SELECT id, number, carrier FROM shipments WHERE id = ? AND deal_id = ?").bind(Number(body.replace) || 0, Number(body.deal_id) || 0).first() : null;
  const fixed = old && old.number !== number;
  if (fixed) {
    if (known) return bad("ТТН " + number + " уже внесено" + (known.deal_id ? " в замовлення №" + known.deal_id : ""), 409);
    await env.DB.prepare("UPDATE shipments SET number = ?, status = NULL, status_code = NULL WHERE id = ?").bind(number, old.id).run();
  }
  // «Ще одна посилка» з номером уже внесеної затерла б її отримувача й адресу, а другої не було б
  if (body.second && known && dealId && known.deal_id === dealId) return bad("ТТН " + number + " у цьому замовленні вже є. Впишіть номер другої посилки", 409);
  const taken = known && known.deal_id && dealId && known.deal_id !== dealId ? known.deal_id : null;
  if (taken && !body.move) return json({ error: "ТТН " + number + " уже внесено в замовлення №" + taken, taken }, 409);
  const { tracked = null, error: trackError = null } = later && !carrier ? await later.trackSaved(env, ctx, number, dealId || (known && known.deal_id), known) : {};
  // Порожнє поле стирає записане, лише якщо менеджер бачив його у вікні: посилка вже була в цьому замовленні
  const seen = fixed || (known && known.deal_id === dealId);
  const field = (k) => body[k] || (tracked && tracked[k]) || (seen ? body[k] : null);
  const row = await persistShipment(env, {
    deal_id: body.deal_id,
    contact_id: body.contact_id,
    number,
    carrier,
    city: field("city"),
    warehouse: field("warehouse"),
    recipient: field("recipient"),
    phone: field("phone"),
    cod_amount: body.cod_amount,
    // Адресу взято із замовлення, а не вписано, — контакт лишається як був. Склад іншого перевізника туди теж не йде: там відділення Нової Пошти
    keep_contact: body.keep_contact === true || !!carrier,
    tracked,
  });
  // Лише нова для замовлення посилка, ще не отримана й без відмови
  const fresh = !(known && known.deal_id && !taken) && !(tracked && FINAL.includes(String(tracked.status_code)));
  const client = fresh ? await sendTtnToClient(env, row.deal_id, row.number, carrier) : null;
  const was = fixed ? old : known, names = [was ? was.carrier || NP_NAME : null, carrier || NP_NAME];
  const byOther = (was ? was.carrier : null) === carrier ? {} : { carrier: names.every((v) => v === null || v === NP_NAME || CARRIERS.includes(v)) ? names : null }; // вписаного руками журнал не зберігає
  note(env, { id: row.id, ...(fixed ? { action: "update", changes: { number: [old.number, row.number], ...byOther } }
    : taken ? { action: "update", changes: { deal_id: [taken, row.deal_id], ...byOther } }
    : { changes: { number: [null, row.number], deal_id: [null, row.deal_id], ...byOther } }) });
  return json({ shipment: row, tracked, error: trackError, client }, 201);
}

/* ---------- Маршрути /api/np/* і /api/shipments ---------- */

const LATER = "Токен Нової Пошти, створення ТТН, статуси й друк — пізніше";

export async function handleNp(request, env, url, parts, ctx, later) {
  const action = parts[2];
  const method = request.method;
  if (!["cities", "warehouses", "streets"].includes(action)) return later ? later.handleNpToken(request, env, url, action, ctx) : bad(LATER, 404);

  try {
    if (action === "cities" && method === "GET") {
      return json({ cities: await npCities(url.searchParams.get("q") || "") });
    }

    if (action === "warehouses" && method === "GET") {
      const [city, q, ref, kind] = ["city", "q", "ref", "kind"].map((k) => url.searchParams.get(k) || "");
      if (!city && !ref) return json({ warehouses: [] });
      return json({ warehouses: await npWarehouses({ city, q, ref, kind }) });
    }

    if (action === "streets" && method === "GET") {
      const cityRef = url.searchParams.get("city") || "";
      const q = url.searchParams.get("q") || "";
      if (!cityRef || q.length < 2) return json({ streets: [] });
      return json({ streets: await npStreets(cityRef, q) });
    }
  } catch (e) {
    const msg = String(e.message || e);
    return json({ error: msg, [action]: [] });
  }
  return bad("Невідома дія", 404);
}

export async function handleShipments(request, env, url, parts, ctx, pageParams, later) {
  if (request.method === "GET") {
    const { limit, offset, fromDeal, before } = pageParams(url);
    const { results } = fromDeal
      ? await env.DB.prepare("SELECT * FROM shipments WHERE deal_id >= ? AND id < ? ORDER BY id DESC LIMIT ? OFFSET ?").bind(fromDeal, before, limit, offset).all()
      : await env.DB.prepare("SELECT * FROM shipments ORDER BY id DESC LIMIT ? OFFSET ?").bind(limit, offset).all();
    return json(results);
  }
  if (request.method === "POST") return saveShipment(request, env, ctx, later);
  const shipId = parts[2] ? Number(parts[2]) : null;
  if (!shipId) return bad("Не вказано номер запису");
  if (request.method === "PUT" || request.method === "PATCH") {
    if (!later) return bad(LATER, 404);
    note(env, { skip: true }); // лише питає статус у Новій Пошті; зміну статусу замовлення записує refreshShipments
    try { return await later.refreshShipment(env, ctx, shipId); }
    catch (e) { return bad(String(e.message || e), 502); }
  }
  if (request.method === "DELETE") {
    const row = await env.DB.prepare("DELETE FROM shipments WHERE id = ? RETURNING number, deal_id").bind(shipId).first();
    note(env, row ? { changes: { number: [row.number, null], deal_id: [row.deal_id, null] } } : { skip: true });
    return json({ ok: true });
  }
  return bad("Така дія тут не підтримується", 405);
}
