/* Спільні помічники для worker.js і messengers.js */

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

/* Секрети месенджерів ніколи не віддаються в браузер — лише ознака, що вони задані (<key>_set) */
export const SECRET_KEYS = ["ig_token", "ig_app_secret", "viber_token"];

export function publicSettings(all) {
  const out = { ...all };
  for (const k of SECRET_KEYS) {
    if (out[k]) out[k + "_set"] = "1";
    delete out[k];
  }
  return out;
}

export async function saveSettings(env, values) {
  const stmt = env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  for (const [k, v] of Object.entries(values)) await stmt.bind(String(k), String(v)).run();
}

/* Останні 9 цифр телефону: 0671234567, +38 (067) 123-45-67 і 380671234567 → 671234567 */
export function phoneKey(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : "";
}

/* Телефон без пробілів, дужок, дефісів і плюса — для порівняння в SQL */
export const SQL_DIGITS = (col) =>
  "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(" + col + ",''),' ',''),'-',''),'(',''),')',''),'+',''),'.','')";

export async function findContactByPhone(env, phone) {
  const key = phoneKey(phone);
  if (!key) return null;
  return await env.DB.prepare(
    "SELECT * FROM contacts WHERE " + SQL_DIGITS("phone") + " LIKE ? ORDER BY id ASC LIMIT 1"
  ).bind("%" + key).first();
}
