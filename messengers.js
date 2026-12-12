/* ============================================================
   Instagram (Instagram Messaging API / Meta Graph API) і Viber Bot API
   - вебхуки: /webhook/instagram, /webhook/viber (з перевіркою підпису)
   - API для інтерфейсу: /api/conversations…, /api/messengers…
   ============================================================ */
import { json, bad, getSettings, saveSettings, findContactByPhone } from "./shared.js";

const GRAPH_VERSION = "v23.0"; // версія Graph API; Meta підтримує кожну щонайменше 2 роки
const VIBER_API = "https://chatapi.viber.com/pa/";

/* ---------- Схема ---------- */
export async function ensureMessengerSchema(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS conversations (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
    "channel TEXT NOT NULL, external_id TEXT NOT NULL, " +
    "name TEXT, username TEXT, avatar TEXT, phone TEXT, contact_id INTEGER, " +
    "last_message TEXT, last_at TEXT, last_in_at TEXT, " +
    "unread INTEGER DEFAULT 0, subscribed INTEGER DEFAULT 1, " +
    "created_at TEXT DEFAULT CURRENT_TIMESTAMP, " +
    "UNIQUE(channel, external_id))"
  ).run();
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS messages (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
    "conversation_id INTEGER NOT NULL, direction TEXT NOT NULL, " +
    "text TEXT, attachments TEXT, external_id TEXT, status TEXT, " +
    "created_at TEXT DEFAULT CURRENT_TIMESTAMP)"
  ).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS messages_conv ON messages(conversation_id, id)").run();
  // Повторна доставка вебхука не створює дубль (NULL-и індекс не обмежує)
  await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS messages_ext ON messages(conversation_id, external_id)").run();
}

export async function listConversations(env) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM conversations ORDER BY COALESCE(last_at, created_at) DESC, id DESC"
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

async function validSignature(secret, raw, given) {
  if (!secret || !given) return false;
  const expected = await hmacHex(secret, raw);
  const g = String(given).trim().toLowerCase();
  if (g.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < g.length; i++) diff |= g.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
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

async function igWebhook(request, env, s) {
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
    for (const ev of entry.messaging || []) await igHandleEvent(env, s, ev, String(entry.id));
  }
  return new Response("EVENT_RECEIVED");
}

async function igHandleEvent(env, s, ev, accountId) {
  const m = ev.message;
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
  await addMessage(env, conv, {
    direction: echo ? "out" : "in",
    text: m.text || "",
    attachments,
    externalId: m.mid,
    status: echo ? "sent" : null,
  });
}

async function igSend(s, conv, text) {
  const r = await igFetch(s, "/me/messages", {
    method: "POST",
    body: JSON.stringify({ recipient: { id: conv.external_id }, message: { text } }),
  });
  return r.message_id || null;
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

async function viberWebhook(request, env, s) {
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
      if (!s.viber_welcome) return new Response("OK");
      const welcome = viberTextMessage(s, s.viber_welcome, !conv.phone);
      await addMessage(env, conv, { direction: "out", text: s.viber_welcome, status: "sent" });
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
      await addMessage(env, conv, { direction: "in", text, attachments, externalId: ev.message_token });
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

async function viberSend(s, conv, text) {
  const r = await viberCall(s.viber_token, "send_message", { receiver: conv.external_id, ...viberTextMessage(s, text, !conv.phone) });
  return r.message_token || null;
}

/* ============================================================
   Вхідна точка вебхуків
   ============================================================ */
export async function handleWebhook(request, env, url) {
  const s = await getSettings(env);
  const channel = url.pathname.split("/").filter(Boolean)[1];
  if (channel === "instagram") return igWebhook(request, env, s);
  if (channel === "viber") return viberWebhook(request, env, s);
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

async function sendToConversation(env, conv, text) {
  const s = await getSettings(env);
  let externalId = null;
  if (conv.channel === "instagram") {
    if (!s.ig_token) throw new Error("Не задано токен Instagram");
    externalId = await igSend(s, conv, text);
  } else if (conv.channel === "viber") {
    if (!s.viber_token) throw new Error("Не задано токен Viber");
    externalId = await viberSend(s, conv, text);
  } else {
    throw new Error("Невідомий канал");
  }
  // Instagram ще пришле це повідомлення як echo — унікальний індекс не дасть задублювати
  await addMessage(env, conv, { direction: "out", text, externalId, status: "sent" });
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
      return json({ ok: true });
    }
    if (sub === "messages" && method === "POST") {
      const body = await readBody(request);
      const text = String(body.text || "").trim();
      if (!text) return bad("Порожнє повідомлення");
      try { await sendToConversation(env, conv, text); }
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
      instagram_webhook: url.origin + "/webhook/instagram",
      viber_webhook: url.origin + "/webhook/viber",
      ig_verify_token: verify,
    });
  }

  if (channel === "instagram" && action === "check" && method === "POST") {
    if (!s.ig_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    try {
      const fields = s.ig_api === "facebook" ? "id,name" : "user_id,username,name";
      const me = await igFetch(s, "/me?fields=" + fields);
      const name = me.username ? "@" + me.username : (me.name || "");
      await saveSettings(env, { ig_account_name: name, ig_account_id: me.user_id || me.id || "" });
      return json({ ok: true, name, secret: !!s.ig_app_secret });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  if (channel === "instagram" && action === "refresh" && method === "POST") {
    // Довгостроковий токен Instagram Login діє 60 днів; продовжити можна, якщо йому вже понад 24 години
    if (!s.ig_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    if (s.ig_api === "facebook") return json({ ok: false, error: "Токен сторінки Facebook продовжувати не потрібно" });
    const res = await fetch("https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=" +
      encodeURIComponent(s.ig_token));
    const data = await res.json().catch(() => ({}));
    if (!data.access_token) return json({ ok: false, error: (data.error && data.error.message) || "Не вдалося продовжити токен" });
    const until = new Date(Date.now() + (Number(data.expires_in) || 0) * 1000).toISOString().slice(0, 10);
    await saveSettings(env, { ig_token: data.access_token, ig_token_until: until });
    return json({ ok: true, until });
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
        url: url.origin + "/webhook/viber",
        event_types: ["delivered", "seen", "failed", "subscribed", "unsubscribed", "conversation_started"],
        send_name: true,
        send_photo: true,
      });
      return json({ ok: true, url: url.origin + "/webhook/viber" });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  return bad("Unknown messenger action", 404);
}
