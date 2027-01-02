/* ============================================================
   Instagram (Instagram Messaging API / Meta Graph API) і Telegram Bot API
   - вебхуки: /webhook/instagram, /webhook/telegram (з перевіркою підпису / секрету), приходять через crm-public
   - кнопки месенджерів після замовлення на сайті: код deals.chat_token приходить у вебхуку й привʼязує розмову до замовлення
   - /webhook/media/<id>.jpeg — фото, які CRM надсилає клієнтам
   - API для інтерфейсу: /api/conversations…, /api/messengers…
   ============================================================ */
import { json, bad, getSettings, saveSettings, findContactByPhone, phoneKey, SQL_DIGITS, sleep } from "./shared.js";
import { tgNotify, tgEsc, tgChatIds, cut } from "./telegram.js";
import { note, writeAudit } from "./audit.js";

const GRAPH_VERSION = "v23.0"; // версія Graph API; Meta підтримує кожну щонайменше 2 роки
const TG_API = "https://api.telegram.org/bot";
const CHANNEL_NAMES = { instagram: "Instagram", telegram: "Telegram" };

/* Розмови клієнта (?2 — контакт): привʼязані до нього або з його номером, яким клієнт поділився сам. Так само шукає картка (dealConvFor в index.html) */
const OF_CONTACT = "(contact_id = ?2 OR substr(" + SQL_DIGITS("phone") + ", -9) = (SELECT phone_key FROM contacts WHERE id = ?2))";

/* ?limit= — скільки розмов показати (інтерфейс додає по 300); ?id=&contact= — лише розмови замовлення: вони бувають старіші за показані */
export async function listConversations(env, url) {
  const q = (k) => Math.floor(Number(url.searchParams.get(k))) || 0;
  const one = q("id") || q("contact");
  const { results } = await env.DB.prepare(
    "SELECT * FROM conversations " + (one ? "WHERE id = ?1 OR " + OF_CONTACT + " " : "") + "ORDER BY COALESCE(last_at, created_at) DESC, id DESC LIMIT " + (one ? "20" : "?1")
  ).bind(...(one ? [q("id"), q("contact")] : [Math.min(Math.max(q("limit") || 300, 1), 5000)])).all();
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

/* Види вкладень словами; ті самі — у листуванні (ATTACHMENTS в index.html) */
const ATTACHMENTS = { image: "фото", video: "відео", audio: "аудіо", file: "файл", share: "допис", reel: "відео", ig_reel: "відео", story_mention: "згадка в історії" };
function preview(text, attachments) {
  if (text) return cut(text, 200, "");
  if (attachments && attachments.length) return "📎 " + (ATTACHMENTS[attachments[0].type] || attachments[0].type || "вкладення");
  return "";
}

/* Клієнт щось надіслав, а показати нічого. Порожнє повідомлення, «—» у сповіщенні чи тиша гірші за ці слова */
const TG_OTHER = "[повідомлення, якого CRM не показує]", IG_OTHER = "[повідомлення, якого Instagram не передає в CRM: відкрийте його в Instagram]";

/* Сповіщення в Telegram про нове вхідне повідомлення (вимикається: tg_notify_messages = 0) */
function notifyInbound(env, ctx, s, conv, text, attachments) {
  if (s.tg_notify_messages === "0") return;
  const label = CHANNEL_NAMES[conv.channel] || conv.channel;
  const who = conv.name || (conv.username ? "@" + conv.username : "Клієнт");
  const body = text || preview(text, attachments) || "—";
  tgNotify(env, ctx, "💬 <b>" + label + "</b> · " + tgEsc(who) + "\n" + tgEsc(cut(body, 500)), "message", s); // за символами: розрізаного емодзі Telegram не приймає, і сповіщення не прийшло б
}

/* Повертає true, якщо повідомлення нове (не повтор вебхука). Розмова й повідомлення — одним пакетом: якби повідомлення записалось саме,
   повторений вебхук узяв би його за вже показане, і клієнта ніхто не помітив би */
async function addMessage(env, conv, { direction, text, attachments, externalId, status }) {
  const att = attachments && attachments.length ? JSON.stringify(attachments) : null;
  const ext = externalId ? String(externalId) : null;
  const [, added] = await env.DB.batch([
    env.DB.prepare("UPDATE conversations SET last_message=?1, last_at=CURRENT_TIMESTAMP" + (direction === "in" ? ", last_in_at=CURRENT_TIMESTAMP, unread=unread+1" : "") +
      " WHERE id=?2 AND NOT EXISTS (SELECT 1 FROM messages WHERE conversation_id=?2 AND external_id=?3)").bind(preview(text, attachments), conv.id, ext),
    env.DB.prepare("INSERT OR IGNORE INTO messages (conversation_id, direction, text, attachments, external_id, status) VALUES (?,?,?,?,?,?) RETURNING id")
      .bind(conv.id, direction, text || null, att, ext, status || null),
  ]);
  return added.results.length > 0;
}

/* Telegram дає номер, коли клієнт натискає «Поділитися номером» — за ним знаходимо контакт */
async function setConversationPhone(env, conv, phone) {
  await env.DB.prepare("UPDATE conversations SET phone=? WHERE id=?").bind(phone, conv.id).run();
  if (conv.contact_id) return;
  const contact = await findContactByPhone(env, phone);
  if (contact) await env.DB.prepare("UPDATE conversations SET contact_id=? WHERE id=?").bind(contact.id, conv.id).run();
}

/* ---------- Автоприв'язка розмови до замовлення з сайту ----------
   crm-public дає кожному замовленню випадковий deals.chat_token і повертає сайту кнопки месенджерів із ним:
   Telegram ?start=<код>, Instagram ig.me ?ref=<код>. Коли клієнт відкриває чат за кнопкою,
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
  // Без запису в журналі відкрита CRM не дізналася б, що в замовлення зʼявилася розмова
  await writeAudit({ ...env, audit: { actor: "Система", ip: null } }, [{ action: "update", entity: "deals", id: deal.id, changes: { conversation_id: [null, conv.id] } }]);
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

/* Дописи для «Наповнення» адмінки: GET /api/messengers/instagram/media?username=&after= → { account, posts, next }.
   Токен — підключений у CRM або разовий у заголовку x-ig-token (акаунт клієнта; ніде не зберігається). Чужий профіль (username) Meta віддає
   лише токену сторінки Facebook і лише коли той акаунт професійний */
const IG_MEDIA = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}";
async function igMedia(s, request, url) {
  const own = (request.headers.get("x-ig-token") || "").trim(), name = (url.searchParams.get("username") || "").trim().replace(/^@/, ""), after = url.searchParams.get("after") || "";
  const auth = own ? { ig_token: own, ig_api: own.startsWith("EA") ? "facebook" : "instagram" } : s;
  if (!auth.ig_token) return bad("Instagram не підключено: додайте токен у CRM → Налаштування → Месенджери або впишіть разовий");
  if (name && !/^[\w.]{1,30}$/.test(name)) return bad("Назва акаунта — латинські літери, цифри, крапка й підкреслення");
  if (!/^[\w=-]*$/.test(after)) return bad("Некоректна сторінка списку");
  try {
    const page = ".limit(30)" + (after ? ".after(" + after + ")" : "");
    let account = "", list;
    if (auth.ig_api === "facebook") {
      const me = await igFetch(auth, "/me?fields=instagram_business_account{id,username}"), ig = me.instagram_business_account;
      if (!ig) return bad("До цієї сторінки Facebook не привʼязано професійного акаунта Instagram");
      const other = name && name.toLowerCase() !== String(ig.username).toLowerCase();
      const r = await igFetch(auth, "/" + ig.id + "?fields=" + encodeURIComponent(other ? "business_discovery.username(" + name + "){username,media" + page + "{" + IG_MEDIA + "}}" : "username,media" + page + "{" + IG_MEDIA + "}"));
      const from = other ? r.business_discovery : r;
      account = from.username; list = from.media;
    } else {
      const me = await igFetch(auth, "/me?fields=username");
      account = me.username || "";
      if (name && name.toLowerCase() !== account.toLowerCase()) return bad("Цей токен бачить лише дописи @" + account + ". Для іншого акаунта потрібен його токен або токен сторінки Facebook");
      list = await igFetch(auth, "/me/media?limit=30&fields=" + encodeURIComponent(IG_MEDIA) + (after ? "&after=" + encodeURIComponent(after) : ""));
    }
    const paging = list?.paging || {}; // вкладений список (Facebook) не має next, лише cursors
    return json({ account, posts: (list?.data || []).map(igPost), next: ((paging.next || auth.ig_api === "facebook") && paging.cursors?.after) || "" });
  } catch (e) {
    // 190 — токен прострочено чи відкликано, 200 і 10 — застосунку Meta не дано доступу до цього акаунта
    const lost = /\(код (190|200|10)\)$/.test(e.message);
    return bad(e.message + (lost ? ". Meta не приймає цей токен: " + (own ? "візьміть новий" : "підключіть Instagram у CRM заново (Налаштування → Месенджери)") : ""), 502);
  }
}
/* Допис API → вигляд, який розбирає ig-parse.js. Код із посилання — він же в артикулі «IG-…», тож ручний імпорт і цей не дублюють товарів */
export function igPost(m) {
  const code = /\/(?:p|reel|tv)\/([\w-]+)/.exec(m.permalink || "")?.[1] || String(m.id);
  const photo = (x) => (x.media_type === "VIDEO" ? x.thumbnail_url : x.media_url) || "", parts = m.children?.data?.length ? m.children.data : [m];
  const pics = [...new Set(parts.map(photo).filter(Boolean))];
  return { id: code, url: m.permalink || "", caption: m.caption || "", time: m.timestamp || "", pics, video: m.media_type === "VIDEO" && !pics.length };
}
/* Фото допису, коли браузер не може взяти його сам. Лише сервери фото Instagram і лише картинки */
const IG_CDN = /\.(fbcdn\.net|cdninstagram\.com)$/;
async function igPhoto(url) {
  let src;
  try { src = new URL(url.searchParams.get("url")); } catch { return bad("Немає адреси фото"); }
  if (src.protocol !== "https:" || src.port || !IG_CDN.test(src.hostname)) return bad("Фото не з Instagram");
  const r = await fetch(src.href, { redirect: "manual", signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) return bad("Instagram не віддав фото" + (r ? " (" + r.status + ")" : ""), 502);
  const type = (r.headers.get("content-type") || "").split(";")[0];
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return bad("Це не фото", 502);
  return new Response(r.body, { headers: { "content-type": type, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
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
  if (!m || m.is_deleted || m.is_unsupported && m.is_echo) return;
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
  const text = m.text || (!echo && !attachments.length ? IG_OTHER : ""); // is_unsupported: зникоме фото, опитування — є лише сам факт
  const added = await addMessage(env, conv, {
    direction: echo ? "out" : "in",
    text,
    attachments,
    externalId: m.mid,
    status: echo ? "sent" : null,
  });
  if (added && !echo) notifyInbound(env, ctx, s, conv, text, attachments);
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

/* Кнопки бота — налаштування tgc_buttons: блоки через порожній рядок, перший рядок — назва кнопки, решта — відповідь бота */
export const botButtons = (s) => String(s.tgc_buttons || "").split(/\n\s*\n/).map((block) => {
  const [label, ...answer] = block.trim().split("\n");
  return { label: label.trim(), answer: answer.join("\n").trim() };
}).filter((b) => b.label && b.answer);

const DEFAULT_MENU_TEXT = "Оберіть, що вас цікавить, або просто напишіть сюди.";

/* Клавіатура під полем вводу: кнопки власника по дві в ряд і «Поділитися номером», доки номера немає */
function tgKeyboard(s, hasPhone) {
  const labels = botButtons(s).map((b) => ({ text: b.label })), keyboard = [];
  for (let i = 0; i < labels.length; i += 2) keyboard.push(labels.slice(i, i + 2));
  if (!hasPhone) keyboard.push([{ text: "📱 Поділитися номером телефону", request_contact: true }]);
  if (!keyboard.length) return null;
  return { keyboard, resize_keyboard: true, ...(labels.length ? { is_persistent: true } : { one_time_keyboard: true }) };
}

/* Імʼя, опис і команда меню бота з налаштувань. Лише те, що змінилося: Telegram обмежує часту зміну імені.
   Опис стерли в CRM (tgc_about_was — яким він був) — стираємо й у Telegram, якщо там досі він, а не вписаний у @BotFather */
async function tgProfile(env, s) {
  const name = String(s.tgc_title || "").trim(), about = String(s.tgc_about || "").trim(), was = about ? "" : String(s.tgc_about_was || "").trim();
  if (name && (await tgCall(s.tgc_token, "getMyName", {})).name !== name) await tgCall(s.tgc_token, "setMyName", { name });
  if (about || was) for (const [method, key] of [["MyDescription", "description"], ["MyShortDescription", "short_description"]]) {
    const now = (await tgCall(s.tgc_token, "get" + method, {}))[key];
    if (about ? now !== about : now === was) await tgCall(s.tgc_token, "set" + method, { [key]: about });
  }
  if (was) await saveSettings(env, { tgc_about_was: "" });
  if (botButtons(s).length) await tgCall(s.tgc_token, "setMyCommands", { commands: [{ command: "start", description: "Показати кнопки" }] });
}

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

/* Службове: клієнт закріпив повідомлення, змінив тло чи автовидалення. Писати він нічого не писав */
const TG_SERVICE = ["pinned_message", "message_auto_delete_timer_changed", "chat_background_set", "write_access_allowed"];
const tgOther = (m) => m.poll ? "📊 " + (m.poll.question || "опитування") : m.dice ? m.dice.emoji || "🎲" : m.story ? "[історія Telegram]" : TG_OTHER;

/* Номери повідомлень у кожного бота свої, з одиниці: без часу після заміни бота нове повідомлення здалося б повтором старого й зникло */
const tgMessageId = (m) => m.message_id + "-" + m.date;

async function tgSend(s, conv, text, imageUrl, keyboard) {
  if (!imageUrl && text.length > 4096) throw new Error("Задовге повідомлення: Telegram приймає до 4096 символів");
  const body = { chat_id: conv.external_id };
  if (keyboard) body.reply_markup = keyboard;
  const r = imageUrl
    ? await tgCall(s.tgc_token, "sendPhoto", { ...body, photo: imageUrl })
    : await tgCall(s.tgc_token, "sendMessage", { ...body, text });
  return r && r.message_id ? "out-" + tgMessageId(r) : null;
}

/* Автоматична відповідь бота: у розмову CRM теж, а збій надсилання вебхук не ламає */
async function tgAnswer(env, s, conv, text, hasPhone) {
  try {
    const id = await tgSend(s, conv, text, "", tgKeyboard(s, hasPhone));
    await addMessage(env, conv, { direction: "out", text, externalId: id, status: "sent" });
  } catch (e) {
    console.error("tg answer:", e.message);
  }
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
    const st = cm.new_chat_member.status, may = st === "kicked" || st === "left" ? 0 : 1;
    const conv = await env.DB.prepare("UPDATE conversations SET subscribed=?1 WHERE channel='telegram' AND external_id=?2 AND subscribed IS NOT ?1 RETURNING id")
      .bind(may, String(cm.chat.id)).first();
    // Повідомлення від цього немає: що розмова змінилась, відкрита CRM дізнається з журналу (changes.js)
    if (conv) await writeAudit({ ...env, audit: { actor: "Система", ip: null } }, [{ action: "update", entity: "conversations", id: conv.id, changes: { subscribed: [1 - may, may] } }]);
    return new Response("OK");
  }

  const m = upd.message;
  if (!m || !m.chat || m.chat.type !== "private" || !m.from || m.from.is_bot || TG_SERVICE.some((k) => m[k])) return new Response("OK");
  const button = botButtons(s).find((b) => b.label === String(m.text || "").trim());
  // Чати тих, хто отримує сповіщення, розмовами не вважаємо; кнопки їм відповідають, щоб власник міг перевірити бота
  if (tgChatIds(s).includes(String(m.chat.id))) {
    const text = button ? button.answer : /^\/start\b/.test(m.text || "") && botButtons(s).length ? s.tgc_welcome || DEFAULT_MENU_TEXT : "";
    if (text) await tgSend(s, { external_id: m.chat.id }, text, "", tgKeyboard(s, false)).catch((e) => console.error("tg menu:", e.message));
    return new Response("OK");
  }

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
      : await addMessage(env, conv, { direction: "in", text: "▶️ Запустив бота", externalId: tgMessageId(m) });
    if (first && !deal) notifyInbound(env, ctx, s, conv, "▶️ Запустив бота", null);
    const welcome = deal ? orderWelcome(s, deal) : String(s.tgc_welcome || (botButtons(s).length ? DEFAULT_MENU_TEXT : ""));
    if (first && welcome) await tgAnswer(env, s, conv, welcome, !!conv.phone);
    return new Response("OK");
  }

  let text = m.text || m.caption || "", ownPhone = false;
  const attachments = [];
  if (m.contact) {
    const phone = m.contact.phone_number || "";
    text = "📱 " + phone + (m.contact.first_name ? " (" + [m.contact.first_name, m.contact.last_name].filter(Boolean).join(" ") + ")" : "");
    // Свій номер (кнопка «Поділитися номером»), а не чужий контакт
    ownPhone = !!phone && m.contact.user_id === u.id;
    if (ownPhone) await setConversationPhone(env, conv, phone);
  } else if (m.location) {
    text = "📍 https://maps.google.com/?q=" + m.location.latitude + "," + m.location.longitude;
  } else {
    const a = tgAttachment(m);
    if (a) attachments.push(a);
    if (!text && m.sticker) text = m.sticker.emoji || "[стікер]";
    if (!text && !a) text = tgOther(m);
  }
  const added = await addMessage(env, conv, { direction: "in", text, attachments, externalId: tgMessageId(m) });
  if (added) notifyInbound(env, ctx, s, conv, text, attachments);
  if (added && button) await tgAnswer(env, s, conv, button.answer, !!conv.phone);
  // Відповідь потрібна й для того, щоб кнопка «Поділитися номером» зникла, а решта лишилися
  else if (added && ownPhone && botButtons(s).length) await tgAnswer(env, s, conv, "Дякуємо, номер отримали.", true);
  return new Response("OK");
}

/* Файл із Telegram для інтерфейсу CRM. Тип — лише з білого списку, решта завантажується як файл:
   інакше HTML-документ від клієнта відкрився б із правами CRM */
const TG_FILE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", oga: "audio/ogg", ogg: "audio/ogg", mp3: "audio/mpeg", pdf: "application/pdf" };

async function tgFile(s, fileId) {
  if (!s.tgc_token || !/^[\w-]{10,200}$/.test(fileId || "")) return bad("Запису не знайдено: його могли видалити", 404);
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
  if (channel === "media") return serveMedia(env, file);
  const s = await getSettings(env);
  if (channel === "instagram") return igWebhook(request, env, s, ctx);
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
  // Вбудоване розкодування: цикл по 600 КБ символів не вкладається в 10 мс процесора на Free
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(row.data) : Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bytes, {
    headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "public, max-age=86400" },
  });
}

/* Стиснутий браузером JPEG у base64, до ~600 КБ */
const validPhoto = (v) => typeof v === "string" && v.length <= 800000 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v);

/* Видалити фото, надіслані в розмови chats (підзапит з id): за адресою вони відкриваються без входу.
   У надісланих до появи media.conversation_id розмова відома лише з адреси в повідомленні, тож викликати до видалення повідомлень */
export const dropPhotosSql = (chats) => "DELETE FROM media WHERE conversation_id IN " + chats + " OR id IN " +
  "(SELECT substr(a.value ->> 'url', -41, 36) FROM messages m, json_each(m.attachments) a WHERE m.direction = 'out' AND m.conversation_id IN " + chats + ")";

async function savePhoto(env, conv, data) {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO media (id, data, conversation_id) VALUES (?, ?, ?)").bind(id, data, conv.id).run();
  return env.PUBLIC_ORIGIN + "/webhook/media/" + id + ".jpeg";
}

/* Помилка — повідомлення не пішло. false — клієнт його отримав, але в базу воно не записалось: надсилати вдруге не можна */
async function sendToConversation(env, conv, text, photo) {
  const s = await getSettings(env);
  let externalId = null, imageUrl = "";
  if (conv.channel === "instagram") {
    if (!s.ig_token) throw new Error("Не задано токен Instagram");
    if (photo) imageUrl = await savePhoto(env, conv, photo);
    externalId = await igSend(s, conv, text, imageUrl);
  } else if (conv.channel === "telegram") {
    if (!s.tgc_token) throw new Error("Не задано токен бота Telegram для клієнтів");
    if (photo) imageUrl = await savePhoto(env, conv, photo);
    externalId = await tgSend(s, conv, text, imageUrl, null);
  } else {
    throw new Error("Невідомий канал");
  }
  // Instagram ще пришле це повідомлення як echo — унікальний індекс не дасть задублювати
  const record = () => addMessage(env, conv, {
    direction: "out", text, externalId, status: "sent",
    attachments: imageUrl ? [{ type: "image", url: imageUrl }] : null,
  });
  try { await record().catch(() => sleep(300).then(record)); return true; }
  catch (e) { console.error("sent, not saved:", e && e.message); return false; }
}

/* Номер ТТН клієнту одразу після створення накладної: Telegram (вимикається: client_ttn_tg = 0),
   Instagram (вмикається: client_ttn_other = 1).
   Повертає null (немає кому або вже надсилали), { sent: true, channel } чи { error }. Створення ТТН ніколи не ламає. */
/* Посилку везе не Нова Пошта: свій текст власника годиться, лише якщо в ньому є {carrier}, — інакше клієнт прочитав би про Нову Пошту.
   Те саме — у кнопках готових текстів (fillTemplate в index.html) */
const CARRIER_TTN_TEXT = "Ваше замовлення №{order} оформлено до відправки. Перевізник: {carrier}.\nНомер накладної: {ttn}";
const DEFAULT_TTN_TEXT = "Ваше замовлення №{order} оформлено до відправки Новою Поштою.\nТТН: {ttn}\nВідстежити: https://novaposhta.ua/tracking/?cargo_number={ttn}";

export async function sendTtnToClient(env, dealId, number, carrier = null) {
  try {
    const s = await getSettings(env);
    const channels = [
      s.tgc_token && s.client_ttn_tg !== "0" && "telegram",
      s.ig_token && s.client_ttn_other === "1" && "instagram",
    ].filter(Boolean);
    if (!dealId || !number || !channels.length) return null;
    const deal = await env.DB.prepare("SELECT id, contact_id, conversation_id FROM deals WHERE id=?").bind(dealId).first();
    if (!deal) return null;
    // Спершу розмова, привʼязана до замовлення, інакше — клієнта (Telegram перший: він без обмежень). Той самий вибір робить картка: dealConvFor в index.html
    const conv = await env.DB.prepare(
      "SELECT * FROM conversations WHERE channel IN (SELECT value FROM json_each(?3)) AND subscribed<>0 AND (id=?1 OR " + OF_CONTACT + ") " +
      "ORDER BY (id=?1) DESC, (contact_id IS ?2) DESC, (channel='telegram') DESC, COALESCE(last_at, created_at) DESC, id DESC LIMIT 1"
    ).bind(deal.conversation_id || 0, deal.contact_id || 0, JSON.stringify(channels)).first();
    if (!conv) return null;
    // Цей номер уже писали — вдруге не шлемо. Лише цілим: в інших перевізників він буває й із 4 цифр, а вони є в сумі чи телефоні. Знаків, які щось означають у виразі, номер не має (saveShipment)
    const { results: wrote } = await env.DB.prepare("SELECT text FROM messages WHERE conversation_id=? AND direction='out' AND instr(text, ?) > 0 ORDER BY id DESC LIMIT 50")
      .bind(conv.id, number).all();
    const whole = new RegExp("(?<![\\p{L}\\d])" + number + "(?![\\p{L}\\d])", "u");
    if (wrote.some((m) => whole.test(m.text))) return null;
    const own = String(s.client_ttn_text || DEFAULT_TTN_TEXT), values = { order: deal.id, ttn: number, carrier: carrier || "Нова Пошта" };
    await sendToConversation(env, conv, (carrier && !own.includes("{carrier}") ? CARRIER_TTN_TEXT : own).replace(/\{(order|ttn|carrier)\}/g, (m, k) => values[k]));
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
    const note = (CHANNEL_NAMES[conv.channel] || conv.channel) + (conv.username ? ": @" + conv.username : "");
    contact = await env.DB.prepare(
      "INSERT INTO contacts (first_name,last_name,phone,phone_key,status,notes) VALUES (?,?,?,?,?,?) RETURNING *"
    ).bind(parts.shift() || "Клієнт", parts.join(" ") || null, conv.phone || null, phoneKey(conv.phone), "lead", note).first();
  }
  await env.DB.prepare("UPDATE conversations SET contact_id=? WHERE id=?").bind(contact.id, conv.id).run();
  return contact;
}

export async function handleMessengersApi(request, env, url, parts) {
  const method = request.method;

  /* /api/conversations[/:id[/messages|/contact]] */
  if (parts[1] === "conversations") {
    if (!parts[2]) {
      if (method === "GET") return json(await listConversations(env, url));
      return bad("Така дія тут не підтримується", 405);
    }
    const id = Number(parts[2]);
    const conv = await getConversation(env, id);
    if (!conv) return bad("Запису не знайдено: його могли видалити", 404);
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
      if (contactId && !await env.DB.prepare("SELECT 1 AS x FROM contacts WHERE id = ?").bind(contactId).first()) return bad("Контакту №" + contactId + " немає: його могли видалити", 404);
      note(env, { changes: { contact_id: [conv.contact_id, contactId] }, skip: contactId === conv.contact_id });
      return json(await env.DB.prepare("UPDATE conversations SET contact_id=? WHERE id=? RETURNING *").bind(contactId, id).first());
    }
    if (!sub && method === "DELETE") {
      await env.DB.batch([dropPhotosSql("(?1)"), "DELETE FROM messages WHERE conversation_id=?1", "DELETE FROM conversations WHERE id=?1",
        "UPDATE deals SET conversation_id=NULL WHERE conversation_id=?1"].map((sql) => env.DB.prepare(sql).bind(id)));
      return json({ ok: true });
    }
    if (sub === "messages" && method === "POST") {
      const body = await readBody(request);
      const text = String(body.text || "").trim();
      if (body.photo && !validPhoto(body.photo)) return bad("Фото має бути JPEG до 600 КБ");
      if (!text && !body.photo) return bad("Порожнє повідомлення");
      let saved;
      try { saved = await sendToConversation(env, conv, body.photo ? "" : text, body.photo); }
      catch (e) { return bad(e.message, 502); }
      note(env, { action: "send" });
      return json({ ok: true, ...(saved ? {} : { unsaved: true }) }, 201);
    }
    if (sub === "contact" && method === "POST") {
      // Контакт уже привʼязали в іншій вкладці: віддаємо його, а не створюємо другий
      const linked = conv.contact_id && await env.DB.prepare("SELECT * FROM contacts WHERE id=?").bind(conv.contact_id).first();
      if (linked) { note(env, { skip: true }); return json({ contact: linked, conversation: conv, linked: true }); }
      const contact = await contactFromConversation(env, conv);
      note(env, { action: "update", changes: { contact_id: [conv.contact_id, contact.id] } });
      return json({ contact, conversation: await getConversation(env, id) }, 201);
    }
    return bad("Така дія тут не підтримується", 405);
  }

  /* /api/messengers… — підключення */
  const s = await getSettings(env);
  const channel = parts[2];
  const action = parts[3];
  note(env, { action: "update", changes: { [action]: null } }); // «check», «webhook», «refresh»: дія з каналом

  if (!channel && method === "GET") {
    let verify = s.ig_verify_token;
    if (!verify) {
      verify = crypto.randomUUID().replace(/-/g, "");
      await saveSettings(env, { ig_verify_token: verify });
    }
    return json({
      instagram_webhook: env.PUBLIC_ORIGIN + "/webhook/instagram",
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

  if (channel === "instagram" && action === "media" && method === "GET") return igMedia(s, request, url);
  if (channel === "instagram" && action === "photo" && method === "GET") return igPhoto(url);

  if (channel === "instagram" && action === "refresh" && method === "POST") {
    if (!s.ig_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    if (s.ig_api === "facebook") return json({ ok: false, error: "Токен сторінки Facebook продовжувати не потрібно" });
    try { return json({ ok: true, until: await igRefreshToken(env, s) }); }
    catch (e) { return json({ ok: false, error: e.message }); }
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
      let warning = "";
      try { await tgProfile(env, s); } catch (e) { warning = "імʼя чи опис не змінено: " + e.message; }
      const me = await tgCall(s.tgc_token, "getMe", {});
      await saveSettings(env, { tgc_username: me.username || "", tgc_name: me.first_name || "" });
      return json({ ok: true, url: env.PUBLIC_ORIGIN + "/webhook/telegram", username: me.username || "", warning });
    } catch (e) {
      return json({ ok: false, error: e.message });
    }
  }

  if (channel === "telegram" && action === "profile" && method === "POST") {
    if (!s.tgc_token) return json({ ok: false, error: "Спочатку збережіть токен" });
    try { await tgProfile(env, s); return json({ ok: true }); }
    catch (e) { return json({ ok: false, error: e.message }); }
  }

  return bad("Невідома дія", 404);
}
