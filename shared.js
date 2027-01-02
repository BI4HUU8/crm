/* Спільні помічники для worker.js та інших модулів */

/* CORS тут немає навмисно: API читають лише сторінки самої CRM і /admin/ на цьому ж домені */
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });

/* Запит, що міняє дані, прийшов не зі сторінки CRM чи /admin/. Cookie входу Cloudflare Access браузер додає
   і до запитів із чужих сайтів, тож без цієї перевірки будь-яка відкрита вкладка могла б писати в CRM від імені власника.
   Origin браузер ставить сам, підробити його сторінка не може; запити без браузера (curl, сервіси) його не мають. */
export function isForeignWrite(request, url) {
  if (request.method === "GET" || request.method === "HEAD") return false;
  const origin = request.headers.get("origin");
  if (origin) return origin !== url.origin;
  const site = request.headers.get("sec-fetch-site");
  return !!site && site !== "same-origin" && site !== "none";
}

/* Заголовки сторінок CRM і /admin/: не показувати їх у фреймі чужого сайту, не вгадувати тип файла */
export const PAGE_HEADERS = {
  "x-frame-options": "SAMEORIGIN",
  "content-security-policy": "frame-ancestors 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

/* script-src для вбудованих у сторінку скриптів: за хешем кожного, тож дописаний у дані <script> чи onclick браузер не запустить */
export async function scriptHashes(html) {
  const codes = [...html.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const hashes = await Promise.all(codes.map(async (code) => {
    const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
    return "'sha256-" + btoa(String.fromCharCode(...new Uint8Array(sum))) + "'";
  }));
  return hashes.join(" ");
}

/* CSP сторінок адмінки сайту. base — адреса її теки: скрипти беруться лише звідти й лише свої.
   Рамки перегляду успадковують цей CSP, тож стилі, шрифти, картинки й <base> дозволено з будь-якого https: їх задає тема сайту.
   connect-src теж широкий: GitHub, IndexNow і CRM іншого сайту — адреси з налаштувань */
export const adminCsp = async (html, base) =>
  "default-src 'self'; script-src " + base + " " + await scriptHashes(html) + "; style-src 'self' 'unsafe-inline' https:; " +
  "font-src 'self' https: data:; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; connect-src 'self' https: data: blob:; " +
  "frame-src 'self' https: blob:; object-src 'none'; base-uri 'self' https:; form-action 'self'; frame-ancestors 'self'";

export const bad = (message, status = 400) => json({ error: message }, status);

/* Усі налаштування, разом із секретами — тільки для використання всередині воркера.
   Збій бази — помилка, а не порожні налаштування: з ними CRM мовчки працювала б за стандартними статусами й затерла б власні */
export async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  return Object.fromEntries(results.map((row) => [row.key, row.value]));
}

/* Статуси замовлень, доки їх не міняли в Налаштуваннях (той самий список — DEFAULT_STAGES в index.html) */
const DEFAULT_STAGES = [
  { key: "new", label: "Новий", menu: false, closed: false },
  { key: "contacted", label: "Обговорення", menu: false, closed: false },
  { key: "qualified", label: "Пакування", menu: false, closed: false },
  { key: "proposal", label: "Відправлені", menu: true, closed: false },
  { key: "won", label: "Виконані", menu: true, closed: true },
  { key: "lost", label: "Відмовлено", menu: true, closed: true },
];
export function stageList(settings) {
  let list = null;
  try { list = JSON.parse(settings.stages || "[]"); } catch (e) { /* стандартні */ }
  // «Новий» завершальним не буває, хай би що записали раніше: нові замовлення ставали б продажами
  list = Array.isArray(list) ? list.filter((s) => s && s.key).map((s) => s.key === "new" && s.closed ? { ...s, closed: false } : s) : [];
  return list.length ? list : DEFAULT_STAGES;
}

/* Завершальні статуси: «Виконані», «Відмовлено» і власні з позначкою closed. doneStages — ті з них, де товар у клієнта: усі, крім «Відмовлено».
   Єдине правило для звітів, CSV, складу й видалення даних; те саме в index.html — closedStageKeys */
export const closedStages = (settings) => [...new Set(["won", "lost", ...stageList(settings).filter((s) => s.closed).map((s) => s.key)])];
export const doneStages = (settings) => closedStages(settings).filter((k) => k !== "lost");

/* Отримувач і адреса одного замовлення (deals.delivery, JSON). Ті самі ключі пише crm-public (orderDelivery).
   Повертає рядок для бази, null — усі поля порожні, undefined — прислали не те */
const DELIVERY_KEYS = ["name", "firstName", "lastName", "phone", "email", "method", "type", "city", "region", "cityRef", "branch", "branchRef", "street", "streetRef", "building", "flat", "address"];
export function cleanDelivery(v) {
  let d = v;
  if (typeof v === "string") {
    try { d = JSON.parse(v); } catch (e) { return undefined; }
  }
  if (!d || typeof d !== "object" || Array.isArray(d)) return undefined;
  const out = {};
  for (const k of DELIVERY_KEYS) {
    const s = String(d[k] ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (s) out[k] = s;
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

/* Секрети (месенджери, Нова Пошта, Telegram) ніколи не віддаються в браузер — лише ознака, що вони задані (<key>_set).
   Через це XSS у CRM не вкраде токен, а порожнє поле в UI означає «не змінювати». */
export const SECRET_KEYS = ["ig_token", "ig_app_secret", "np_token", "tg_token", "tgc_token", "tgc_secret"];

/* Ключі, які веде тільки сервер: через PUT /api/settings їх не можна підмінити */
export const SERVER_KEYS = [
  "schema_version", "payments_since", "tg_last", "tg_fail", "tasks_reminded", "services_reminded", "ig_verify_token", "ig_account_name", "ig_account_id",
  "ig_token_until", "ig_refresh_at", "ig_username",
  "tgc_username", "tgc_name", "tgc_secret", "tgc_about_was",
];

export function publicSettings(all) {
  const out = { ...all };
  delete out.ig_verify_token; // лише GET /api/messengers — поле «Verify token» у Налаштуваннях
  for (const k of SECRET_KEYS) {
    if (out[k]) out[k + "_set"] = "1";
    delete out[k];
  }
  return out;
}

const UPSERT_SETTING =
  "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value";

export const settingStatement = (env, key, value) => env.DB.prepare(UPSERT_SETTING).bind(String(key), String(value));

export async function saveSettings(env, values) {
  const entries = Object.entries(values);
  if (!entries.length) return;
  await env.DB.batch(entries.map(([k, v]) => settingStatement(env, k, v)));
}

/* Статуси контакту; ті самі — CONTACT_STATUS_LABELS в index.html */
export const CONTACT_STATUS = { lead: "Лід", prospect: "Потенційний", customer: "Клієнт", churned: "Втрачений" };

/* Позначки клієнта (contacts.tags): через кому, звичні — першими. BAD_TAG застерігає в замовленні. Ті самі слова — в index.html */
export const CLIENT_TAGS = ["Постійний", "Опт", "Не забирає"], BAD_TAG = "Не забирає";
const MAX_TAGS = 10, MAX_TAG = 40;
function tagList(v) {
  const usual = new Map(CLIENT_TAGS.map((t) => [t.toLowerCase(), t])), out = new Map();
  for (const part of String(v ?? "").split(/[,;\n]/)) {
    const tag = part.replace(/\s+/g, " ").trim(), key = tag.toLowerCase();
    if (tag && !out.has(key)) out.set(key, usual.get(key) || tag);
  }
  const all = [...out.values()];
  return [...CLIENT_TAGS.filter((t) => all.includes(t)), ...all.filter((t) => !CLIENT_TAGS.includes(t))];
}
export const cleanTags = (v) => tagList(v).join(", ") || null;
export const tagsError = (v) => tagList(v).length > MAX_TAGS ? "Позначок — не більше " + MAX_TAGS + " на клієнта" : tagList(v).some((t) => t.length > MAX_TAG) ? "Позначка — до " + MAX_TAG + " знаків" : null;

/* Звичні причини відмови й повернення (ті самі — в index.html). Іншу вписують самі, а в ній буває імʼя: знеособлення лишає тільки ці */
export const NOT_TAKEN = "Не забрали посилку";
export const LOST_REASONS = ["Передумали", "Дорого", "Немає в наявності", "Не відповідає", NOT_TAKEN, "Купили в іншому місці", "Помилкове замовлення"];
export const RETURN_REASONS = ["Не підійшов", "Передумали", "Брак", "Пошкоджено в дорозі", "Надіслали не той товар"];

/* Звичні способи оплати й перевізники (ті самі — в index.html). Решту вписують руками, а там буває імʼя: у журнал дій такого значення не пишемо */
export const PAY_USUAL = ["Накладений платіж", "Оплата карткою", "Готівка"];
export const CARRIERS = ["Delivery", "Meest", "Укрпошта", "SAT"];

/* Останні 9 цифр телефону: 0671234567, +38 (067) 123–45–67 і «0671234567 (Олена, після 18)» → 671234567; не номер — null.
   Номер від примітки відділяють літери, а після українського номера зайвих цифр не беремо. Те саме в telHref (index.html).
   Кожен запис contacts.phone пише поруч і contacts.phone_key — за ним шукаємо клієнта */
const firstNumber = (phone) => String(phone || "").split(/\p{L}+/u).map((s) => s.replace(/\D/g, "")).find((s) => s.length >= 9) || "";
const uaNumber = (digits) => (/^(?:(?:00)?3?800?|0)([3-9]\d{8})/.exec(digits) || [])[1];
export function phoneKey(phone) {
  const digits = firstNumber(phone);
  return uaNumber(digits) || digits.slice(-9) || null;
}
/* Номер із кодом країни, лише цифри: «8 067…», «00380…» і «067… (Олена)» → 380671234567; не номер — "" */
export function phoneFull(phone) {
  const digits = firstNumber(phone), ua = uaNumber(digits);
  return ua ? "380" + ua : digits.replace(/^00(?=[1-9])/, "");
}

/* Лишено для сумісності: телефон без пробілів, дужок, дефісів і плюса */
export const SQL_DIGITS = (col) =>
  "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(" + col + ",''),' ',''),'-',''),'(',''),')',''),'+',''),'.','')";

/* Пошук контакта за нормалізованим телефоном (індекс idx_contacts_phone_key) */
export async function findContactByPhone(env, phone) {
  const key = phoneKey(phone);
  if (!key) return null;
  return await env.DB.prepare("SELECT * FROM contacts WHERE phone_key = ? ORDER BY id ASC LIMIT 1").bind(key).first();
}

/* ---------- Часовий пояс (налаштування timezone) ----------
   У базі весь час — UTC. Пояс потрібен для меж днів у звітах, групування по днях і дат у CSV.
   Те саме для браузера — setTimezone / tzParts в index.html. */
export const DEFAULT_TZ = "Europe/Kyiv";

export function timeZone(settings) {
  for (const tz of [settings && settings.timezone, DEFAULT_TZ]) {
    if (!tz) continue;
    try { new Intl.DateTimeFormat("en-GB", { timeZone: tz }); return tz; } catch (e) { /* невідомий пояс */ }
  }
  return "UTC";
}

/* Зсув поясу в мс на момент ts. Intl повільний (ліміт CPU на Free — 10 мс), тому зсув рахуємо раз на добу UTC,
   а точно — лише в добу, коли переводять годинник. */
const fmtCache = new Map();
const dayOffsets = new Map();
function exactOffset(ts, tz) {
  let fmt = fmtCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    fmtCache.set(tz, fmt);
  }
  const p = {};
  for (const x of fmt.formatToParts(new Date(ts))) p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ts / 1000) * 1000;
}
function offsetAt(ts, tz) {
  const day = Math.floor(ts / 864e5);
  const at = (d) => {
    const key = tz + d;
    if (!dayOffsets.has(key)) {
      if (dayOffsets.size > 5000) dayOffsets.clear();
      dayOffsets.set(key, exactOffset(d * 864e5, tz));
    }
    return dayOffsets.get(key);
  };
  const a = at(day);
  return a === at(day + 1) ? a : exactOffset(ts, tz);
}

/* Місцевий час у поясі tz: «2026-12-22 09:05:00» */
export const localStamp = (ts, tz) => new Date(ts + offsetAt(ts, tz)).toISOString().slice(0, 19).replace("T", " ");
export const localDay = (ts, tz) => localStamp(ts, tz).slice(0, 10);

export const addDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/* Початок місцевого дня day у UTC, у форматі колонок created_at. Зсув уточнюємо двічі — через перехід на літній час. */
export function dayStartUtc(day, tz) {
  const wall = Date.parse(day + "T00:00:00Z");
  const ts = wall - offsetAt(wall - offsetAt(wall, tz), tz);
  return new Date(ts).toISOString().slice(0, 19).replace("T", " ");
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const money = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
};
