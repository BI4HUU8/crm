/* Спільні помічники для worker.js та інших модулів */

export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "Content-Type,Accept",
};

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
  });

/* Старі артикули «AS-0001» → «1» (опубліковані сторінки сайту ще можуть слати їх) */
export const normSku = (s) => (s == null ? s : String(s).replace(/^AS-0*(\d+)$/i, "$1"));

export const bad = (message, status = 400) => json({ error: message }, status);

/* Усі налаштування, разом із секретами — тільки для використання всередині воркера */
export async function getSettings(env) {
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
    const out = {};
    for (const row of results) out[row.key] = row.value;
    return out;
  } catch (e) {
    return {};
  }
}

/* Секрети (месенджери, Нова Пошта, Telegram) ніколи не віддаються в браузер — лише ознака, що вони задані (<key>_set).
   Через це XSS у CRM не вкраде токен, а порожнє поле в UI означає «не змінювати». */
export const SECRET_KEYS = ["ig_token", "ig_app_secret", "viber_token", "viber_ch_token", "np_token", "tg_token", "tgc_token"];

/* Ключі, які веде тільки сервер: через PUT /api/settings їх не можна підмінити */
export const SERVER_KEYS = [
  "schema_version", "tg_last", "ig_verify_token", "ig_account_name", "ig_account_id",
  "ig_token_until", "ig_refresh_at", "ig_username", "viber_name", "viber_uri", "viber_ch_from", "viber_ch_name",
  "tgc_username", "tgc_name", "tgc_secret",
];

export function publicSettings(all) {
  const out = { ...all };
  for (const k of SECRET_KEYS) {
    if (out[k]) out[k + "_set"] = "1";
    delete out[k];
  }
  return out;
}

const UPSERT_SETTING =
  "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value";

export async function saveSettings(env, values) {
  const entries = Object.entries(values);
  if (!entries.length) return;
  await env.DB.batch(entries.map(([k, v]) => env.DB.prepare(UPSERT_SETTING).bind(String(k), String(v))));
}

/* Останні 9 цифр телефону: 0671234567, +38 (067) 123-45-67 і 380671234567 → 671234567.
   Те саме обчислює SQL-тригер у schema.sql (колонка contacts.phone_key). */
export function phoneKey(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : "";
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

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const money = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
};
