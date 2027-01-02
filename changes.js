/* Що змінилося з минулого разу: GET /api/poll?since=<запис журналу>&deal=<№>&note=<№>.
   Після дії й раз на 30 с CRM бере звідси лише змінені записи, а не всі списки: D1 рахує кожен прочитаний рядок, і на Free їх 5 млн на добу.
   Що змінилося, знає журнал дій (audit.js). Замовлення й лист із сайту впізнаємо ще й за номером: їх видно раніше, ніж запис у журналі.
   Нова таблиця чи дія, якої тут немає, — { full: true }: CRM перечитає все, як під час відкриття */

const MAX = 200; // змін за раз; більше — дешевше перечитати все
/* Записи журналу, які даних не міняють. Спроби зламу (attack) тут обовʼязкові: інакше кожна змушувала б CRM перечитати все */
export const NOT_CHANGE = "action NOT IN ('login', 'export', 'send', 'attack')";

const cursor = (url, key) => Math.max(0, Math.floor(Number(url.searchParams.get(key))) || 0);

/* Запити для одного env.DB.batch разом із лічильниками: журнал і номер останньої зміни мають бути з того самого моменту */
export function changeQueries(env, url) {
  if (!url.searchParams.has("since")) return [];
  const last = " ORDER BY id LIMIT " + (MAX + 1);
  return [
    env.DB.prepare("SELECT action, entity, entity_id, changes FROM audit_log WHERE id > ? AND " + NOT_CHANGE + last).bind(cursor(url, "since")),
    env.DB.prepare("SELECT id FROM deals WHERE id > ?" + last).bind(cursor(url, "deal")),
    env.DB.prepare("SELECT id FROM activities WHERE id > ? AND type = 'note' AND done = 0" + last).bind(cursor(url, "note")),
  ];
}

/* → null — нічого; { full: true } — перечитати все; інакше lists — розділи, які перечитати цілком,
   counts — скільки всього записів лишилося там, де щось видалили (старіших за завантажені CRM не бачить і сама не віднімає),
   chats — змінилися розмови (їх CRM перечитує окремо), ids — які записи змінилися (немає в rows — видалено), rows — ці записи й усе, що з ними показують: позиції, посилки, клієнт, товари */
export async function collectChanges(env, results) {
  if (!results.length) return null;
  const [log, deals, notes] = results.map((r) => r.results);
  if (!log.length && !deals.length && !notes.length) return null;
  if ([log, deals, notes].some((x) => x.length > MAX)) return { full: true, settings: true };

  const ids = { deals: new Set(deals.map((d) => d.id)), activities: new Set(notes.map((n) => n.id)), contacts: new Set(), products: new Set(), shipments: new Set() };
  const items = new Set(), slugs = new Set(), lists = new Set(), fewer = new Set();
  const add = (set, ...values) => values.forEach((v) => { if (Number(v)) set.add(Number(v)); });
  let full = false, settings = false, chats = false;
  for (const r of log) {
    const ch = JSON.parse(r.changes || "{}") || {}, gone = r.action === "delete";
    if (r.entity === "deals") {
      add(ids.deals, r.entity_id);
      if (gone) { lists.add("products").add("activities"); fewer.add("deals").add("shipments"); } // товари повернулися на склад, завдання лишилися без замовлення, а посилки зникли
    } else if (r.entity === "deal_items") {
      add(items, r.entity_id);
      add(ids.deals, ...(ch.deal_id || []));
      for (const slug of ch.slug || []) if (slug) slugs.add(slug);
    } else if (r.entity === "shipments") {
      add(ids.shipments, r.entity_id);
      if (gone) fewer.add("shipments");
      add(ids.deals, ...(ch.deal_id || []));
    } else if (r.entity === "deal_returns") {
      add(ids.deals, ...(ch.deal_id || []));
      for (const slug of ch.slug || []) if (slug) slugs.add(slug); // усю позицію повернули — за замовленням цього товару вже не знайти
    } else if (r.entity === "deal_payments") add(ids.deals, ...(ch.deal_id || []));
    else if (r.entity === "expenses") continue; // видно лише у «Звітах», а вони рахуються щоразу
    else if (r.entity === "activities") { add(ids.activities, r.entity_id); if (gone) fewer.add("activities"); }
    else if (r.entity === "contacts" && ["create", "update"].includes(r.action)) add(ids.contacts, r.entity_id);
    else if (r.entity === "products" && !r.entity_id) lists.add("products"); // імпорт або синхронізація з адмінкою
    else if (r.entity === "products" && !(r.action === "update" && ch.slug)) add(ids.products, r.entity_id);
    else if (r.entity === "companies" && !gone) lists.add("companies");
    else if (r.entity === "services" || r.entity === "service_entries") lists.add("services"); // список короткий, а борг у ньому рахує сервер
    else if (r.entity === "conversations" && !gone) { chats = true; add(ids.contacts, ...(ch.contact_id || [])); }
    else if (r.entity === "messengers") settings = true;
    else if (r.entity === "settings") { settings = true; if (ch.stages !== undefined || ch.list_limit !== undefined) full = true; } // видалений статус перевів свої замовлення
    else full = true; // видалений контакт чи компанія, новий ID товару, знеособлення: зачіпає все
  }
  if (full) return { full, settings };

  const json = (set) => JSON.stringify([...set]);
  if (items.size) {
    const { results: found } = await env.DB.prepare("SELECT deal_id FROM deal_items WHERE id IN (SELECT value FROM json_each(?))").bind(json(items)).all();
    add(ids.deals, ...found.map((i) => i.deal_id));
  }
  const IN = (n) => "IN (SELECT value FROM json_each(?" + n + "))";
  // UNION, а не OR: кожна половина йде за своїм індексом
  const queries = {
    deals: ["SELECT * FROM deals WHERE id " + IN(1), ids.deals],
    deal_items: ["SELECT * FROM deal_items WHERE deal_id " + IN(1), ids.deals],
    deal_payments: ["SELECT * FROM deal_payments WHERE deal_id " + IN(1), ids.deals],
    deal_returns: ["SELECT * FROM deal_returns WHERE deal_id " + IN(1), ids.deals],
    shipments: ["SELECT * FROM shipments WHERE deal_id " + IN(1) + " UNION SELECT * FROM shipments WHERE id " + IN(2), ids.deals, ids.shipments],
    activities: ["SELECT * FROM activities WHERE id " + IN(1), ids.activities],
    contacts: ["SELECT * FROM contacts WHERE id " + IN(1) + " UNION SELECT * FROM contacts WHERE id IN (SELECT contact_id FROM deals WHERE id " + IN(2) + ")" +
      " UNION SELECT * FROM contacts WHERE id IN (SELECT contact_id FROM activities WHERE id " + IN(3) + ")", ids.contacts, ids.deals, ids.activities],
    products: ["SELECT * FROM products WHERE id " + IN(1) + " UNION SELECT * FROM products WHERE slug " + IN(2) +
      " UNION SELECT * FROM products WHERE slug IN (SELECT slug FROM deal_items WHERE deal_id " + IN(3) + ")", ids.products, slugs, ids.deals],
  };
  const names = Object.keys(queries).filter((k) => queries[k].slice(1).some((set) => set.size));
  const less = [...fewer], all = [...names.map((k) => env.DB.prepare(queries[k][0]).bind(...queries[k].slice(1).map(json))), ...less.map((k) => env.DB.prepare("SELECT COUNT(*) AS n FROM " + k))];
  const found = all.length ? await env.DB.batch(all) : [];
  return {
    ...(less.length ? { counts: Object.fromEntries(less.map((k, i) => [k, found[names.length + i].results[0].n])) } : {}),
    settings, chats, lists: [...lists],
    ids: Object.fromEntries(Object.entries(ids).map(([k, set]) => [k, [...set]])),
    rows: Object.fromEntries(names.map((k, i) => [k, found[i].results])),
  };
}
