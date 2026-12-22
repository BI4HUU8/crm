/* ============================================================
   Instagram (Instagram Messaging API / Meta Graph API), Viber Bot API і Telegram Bot API
   - вебхуки: /webhook/instagram, /webhook/viber, /webhook/telegram (з перевіркою підпису / секрету), приходять через crm-public
   - кнопки месенджерів після замовлення на сайті: код deals.chat_token приходить у вебхуку й привʼязує розмову до замовлення
   - /webhook/media/<id>.jpeg — фото, які CRM надсилає клієнтам
   - API для інтерфейсу: /api/conversations…, /api/messengers…
   ============================================================ */
import { json, bad, getSettings, saveSettings, findContactByPhone } from "./shared.js";
import { tgNotify, tgEsc } from "./telegram.js";
import { channelConnect } from "./viberchannel.js";

const GRAPH_VERSION = "v23.0"; // версія Graph API; Meta підтримує кожну щонайменше 2 роки
const VIBER_API = "https://chatapi.viber.com/pa/";
const TG_API = "https://api.telegram.org/bot";
const CHANNEL_NAMES = { instagram: "Instagram", viber: "Viber", telegram: "Telegram" };

export async function listConversations(env) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM conversations ORDER BY COALESCE(last_at, created_at) DESC, id DESC LIMIT 300"
  ).all();
  return results;
}

/* ---------- Підписи вебхуків (HMAC-SHA256) ---------- */
async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function validSignature(secret, raw, given) {
  if (!secret || !given) return false;
  return sameString(String(given).trim().toLowerCase(), await hmacHex(secret, raw));
}

/* ---------- Розмови й повідомлення ---------- */
async function upsertConversation(env, channel, externalId, profile) {
  await env.DB.prepare(
    "INSERT INTO conversations (channel, external_id) VALUES (?, ?) ON CONFLICT(channel, external_id) DO NOTHING"
  ).bind(channel, String(externalId)).run();
  if (profile && (profile.name || profile.username || profile.avatar)) {
    await env.DB.prepare(
      "UPDATE conversations SET name=COALESCE(NULLIF(?,''),name), username=COALESCE(NULLIF(?,''),username), " +
      "avatar=COALESCE(NULLIF(?,''),avatar) WHERE channel=? AND external_id=?"
    ).bind(profile.name || "", profile.username || "", profile.avatar || "", channel, String(externalId)).run();
  }
  return await env.DB.prepare("SELECT * FROM conversations WHERE channel=? AND external_id=?")
    .bind(channel, String(externalId)).first();
}

function preview(text, attachments) {
  if (text) return String(text).slice(0, 200);
  if (attachments && attachments.length) return "📎 " + (attachments[0].type || "вкладення");
  return "";
}

/* Сповіщення в Telegram про нове вхідне повідомлення (вимикається: tg_notify_messages = 0) */
function notifyInbound(env, ctx, s, conv, text, attachments) {
  if (s.tg_notify_messages === "0") return;
  const label = CHANNEL_NAMES[conv.channel] || conv.channel;
  const who = conv.name || (conv.username ? "@" + conv.username : "Клієнт");
  const body = text || preview(text, attachments) || "—";
  tgNotify(env, ctx, "💬 <b>" + label + "</b> · " + tgEsc(who) + "\n" + tgEsc(String(body).slice(0, 500)), "message", s);
}

/* Повертає true, якщо повідомлення нове (не повтор вебхука) */
async function addMessage(env, conv, { direction, text, attachments, externalId, status }) {
  const att = attachments && attachments.length ? JSON.stringify(attachments) : null;
  const res = await env.DB.prepare(
    "INSERT OR IGNORE INTO messages (conversation_id, direction, text, attachments, external_id, status) VALUES (?,?,?,?,?,?)"
  ).bind(conv.id, direction, text || null, att, externalId ? String(externalId) : null, status || null).run();
  if (!res.meta || !res.meta.changes) return false;
  if (direction === "in") {
    await env.DB.prepare(
      "UPDATE conversations SET last_message=?, last_at=CURRENT_TIMESTAMP, last_in_at=CURRENT_TIMESTAMP, unread=unread+1 WHERE id=?"
    ).bind(preview(text, attachments), conv.id).run();
  } else {
    await env.DB.prepare("UPDATE conversations SET last_message=?, last_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(preview(text, attachments), conv.id).run();
  }
  return true;
}

/* Viber дає номер, коли клієнт натискає «Поділитися номером» — за ним знаходимо контакт */
async function setConversationPhone(env, conv, phone) {
  await env.DB.prepare("UPDATE conversations SET phone=? WHERE id=?").bind(phone, conv.id).run();
  if (conv.contact_id) return;
  const contact = await findContactByPhone(env, phone);
  if (contact) await env.DB.prepare("UPDATE conversations SET contact_id=? WHERE id=?").bind(contact.id, conv.id).run();
}

/* ---------- Автоприв'язка розмови до замовлення з сайту ----------
   crm-public дає кожному замовленню випадковий deals.chat_token і повертає сайту кнопки месенджерів із ним:
   Telegram ?start=<код>, Viber context=<код>, Instagram ig.me ?ref=<код>. Коли клієнт відкриває чат за кнопкою,
   месенджер передає код — розмова привʼязується лише до цього замовлення. До контакту її привʼязує підтверджений номер
   (кнопка «Поділитися номером») або менеджер: телефон у замовленні ніхто не перевіряє, і чужий номер інакше
   відкрив би сторонній людині ТТН та листування справжнього клієнта. */
const DEFAULT_ORDER_WELCOME = "Дякуємо! Замовлення №{order} отримали. Якщо є питання — пишіть сюди, менеджер відповість у цьому чаті.";

async function linkOrderByToken(env, conv, token) {
  token = String(token || "").trim().toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(token)) return null;
  const deal = await env.DB.prepare("SELECT id FROM deals WHERE chat_token=?").bind(token).first();
  if (!deal) return null;
  await env.DB.prepare("UPDATE deals SET conversation_id=? WHERE id=?").bind(conv.id, deal.id).run();
  return deal;
}

/* Запис в історії «відкрив чат за кнопкою»; повертає true лише першого разу (повторні відкриття не дублюються) */
async function addLinkNote(env, ctx, s, conv, deal) {
  const text = "🔗 Відкрив чат із сайту — замовлення №" + deal.id;
  const added = await addMessage(env, conv, { direction: "in", text, externalId: "order-" + deal.id });
  if (added) notifyInbound(env, ctx, s, conv, text, null);
  return added;
}

const orderWelcome = (s, deal) => String(s.order_chat_welcome || DEFAULT_ORDER_WELCOME).replace(/\{order\}/g, String(deal.id));

/* ============================================================
   Instagram
   ============================================================ */
function igHost(s) {
  return s.ig_api === "facebook" ? "https://graph.facebook.com/" : "https://graph.instagram.com/";
}

async function igFetch(s, path, init) {
  const res = await fetch(igHost(s) + GRAPH_VERSION + path, {
    ...init,
    headers: { "content-type": "application/json", authorization: "Bearer " + (s.ig_token || ""), ...(init && init.headers) },
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new Error("Instagram: некоректна відповідь");
  if (data.error) {
    const e = data.error;
    // 2534022 — повідомлення поза 24-годинним вікном
    if (e.error_subcode === 2534022 || /outside of allowed window/i.test(e.message || "")) {
      throw new Error("Минуло понад 24 години від останнього повідомлення клієнта — Instagram не дозволяє відповідати після цього.");
    }
    throw new Error("Instagram: " + (e.message || "помилка") + (e.code ? " (код " + e.code + ")" : ""));
  }
  return data;
}

async function igProfile(s, id) {
  try {
    const p = await igFetch(s, "/" + encodeURIComponent(id) + "?fields=name,username,profile_pic");
    return { name: p.name || "", username: p.username || "", avatar: p.profile_pic || "" };
  } catch (e) {
    return {};
  }
}

async function igWebhook(request, env, s, ctx) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    // Підтвердження підписки: Meta надсилає hub.challenge, його треба повернути як є
    const ok = url.searchParams.get("hub.mode") === "subscribe" &&
      s.ig_verify_token && url.searchParams.get("hub.verify_token") === s.ig_verify_token;
    return ok ? new Response(url.searchParams.get("hub.challenge") || "") : new Response("Forbidden", { status: 403 });
  }
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await request.text();
  const sig = (request.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
  if (!(await validSignature(s.ig_app_secret, raw, sig))) return new Response("Bad signature", { status: 403 });

  const body = JSON.parse(raw);
  if (body.object !== "instagram") return new Response("OK");
  for (const entry of body.entry || []) {
    for (const ev of entry.messaging || []) await igHandleEvent(env, s, ev, String(entry.id), ctx);
  }
  return new Response("EVENT_RECEIVED");
}

/* Клієнт відкрив чат за посиланням ig.me/m/<акаунт>?ref=<код> (подія messaging_referral або referral у першому повідомленні) */
async function igReferral(env, s, ev, accountId, ref, ctx) {
  const customerId = String((ev.sender && ev.sender.id) || "");
  if (!customerId || customerId === accountId) return;
  let conv = await upsertConversation(env, "instagram", customerId, null);
  if (!conv.name && !conv.username) {
    const profile = await igProfile(s, customerId);
    if (profile.name || profile.username) conv = await upsertConversation(env, "instagram", customerId, profile);
  }
  const deal = await linkOrderByToken(env, conv, ref);
  if (!deal || !(await addLinkNote(env, ctx, s, conv, deal))) return;
  try {
    const text = orderWelcome(s, deal);
    const mid = await igSend(s, conv, text, "");
    await addMessage(env, conv, { direction: "out", text, externalId: mid, status: "sent" });
  } catch (e) {
    console.error("ig welcome:", e.message);
  }
}

async function igHandleEvent(env, s, ev, accountId, ctx) {
  const m = ev.message;
  const ref = (ev.referral && ev.referral.ref) || (m && m.referral && m.referral.ref) ||
    (ev.postback && ev.postback.referral && ev.postback.referral.ref);
  if (ref && !(m && m.is_echo)) await igReferral(env, s, ev, accountId, ref, ctx);
  if (!m || m.is_deleted || m.is_unsupported) return;
  // is_echo — повідомлення, яке надіслав сам бізнес (з CRM або з додатку Instagram)
  const echo = !!m.is_echo;
  const party = echo ? ev.recipient : ev.sender;
  const customerId = String((party && party.id) || "");
  if (!customerId || customerId === accountId) return;

  let conv = await upsertConversation(env, "instagram", customerId, null);
  if (!conv.name && !conv.username) {
    const profile = await igProfile(s, customerId);
    if (profile.name || profile.username) conv = await upsertConversation(env, "instagram", customerId, profile);
  }
  const attachments = (m.attachments || []).map((a) => ({ type: a.type || "file", url: (a.payload && a.payload.url) || "" }));
  const added = await addMessage(env, conv, {
    direction: echo ? "out" : "in",
    text: m.text || "",
    attachments,
    externalId: m.mid,
    status: echo ? "sent" : null,
  });
  if (added && !echo) notifyInbound(env, ctx, s, conv, m.text || "", attachments);
}

async function igSend(s, conv, text, imageUrl) {
  if (!imageUrl && new TextEncoder().encode(text).length > 1000) {
    throw new Error("Задовге повідомлення: Instagram приймає до 1000 байтів (приблизно 500 українських літер)");
  }
  // Send API Meta: одне фото — message.attachment (однина); поле attachments Meta читає як масив
  const message = imageUrl ? { attachment: { type: "image", payload: { url: imageUrl } } } : { text };
  const r = await igFetch(s, "/me/messages", {
    method: "POST",
    body: JSON.stringify({ recipient: { id: conv.external_id }, message }),
  });
  return r.message_id || null;
}

/* Без цієї підписки Meta не надсилає вебхуки, навіть якщо токен і Callback URL правильні */
async function igSubscribe(s, accountId) {
  const node = s.ig_api === "facebook" ? "me" : encodeURIComponent(accountId);
  // messaging_referral — посилання ig.me з кодом замовлення; якщо Meta не приймає це поле, підписуємось лише на messages
  try {
    await igFetch(s, "/" + node + "/subscribed_apps?subscribed_fields=messages,messaging_referral", { method: "POST" });
  } catch (e) {
    await igFetch(s, "/" + node + "/subscribed_apps?subscribed_fields=messages", { method: "POST" });
  }
}

/* Довгостроковий токен Instagram Login діє 60 днів; продовжити можна, якщо йому вже понад 24 години */
async function igRefreshToken(env, s) {
  const res = await fetch("https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=" +
    encodeURIComponent(s.ig_token));
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) throw new Error((data.error && data.error.message) || "Не вдалося продовжити токен");
  const until = new Date(Date.now() + (Number(data.expires_in) || 0) * 1000).toISOString().slice(0, 10);
  await saveSettings(env, { ig_token: data.access_token, ig_token_until: until });
  return until;
}

const PHOTO_DAYS = 90;

/* Cron: продовжує токен Instagram, коли лишилось менш як 20 днів або строк невідомий (спроба раз на добу);
   прибирає старі надіслані фото */
export async function messengersCron(env, ctx) {
  await env.DB.prepare("DELETE FROM media WHERE created_at < datetime('now', ?)").bind("-" + PHOTO_DAYS + " days").run();
  const s = await getSettings(env);
  if (!s.ig_token || s.ig_api === "facebook") return;
  const left = s.ig_token_until ? (Date.parse(s.ig_token_until) - Date.now()) / 864e5 : null;
  if (left !== null && left > 20) return;
  if (Date.now() - (Date.parse(s.ig_refresh_at || "") || 0) < 864e5) return;
  await saveSettings(env, { ig_refresh_at: new Date().toISOString() });
  try {
    await igRefreshToken(env, s);
  } catch (e) {
    console.error("ig refresh:", e.message);
    if (left !== null && left < 7) {
      await tgNotify(env, ctx, "⚠️ <b>Instagram</b>: токен діє до " + tgEsc(s.ig_token_until) +
        ", продовжити автоматично не вдалося. Вставте новий у Налаштуваннях CRM.", "message", s);
    }
  }
}

/* ============================================================
   Viber
   ============================================================ */
/* message_token — 64-бітне число, JSON.parse його округлить; переводимо в рядок до розбору */
const parseViber = (raw) => JSON.parse(String(raw).replace(/"message_token"\s*:\s*(\d+)/g, '"message_token":"$1"'));

async function viberCall(token, method, body) {
  const res = await fetch(VIBER_API + method, {
    method: "POST",
    headers: { "content-type": "application/json", "x-viber-auth-token": token || "" },
    body: JSON.stringify(body || {}),
  });
  const data = parseViber(await res.text());
  if (data.status !== 0) {
    if (data.status === 6) throw new Error("Клієнт не підписаний на бота (ще не писав або відписався) — Viber не дозволяє йому надсилати.");
    throw new Error("Viber: " + (data.status_message || "помилка") + " (статус " + data.status + ")");
  }
  return data;
}

const viberSenderName = (s) => String(s.viber_sender_name || s.viber_name || "Магазин").slice(0, 28);

/* Кнопка «Поділитися номером» — поки номер клієнта невідомий */
const PHONE_KEYBOARD = {
  Type: "keyboard",
  DefaultHeight: false,
  Buttons: [{ ActionType: "share-phone", ActionBody: "phone", Text: "📱 Поділитися номером телефону", BgColor: "#f6821f", TextSize: "regular" }],
};

function viberTextMessage(s, text, withPhoneButton) {
  const msg = { sender: { name: viberSenderName(s) }, type: "text", text, min_api_version: 1 };
  if (withPhoneButton) { msg.keyboard = PHONE_KEYBOARD; msg.min_api_version = 3; }
  return msg;
}

async function viberWebhook(request, env, s, ctx) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await request.text();
  if (!(await validSignature(s.viber_token, raw, request.headers.get("x-viber-content-signature")))) {
    return new Response("Bad signature", { status: 403 });
  }
  const ev = parseViber(raw);

  switch (ev.event) {
    case "webhook":
      return new Response("OK");

    case "conversation_started": {
      // Клієнт уперше відкрив чат із ботом. Писати йому ще не можна, але можна повернути привітання
      const u = ev.user || {};
      const conv = await upsertConversation(env, "viber", u.id, { name: u.name, avatar: u.avatar });
      // Відкрив чат за кнопкою після замовлення на сайті: viber://pa?chatURI=…&context=<код>
      const deal = ev.context ? await linkOrderByToken(env, conv, ev.context) : null;
      if (deal) {
        const first = await addLinkNote(env, ctx, s, conv, deal);
        const text = orderWelcome(s, deal);
        if (first) await addMessage(env, conv, { direction: "out", text, status: "sent" });
        return new Response(JSON.stringify(viberTextMessage(s, text, !conv.phone)), { headers: { "content-type": "application/json" } });
      }
      if (!s.viber_welcome) return new Response("OK");
      const welcome = viberTextMessage(s, s.viber_welcome, !conv.phone);
      // Подія приходить при кожному відкритті чату — в історію пишемо лише перше привітання
      if (!conv.last_at) await addMessage(env, conv, { direction: "out", text: s.viber_welcome, status: "sent" });
      return new Response(JSON.stringify(welcome), { headers: { "content-type": "application/json" } });
    }

    case "subscribed": {
      const u = ev.user || {};
      const conv = await upsertConversation(env, "viber", u.id, { name: u.name, avatar: u.avatar });
      await env.DB.prepare("UPDATE conversations SET subscribed=1 WHERE id=?").bind(conv.id).run();
      return new Response("OK");
    }

    case "unsubscribed":
      await env.DB.prepare("UPDATE conversations SET subscribed=0 WHERE channel='viber' AND external_id=?")
        .bind(String(ev.user_id || "")).run();
      return new Response("OK");

    case "message": {
      const u = ev.sender || {};
      const m = ev.message || {};
      const conv = await upsertConversation(env, "viber", u.id, { name: u.name, avatar: u.avatar });
      await env.DB.prepare("UPDATE conversations SET subscribed=1 WHERE id=?").bind(conv.id).run();
      let text = m.text || "";
      const attachments = [];
      if (m.type === "contact" && m.contact) {
        const phone = m.contact.phone_number || "";
        text = "📱 " + phone + (m.contact.name ? " (" + m.contact.name + ")" : "");
        if (phone) await setConversationPhone(env, conv, phone);
      } else if (m.media && ["picture", "video", "file"].includes(m.type)) {
        attachments.push({ type: m.type === "picture" ? "image" : m.type, url: m.media, name: m.file_name || "" });
      } else if (m.type === "location" && m.location) {
        text = "📍 https://maps.google.com/?q=" + m.location.lat + "," + m.location.lon;
      } else if (m.type === "sticker") {
        text = text || "[стікер]";
      } else if (m.type === "url") {
        text = m.media || text;
      }
      const added = await addMessage(env, conv, { direction: "in", text, attachments, externalId: ev.message_token });
      if (added) notifyInbound(env, ctx, s, conv, text, attachments);
      return new Response("OK");
    }

    case "delivered":
    case "seen":
    case "failed":
      // Статус доставки нашого повідомлення (не понижуємо «прочитано» до «доставлено»)
      await env.DB.prepare(
        "UPDATE messages SET status=? WHERE external_id=? AND direction='out' AND COALESCE(status,'') <> 'seen'"
      ).bind(ev.event, String(ev.message_token || "")).run();
      return new Response("OK");

    default:
      return new Response("OK");
  }
}

async function viberSend(s, conv, text, imageUrl) {
  const msg = viberTextMessage(s, text, !conv.phone);
  if (imageUrl) Object.assign(msg, { type: "picture", text: "", media: imageUrl });
  const r = await viberCall(s.viber_token, "send_message", { receiver: conv.external_id, ...msg });
  return r.message_token || null;
}

/* ============================================================
   Telegram — бот для листування з клієнтами (окремий від бота сповіщень, токен tgc_token)
   ============================================================ */
async function tgCall(token, method, body) {
  const res = await fetch(TG_API + token + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new Error("Telegram: некоректна відповідь");
  if (!data.ok) {
    if (data.error_code === 403) throw new Error("Клієнт заблокував бота — Telegram не дозволяє йому писати.");
    if (data.error_code === 401) throw new Error("Telegram: токен бота не підійшов");
    throw new Error("Telegram: " + (data.description || "помилка"));
  }
  return data.result;
}

const TG_PHONE_KEYBOARD = {
  keyboard: [[{ text: "📱 Поділитися номером телефону", request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};

/* Файли Telegram віддаються лише за адресою з токеном бота, тому в базі — tgfile:<file_id>,
   а показує їх CRM через /api/messengers/telegram/file/<file_id> */
function tgAttachment(m) {
  if (m.photo && m.photo.length) return { type: "image", url: "tgfile:" + m.photo[m.photo.length - 1].file_id };
  if (m.sticker && !m.sticker.is_animated && !m.sticker.is_video) return { type: "image", url: "tgfile:" + m.sticker.file_id };
  const f = m.document || m.video || m.voice || m.audio || m.video_note || m.animation;
  if (!f) return null;
  const type = m.voice ? "голосове" : m.video || m.video_note || m.animation ? "video" : m.audio ? "аудіо" : "file";
  return { type, url: "tgfile:" + f.file_id, name: f.file_name || "" };
}

async function tgSend(s, conv, text, imageUrl, keyboard) {
  if (!imageUrl && text.length > 4096) throw new Error("Задовге повідомлення: Telegram приймає до 4096 символів");
  const body = { chat_id: conv.external_id };
  if (keyboard) body.reply_markup = keyboard;
  const r = imageUrl
    ? await tgCall(s.tgc_token, "sendPhoto", { ...body, photo: imageUrl })
    : await tgCall(s.tgc_token, "sendMessage", { ...body, text });
  return r && r.message_id ? "out-" + r.message_id : null;
}

async function tgWebhook(request, env, s, ctx) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const given = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!s.tgc_token || !s.tgc_secret || !sameString(given, s.tgc_secret)) return new Response("Forbidden", { status: 403 });
  const upd = await request.json().catch(() => null);
  if (!upd) return new Response("OK");

  // Клієнт заблокував / розблокував бота
  const cm = upd.my_chat_member;
  if (cm && cm.chat && cm.chat.type === "private" && cm.new_chat_member) {
    const st = cm.new_chat_member.status;
    await env.DB.prepare("UPDATE conversations SET subscribed=? WHERE channel='telegram' AND external_id=?")
      .bind(st === "kicked" || st === "left" ? 0 : 1, String(cm.chat.id)).run();
    return new Response("OK");
  }

  const m = upd.message;
  if (!m || !m.chat || m.chat.type !== "private" || !m.from || m.from.is_bot) return new Response("OK");
  // Той самий бот, що й для сповіщень: чат власника розмовою не вважаємо
  if (s.tg_chat_id && String(m.chat.id) === String(s.tg_chat_id).trim()) return new Response("OK");

  const u = m.from;
  const conv = await upsertConversation(env, "telegram", m.chat.id, {
    name: [u.first_name, u.last_name].filter(Boolean).join(" "),
    username: u.username || "",
  });
  if (Number(conv.subscribed) === 0) await env.DB.prepare("UPDATE conversations SET subscribed=1 WHERE id=?").bind(conv.id).run();

  // /start <код> — клієнт відкрив бота за кнопкою після замовлення на сайті
  const start = /^\/start(?:@\w+)?(?:\s+(\S+))?\s*$/.exec(m.text || "");
  if (start) {
    const deal = start[1] ? await linkOrderByToken(env, conv, start[1]) : null;
    const first = deal
      ? await addLinkNote(env, ctx, s, conv, deal)
      : await addMessage(env, conv, { direction: "in", text: "▶️ Запустив бота", externalId: m.message_id });
    if (first && !deal) notifyInbound(env, ctx, s, conv, "▶️ Запустив бота", null);
    const welcome = deal ? orderWelcome(s, deal) : String(s.tgc_welcome || "");
    if (first && welcome) {
      try {
        const id = await tgSend(s, conv, welcome, "", conv.phone ? null : TG_PHONE_KEYBOARD);
        await addMessage(env, conv, { direction: "out", text: welcome, externalId: id, status: "sent" });
      } catch (e) {
        console.error("tg welcome:", e.message);
      }
    }
    return new Response("OK");
  }

  let text = m.text || m.caption || "";
  const attachments = [];
  if (m.contact) {
    const phone = m.contact.phone_number || "";
    text = "📱 " + phone + (m.contact.first_name ? " (" + [m.contact.first_name, m.contact.last_name].filter(Boolean).join(" ") + ")" : "");
    // Свій номер (кнопка «Поділитися номером»), а не чужий контакт
    if (phone && m.contact.user_id === u.id) await setConversationPhone(env, conv, phone);
  } else if (m.location) {
    text = "📍 https://maps.google.com/?q=" + m.location.latitude + "," + m.location.longitude;
  } else {
    const a = tgAttachment(m);
    if (a) attachments.push(a);
    if (!text && m.sticker) text = m.sticker.emoji || "[стікер]";
  }
  const added = await addMessage(env, conv, { direction: "in", text, attachments, externalId: m.message_id });
  if (added) notifyInbound(env, ctx, s, conv, text, attachments);
  return new Response("OK");
}

/* Файл із Telegram для інтерфейсу CRM. Тип — лише з білого списку, решта завантажується як файл:
   інакше HTML-документ від клієнта відкрився б із правами CRM */
const TG_FILE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", oga: "audio/ogg", ogg: "audio/ogg", mp3: "audio/mpeg", pdf: "application/pdf" };

async function tgFile(s, fileId) {
  if (!s.tgc_token || !/^[\w-]{10,200}$/.test(fileId || "")) return bad("Not found", 404);
  let info;
  try { info = await tgCall(s.tgc_token, "getFile", { file_id: fileId }); }
  catch (e) { return bad(e.message, 502); }
  const res = await fetch("https://api.telegram.org/file/bot" + s.tgc_token + "/" + info.file_path);
  if (!res.ok) return bad("Telegram не віддав файл", 502);
  const ext = String(info.file_path).split(".").pop().toLowerCase();
  const type = TG_FILE_TYPES[ext];
  const headers = {
    "content-type": type || "application/octet-stream",
    "x-content-type-options": "nosniff",
    "content-security-policy": "sandbox",
    "cache-control": "private, max-age=86400",
  };
  if (!type || type === "application/pdf") headers["content-disposition"] = 'attachment; filename="' + String(info.file_path).split("/").pop().replace(/[^\w.-]/g, "_") + '"';
  return new Response(res.body, { headers });
}

/* ============================================================
   Вхідна точка вебхуків
   ============================================================ */
export async function handleWebhook(request, env, url, ctx) {
  const [, channel, file] = url.pathname.split("/").filter(Boolean);
  // Канал Viber подій не надсилає: адреса потрібна лише щоб set_webhook отримав 200
  if (channel === "viber-channel") return new Response("OK");
  if (channel === "media") return serveMedia(env, file);
  const s = await getSettings(env);
  if (channel === "instagram") return igWebhook(request, env, s, ctx);
  if (channel === "viber") return viberWebhook(request, env, s, ctx);
  if (channel === "telegram") return tgWebhook(request, env, s, ctx);
  return new Response("Not found", { status: 404 });
}

/* ============================================================
   API для інтерфейсу CRM
   ============================================================ */
async function readBody(request) {
  return (await request.json().catch(() => null)) || {};
}

async function getConversation(env, id) {
  return await env.DB.prepare("SELECT * FROM conversations WHERE id=?").bind(id).first();
}

/* Фото для клієнта: адреса — випадковий UUID, вгадати її не можна */
async function serveMedia(env, file) {
  const m = /^([0-9a-f-]{36})\.jpeg$/.exec(file || "");
  const row = m && await env.DB.prepare("SELECT data FROM media WHERE id=?").bind(m[1]).first();
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0)), {
    headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "public, max-age=86400" },
  });
}

/* Стиснутий браузером JPEG у base64, до ~600 КБ */
const validPhoto = (v) => typeof v === "string" && v.length <= 800000 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v);

async function savePhoto(env, data) {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO media (id, data) VALUES (?, ?)").bind(id, data).run();
  return env.PUBLIC_ORIGIN + "/webhook/media/" + id + ".jpeg";
}

async function sendToConversation(env, conv, text, photo) {
  const s = await getSettings(env);
  let externalId = null, imageUrl = "";
  if (conv.channel === "instagram") {
    if (!s.ig_token) throw new Error("Не задано токен Instagram");
    if (photo) imageUrl = await savePhoto(env, photo);
    externalId = await igSend(s, conv, text, imageUrl);
  } else if (conv.channel === "viber") {
    if (!s.viber_token) throw new Error("Не задано токен Viber");
    if (photo) imageUrl = await savePhoto(env, photo);
    externalId = await viberSend(s, conv, text, imageUrl);
  } else if (conv.channel === "telegram") {
    if (!s.tgc_token) throw new Error("Не задано токен бота Telegram для клієнтів");
    if (photo) imageUrl = await savePhoto(env, photo);
    externalId = await tgSend(s, conv, text, imageUrl, null);
  } else {
    throw new Error("Невідомий канал");
  }
  // Instagram ще пришле це повідомлення як echo — унікальний індекс не дасть задублювати
  await addMessage(env, conv, {
    direction: "out", text, externalId, status: "sent",
    attachments: imageUrl ? [{ type: "image", url: imageUrl }] : null,
  });
}

/* Номер ТТН клієнту одразу після створення накладної: Telegram (вимикається: client_ttn_tg = 0),
   Instagram і Viber (вмикається: client_ttn_other = 1).
   Повертає null (немає кому або вже надсилали), { sent: true, channel } чи { error }. Створення ТТН ніколи не ламає. */
const DEFAULT_TTN_TEXT = "Ваше замовлення №{order} оформлено до відправки Новою Поштою.\nТТН: {ttn}\nВідстежити: https://novaposhta.ua/tracking/?cargo_number={ttn}";

export async function sendTtnToClient(env, dealId, number) {
  try {
    const s = await getSettings(env);
    const other = s.client_ttn_other === "1";
    const channels = [
      s.tgc_token && s.client_ttn_tg !== "0" && "telegram",
      other && s.ig_token && "instagram",
      other && s.viber_token && "viber",
    ].filter(Boolean);
    if (!dealId || !number || !channels.length) return null;
    const deal = await env.DB.prepare("SELECT id, contact_id, conversation_id FROM deals WHERE id=?").bind(dealId).first();
    if (!deal) return null;
    // Спершу розмова, привʼязана до замовлення, інакше — того самого контакту (Telegram перший: він без обмежень)
    const conv = await env.DB.prepare(
      "SELECT * FROM conversations WHERE channel IN (SELECT value FROM json_each(?3)) AND subscribed<>0 AND (id=?1 OR contact_id=?2) " +
      "ORDER BY (id=?1) DESC, (channel='telegram') DESC, id DESC LIMIT 1"
    ).bind(deal.conversation_id || 0, deal.contact_id || 0, JSON.stringify(channels)).first();
    if (!conv) return null;
    const dup = await env.DB.prepare("SELECT 1 FROM messages WHERE conversation_id=? AND direction='out' AND instr(text, ?) > 0 LIMIT 1")
      .bind(conv.id, number).first();
    if (dup) return null;
    await sendToConversation(env, conv, String(s.client_ttn_text || DEFAULT_TTN_TEXT)
      .replace(/\{order\}/g, String(deal.id)).replace(/\{ttn\}/g, number));
    return { sent: true, channel: conv.channel };
  } catch (e) {
    console.error("ttn to client:", e && e.message);
    return { error: String((e && e.message) || e) };
  }
}

/* Контакт із розмови: якщо є номер і такий контакт уже є — прив'язуємо до нього */
async function contactFromConversation(env, conv) {
  let contact = conv.phone ? await findContactByPhone(env, conv.phone) : null;
  if (!contact) {
    const parts = String(conv.name || conv.username || "Клієнт").trim().split(/\s+/);
    const note = conv.channel === "instagram"
      ? "Instagram" + (conv.username ? ": @" + conv.username : "")
      : "Viber";
    contact = await env.DB.prepare(
      "INSERT INTO contacts (first_name,last_name,phone,status,notes) VALUES (?,?,?,?,?) RETURNING *"
    ).bind(parts.shift() || "Клієнт", parts.join(" ") || null, conv.phone || null, "lead", note).first();
  }
  await env.DB.prepare("UPDATE conversations SET contact_id=? WHERE id=?").bind(contact.id, conv.id).run();
  return contact;
}

export async function handleMessengersApi(request, env, url, parts) {
  const method = request.method;

  /* /api/conversations[/:id[/messages|/contact]] */
  if (parts[1] === "conversations") {
    if (!parts[2]) {
      if (method === "GET") return json(await listConversations(env));
      return bad("Method not allowed", 405);
    }
    const id = Number(parts[2]);
    const conv = await getConversation(env, id);
    if (!conv) return bad("Not found", 404);
    const sub = parts[3];

    if (!sub && method === "GET") {
      // Відкриття розмови позначає її прочитаною
      await env.DB.prepare("UPDATE conversations SET unread=0 WHERE id=?").bind(id).run();
      const { results } = await env.DB.prepare(
        "SELECT * FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT 300"
      ).bind(id).all();
      return json({ conversation: { ...conv, unread: 0 }, messages: results.reverse() });
    }
    if (!sub && (method === "PUT" || method === "PATCH")) {
      const body = await readBody(request);
      const contactId = Number(body.contact_id) || null;
      return json(await env.DB.prepare("UPDATE conversations SET contact_id=? WHERE id=? RETURNING *").bind(contactId, id).first());
    }
    if (!sub && method === "DELETE") {
      await env.DB.prepare("DELETE FROM messages WHERE conversation_id=?").bind(id).run();
      await env.DB.prepare("DELETE FROM conversations WHERE id=?").bind(id).run();
      await env.DB.prepare("UPDATE deals SET conversation_id=NULL WHERE conversation_id=?").bind(id).run();
      return json({ ok: true });
    }
    if (sub === "messages" && method === "POST") {
      const body = await readBody(request);
      const text = String(body.text || "").trim();
      if (body.photo && !validPhoto(body.photo)) return bad("Фото має бути JPEG до 600 КБ");
      if (!text && !body.photo) return bad("Порожнє повідомлення");
      try { await sendToConversation(env, conv, body.photo ? "" : text, body.photo); }
      catch (e) { return bad(e.message, 502); }
      return json({ ok: true }, 201);
    }
    if (sub === "contact" && method === "POST") {
      const contact = await contactFromConversation(env, conv);
      return json({ contact, conversation: await getConversation(env, id) }, 201);
    }
    return bad("Method not allowed", 405);
  }

  /* /api/messengers… — підключення */
  const s = await getSettings(env);
  const channel = parts[2];
  const action = parts[3];

  if (!channel && method === "GET") {
    let verify = s.ig_verify_token;
    if (!verify) {
      verify = crypto.randomUUID().replace(/-/g, "");
      await saveSettings(env, { ig_verify_token: verify });
    }
    return json({
      instagram_webhook: env.PUBLIC_ORIGIN + "/webhook/instagram",
      viber_webhook: env.PUBLIC_ORIGIN + "/webhook/viber",
      telegram_webhook: env.PUBLIC_ORIGIN + "/webhook/telegram",
      ig_verify_token: verify,
    });
  }

  if (channel === "instagram" && action === "check" && method === "POST") {
    if (!s.ig_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    try {
      // Токен сторінки Facebook: імʼя Instagram — у привʼязаному бізнес-акаунті (потрібне для кнопки ig.me після замовлення)
      const fields = s.ig_api === "facebook" ? "id,name,instagram_business_account{username}" : "user_id,username,name";
      const me = await igFetch(s, "/me?fields=" + fields);
      const username = me.username || (me.instagram_business_account && me.instagram_business_account.username) || "";
      const name = username ? "@" + username : (me.name || "");
      await saveSettings(env, { ig_account_name: name, ig_username: username, ig_account_id: me.user_id || me.id || "" });
      let warning = "";
      try { await igSubscribe(s, me.user_id || me.id || ""); }
      catch (e) { warning = "підписка на повідомлення не вдалася: " + e.message; }
      return json({ ok: true, name, secret: !!s.ig_app_secret, warning });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  if (channel === "instagram" && action === "refresh" && method === "POST") {
    if (!s.ig_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    if (s.ig_api === "facebook") return json({ ok: false, error: "Токен сторінки Facebook продовжувати не потрібно" });
    try { return json({ ok: true, until: await igRefreshToken(env, s) }); }
    catch (e) { return json({ ok: false, error: e.message }); }
  }

  if (channel === "viber" && action === "check" && method === "POST") {
    if (!s.viber_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    try {
      const info = await viberCall(s.viber_token, "get_account_info", {});
      await saveSettings(env, { viber_name: info.name || "", viber_uri: info.uri || "" });
      return json({ ok: true, name: info.name || "", uri: info.uri || "", webhook: info.webhook || "" });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  if (channel === "viber" && action === "webhook" && method === "POST") {
    if (!s.viber_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    try {
      await viberCall(s.viber_token, "set_webhook", {
        url: env.PUBLIC_ORIGIN + "/webhook/viber",
        event_types: ["delivered", "seen", "failed", "subscribed", "unsubscribed", "conversation_started"],
        send_name: true,
        send_photo: true,
      });
      return json({ ok: true, url: env.PUBLIC_ORIGIN + "/webhook/viber" });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  if (channel === "telegram" && action === "file" && method === "GET") return tgFile(s, parts[4]);

  if (channel === "telegram" && action === "check" && method === "POST") {
    if (!s.tgc_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    try {
      const me = await tgCall(s.tgc_token, "getMe", {});
      await saveSettings(env, { tgc_username: me.username || "", tgc_name: me.first_name || "" });
      const hook = await tgCall(s.tgc_token, "getWebhookInfo", {});
      return json({ ok: true, username: me.username || "", name: me.first_name || "", webhook: hook.url || "", error_hint: hook.last_error_message || "" });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  if (channel === "telegram" && action === "webhook" && method === "POST") {
    if (!s.tgc_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    // Telegram додає цей секрет до кожного вебхука в заголовку X-Telegram-Bot-Api-Secret-Token
    const secret = s.tgc_secret || crypto.randomUUID().replace(/-/g, "");
    if (!s.tgc_secret) await saveSettings(env, { tgc_secret: secret });
    try {
      await tgCall(s.tgc_token, "setWebhook", {
        url: env.PUBLIC_ORIGIN + "/webhook/telegram",
        secret_token: secret,
        allowed_updates: ["message", "my_chat_member"],
      });
      const me = await tgCall(s.tgc_token, "getMe", {});
      await saveSettings(env, { tgc_username: me.username || "", tgc_name: me.first_name || "" });
      return json({ ok: true, url: env.PUBLIC_ORIGIN + "/webhook/telegram", username: me.username || "" });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  if (channel === "viber-channel" && action === "connect" && method === "POST") {
    return json(await channelConnect(env, env.PUBLIC_ORIGIN + "/webhook/viber-channel"));
  }

  return bad("Unknown messenger action", 404);
}
