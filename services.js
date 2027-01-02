/* «Послуги» — додатковий розділ (settings.services = "1"): те, за що клієнт платить регулярно, — сайт, абонемент, оренда, обслуговування.
   Що саме це за справа, коду не знає: назва розділу, етапи, чекліст, поля й строки — у налаштуваннях services_* (набори — KINDS у services.ui.js).
   services — самі послуги, service_entries — їхні оплати (kind = period) і разові роботи (work).

   next_pay — день наступної оплати. Минув — борг: по ціні за кожен початий період. Оплата зсуває його на період уперед від нього самого,
   а не від дня, коли заплатили. pay_day — число місяця: 31 січня → 28 лютого → 31 березня.
   Типово оплата добровільна: next_pay — «оплачено до», боргу за періоди й нагадувань про оплату немає, а після перерви новий період іде від дня оплати.
   Борг і нагадування вмикає settings.services_must_pay = "1".
   Доки послуга не працює, оплата не нараховується: після відновлення next_pay зсувається на ці дні (stopped_at), навіть якщо по дорозі вона знову «Готується».
   Добровільна оплата посеред простою: його дні до оплати враховуємо одразу — оплачене ще до зупинки не згорає, — і далі простій іде від дня оплати */
import { json, bad, getSettings, settingStatement, timeZone, localDay, localStamp, addDays, money } from "./shared.js";
import { note, diff } from "./audit.js";
import { sendTelegram, tgConfig, tgEsc } from "./telegram.js";

export const STATES = ["prep", "active", "paused", "closed"];
const FIELDS = ["name", "contact_id", "url", "state", "step", "price_minor", "period_months", "started_at", "next_pay", "deadlines", "fields", "checklist", "notes"];

/* ---------- Дати ---------- */
export function isDay(v) {
  const ts = /^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(v + "T00:00:00Z") : NaN;
  return !isNaN(ts) && new Date(ts).toISOString().slice(0, 10) === v; // 31 лютого — не день
}
export function addMonths(day, n, payDay) {
  const [y, m, d] = day.split("-").map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(payDay || d, last))).toISOString().slice(0, 10);
}
const dayOf = (day) => Number(day.slice(8));
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

/* ---------- Борг ---------- */
const bills = (s) => Number(s.price_minor) > 0 && Number(s.period_months) > 0;
const MAX_PERIODS = 240;
/* Скільки періодів почалося й не оплачено. Сьогоднішня оплата — ще не борг */
export function periodsOwed(s, today) {
  if (!bills(s) || !s.next_pay || !["active", "paused"].includes(s.state)) return 0;
  const until = s.state === "paused" && s.stopped_at || today;
  let n = 0;
  while (n < MAX_PERIODS && addMonths(s.next_pay, n * s.period_months, s.pay_day) < until) n++;
  return n;
}
/* Борг разом: неоплачені періоди й зроблені, але не оплачені роботи. У завершеної послуги боргу немає */
export const debtOf = (s, today, must) => s.state === "closed" ? 0 : (must ? periodsOwed(s, today) * s.price_minor : 0) + (Number(s.unpaid_minor) || 0);

/* ---------- Перевірка надісланого ---------- */
const line = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
function list(v, max, read) {
  if (v === null || v === "") return null;
  if (!Array.isArray(v) || v.length > max) return undefined;
  const out = v.map((x) => read(x && typeof x === "object" ? x : {}));
  return out.includes(undefined) ? undefined : out.filter(Boolean);
}
const packed = (rows) => rows && rows.length ? JSON.stringify(rows) : null;
const whole = (v, min, max) => (typeof v === "number" || typeof v === "string" && v.trim() !== "") && Number.isSafeInteger(Number(v)) && v >= min && v <= max;
const MAX_MINOR = 1e12;

const READ = { // поле: (значення) → { value } або { error }
  name: (v) => line(v, 200) ? { value: line(v, 200) } : { error: "Вкажіть назву" },
  contact_id: (v) => ({ value: Number(v) || null }),
  url: (v) => {
    const s = line(v, 500);
    if (!s) return { value: null };
    const full = /^[a-z][a-z\d+.-]*:\/\//i.test(s) ? s : "https://" + s;
    return /^https?:/i.test(full) && URL.canParse(full) ? { value: full } : { error: "Некоректне посилання: має бути https://…" };
  },
  state: (v) => STATES.includes(v) ? { value: v } : { error: "Невідомий стан" },
  step: (v) => ({ value: line(v, 60) || null }),
  price_minor: (v) => whole(v, 0, MAX_MINOR) ? { value: Number(v) } : { error: "Ціна — число від 0" },
  period_months: (v) => whole(v, 0, 120) ? { value: Number(v) } : { error: "Період — від 0 до 120 місяців" },
  started_at: (v) => !v ? { value: null } : isDay(v) ? { value: v } : { error: "Некоректна дата початку" },
  next_pay: (v) => !v ? { value: null } : isDay(v) ? { value: v } : { error: "Некоректна дата наступної оплати" },
  deadlines: (v) => {
    const rows = list(v, 20, (x) => !x.date ? null : isDay(x.date) && line(x.label, 60) ? { label: line(x.label, 60), date: x.date } : undefined);
    return rows === undefined ? { error: "У кожного строку має бути назва й дата" } : { value: packed(rows) };
  },
  fields: (v) => {
    const rows = list(v, 30, (x) => !line(x.value, 500) ? null : line(x.label, 60) ? { label: line(x.label, 60), value: line(x.value, 500) } : undefined);
    return rows === undefined ? { error: "У кожного поля має бути назва" } : { value: packed(rows) };
  },
  checklist: (v) => {
    const rows = list(v, 50, (x) => line(x.text, 200) ? { text: line(x.text, 200), done: !!x.done } : null);
    return rows === undefined ? { error: "У чеклісті — до 50 пунктів" } : { value: packed(rows) };
  },
  notes: (v) => ({ value: String(v ?? "").trim().slice(0, 5000) || null }),
};
function read(body, create) {
  const data = {};
  for (const k of FIELDS) {
    if (body[k] === undefined && !(create && k === "name")) continue;
    const { value, error } = READ[k](body[k]);
    if (error) return { error };
    data[k] = value;
  }
  return { data };
}

/* Строки з форми приходять без told («уже нагадали»): у незмінених вона лишається, нова дата — нове нагадування */
const parsed = (v) => { try { return JSON.parse(v || "[]") || []; } catch (e) { return []; } };
function keepTold(pre, data) {
  const told = parsed(pre.deadlines).filter((d) => d.told);
  if (!data.deadlines || !told.length) return;
  data.deadlines = packed(parsed(data.deadlines).map((d) => told.some((t) => t.label === d.label && t.date === d.date) ? { ...d, told: true } : d));
}

/* Що тягне за собою зміна: дати стану й наступної оплати. pre — послуга до зміни ({} — нова) */
function follow(pre, data, today, must) {
  const was = pre.state || "prep", now = data.state ?? was, chosen = data.next_pay && data.next_pay !== pre.next_pay;
  if (now !== "prep") data.step = null;
  if (now !== was) {
    if (now === "active" && !(data.started_at ?? pre.started_at)) data.started_at = today;
    if (now === "active" && pre.stopped_at && pre.next_pay && !chosen) data.next_pay = addDays(pre.next_pay, Math.max(0, daysBetween(pre.stopped_at, today)));
    data.stopped_at = now === "active" ? null : pre.stopped_at || today;
    data.closed_at = now === "closed" ? today : null;
  }
  if (chosen && now === "prep") data.stopped_at = null; // день оплати до запуску вписали руками: його не зсуваємо
  const next = { ...pre, ...data };
  // Дату не вказали — платити від початку, але не заднім числом: інакше давній клієнт чи нова ціна одразу дали б борг за роки
  if (now === "active" && bills(next) && !chosen && (!next.next_pay || !bills(pre) && next.next_pay < today)) {
    data.next_pay = must && next.started_at > today ? next.started_at : today;
  }
  if (data.next_pay !== undefined && data.next_pay !== pre.next_pay) data.pay_day = data.next_pay ? dayOf(data.next_pay) : null;
  return data;
}

/* ---------- База ---------- */
const GONE = "Запису не знайдено: його могли видалити";
const WORKS = "(SELECT service_id, SUM(CASE WHEN paid_at IS NULL AND done = 1 THEN amount_minor ELSE 0 END) AS unpaid, SUM(done = 0) AS open " +
  "FROM service_entries WHERE kind = 'work' AND (paid_at IS NULL OR done = 0) GROUP BY service_id)";
/* Клієнт — тут же: контакт, старіший за list_limit, у браузер не завантажено */
const SELECT = "SELECT s.*, COALESCE(w.unpaid, 0) AS unpaid_minor, COALESCE(w.open, 0) AS open_works, " +
  "TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')) AS client, c.phone AS client_phone " +
  "FROM services s LEFT JOIN " + WORKS + " w ON w.service_id = s.id LEFT JOIN contacts c ON c.id = s.contact_id ";
/* today — день сервера: за ним порахувано борг, а годинник компʼютера менеджера може поспішати */
const shown = (s, today, must) => ({ ...s, debt_minor: debtOf(s, today, must), today });
const mustPay = async (env) => (await getSettings(env)).services_must_pay === "1";
const todayOf = async (env) => localDay(Date.now(), timeZone(await getSettings(env)));
const find = (env, id) => env.DB.prepare("SELECT * FROM services WHERE id = ?").bind(id).first();

async function create(env, body) {
  const { data, error } = read(body, true);
  if (error) return bad(error);
  follow({}, data, await todayOf(env), await mustPay(env));
  const keys = Object.keys(data);
  const row = await env.DB.prepare("INSERT INTO services (" + keys.join(",") + ") VALUES (" + keys.map(() => "?").join(",") + ") RETURNING *").bind(...keys.map((k) => data[k])).first();
  note(env, { id: row.id, changes: diff("services", FIELDS, {}, row) });
  return json(row, 201);
}

/* Те саме значення: told у строках ставить cron, а не менеджер; порожній список і null — одне */
const plain = (k, v) => k === "deadlines" ? packed(parsed(v).map(({ label, date }) => ({ label, date }))) : v || null;

/* body.was — поля, якими їх бачив менеджер: змінили деінде — 409 із нинішнім (now), і CRM перепитує. Так само в інших розділах (worker.js) */
async function update(env, id, body) {
  const { data, error } = read(body, false);
  if (error) return bad(error);
  if (!Object.keys(data).length) return bad("Немає що зберігати");
  const pre = await find(env, id);
  if (!pre) return bad(GONE, 404);
  const other = Object.keys(data).find((k) => Object.hasOwn(Object(body.was), k) && ![body.was[k], data[k]].some((v) => plain(k, v) === plain(k, pre[k])));
  if (other) return json({ error: "Це поле тим часом змінили деінде. Оновіть сторінку", changed: other, now: pre[other] }, 409);
  follow(pre, data, await todayOf(env), await mustPay(env));
  keepTold(pre, data);
  const keys = Object.keys(data);
  // Стан і день оплати — ті, від яких рахували: інша вкладка могла щойно записати оплату чи поставити паузу
  const row = await env.DB.prepare("UPDATE services SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ? AND state = ? AND next_pay IS ? RETURNING *")
    .bind(...keys.map((k) => data[k]), id, pre.state, pre.next_pay).first();
  if (!row) return bad("Запис саме змінюють в іншій вкладці. Спробуйте ще раз", 409);
  const changes = diff("services", FIELDS, pre, row);
  note(env, { changes, skip: !Object.keys(changes).length });
  return json(row);
}

/* POST /api/services/<id>/pay { amount_minor, periods, paid_at, next_was } — оплата за periods періодів.
   next_was — «Наступна оплата», яку бачив менеджер: подвійний клік чи друга вкладка не запишуть ту саму оплату двічі */
async function pay(env, id, body) {
  const today = await todayOf(env), paidAt = body.paid_at || today, periods = body.periods ?? 1;
  if (!whole(body.amount_minor, 1, MAX_MINOR)) return bad("Сума — число, більше за 0");
  if (!whole(periods, 1, 60)) return bad("Кількість періодів — від 1 до 60");
  if (!isDay(paidAt) || paidAt > today) return bad("Дата оплати — не пізніше за сьогодні");
  const s = await find(env, id);
  if (!s) return bad(GONE, 404);
  if (!s.period_months) return bad("Тут немає регулярної оплати: запишіть її як разову роботу");
  const again = () => bad("Оплату вже записано або дату змінено в іншій вкладці. Перевірте історію оплат", 409);
  if (body.next_was !== undefined && (body.next_was || null) !== s.next_pay) return again();
  const must = await mustPay(env), idle = !must && s.state !== "active" && s.stopped_at < paidAt && s.stopped_at ? daysBetween(s.stopped_at, paidAt) : 0;
  const until = s.next_pay && addDays(s.next_pay, idle); // докуди оплачено, якби відновили в день оплати
  const lapsed = !until || until < paidAt && !must; // добровільна оплата після перерви: за минулі місяці не платять
  const from = lapsed ? paidAt : until, payDay = !lapsed && !idle && s.pay_day || dayOf(from), to = addMonths(from, periods * s.period_months, payDay);
  const counted = s.state !== "active" && (lapsed || idle) ? [s.stopped_at || paidAt, paidAt].sort()[1] : null; // до цього дня простій уже враховано: далі він іде звідси
  const [added, moved] = await env.DB.batch([
    env.DB.prepare("INSERT INTO service_entries (service_id, kind, amount_minor, paid_at, done, period_from, period_to, undo) " +
      "SELECT id, 'period', ?2, ?3, 1, ?4, ?5, json_array(next_pay, pay_day, stopped_at, ?8) FROM services WHERE id = ?1 AND next_pay IS ?6 AND state = ?7 RETURNING *").bind(id, Number(body.amount_minor), paidAt, from, to, s.next_pay, s.state, counted),
    env.DB.prepare("UPDATE services SET next_pay = ?2, pay_day = ?3, stopped_at = COALESCE(?6, stopped_at) WHERE id = ?1 AND next_pay IS ?4 AND state = ?5 RETURNING *").bind(id, to, payDay, s.next_pay, s.state, counted),
  ]);
  const entry = added.results[0];
  if (!entry) return again();
  note(env, { action: "create", entity: "service_entries", id: entry.id, changes: { service_id: [null, id], amount_minor: [null, entry.amount_minor], paid_at: [null, paidAt], next_pay: [s.next_pay, to] } });
  return json({ entry, service: moved.results[0] }, 201);
}

/* Разова робота: що зробити, скільки коштує, чи зроблено й чи оплачено. POST /api/services/<id>/works, PUT …/works/<запис> */
const WORK_FIELDS = ["title", "amount_minor", "done", "paid_at"];
function readWork(body, create, today) {
  const data = {};
  if (create || body.title !== undefined) {
    data.title = line(body.title, 200);
    if (!data.title) return { error: "Впишіть, що треба зробити" };
  }
  if (create || body.amount_minor !== undefined) {
    if (!whole(body.amount_minor ?? 0, 0, MAX_MINOR)) return { error: "Сума — число від 0" };
    data.amount_minor = Number(body.amount_minor ?? 0);
  }
  if (body.done !== undefined) data.done = body.done ? 1 : 0;
  if (body.paid !== undefined) data.paid_at = body.paid ? today : null;
  return { data };
}
async function saveWork(env, id, entryId, body) {
  const { data, error } = readWork(body, !entryId, await todayOf(env));
  if (error) return bad(error);
  const pre = entryId ? await env.DB.prepare("SELECT * FROM service_entries WHERE id = ? AND service_id = ? AND kind = 'work'").bind(entryId, id).first() : {};
  if (!pre || !entryId && !await find(env, id)) return bad(GONE, 404);
  if (data.paid_at && pre.paid_at) data.paid_at = pre.paid_at; // уже оплачено: день оплати лишається
  const keys = Object.keys(data), values = keys.map((k) => data[k]);
  if (!keys.length) return bad("Немає що зберігати");
  const row = await (entryId
    ? env.DB.prepare("UPDATE service_entries SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ? RETURNING *").bind(...values, entryId)
    : env.DB.prepare("INSERT INTO service_entries (service_id, kind, " + keys.join(",") + ") VALUES (?, 'work'" + ", ?".repeat(keys.length) + ") RETURNING *").bind(id, ...values)).first();
  if (!row) return bad(GONE, 404);
  const changes = diff("service_entries", ["service_id", ...WORK_FIELDS], pre, row);
  note(env, { action: entryId ? "update" : "create", entity: "service_entries", id: row.id, changes, skip: !Object.keys(changes).length });
  return json(row, entryId ? 200 : 201);
}

/* Якою послуга s була б без оплати e: { next_pay, pay_day, stopped_at }. null — дату після оплати міняли руками, тож вона лишається.
   e.undo — якою вона була до оплати: [next_pay, pay_day, stopped_at, counted]. counted — оплата посеред простою: до цього дня його враховано.
   Після такої оплати послугу могли того ж дня відновити: дні простою тоді дала вже оплата, і без неї їх треба додати тут. У давніх оплат undo немає */
function withoutPay(s, e) {
  if (e.kind !== "period" || s.next_pay !== e.period_to) return null;
  if (!e.undo) return { next_pay: e.period_from, pay_day: s.pay_day, stopped_at: s.stopped_at };
  const [next, day, stopped, counted] = JSON.parse(e.undo);
  if (!counted) return { next_pay: next, pay_day: day, stopped_at: s.stopped_at }; // простою оплата не чіпала, а паузу могли поставити вже після неї
  if (s.state !== "active" && s.stopped_at === counted) return { next_pay: next, pay_day: day, stopped_at: stopped || (s.state === "prep" ? null : s.closed_at || counted) };
  const back = next ? addDays(next, stopped ? daysBetween(stopped, counted) : 0) : counted;
  return { next_pay: back, pay_day: back === next ? day : dayOf(back), stopped_at: s.stopped_at };
}

/* DELETE /api/services/<id>/entries/<запис> — помилкова оплата чи робота. Оплата повертає й «Наступну оплату», якщо її відтоді не міняли руками */
async function dropEntry(env, id, entryId) {
  const e = await env.DB.prepare("SELECT * FROM service_entries WHERE id = ? AND service_id = ?").bind(entryId, id).first();
  if (!e) { note(env, { skip: true }); return json({ ok: true, back: null }); } // уже видалено
  if (e.kind === "period" && await env.DB.prepare("SELECT 1 AS x FROM service_entries WHERE service_id = ? AND kind = 'period' AND id > ? LIMIT 1").bind(id, entryId).first()) {
    return bad("Спершу видаліть оплати, записані після цієї", 409);
  }
  const s = await find(env, id), was = s && withoutPay(s, e);
  const [back] = await env.DB.batch([
    ...(was ? [env.DB.prepare("UPDATE services SET next_pay = ?2, pay_day = ?3, stopped_at = ?4 WHERE id = ?1 AND next_pay IS ?5 AND state = ?6 AND stopped_at IS ?7 RETURNING next_pay")
      .bind(id, was.next_pay, was.pay_day, was.stopped_at, s.next_pay, s.state, s.stopped_at)] : []),
    env.DB.prepare("DELETE FROM service_entries WHERE id = ?").bind(entryId),
  ]);
  const undone = !!was && back.results.length > 0, next = undone ? was.next_pay : null; // next порожній і тоді, коли дати до оплати не було
  note(env, { action: "delete", entity: "service_entries", id: entryId, changes: { ...diff("service_entries", ["service_id", ...WORK_FIELDS], e, {}), ...(undone ? { next_pay: [e.period_to, next] } : {}) } });
  return json({ ok: true, back: next, undone });
}

/* PUT /api/services/<id>/check { i, text, done } — галочка чекліста. Міняє один пункт, а не весь список: дві вкладки не затруть одна одну */
async function check(env, id, { i, text, done }) {
  if (!whole(i, 0, 49)) return bad("Некоректний запит");
  const at = "'$[" + Number(i) + "]";
  const row = await env.DB.prepare("UPDATE services SET checklist = json_set(checklist, " + at + ".done', json(?1)) WHERE id = ?2 AND checklist ->> " + at + ".text' = ?3 RETURNING *")
    .bind(done ? "true" : "false", id, String(text ?? "")).first();
  if (!row) return bad("Чекліст тим часом змінили. Відкрийте запис ще раз", 409);
  note(env, { action: "update", id, changes: { checklist: null } });
  return json(row);
}

/* GET /api/services/report — гроші за 12 місяців, разом із нинішнім, і скільки послуг почалося та завершилося */
async function report(env) {
  const today = await todayOf(env), from = addMonths(today.slice(0, 8) + "01", -11);
  const [money, started, closed] = (await env.DB.batch([
    env.DB.prepare("SELECT substr(paid_at, 1, 7) AS month, SUM(CASE WHEN kind = 'period' THEN amount_minor ELSE 0 END) AS period_minor, " +
      "SUM(CASE WHEN kind = 'work' THEN amount_minor ELSE 0 END) AS work_minor FROM service_entries WHERE paid_at >= ? GROUP BY 1").bind(from),
    env.DB.prepare("SELECT substr(started_at, 1, 7) AS month, COUNT(*) AS n FROM services WHERE started_at >= ? AND state <> 'prep' GROUP BY 1").bind(from),
    env.DB.prepare("SELECT substr(closed_at, 1, 7) AS month, COUNT(*) AS n FROM services WHERE closed_at >= ? AND started_at IS NOT NULL GROUP BY 1").bind(from), // не почалася — не пішла
  ])).map((r) => new Map(r.results.map((x) => [x.month, x])));
  return json(Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(from, 11 - i).slice(0, 7), m = money.get(month) || {};
    return { month, period_minor: m.period_minor || 0, work_minor: m.work_minor || 0, started: (started.get(month) || {}).n || 0, closed: (closed.get(month) || {}).n || 0 };
  }));
}

export async function handleServices(request, env, url, parts, pageParams) {
  const method = request.method, id = Number(parts[2]) || 0, action = parts[3] || "", entryId = Number(parts[4]) || 0;
  if (method === "GET") {
    if (parts[2] === "report") return report(env);
    if (id) {
      const [s, { results }] = await Promise.all([find(env, id), env.DB.prepare("SELECT * FROM service_entries WHERE service_id = ? ORDER BY id DESC LIMIT 300").bind(id).all()]);
      const last = results.find((e) => e.kind === "period"), was = s && last && withoutPay(s, last);
      if (last) Object.assign(last, { undone: !!was, back: was ? was.next_pay : null }); // що поверне її видалення: картка каже про це до нього
      return json(results);
    }
    const { limit, offset } = pageParams(url), today = await todayOf(env), must = await mustPay(env);
    const { results } = await env.DB.prepare(SELECT + "ORDER BY s.id DESC LIMIT ? OFFSET ?").bind(limit, offset).all();
    return json(results.map((s) => shown(s, today, must)));
  }
  if (method === "DELETE") {
    if (!id) return bad("Не вказано номер запису");
    if (action === "entries" && entryId) return dropEntry(env, id, entryId);
    if (action) return bad("Така дія тут не підтримується", 405);
    const pre = await find(env, id);
    if (!pre) { note(env, { skip: true }); return json({ ok: true }); }
    await env.DB.batch([env.DB.prepare("DELETE FROM service_entries WHERE service_id = ?").bind(id), env.DB.prepare("DELETE FROM services WHERE id = ?").bind(id)]);
    note(env, { changes: diff("services", FIELDS, pre, {}) });
    return json({ ok: true });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("Некоректний запит");
  if (method === "POST" && !parts[2]) return create(env, body);
  if (id && method === "POST" && action === "pay") return pay(env, id, body);
  if (id && method === "POST" && action === "works") return saveWork(env, id, 0, body);
  if (id && method === "PUT" && action === "works" && entryId) return saveWork(env, id, entryId, body);
  if (id && method === "PUT" && action === "check") return check(env, id, body);
  if (id && method === "PUT" && !action) return update(env, id, body);
  return bad("Така дія тут не підтримується", 405);
}

/* ---------- Нагадування в Telegram: раз на день, із REMIND_HOUR за часом CRM. Кличе cron (worker.js) ---------- */
const REMIND_HOUR = 9, MAX_LINES = 30, POINTS = [30, 14, 7, 3, 1, 0];
export const PAY_DAYS = 3, DEADLINE_DAYS = 30;
const daysSetting = (v, usual) => v !== undefined && whole(v, 0, 365) ? Number(v) : usual;

/* Чи настав після дня from і до дня to включно день нагадування: за lead днів, далі за 14, 7, 3, 1, у сам день, а прострочене — раз на тиждень.
   Тому cron, що не спрацював кілька днів, нічого не пропустить, а те саме щодня не повторюється */
export function reminds(date, from, to, lead) {
  const a = daysBetween(from, date), b = daysBetween(to, date);
  return [lead, ...POINTS.filter((p) => p < lead)].some((p) => p < a && p >= b) || b < 0 && Math.floor(-b / 7) > Math.max(0, Math.floor(-a / 7));
}

/* Про строк — один раз (told): за lead днів або щойно cron зможе, тож і про вписаний пізніше. Давно минулий, про який не нагадали, — історія */
const due = (d, from, today, lead) => !d.told && daysBetween(today, d.date) <= lead && d.date >= from;
/* payLead = null — про оплату не нагадувати */
export function servicesMessage(rows, from, today, payLead, deadlineLead) {
  const short = (day) => day.split("-").reverse().slice(0, day.slice(0, 4) === today.slice(0, 4) ? 2 : 3).join(".");
  const cut = (v, max) => { const c = [...line(v, 1000)]; return c.length > max ? c.slice(0, max).join("") + "…" : c.join(""); };
  const who = (s) => (s.client ? " · " + tgEsc(cut(s.client, 60)) : "") + (s.client_phone ? ", " + tgEsc(cut(s.client_phone, 30)) : "");
  const soon = [], late = [], dates = [];
  for (const s of rows) {
    const name = tgEsc(cut(s.name, 80));
    if (payLead !== null && s.state === "active" && bills(s) && s.next_pay && reminds(s.next_pay, from, today, payLead)) {
      const owed = periodsOwed(s, today);
      if (owed) late.push([s.next_pay, name + " — <b>" + money(owed * s.price_minor / 100) + " ₴</b>, з " + short(s.next_pay) + who(s)]);
      else soon.push([s.next_pay, (s.next_pay === today ? "сьогодні" : short(s.next_pay)) + " — " + name + ", " + money(s.price_minor / 100) + " ₴" + who(s)]);
    }
    for (const d of parsed(s.deadlines)) {
      if (due(d, from, today, deadlineLead)) dates.push([d.date, (d.date < today ? "минув " : "") + (d.date === today ? "сьогодні" : short(d.date)) + " — " + tgEsc(cut(d.label, 60)) + ": " + name + who(s)]);
    }
  }
  const part = (title, all) => !all.length ? [] : ["<b>" + title + "</b>\n" + all.sort((x, y) => x[0] < y[0] ? -1 : 1).slice(0, MAX_LINES).map((x) => "• " + x[1]).join("\n") +
    (all.length > MAX_LINES ? "\n… і ще " + (all.length - MAX_LINES) + " — у CRM" : "")];
  return [...part("💳 Скоро оплата", soon), ...part("❗ Оплату прострочено", late), ...part("📅 Строки", dates)].join("\n\n");
}

export async function remindServices(env, now = Date.now()) {
  const s = await getSettings(env);
  if (s.services !== "1" || s.tg_notify_services === "0") return;
  const at = localStamp(now, timeZone(s)), today = at.slice(0, 10);
  if (Number(at.slice(11, 13)) < REMIND_HOUR || s.services_reminded === today) return;
  const { token, chatIds } = await tgConfig(env, s);
  if (!token || !chatIds.length) return; // Telegram не підключено
  const { results } = await env.DB.prepare(SELECT + "WHERE s.state <> 'closed' AND (s.next_pay IS NOT NULL OR s.deadlines IS NOT NULL)").all();
  const from = s.services_reminded && s.services_reminded < today ? s.services_reminded : addDays(today, -1);
  const lead = daysSetting(s.services_deadline_days, DEADLINE_DAYS);
  const text = servicesMessage(results, from, today, s.services_must_pay === "1" ? daysSetting(s.services_pay_days, PAY_DAYS) : null, lead);
  if (text && !(await sendTelegram(env, text, "services", s)).ok) return; // не дійшло — наступний запуск cron спробує ще раз
  const told = results.map((r) => ({ id: r.id, was: r.deadlines, all: parsed(r.deadlines) })).filter((r) => r.all.some((d) => due(d, from, today, lead)))
    .map(({ id, was, all }) => ({ id, was, now: JSON.stringify(all.map((d) => due(d, from, today, lead) ? { ...d, told: true } : d)) }));
  await env.DB.batch([
    env.DB.prepare("UPDATE services SET deadlines = j.value ->> 'now' FROM json_each(?) j WHERE services.id = j.value ->> 'id' AND services.deadlines = j.value ->> 'was'").bind(JSON.stringify(told)), // was — тим часом строки змінили в CRM
    settingStatement(env, "services_reminded", today),
  ]);
}
