/* Сповіщення в Telegram.
   Кожна спроба надсилання записується в settings.tg_last (час, тип, результат, помилка), а невдала — ще й у tg_fail:
   наступна вдала її не затре, тож у Налаштуваннях видно, чому сповіщення не прийшло. Помилка Telegram ніколи
   не ламає основну дію (замовлення, повідомлення, оновлення статусів). */
import { getSettings, saveSettings, sleep, money, BAD_TAG } from "./shared.js";

const TG = "https://api.telegram.org/bot";

export const tgEsc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* Кілька отримувачів — chat_id через кому або пробіл */
export const tgChatIds = (s) => String(s.tg_chat_id || "").split(/[\s,;]+/).filter(Boolean);

export async function tgConfig(env, s) {
  const st = s || (await getSettings(env));
  return {
    token: String(st.tg_token || "").trim(),
    chatIds: tgChatIds(st),
  };
}

async function tgCall(token, method, payload) {
  try {
    const res = await fetch(TG + token + "/" + method, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload || {}),
    });
    const data = await res.json().catch(() => null);
    if (data && data.ok) return { ok: true, result: data.result };
    return {
      ok: false,
      status: res.status,
      error: (data && data.description) || "HTTP " + res.status,
      retryAfter: (data && data.parameters && data.parameters.retry_after) || 0,
    };
  } catch (e) {
    // у тексті помилки не повинно бути токена
    return { ok: false, status: 0, error: String(e.message || e).split(token).join("***") };
  }
}

const stripTags = (t) =>
  String(t).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/* Довжина тексту так, як її рахує Telegram: після розбору розмітки. Понад MAX_TEXT він відхиляє повідомлення цілком */
const MAX_TEXT = 4096;
const textLength = (html) => stripTags(html).length;
/* Обрізає по символах, а не посеред емодзі */
export const cut = (v, max, more = "…") => {
  const chars = [...String(v ?? "")];
  return chars.length > max ? chars.slice(0, max).join("") + more : chars.join("");
};

/* Одне повідомлення одному чату: HTML → (якщо Telegram не розібрав розмітку) звичайний текст → одна повторна спроба */
async function sendOne(token, chatId, text) {
  // Задовге (наприклад, довгий лист клієнта) — початок без розмітки: обрізаний тег Telegram не прийняв би
  const html = textLength(text) > MAX_TEXT
    ? { chat_id: chatId, text: stripTags(text).slice(0, MAX_TEXT - 40).replace(/[\uD800-\uDBFF]$/, "") + "…\n\nПовністю — у CRM", disable_web_page_preview: true }
    : { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true };
  const attempt = async () => {
    let r = await tgCall(token, "sendMessage", html);
    if (!r.ok && /parse entities|can't parse/i.test(r.error)) {
      r = await tgCall(token, "sendMessage", { chat_id: chatId, text: stripTags(text), disable_web_page_preview: true });
    }
    return r;
  };
  let r = await attempt();
  if (!r.ok && (r.retryAfter || r.status === 0 || r.status >= 500)) {
    await sleep(Math.min(r.retryAfter || 1, 3) * 1000);
    r = await attempt();
  }
  return r;
}

async function logResult(env, kind, res) {
  try {
    const at = new Date().toISOString(), error = res.error || ""; // дійшло не всім отримувачам — теж збій
    await saveSettings(env, {
      tg_last: JSON.stringify({ at, kind, ok: !!res.ok, error: res.ok ? "" : error }),
      ...(error ? { tg_fail: JSON.stringify({ at, kind, error }) } : {}),
    });
  } catch (e) { /* журнал не критичний */ }
}

export async function sendTelegram(env, text, kind = "message", settings) {
  // База на мить не відповіла — пробуємо ще раз: сповіщення про замовлення інакше зникло б
  const cfg = await tgConfig(env, settings).catch(() => sleep(1000).then(() => tgConfig(env, settings))).catch(() => null);
  let res;
  if (!cfg) res = { ok: false, error: "Збій бази: налаштування Telegram не прочитано" };
  else if (!cfg.token) res = { ok: false, error: "Не задано токен бота" };
  else if (!cfg.chatIds.length) res = { ok: false, error: "Не задано chat_id" };
  else {
    const errors = [];
    let sent = 0;
    for (const chat of cfg.chatIds) {
      const r = await sendOne(cfg.token, chat, text);
      if (r.ok) sent++;
      else errors.push(chat + ": " + r.error);
    }
    res = sent ? { ok: true, sent, failed: errors.length, error: errors.join("; ") } : { ok: false, error: errors.join("; ") };
  }
  await logResult(env, kind, res);
  return res;
}

/* Надіслати у фоні: відповідь користувачу не чекає на Telegram */
export function tgNotify(env, ctx, text, kind, settings) {
  const p = sendTelegram(env, text, kind, settings).catch(() => ({ ok: false }));
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
  return p;
}

export async function tgCheck(env) {
  const { token } = await tgConfig(env);
  if (!token) return { ok: false, error: "Не задано токен бота" };
  const r = await tgCall(token, "getMe", {});
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, bot: "@" + (r.result.username || r.result.first_name || "bot") };
}

/* Чати, які писали боту — щоб не шукати chat_id вручну */
export async function tgChats(env) {
  const { token } = await tgConfig(env);
  if (!token) return { ok: false, error: "Не задано токен бота", chats: [] };
  const r = await tgCall(token, "getUpdates", { limit: 100, allowed_updates: ["message", "channel_post", "my_chat_member", "callback_query"] });
  if (!r.ok) {
    const hint = r.status === 409
      ? " У бота підключено webhook — getUpdates не працює. Вкажіть chat_id вручну (напишіть @userinfobot) або вимкніть webhook бота."
      : "";
    return { ok: false, error: r.error + hint, chats: [] };
  }
  const seen = new Map();
  for (const u of r.result || []) {
    const msg = u.message || u.channel_post || u.edited_message || (u.callback_query && u.callback_query.message);
    const chat = (msg && msg.chat) || (u.my_chat_member && u.my_chat_member.chat);
    if (!chat) continue;
    const title = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(" ") || chat.username || String(chat.id);
    seen.set(String(chat.id), { id: String(chat.id), title, type: chat.type });
  }
  return { ok: true, chats: Array.from(seen.values()) };
}

/* ---------- Тексти сповіщень ---------- */

/* Ціна, яку надіслав сайт */
const clientPrice = (i) => Number(i.client_price_minor) || 0;
const priceDiffers = (i) => clientPrice(i) > 0 && clientPrice(i) !== (Number(i.unit_price_minor) || 0);

/* Замовлення з довгим списком не влізе в одне повідомлення: примітку обрізаємо, а позицій показуємо стільки, скільки вміщується.
   Номер, покупець і сума є завжди */
const MAX_DETAILS = 1000;

export function orderMessage({ contact, deal, items, details }) {
  const saved = [contact && contact.first_name, contact && contact.last_name].filter(Boolean).join(" ");
  let buyer = {};
  try { buyer = JSON.parse(deal.delivery || "{}") || {}; } catch (e) { /* замовлення без даних отримувача */ }
  const name = cut(buyer.name || saved || "—", 200);
  const phone = buyer.phone || (contact && contact.phone);
  const email = buyer.email || (contact && contact.email);
  const lines = (items || []).map((i) =>
    "• " + tgEsc(cut(i.name || i.slug || "—", 200)) + " × " + (Number(i.quantity) || 0) +
    " — " + money(((Number(i.quantity) || 0) * (Number(i.unit_price_minor) || 0)) / 100) + " ₴" +
    (priceDiffers(i) ? "\n   ⚠️ ціна на сайті " + money(clientPrice(i) / 100) + " ₴, у базі " + money((Number(i.unit_price_minor) || 0) / 100) + " ₴ — можливо, сайт не оновився" : "") +
    (i.client_name ? "\n   ⚠️ на сайті інша назва: " + tgEsc(cut(i.client_name, 200)) : "")
  );
  const det = String(details || "").replace(/^orderId: .*\n?/m, "").trim();
  const head = "🛒 <b>Нове замовлення #" + deal.id + "</b>\n" +
    tgEsc(cut(deal.title, 200)) + "\n\n" +
    "👤 " + tgEsc(name) + (saved && saved.toLowerCase() !== name.toLowerCase() ? " (у контактах: " + tgEsc(cut(saved, 200)) + ")" : "") + "\n" +
    (phone ? "📞 " + tgEsc(cut(phone, 100)) + "\n" : "") +
    (email ? "✉️ " + tgEsc(cut(email, 200)) + "\n" : "") +
    (contact && contact.tags ? (contact.tags.split(", ").includes(BAD_TAG) ? "⚠️" : "🏷") + " <b>" + tgEsc(contact.tags) + "</b>\n" : "");
  const foot = (det ? "\n" + tgEsc(cut(det, MAX_DETAILS, "… (повністю — у CRM)")) + "\n" : "") +
    "\n💰 <b>" + money(deal.amount) + " ₴</b>";
  const rest = (n) => "…і ще " + n + " — повний список у CRM";
  let room = MAX_TEXT - textLength(head + foot) - rest(lines.length).length - 3; // 3 — переноси навколо списку
  let shown = 0;
  while (shown < lines.length && (room -= textLength(lines[shown]) + 1) >= 0) shown++;
  const list = shown < lines.length ? [...lines.slice(0, shown), rest(lines.length - shown)] : lines;
  return head + (list.length ? "\n" + list.join("\n") + "\n" : "") + foot;
}

/* Лист із форми зв'язку. known — наявний контакт, до якого його дописано.
   Telegram не приймає понад 4096 символів, а лист буває до 4000: довгий обрізаємо, повний текст — у завданні CRM */
const MAX_LETTER = 1500;

export function contactMessage({ name, phone, email, subject, notes }, known) {
  const saved = known ? [known.first_name, known.last_name].filter(Boolean).join(" ") : "";
  const letter = [...String(notes || "")];
  return "📝 <b>Повідомлення з форми на сайті</b>\n" +
    tgEsc(subject || "") + "\n\n" +
    "👤 " + tgEsc(name || "—") + (saved && saved.toLowerCase() !== String(name || "").toLowerCase() ? " (у контактах: " + tgEsc(saved) + ")" : "") + "\n" +
    (phone ? "📞 " + tgEsc(phone) + "\n" : "") +
    (email ? "✉️ " + tgEsc(email) + "\n" : "") +
    "\n" + tgEsc(letter.slice(0, MAX_LETTER).join("")) + (letter.length > MAX_LETTER ? "…\n\nПовний текст — у CRM, «Завдання»" : "");
}

/* Відхилена спроба зламати форму сайту. hour — скільки їх із цієї IP за годину, most — більше журнал не пише */
export function attackMessage({ ip, form, from, fragment, country, provider }, hour, most) {
  return "🚨 <b>Спроба зламати сайт</b>\n" +
    "Форма: " + (form === "contact" ? "звʼязок" : "замовлення") + "\n" +
    "Надіслано: " + tgEsc(from) + "\n" +
    "Фрагмент: <code>" + tgEsc(fragment) + "</code>\n\n" +
    "IP: <code>" + tgEsc(ip || "невідома") + "</code>\n" +
    "Країна: " + tgEsc(country || "невідома") + "\n" +
    "Провайдер: " + tgEsc(provider || "невідомий") + "\n" +
    (hour > 1 ? "Спроб із цієї IP за годину: " + hour + (hour >= most ? " або більше" : "") + "\n" : "") +
    "\nЗапит відхилено, у базу нічого не потрапило. Усі спроби — у CRM: «Налаштування → Безпека й журнал дій»";
}

/* Зразок замовлення для кнопки «Тест замовлення»: той самий шлях, що й справжнє замовлення */
export function sampleOrder() {
  return {
    contact: { first_name: "Тест", last_name: "Клієнт", phone: "380501234567", email: "test@example.com" },
    deal: { id: 0, title: "Тестове замовлення", amount: 1250 },
    items: [
      { name: "Футболка", quantity: 2, unit_price_minor: 45000 },
      { name: "Кепка", quantity: 1, unit_price_minor: 35000 },
    ],
    details: "Доставка: Нова Пошта, Київ, Відділення №1\nОплата: Накладений платіж",
  };
}
