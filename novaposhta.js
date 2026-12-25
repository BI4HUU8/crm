/* Нова Пошта: довідники, створення ТТН (відділення / кур'єр, накладений платіж),
   відстеження, друк, автооновлення статусів (cron). Токен НП ніколи не йде в браузер:
   усі запити до api.novaposhta.ua і my.novaposhta.ua робить воркер. */
import { json, bad, getSettings, saveSettings, stageList, localDay } from "./shared.js";
import { tgNotify, tgEsc } from "./telegram.js";
import { setDealStage, stageStockStatements } from "./stock.js";
import { note, writeAudit } from "./audit.js";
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

const npError = (data) => {
  const errs = ((data && data.errors) || []).concat((data && data.warnings) || []);
  return errs.length ? errs.join("; ") : "Помилка Нової Пошти";
};

const needToken = (s) => {
  if (!s.np_token) throw new Error("Не задано API-токен Нової Пошти");
  return s.np_token;
};

/* ---------- Статуси ---------- */

/* Коди статусів НП → що робимо із замовленням */
const TRANSIT = new Set(["4", "41", "5", "6", "7", "8", "101", "104", "112"]); // посилка в дорозі / у відділенні
const DELIVERED = new Set(["9", "10", "11"]);                                  // отримано
const REFUSED = new Set(["102", "103"]);                                       // відмова
const FINAL = ["2", "9", "10", "11", "102", "103", "105"];                     // далі не опитуємо (крім COD_WAIT)
// Про ці статуси пишемо в Telegram: доставка (tg_notify_np) і проблеми (tg_notify_np_bad)
const NOTIFY_OK = new Set(["7", "8", "9", "10", "11"]);
const NOTIFY_BAD = new Set(["102", "103", "105", "111"]);

const stageKeys = (s) => stageList(s).map((x) => x.key);

/* Який статус замовлення відповідає коду ТТН (null — нічого не міняти) */
export function targetStage(code, deal, keys) {
  if (!deal || deal.stage === "won" || deal.stage === "lost") return null;
  let target = null;
  if (TRANSIT.has(code)) target = "proposal";
  else if (DELIVERED.has(code)) target = "won";
  else if (REFUSED.has(code)) target = "lost";
  if (!target || !keys.includes(target)) return null;
  if (target === "proposal") {
    // «Відправлені» — лише вперед: з «Пакування» і раніше, але не назад
    const cur = keys.indexOf(deal.stage);
    if (cur !== -1 && cur >= keys.indexOf("proposal")) return null;
  }
  return target;
}

function normalizeDoc(d, fallbackNumber) {
  return {
    number: String(d.Number || fallbackNumber || "").trim(),
    status: d.Status || "",
    status_code: String(d.StatusCode || ""),
    city: d.CityRecipient || "",
    warehouse: d.WarehouseRecipient || "",
    recipient: d.RecipientFullName || "",
    phone: d.RecipientPhone || "",
    cost: Number(d.DocumentCost) || 0,
    date: d.RecipientDateTime || d.ScheduledDeliveryDate || "",
  };
}

/* Один запит на до 100 ТТН */
export async function npTrackMany(token, numbers) {
  const out = [];
  for (let i = 0; i < numbers.length; i += 100) {
    const chunk = numbers.slice(i, i + 100);
    const data = await npCall(token, "TrackingDocument", "getStatusDocuments", {
      Documents: chunk.map((n) => ({ DocumentNumber: String(n).trim() })),
    });
    if (!data.success) throw new Error(npError(data));
    (data.data || []).forEach((d, idx) => out.push(normalizeDoc(d, chunk[idx])));
  }
  return out;
}

export async function npTrackOne(token, number) {
  const docs = await npTrackMany(token, [number]);
  return docs[0] || null;
}

/* Накладений платіж: посилку вже отримано (9, 10), але гроші ще не видано (11) — опитуємо далі, після всіх інших */
const COD_WAIT = "(cod_amount > 0 AND status_code IN ('9','10'))";
/* Посилки, які ще оновлює cron */
export const ACTIVE_SHIPMENT =
  "(status_code IS NULL OR status_code NOT IN (" + FINAL.map((c) => "'" + c + "'").join(",") + ") OR " + COD_WAIT + ") " +
  "AND created_at >= datetime('now','-60 days')";
const ACTIVE_SQL = "SELECT * FROM shipments WHERE " + ACTIVE_SHIPMENT + " ORDER BY COALESCE(" + COD_WAIT + ",0) ASC, COALESCE(updated_at, created_at) ASC LIMIT 100";

/* D1 Free дозволяє 50 запитів на один запуск воркера. На зміну статусів замовлень відводимо 30:
   решта — схема, налаштування, вибірки, запис посилок, Telegram і messengersCron. */
const STAGE_BUDGET = 30;
/* setDealStage: читання + зміна статусу; якщо рухається склад — ще списання, перевірка залишків і сповіщення */
const STAGE_COST = 2;
const STAGE_STOCK_COST = 9;

/* Усі посилки одним запитом: значення передаються як JSON */
const SAVE_SQL =
  "UPDATE shipments SET status = j.value ->> 'status', status_code = j.value ->> 'status_code', " +
  "city = COALESCE(NULLIF(j.value ->> 'city',''), city), warehouse = COALESCE(NULLIF(j.value ->> 'warehouse',''), warehouse), " +
  "recipient = COALESCE(NULLIF(j.value ->> 'recipient',''), recipient), raw = j.value ->> 'raw', updated_at = CURRENT_TIMESTAMP " +
  "FROM json_each(?) AS j WHERE shipments.id = j.value ->> 'id'";

/* Оновлює статуси посилок: пише в БД лише те, що змінилось; рухає замовлення по статусах;
   одним повідомленням у Telegram повідомляє про важливі зміни.
   Спершу статус замовлення, потім статус посилки: якщо запуск обірветься або вичерпається STAGE_BUDGET,
   посилка лишається зі старим статусом, і наступний запуск обробить її знову (left — скільки таких). */
export async function refreshShipments(env, ctx, rows) {
  const s = await getSettings(env);
  const token = needToken(s);
  const list = rows || (await env.DB.prepare(ACTIVE_SQL).all()).results;
  if (!list.length) return { total: 0, changed: 0, left: 0 };

  const docs = await npTrackMany(token, list.map((r) => r.number));
  const byNumber = new Map(docs.map((d) => [d.number, d]));
  const changes = [];
  for (const r of list) {
    const t = byNumber.get(String(r.number).trim());
    if (!t || !t.status_code) continue;
    if (t.status_code === String(r.status_code || "") && t.status === (r.status || "")) continue;
    changes.push({ row: r, t, codeChanged: t.status_code !== String(r.status_code || "") });
  }
  if (!changes.length) return { total: list.length, changed: 0, left: 0 };

  const dealIds = [...new Set(changes.map((c) => c.row.deal_id).filter(Boolean))];
  const deals = new Map();
  if (dealIds.length) {
    const { results } = await env.DB.prepare(
      "SELECT id, title, stage, stock_applied FROM deals WHERE id IN (SELECT value FROM json_each(?))"
    ).bind(JSON.stringify(dealIds)).all();
    for (const d of results) deals.set(d.id, d);
  }

  const auto = s.np_auto_stage !== "0";
  const keys = stageKeys(s);
  const notifyOk = s.tg_notify_np !== "0";
  const notifyBad = (s.tg_notify_np_bad ?? s.tg_notify_np) !== "0"; // доки не чіпали — як «доставка»
  const lines = [];
  const done = [];
  const stages = []; // для журналу дій: статуси замовлень, які змінилися самі
  let spent = 0;
  for (const { row, t, codeChanged } of changes) {
    const deal = deals.get(row.deal_id) || null;
    const target = auto && deal && codeChanged ? targetStage(t.status_code, deal, keys) : null;
    if (target) {
      const cost = stageStockStatements(env, deal, target).length ? STAGE_STOCK_COST : STAGE_COST;
      if (spent && spent + cost > STAGE_BUDGET) continue; // наступного запуску
      spent += cost;
      try {
        const moved = await setDealStage(env, ctx, deal.id, target);
        if (moved) deals.set(deal.id, moved);
        if (moved && moved.stage !== deal.stage) stages.push({ action: "update", entity: "deals", id: deal.id, changes: { stage: [deal.stage, moved.stage], number: [null, row.number] } });
      } catch (e) {
        if (rows) throw e; // «Оновити статус» однієї посилки: помилку бачить користувач
        console.error("np stage #" + deal.id + ":", e && e.message);
        continue; // посилку не записуємо — спробуємо ще раз
      }
    }
    done.push({ id: row.id, status: t.status, status_code: t.status_code, city: t.city, warehouse: t.warehouse, recipient: t.recipient, raw: JSON.stringify(t) });
    const bad = NOTIFY_BAD.has(t.status_code);
    if (codeChanged && (bad ? notifyBad : notifyOk && NOTIFY_OK.has(t.status_code))) {
      lines.push((bad ? "⚠️" : "📦") + " <b>" + tgEsc(row.number) + "</b> — " + tgEsc(t.status) +
        (t.recipient || row.recipient ? "\n👤 " + tgEsc(t.recipient || row.recipient) : "") +
        (deal ? "\nЗамовлення #" + deal.id : ""));
    }
  }
  if (done.length) await env.DB.prepare(SAVE_SQL).bind(JSON.stringify(done)).run();
  await writeAudit(env, stages);
  if (lines.length) tgNotify(env, ctx, lines.join("\n\n"), "np", s);
  return { total: list.length, changed: done.length, left: changes.length - done.length };
}

export async function refreshShipment(env, ctx, id) {
  const row = await env.DB.prepare("SELECT * FROM shipments WHERE id = ?").bind(id).first();
  if (!row) return bad("Not found", 404);
  const r = await refreshShipments(env, ctx, [row]);
  const updated = await env.DB.prepare("SELECT * FROM shipments WHERE id = ?").bind(id).first();
  return json({ ...updated, _changed: r.changed });
}

/* ---------- Довідники (відкриті: працюють і без токена) ---------- */

/* Населений пункт завжди з областю: однойменних сіл багато. ref — DeliveryCity, саме його Нова Пошта чекає в накладній */
async function npCities(s, q) {
  if (q.trim().length < 2) return [];
  const data = await npCall(s.np_token || "", "Address", "searchSettlements", { CityName: q.trim(), Limit: 20, Page: 1 });
  if (!data.success) throw new Error(npError(data));
  const found = (data.data || [])[0];
  return ((found && found.Addresses) || []).filter((a) => a.DeliveryCity)
    .map((a) => ({ ref: a.DeliveryCity, name: a.MainDescription || "", label: a.Present || a.MainDescription || "" }));
}

/* Відділення й поштомати міста за номером або адресою (у Києві їх тисячі, тож усі одразу не показуємо);
   ref — одне, вже відоме: його обрав покупець на сайті. kind=postomat — лише поштомати: серед перших 50 точок міста їх може не бути */
const NP_POSTOMAT = "f9316480-5f2d-425d-bc2c-ac7cd29decf0"; // тип «Поштомат» у довіднику НП
async function npWarehouses(s, { city, q, ref, kind }) {
  const data = await npCall(s.np_token || "", "Address", "getWarehouses",
    ref ? { Ref: ref } : { CityRef: city, FindByString: q || "", Limit: 50, Page: 1, ...(kind === "postomat" ? { TypeOfWarehouseRef: NP_POSTOMAT } : {}) });
  if (!data.success) throw new Error(npError(data));
  return (data.data || []).filter((w) => !w.WarehouseStatus || w.WarehouseStatus === "Working").map((w) => ({
    ref: w.Ref, name: w.Description || "", number: w.Number || "",
    postomat: w.CategoryOfWarehouse === "Postomat", max_cost: Number(w.MaxDeclaredCost) || 0,
  })).sort((a, b) => (b.number === q) - (a.number === q)); // «3» — спершу №3, а не всі, де є «до 30 кг»
}

async function npStreets(s, cityRef, q) {
  const data = await npCall(s.np_token || "", "Address", "getStreet", { CityRef: cityRef, FindByString: q, Limit: 20, Page: 1 });
  if (!data.success) throw new Error(npError(data));
  return (data.data || []).map((x) => ({
    ref: x.Ref,
    name: [x.StreetsType, x.Description].filter(Boolean).join(" "),
  }));
}

/* Автовизначення контрагента-відправника з кабінету */
async function npResolveSender(s) {
  const token = needToken(s);
  const cp = await npCall(token, "Counterparty", "getCounterparties", { CounterpartyProperty: "Sender", Page: 1 });
  if (!cp.success) throw new Error(npError(cp));
  const sender = (cp.data || [])[0];
  if (!sender) throw new Error("У кабінеті Нової Пошти не знайдено жодного відправника");
  const contacts = await npCall(token, "Counterparty", "getCounterpartyContactPersons", { Ref: sender.Ref, Page: 1 });
  const contact = (contacts.data || [])[0];
  return {
    counterparty_ref: sender.Ref,
    counterparty_name: sender.Description || "",
    contact_ref: contact ? contact.Ref : "",
    contact_name: contact ? contact.Description || "" : "",
  };
}

export const npPhone = (v) => {
  let d = String(v || "").replace(/[^\d]/g, "");
  if (d.length === 10) d = "38" + d;
  if (d.length === 11 && d[0] === "0") d = "3" + d;
  return d;
};

/* ---------- Створення накладної ---------- */

/* Поштомат: одне місце, розміри обовʼязкові, без накладеного платежу, доставку оплачує відправник (правила Нової Пошти) */
const POSTOMAT_CM = [60, 40, 30]; // довжина, ширина, висота
const POSTOMAT_KG = 20;

export function postomatError(box, weight, cod) {
  if (box.some((v) => !(v > 0))) return "Для поштомата вкажіть довжину, ширину й висоту посилки";
  if (box.some((v, i) => v > POSTOMAT_CM[i])) return "Посилка не вміститься в поштомат: найбільше " + POSTOMAT_CM.join(" × ") + " см. Оберіть відділення";
  if (weight > POSTOMAT_KG) return "У поштомат приймають до " + POSTOMAT_KG + " кг. Оберіть відділення";
  if (cod) return "У поштомат накладений платіж не приймають: оберіть відділення або домовтеся про передоплату";
  return null;
}

export async function npCreateTtn(s, body) {
  const token = s.np_token || "";
  if (!token) return { error: "Не задано API-токен Нової Пошти" };

  let snd = {};
  try { snd = JSON.parse(s.np_sender || "{}"); } catch (e) { snd = {}; }
  if (!snd.city_ref || !snd.warehouse_ref || !snd.counterparty_ref || !snd.contact_ref) {
    return { error: "Спочатку налаштуйте відправника: Налаштування → Нова Пошта → Відправник" };
  }

  const doors = body.service === "WarehouseDoors";
  const firstName = String(body.first_name || "").trim();
  const lastName = String(body.last_name || "").trim();
  const phone = npPhone(body.phone);
  if (!lastName) return { error: "Вкажіть прізвище отримувача" };
  if (phone.length < 12) return { error: "Вкажіть коректний телефон отримувача (380…)" };
  if (!body.city_ref) return { error: "Оберіть місто отримувача" };
  if (doors) {
    if (!body.street_ref) return { error: "Оберіть вулицю зі списку" };
    if (!String(body.building || "").trim()) return { error: "Вкажіть номер будинку" };
  } else if (!body.warehouse_ref) {
    return { error: "Оберіть відділення отримувача" };
  }

  const weight = Number(body.weight) || Number(snd.weight) || 0.5;
  const postomat = !doors && !!body.postomat;
  // Найбільший розмір — довжина: так само посилку міряє Нова Пошта
  const box = [body.length, body.width, body.height].map((v) => Math.ceil(Number(v) || 0)).sort((a, b) => b - a);
  const wrong = postomat && postomatError(box, weight, body.cod);
  if (wrong) return { error: wrong };

  let codAmount = 0;
  if (body.cod) {
    codAmount = Math.round(Number(body.cod_amount) || 0);
    if (codAmount < 1) return { error: "Вкажіть суму накладеного платежу" };
  }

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

  // 2. Для кур'єра — адреса отримувача
  let recipientAddress = body.warehouse_ref;
  if (doors) {
    const addr = await npCall(token, "Address", "save", {
      CounterpartyRef: rec.Ref,
      StreetRef: body.street_ref,
      BuildingNumber: String(body.building).trim(),
      Flat: String(body.flat || "").trim(),
      Note: String(body.address_note || ""),
    });
    if (!addr.success) return { error: npError(addr) };
    recipientAddress = ((addr.data || [])[0] || {}).Ref;
    if (!recipientAddress) return { error: "Не вдалося створити адресу доставки" };
  }

  // 3. Накладна
  // Дата відправлення — за Києвом, а не за поясом із налаштувань: Нова Пошта працює за київським часом
  const dt = localDay(Date.now(), "Europe/Kyiv").split("-").reverse().join(".");

  const cost = Math.max(1, Number(body.cost) || 500, codAmount);
  const props = {
    PayerType: postomat ? "Sender" : snd.payer_type || "Sender",
    PaymentMethod: postomat ? "Cash" : snd.payment_method || "Cash",
    DateTime: dt,
    CargoType: postomat ? "Parcel" : "Cargo",
    Weight: String(weight),
    ServiceType: doors ? "WarehouseDoors" : postomat ? "WarehousePostomat" : "WarehouseWarehouse",
    SeatsAmount: String(postomat ? 1 : Number(body.seats) || Number(snd.seats) || 1),
    Description: String(body.description || snd.description || "Товари"),
    Cost: String(cost),
    CitySender: snd.city_ref,
    Sender: snd.counterparty_ref,
    SenderAddress: snd.warehouse_ref,
    ContactSender: snd.contact_ref,
    SendersPhone: npPhone(snd.phone),
    CityRecipient: body.city_ref,
    Recipient: rec.Ref,
    RecipientAddress: recipientAddress,
    ContactRecipient: recContact ? recContact.Ref : "",
    RecipientsPhone: phone,
  };
  if (!doors) props.NewAddress = "1";
  if (postomat) {
    props.OptionsSeat = [{
      volumetricLength: String(box[0]), volumetricWidth: String(box[1]), volumetricHeight: String(box[2]), weight: String(weight),
      cost: props.Cost, description: props.Description,
    }];
  }
  if (codAmount) {
    // Накладений платіж: гроші за товар отримувач віддає при отриманні, НП переказує їх відправнику
    props.BackwardDeliveryData = [{ PayerType: "Recipient", CargoType: "Money", RedeliveryString: String(codAmount) }];
  }

  const doc = await npCall(token, "InternetDocument", "save", props);
  if (!doc.success) return { error: npError(doc) };
  const created = (doc.data || [])[0];
  if (!created || !created.IntDocNumber) return { error: "Нова Пошта не повернула номер накладної" };

  const place = doors
    ? [body.city_name, body.street_name, body.building && "буд. " + body.building, body.flat && "кв. " + body.flat].filter(Boolean).join(", ")
    : body.warehouse_name || "";
  return {
    number: created.IntDocNumber,
    ref: created.Ref,
    cost: Number(created.Cost) || cost,
    city: body.city_name || "",
    warehouse: place,
    recipient: [firstName, lastName].filter(Boolean).join(" "),
    phone,
    service_type: props.ServiceType,
    cod_amount: codAmount || null,
  };
}

/* ---------- Запис посилки ---------- */

/* Запис посилки в БД + збереження адреси доставки в контакті */
export async function persistShipment(env, data) {
  const number = String(data.number).trim();
  const city = data.city || null;
  const warehouse = data.warehouse || null;
  const recipient = data.recipient || null;
  const phone = data.phone || null;
  const tracked = data.tracked || null;
  const status = tracked ? tracked.status : null;
  const statusCode = tracked ? tracked.status_code : null;
  const raw = JSON.stringify(tracked || {});
  const service = data.service_type || null;
  const cod = data.cod_amount == null || data.cod_amount === "" ? null : Number(data.cod_amount) || null;

  const existing = await env.DB.prepare("SELECT * FROM shipments WHERE number = ?").bind(number).first();
  let row;
  if (existing) {
    row = await env.DB.prepare(
      "UPDATE shipments SET deal_id=?, contact_id=?, status=COALESCE(?,status), status_code=COALESCE(?,status_code), city=?, warehouse=?, recipient=?, phone=?, " +
      "service_type=COALESCE(?,service_type), cod_amount=COALESCE(?,cod_amount), raw=?, updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING *"
    ).bind(
      Number(data.deal_id) || existing.deal_id,
      Number(data.contact_id) || existing.contact_id,
      status, statusCode, city, warehouse, recipient, phone, service, cod, raw, existing.id
    ).first();
  } else {
    row = await env.DB.prepare(
      "INSERT INTO shipments (deal_id,contact_id,number,status,status_code,city,warehouse,recipient,phone,service_type,cod_amount,raw) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *"
    ).bind(
      Number(data.deal_id) || null, Number(data.contact_id) || null,
      number, status, statusCode, city, warehouse, recipient, phone, service, cod, raw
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

/* Щойно внесена посилка може бути вже в дорозі, отримана або з відмовою: статус замовлення міняємо одразу.
   Отриману чи з відмовою cron більше не опитує, тож інакше він не змінився б ніколи */
async function moveDealByTtn(env, ctx, s, dealId, number, code) {
  const deal = s.np_auto_stage !== "0" && dealId
    ? await env.DB.prepare("SELECT id, stage FROM deals WHERE id = ?").bind(dealId).first() : null;
  const target = targetStage(code, deal, stageKeys(s));
  const moved = target && await setDealStage(env, ctx, deal.id, target);
  if (moved && moved.stage !== deal.stage) {
    await writeAudit(env, [{ action: "update", entity: "deals", id: deal.id, changes: { stage: [deal.stage, moved.stage], number: [null, number] } }]);
  }
}

async function saveShipment(request, env, ctx) {
  const body = await request.json().catch(() => null);
  if (!body || !body.number) return bad("Вкажіть номер посилки");
  const number = String(body.number).trim();
  const s = await getSettings(env);
  const token = s.np_token || "";

  let tracked = null;
  let trackError = null;
  if (token) {
    try { tracked = await npTrackOne(token, number); }
    catch (e) { trackError = e.message; }
  }
  const known = await env.DB.prepare("SELECT deal_id, status_code FROM shipments WHERE number = ?").bind(number).first();
  // Як у refreshShipments: спершу статус замовлення, потім посилка; той самий код удруге статусу, зміненого руками, не чіпає
  const dealId = Number(body.deal_id) || (known && known.deal_id);
  const code = String((tracked && tracked.status_code) || "");
  if (code && !(known && known.deal_id === dealId && String(known.status_code || "") === code)) await moveDealByTtn(env, ctx, s, dealId, number, code);
  const row = await persistShipment(env, {
    deal_id: body.deal_id,
    contact_id: body.contact_id,
    number,
    city: body.city || (tracked && tracked.city),
    warehouse: body.warehouse || (tracked && tracked.warehouse),
    recipient: body.recipient || (tracked && tracked.recipient),
    phone: body.phone || (tracked && tracked.phone),
    cod_amount: body.cod_amount,
    tracked,
  });
  // Лише нова для замовлення посилка, ще не отримана й без відмови
  const fresh = !(known && known.deal_id) && !(tracked && FINAL.includes(String(tracked.status_code)));
  const client = fresh ? await sendTtnToClient(env, row.deal_id, row.number) : null;
  note(env, { id: row.id, changes: { number: [null, row.number], deal_id: [null, row.deal_id] } });
  return json({ shipment: row, tracked, error: trackError, client }, 201);
}

/* ---------- Друк (PDF проксується воркером, токен у браузер не потрапляє) ---------- */

async function npPrint(env, url) {
  const s = await getSettings(env);
  if (!s.np_token) return bad("Не задано API-токен Нової Пошти");
  const number = String(url.searchParams.get("number") || "").replace(/\D/g, "");
  if (number.length < 10) return bad("Некоректний номер ТТН");
  const kind = url.searchParams.get("kind") === "marking" ? "printMarking100x100" : "printDocument";
  const target = "https://my.novaposhta.ua/orders/" + kind + "/orders[]/" + number + "/type/pdf/apiKey/" + s.np_token;
  const res = await fetch(target);
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !/pdf|octet-stream/i.test(type)) return bad("Нова Пошта не повернула PDF (перевірте номер ТТН і токен)", 502);
  return new Response(res.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="' + (kind === "printDocument" ? "ttn-" : "marking-") + number + '.pdf"',
      "cache-control": "no-store",
    },
  });
}

/* ---------- Маршрути /api/np/* і /api/shipments ---------- */

export async function handleNp(request, env, url, parts, ctx) {
  const action = parts[2];
  const method = request.method;
  const readBody = async () => (await request.json().catch(() => null)) || {};

  try {
    if (action === "print" && method === "GET") return await npPrint(env, url);

    if (action === "track" && method === "POST") {
      const body = await readBody();
      const s = await getSettings(env);
      if (!s.np_token) return json({ error: "Не задано API-токен Нової Пошти. Додайте його в Налаштуваннях." });
      const numbers = Array.isArray(body.numbers) ? body.numbers : body.number ? [body.number] : [];
      if (!numbers.length) return json({ error: "Вкажіть номер посилки" });
      return json({ documents: await npTrackMany(s.np_token, numbers) });
    }

    if (action === "refresh" && method === "POST") {
      const r = await refreshShipments(env, ctx);
      return json({ ok: true, ...r });
    }

    if (action === "cities" && method === "GET") {
      return json({ cities: await npCities(await getSettings(env), url.searchParams.get("q") || "") });
    }

    if (action === "warehouses" && method === "GET") {
      const [city, q, ref, kind] = ["city", "q", "ref", "kind"].map((k) => url.searchParams.get(k) || "");
      if (!city && !ref) return json({ warehouses: [] });
      return json({ warehouses: await npWarehouses(await getSettings(env), { city, q, ref, kind }) });
    }

    if (action === "streets" && method === "GET") {
      const cityRef = url.searchParams.get("city") || "";
      const q = url.searchParams.get("q") || "";
      if (!cityRef || q.length < 2) return json({ streets: [] });
      return json({ streets: await npStreets(await getSettings(env), cityRef, q) });
    }

    if (action === "sender" && method === "POST") {
      const s = await getSettings(env);
      const found = await npResolveSender(s);
      let merged = {};
      try { merged = JSON.parse(s.np_sender || "{}"); } catch (e) { merged = {}; }
      Object.assign(merged, found);
      await saveSettings(env, { np_sender: JSON.stringify(merged) });
      note(env, { action: "update", entity: "settings", id: null, changes: { np_sender: null } });
      return json({ ok: true, sender: merged });
    }

    if (action === "create" && method === "POST") {
      const body = await readBody();
      const s = await getSettings(env);
      const created = await npCreateTtn(s, body);
      if (created.error) return json({ error: created.error });
      let tracked = null;
      try { tracked = await npTrackOne(s.np_token, created.number); } catch (e) { tracked = null; }
      const row = await persistShipment(env, {
        deal_id: body.deal_id,
        contact_id: body.contact_id,
        number: created.number,
        city: created.city,
        warehouse: created.warehouse,
        recipient: created.recipient,
        phone: created.phone,
        service_type: created.service_type,
        cod_amount: created.cod_amount,
        tracked,
      });
      note(env, { action: "create", entity: "shipments", id: row.id, changes: { number: [null, row.number], deal_id: [null, row.deal_id] } });
      return json({ shipment: row, created, client: await sendTtnToClient(env, row.deal_id, row.number) }, 201);
    }

    if (action === "check" && method === "POST") {
      const body = await readBody();
      const token = String(body.token || (await getSettings(env)).np_token || "").trim();
      if (!token) return json({ ok: false, error: "Токен порожній" });
      const data = await npCall(token, "TrackingDocument", "getStatusDocuments", {
        Documents: [{ DocumentNumber: "20450000000000" }],
      });
      const errs = (data.errors || []).join(" ");
      if (!data.success && /api|key|ключ|token/i.test(errs)) return json({ ok: false, error: errs || "Токен недійсний" });
      return json({ ok: true });
    }
  } catch (e) {
    const msg = String(e.message || e);
    return action === "sender" || action === "check" ? json({ ok: false, error: msg }) :
      action === "cities" ? json({ error: msg, cities: [] }) :
      action === "warehouses" ? json({ error: msg, warehouses: [] }) :
      action === "streets" ? json({ error: msg, streets: [] }) :
      json({ error: msg });
  }
  return bad("Unknown NP action", 404);
}

export async function handleShipments(request, env, url, parts, ctx, pageParams) {
  if (request.method === "GET") {
    const { limit, offset, fromDeal, before } = pageParams(url);
    const { results } = fromDeal
      ? await env.DB.prepare("SELECT * FROM shipments WHERE deal_id >= ? AND id < ? ORDER BY id DESC LIMIT ? OFFSET ?").bind(fromDeal, before, limit, offset).all()
      : await env.DB.prepare("SELECT * FROM shipments ORDER BY id DESC LIMIT ? OFFSET ?").bind(limit, offset).all();
    return json(results);
  }
  if (request.method === "POST") return saveShipment(request, env, ctx);
  const shipId = parts[2] ? Number(parts[2]) : null;
  if (!shipId) return bad("Missing id");
  if (request.method === "PUT" || request.method === "PATCH") {
    note(env, { skip: true }); // лише питає статус у Новій Пошті; зміну статусу замовлення записує refreshShipments
    try { return await refreshShipment(env, ctx, shipId); }
    catch (e) { return bad(String(e.message || e), 502); }
  }
  if (request.method === "DELETE") {
    const row = await env.DB.prepare("DELETE FROM shipments WHERE id = ? RETURNING number, deal_id").bind(shipId).first();
    note(env, row ? { changes: { number: [row.number, null], deal_id: [row.deal_id, null] } } : { skip: true });
    return json({ ok: true });
  }
  return bad("Method not allowed", 405);
}

/* Cron: оновити активні посилки */
export async function cronRefresh(env, ctx) {
  const s = await getSettings(env);
  if (!s.np_token) return;
  await refreshShipments(env, ctx);
}
