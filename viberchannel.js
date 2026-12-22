/* Сповіщення у власний канал Viber (Channels Post API) — безкоштовна пара до Telegram: бот не потрібен.
   Канал можуть читати сторонні, тому сюди НЕ потрапляють дані клієнтів: імʼя, телефон, адреса, ТТН, текст листування.
   Дубль channelText і надсилання — у crm-public/worker.js (замовлення з сайту): міняючи одне, міняйте й інше. */
import { getSettings, saveSettings } from "./shared.js";

const API = "https://chatapi.viber.com/pa/";

async function call(token, method, body) {
  const res = await fetch(API + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ auth_token: token, ...body }),
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new Error("Viber: некоректна відповідь (HTTP " + res.status + ")");
  if (data.status !== 0) {
    if (data.status === 2) throw new Error("Viber не прийняв токен каналу");
    throw new Error("Viber: " + (data.status_message || "помилка") + " (статус " + data.status + ")");
  }
  return data;
}

/* Лише дозволені рядки: заголовок, товари, сума, статус посилки, залишки */
export function channelText(html) {
  const lines = String(html).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").split("\n");
  // Повідомлення клієнта: лише з якого месенджера, без жодного рядка його тексту
  if (/^💬/u.test(lines[0])) return lines[0].replace(/^💬 (\S+).*$/u, "💬 $1: нове повідомлення в CRM");
  return lines
    .filter((l) => /^(🛒|•|💰|📦|⚠️|Замовлення #)/u.test(l))
    .map((l) => l.replace(/^(📦|⚠️) .*? — /u, "$1 ")) // без номера ТТН
    .join("\n").slice(0, 7000);
}

/* Фонове сповіщення; помилка не ламає основну дію */
export async function channelNotify(env, html, settings) {
  try {
    const s = settings || (await getSettings(env));
    if (!s.viber_ch_token || !s.viber_ch_from || s.viber_ch_on === "0") return;
    const text = channelText(html);
    if (text) await call(s.viber_ch_token, "post", { from: s.viber_ch_from, type: "text", text });
  } catch (e) {
    console.error("viber channel:", e && e.message);
  }
}

/* Підключення однією кнопкою: webhook (без нього Viber не дає публікувати) → відправник → тестовий допис */
export async function channelConnect(env, webhookUrl) {
  const s = await getSettings(env);
  if (!s.viber_ch_token) return { ok: false, error: "Спочатку збережіть токен каналу" };
  try {
    await call(s.viber_ch_token, "set_webhook", { url: webhookUrl });
    const info = await call(s.viber_ch_token, "get_account_info", {});
    const admin = (info.members || []).find((m) => m.role === "superadmin");
    if (!admin) return { ok: false, error: "Viber не повернув власника каналу (superadmin)" };
    await saveSettings(env, { viber_ch_from: admin.id, viber_ch_name: info.name || "Канал" });
    await call(s.viber_ch_token, "post", { from: admin.id, type: "text", text: "✅ CRM: тестове сповіщення. Канал підключено." });
    return { ok: true, name: info.name || "Канал" };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
