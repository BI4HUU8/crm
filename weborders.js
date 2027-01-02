/* Замовлення й повідомлення з сайту: усе, що їм треба від бази.
   Запити з інтернету приймає crm-public (CORS, ліміти, Turnstile, згода, перевірка полів); бази він не бачить і кличе
   клас Orders (worker.js) через service binding CRM_ORDERS. Кожна функція повертає { status, body } — готову відповідь сайту.
   Номера контакта в ній бути не має: за ним сторонній дізнався б, чи є чужий телефон або email у базі. */
import { getSettings, findContactByPhone, phoneKey, money } from "./shared.js";
import { STOCK_ERROR, findProducts } from "./stock.js";

const UNKNOWN_ERROR = "Товару вже немає в каталозі";

function splitName(full) {
  const parts = String(full || "").trim().split(/\s+/);
  const first_name = parts.shift() || "";
  return { first_name, last_name: parts.join(" ") || null };
}

/* Сайт питає прізвище окремо; без нього (давніше опублікований) ділимо імʼя за першим пробілом */
const contactName = ({ name, firstName, lastName }) => firstName && lastName ? { first_name: firstName, last_name: lastName } : splitName(name);

/* Той самий клієнт (телефон у будь-якому форматі) — той самий контакт. Кошик надіслали двічі водночас — теж: вставка сама перевіряє,
   чи немає вже такого номера, а кому вона відмовила, той бере щойно створений (так само в saveMessage) */
async function findOrCreateContact(env, order) {
  const { name, firstName, lastName, email, phone, city, branch } = order;
  const found = await findContactByPhone(env, phone);
  if (found) {
    // Публічна форма анонімна: чужий номер телефону не дає права міняти збережені дані клієнта.
    // Заповнюємо лише порожнє; адреса цього замовлення все одно лежить у нотатках угоди.
    // Місто з відділенням і отримувач із телефоном — парами: до Києва без відділення дописали б відділення у Львові
    const fill = (a, b) => [a, b].map((k) => k + " = CASE WHEN COALESCE(" + a + ",'') = '' AND COALESCE(" + b + ",'') = '' THEN ? ELSE " + k + " END").join(", ");
    return env.DB.prepare(
      "UPDATE contacts SET email = COALESCE(NULLIF(email,''), ?), " + fill("delivery_city", "delivery_warehouse") + ", " + fill("delivery_recipient", "delivery_phone") +
      " WHERE id = ? RETURNING *"
    ).bind(email, city, branch, name, phone, found.id).first();
  }
  const { first_name, last_name } = contactName({ name, firstName, lastName });
  const added = await env.DB.prepare(
    "INSERT INTO contacts (first_name, last_name, email, phone, status, notes, " +
    "delivery_city, delivery_warehouse, delivery_recipient, delivery_phone, phone_key) " +
    "SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11 WHERE NOT EXISTS (SELECT 1 FROM contacts WHERE phone_key = ?11) RETURNING *"
  ).bind(first_name || "Покупець", last_name, email, phone, "lead", "Створено із замовлення на сайті", city, branch, name, phone, phoneKey(phone)).first();
  return added || findOrCreateContact(env, order);
}

/* Назва товару на сайті й у «Складі» — та сама, якщо відрізняються лише пробіли */
const sameName = (a, b) => String(a).replace(/\s+/g, " ").trim() === String(b).replace(/\s+/g, " ").trim();

/* ---------- Кнопки месенджерів після замовлення ----------
   Кожне замовлення отримує випадковий deals.chat_token. Сайт показує кнопки Telegram та Instagram із ним; коли клієнт
   відкриває чат, месенджер передає код у вебхук, і messengers.js привʼязує розмову до замовлення.
   Viber — лише дзвінок на номер магазину (settings.viber_phone): відкриває набирач застосунку, у CRM нічого не пише. */
const DEFAULT_CHAT_TEXT = "Оберіть, де вам зручно спілкуватися щодо замовлення:";

const newChatToken = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");

/* "0635685378", "+38 (063) 568-53-78" → "380635685378"; не номер — "" */
function viberDigits(phone) {
  const d = String(phone || "").replace(/\D/g, "");
  const full = d.length === 10 && d[0] === "0" ? "38" + d : d;
  return full.length >= 11 && full.length <= 15 ? full : "";
}

function chatLinks(s, token) {
  if (!token || !/^[0-9a-f]{16}$/.test(token) || s.order_chat_links === "0") return null;
  const links = [];
  if (/^\w{5,64}$/.test(s.tgc_username || "")) {
    links.push({ channel: "telegram", label: "Telegram", url: "https://t.me/" + s.tgc_username + "?start=" + token });
  }
  const viber = viberDigits(s.viber_phone);
  if (viber) {
    // hint сайт показує після натискання: без застосунку Viber таке посилання нічого не відкриває
    links.push({ channel: "viber", label: "Подзвонити у Viber", url: "viber://keypad?number=%2B" + viber, hint: "Viber не відкрився? Наш номер: +" + viber });
  }
  const ig = /^@?([\w.]{1,30})$/.exec(s.ig_username || (/^@/.test(s.ig_account_name || "") ? s.ig_account_name : ""));
  if (ig) links.push({ channel: "instagram", label: "Instagram", url: "https://ig.me/m/" + ig[1] + "?ref=" + token });
  return links.length ? { text: s.order_chat_text || DEFAULT_CHAT_TEXT, links } : null;
}

/* Кнопки — лише додаток: замовлення вже записано, і збій налаштувань не має виглядати як відмова */
const orderChat = (env, token) => getSettings(env).then((s) => chatLinks(s, token)).catch((e) => { console.error("chat links:", e && e.message); return null; });

/* 2 позиції, 5 позицій, 21 позиція */
/* Назва замовлення — з його товарів: [{ name, slug }]. web — замовлення із сайту */
export const orderTitle = (items, web) => items.length === 1
  ? items[0].name || "Товар #" + items[0].slug
  : "Замовлення " + (web ? "з сайту " : "") + "(" + items.length + " " + positions(items.length) + ")";
const positions = (n) => n % 10 === 1 && n % 100 !== 11 ? "позиція" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "позиції" : "позицій";

/* order: { orderRef, name (повне), firstName, lastName (або null), phone, email, city, branch, delivery (JSON), payMethod, notes, consent, checkPrices,
   items: [{ crmId, quantity, fullSlug, name, clientPriceMinor }] } — поля вже перевірив і обрізав crm-public.
   Нове замовлення — у відповіді ще й dealId */
export async function placeOrder(env, order) {
  const { orderRef, name, phone, email } = order;
  const items = order.items.map((i) => ({ ...i, unitPriceMinor: 0, clientName: null }));

  /* Повторна відправка того самого orderId не створює дубль */
  const duplicate = async () => {
    if (!orderRef) return null;
    const dup = await env.DB.prepare("SELECT id, chat_token FROM deals WHERE order_id = ?").bind(orderRef).first();
    if (!dup) return null;
    const chat = await orderChat(env, dup.chat_token);
    return { status: 200, body: { ok: true, duplicate: true, orderNumber: String(dup.id), deal_id: dup.id, chat } };
  };
  const dup = await duplicate();
  if (dup) return dup;

  /* Товари зі «Складу»: ціна й назва з каталогу, перевірка залишку */
  const found = await findProducts(env, [...new Set(items.map((i) => i.crmId))], "slug, name, price_minor, stock, track");
  const bySlug = new Map(found.map((p) => [p.asked, p])); // ID товару могли змінити в CRM, а сайт ще знає старий
  const products = [...new Map(found.map((p) => [p.slug, p])).values()];
  // Товару немає у «Складі» — замовлення не приймаємо: ціну нема звідки взяти, а ціні з браузера не довіряємо
  const unknown = items.filter((i) => !bySlug.has(i.crmId));
  if (unknown.length) {
    return { status: 409, body: {
      error: UNKNOWN_ERROR + ": " + [...new Set(unknown.map((i) => i.name || i.crmId))].join("; ") + ". Приберіть з кошика або зв'яжіться з нами.",
      unknown_items: unknown.map((i) => i.crmId),
    } };
  }
  const need = new Map();
  for (const i of items) {
    const p = bySlug.get(i.crmId);
    i.unitPriceMinor = Math.max(0, p.price_minor || 0); // лише з каталогу; ціна сайту йде в client_price_minor для звірки
    // Назва — зі «Складу»; якщо на сайті інша, зберігаємо її поруч для звірки
    i.clientName = p.name && i.name && !sameName(i.name, p.name) ? i.name : null;
    i.name = p.name || i.name;
    i.slug = p.slug; // нинішній ID; у відповідях сайту лишається crmId — той, який він надіслав
    need.set(p.slug, (need.get(p.slug) || 0) + i.quantity);
  }
  const short = products.filter((p) => p.track === 1 && p.stock < need.get(p.slug));
  if (short.length) {
    return { status: 409, body: {
      error: STOCK_ERROR + ": " + short.map((p) => (p.name || p.slug) + " — є " + Math.max(0, p.stock) + ", потрібно " + need.get(p.slug)).join("; "),
      out_of_stock: short.flatMap((p) => [...new Set(items.filter((i) => i.slug === p.slug).map((i) => i.crmId))].map((crmId) => ({ crmId, available: Math.max(0, p.stock) }))),
    } };
  }

  // Кошик просить звірити ціни (checkPrices): клієнт має побачити нову ціну до замовлення.
  // Раніше опублікований сайт цього не вміє — для нього лишається тільки позначка менеджеру.
  const changed = order.checkPrices ? items.filter((i) => i.clientPriceMinor > 0 && i.clientPriceMinor !== i.unitPriceMinor) : [];
  // У «Складі» 0, а на сайті — ні: ціну стерли чи ще не вписали. Кошик узяв би цей 0 собі, і друга спроба пройшла б задарма
  const unpriced = changed.filter((i) => !i.unitPriceMinor);
  if (unpriced.length) {
    return { status: 409, body: {
      error: "Ціну зараз уточнюємо: " + [...new Set(unpriced.map((i) => i.name || i.crmId))].join("; ") + ". Приберіть з кошика або зв'яжіться з нами.",
      unpriced_items: unpriced.map((i) => i.crmId),
    } };
  }
  if (changed.length) {
    return { status: 409, body: {
      error: "Ціна змінилася: " + changed.map((i) => (i.name || i.crmId) + " — " + money(Math.round(i.unitPriceMinor) / 100) + " грн").join("; ") +
        ". Перевірте суму й надішліть замовлення ще раз.",
      price_changed: changed.map((i) => ({ index: items.indexOf(i), crmId: i.crmId, unitPriceMinor: i.unitPriceMinor })),
    } };
  }

  const amountMinor = items.reduce((sum, i) => sum + i.unitPriceMinor * i.quantity, 0);
  const title = orderTitle(items, true);

  const contact = await findOrCreateContact(env, order);

  const chatToken = newChatToken();
  let deal;
  try {
    deal = await env.DB
      .prepare(
        "INSERT INTO deals (title, contact_id, amount, currency, stage, notes, payment_method, order_id, chat_token, delivery, consent_at, consent_text) " +
        "VALUES (?, ?, ?, 'UAH', 'new', ?, ?, ?, ?, ?, datetime('now'), ?) RETURNING id"
      )
      .bind(title, contact.id, amountMinor / 100, order.notes, order.payMethod, orderRef, chatToken, order.delivery, order.consent)
      .first();
  } catch (e) {
    // Одночасна повторна відправка: унікальний індекс по order_id не дав створити дубль
    if (orderRef && /UNIQUE/i.test(String(e.message || e))) {
      const again = await duplicate();
      if (again) return again;
    }
    throw e;
  }

  /* Усі позиції одним пакетом: або все, або нічого. Склад тут не чіпаємо:
     його списує stock.js, коли замовлення виходить зі статусу «Новий». */
  try {
    await env.DB.batch(items.map((i) =>
      env.DB.prepare(
        "INSERT INTO deal_items (deal_id, slug, name, quantity, unit_price_minor, crm_id, full_slug, client_price_minor, client_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(deal.id, i.slug, i.name, i.quantity, i.unitPriceMinor, i.crmId, i.fullSlug, i.clientPriceMinor > 0 ? i.clientPriceMinor : null, i.clientName)
    ));
  } catch (e) {
    await env.DB.prepare("DELETE FROM deals WHERE id = ?").bind(deal.id).run().catch(() => {});
    throw e;
  }

  const outItems = items.map((i) => ({
    crmId: i.crmId, quantity: i.quantity, fullSlug: i.fullSlug, name: i.name, unitPriceMinor: i.unitPriceMinor,
  }));
  return {
    status: 201, dealId: deal.id,
    body: { ok: true, orderNumber: String(deal.id), deal_id: deal.id, amountMinor, items: outItems, chat: await orderChat(env, chatToken) },
  };
}

/* Автор повідомлення серед наявних контактів: за телефоном, а без нього — за email */
async function findSender(env, { phone, email }) {
  if (phoneKey(phone)) return findContactByPhone(env, phone);
  if (!email) return null;
  return env.DB.prepare("SELECT * FROM contacts WHERE email = ? COLLATE NOCASE ORDER BY id ASC LIMIT 1").bind(email).first();
}

/* message: { name (повне), firstName, lastName (або null), email, phone, subject, notes, details } — нотатка нового контакта й текст завдання.
   У відповіді ще й known — наявний контакт, до якого дописано завдання (для сповіщення), або null */
export async function saveMessage(env, message) {
  const { name, email, phone, subject, notes, details } = message;
  let known = await findSender(env, message), added = null, text = details;
  if (!known) {
    const { first_name, last_name } = contactName(message);
    added = await env.DB.prepare(
      "INSERT INTO contacts (first_name, last_name, email, phone, phone_key, status, notes) SELECT ?1, ?2, ?3, ?4, ?5, 'lead', ?6 " +
      "WHERE NOT EXISTS (SELECT 1 FROM contacts WHERE phone_key = ?5 OR ?5 IS NULL AND email = ?3 COLLATE NOCASE) RETURNING id"
    ).bind(first_name, last_name, email, phone, phoneKey(phone), notes).first();
    if (!added) known = await findSender(env, message);
  }
  // Форма анонімна: збережений контакт не міняємо, а те, що людина вказала про себе, пишемо в завдання
  if (known) text += "\nУ формі вказано: " + [name, phone, email].filter(Boolean).join(", ");
  await env.DB.prepare(
    "INSERT INTO activities (type, subject, notes, contact_id, done) VALUES ('note', ?, ?, ?, 0)"
  ).bind(subject, text, (added || known || {}).id ?? null).run();
  return { status: 201, known, body: { ok: true } };
}
