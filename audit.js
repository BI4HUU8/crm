/* Журнал дій: хто, коли і що змінив (таблиця audit_log; тригери в schema.sql не дають правити й видаляти записи).
   Кожен успішний запит /api/*, що міняє дані, і кожне вивантаження CSV потрапляють сюди самі (logRequest), тож новий
   маршрут підключати не треба. Обробник лише уточнює, що сталося: note(env, { id, changes }).
   Значення пишемо тільки для полів із PLAIN; про решту (імена, телефони, адреси, нотатки, токени) — лише назву поля:
   запис журналу не можна виправити чи стерти, тож персональним даним і секретам тут не місце. */
import { json, PAY_USUAL } from "./shared.js";

export const AUDIT_DAYS = 365;

/* Назви дій і розділів для CSV; ті самі слова журнал показує в index.html (збіг перевіряє tests/reports.mjs) */
export const AUDIT_ACTIONS = { create: "Створено", update: "Змінено", delete: "Видалено", erase: "Видалено персональні дані", merge: "Обʼєднано", export: "Вивантажено CSV",
  send: "Надіслано повідомлення", import: "Додано із замовлень", sync: "Оновлено з адмінки", login: "Вхід у CRM", attack: "Спроба зламу" };
export const AUDIT_ENTITIES = { deals: "замовлення", deal_items: "позиція", contacts: "контакт", companies: "компанія", activities: "завдання", products: "товар", services: "послуга", service_entries: "оплата чи робота послуги",
  deal_payments: "оплата замовлення", deal_returns: "повернення товару", expenses: "витрата", stock_moves: "журнал складу", purchase: "список закупівлі", shipments: "посилка", conversations: "розмова", settings: "налаштування", messengers: "месенджер", audit_log: "журнал дій", form_order: "форма замовлення", form_contact: "форма звʼязку" };

const PLAIN = {
  deals: ["amount", "currency", "stage", "payment_method", "close_date", "contact_id", "company_id", "conversation_id"],
  deal_items: ["deal_id", "slug", "name", "quantity", "unit_price_minor"],
  products: ["slug", "name", "price_minor", "stock", "min_stock", "track", "cost_minor"],
  deal_payments: ["deal_id", "amount_minor", "paid_at"],
  deal_returns: ["deal_id", "slug", "name", "qty", "amount_minor", "restocked"],
  expenses: ["spent_at", "amount_minor"],
  contacts: ["status", "company_id"],
  activities: ["type", "contact_id", "deal_id", "due_date", "done"],
  services: ["contact_id", "state", "step", "price_minor", "period_months", "started_at", "next_pay"],
  service_entries: ["service_id", "amount_minor", "done", "paid_at"],
};

/* Копія env, з якою обробники знають, хто діє */
export const actorEnv = (env, actor, ip) => ({ ...env, audit: { actor, ip: ip || null } });

/* Уточнення від обробника: action, entity, id, changes або skip — нічого не змінилося */
export function note(env, info) {
  if (env.audit) Object.assign(env.audit, info);
}

/* Поля, які вписують і руками: значення пишемо, лише коли воно звичне */
const USUAL = { payment_method: PAY_USUAL };
const mayShow = (k, v) => v === null || !USUAL[k] || USUAL[k].includes(v);

/* { поле: [було, стало] } для PLAIN, { поле: null } для решти */
export function diff(resource, fields, before, after) {
  const out = {};
  for (const k of fields) {
    const a = before[k] ?? null, b = after[k] ?? null;
    if (a !== b) out[k] = (PLAIN[resource] || []).includes(k) && mayShow(k, a) && mayShow(k, b) ? [a, b] : null;
  }
  return out;
}

/* rows: [{ action, entity, id, changes }] — одним запитом, скільки б їх не було */
export async function writeAudit(env, rows) {
  if (!rows.length || !env.audit) return;
  try {
    await env.DB.prepare(
      "INSERT INTO audit_log (actor, ip, action, entity, entity_id, changes) " +
      "SELECT ?1, ?2, value ->> 'action', value ->> 'entity', value ->> 'id', value ->> 'changes' FROM json_each(?3)"
    ).bind(env.audit.actor, env.audit.ip, JSON.stringify(rows)).run();
  } catch (e) {
    console.error("audit:", e && e.message, JSON.stringify(rows).slice(0, 500));
  }
}

const ACTIONS = { POST: "create", PUT: "update", PATCH: "update", DELETE: "delete" };
/* Тут більшість запитів — довідники, перевірки й тести: пишемо лише те, про що сказав обробник */
const QUIET = ["np", "telegram", "indexnow"];

export function logRequest(env, request, url, res) {
  const [, entity, id] = url.pathname.split("/").filter(Boolean);
  const a = env.audit;
  if (res.status >= 400 || a.skip) return Promise.resolve();
  if (request.method === "GET" || request.method === "HEAD") {
    return entity === "export" ? writeAudit(env, [{ action: "export", entity: url.searchParams.get("resource") }]) : Promise.resolve();
  }
  if (QUIET.includes(entity) && !a.action) return Promise.resolve();
  return writeAudit(env, [{ action: a.action || ACTIONS[request.method], entity: a.entity || entity, id: a.id === undefined ? id : a.id, changes: a.changes }]);
}

/* Відхилена спроба зламати форму сайту: form — «order» чи «contact», changes — лише те, що не вказує на людину (IP — в окремій колонці).
   Запис не стерти, а викликати його може будь-хто, тож є межі: ATTACKS_HOUR з однієї IP і ATTACKS_DAY разом; далі — відмова без запису.
   notify — Telegram підключено. Поле telegram у записі — про нього час сповістити: раз на годину про одну IP і не більше ATTACK_ALERTS за годину.
   Лічить і пише один запит, тож одночасні спроби межі не обійдуть. → { tell, hour — спроб із цієї IP за годину } або null, якщо не записано */
export const ATTACKS_HOUR = 20;
const ATTACKS_DAY = 200, ATTACK_ALERTS = 10;
export async function writeAttack(env, form, changes, notify) {
  const hour = "created_at > datetime('now', '-1 hour')", told = "json_type(changes, '$.telegram') IS NOT NULL";
  const [added, mine] = await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO audit_log (actor, ip, action, entity, changes) " +
      "SELECT ?1, ?2, 'attack', ?3, CASE WHEN ?5 = 1 AND told = 0 AND alerts < " + ATTACK_ALERTS + " THEN json_set(?4, '$.telegram', NULL) ELSE ?4 END FROM (" +
        "SELECT COUNT(*) AS day, COALESCE(SUM(ip IS ?2 AND " + hour + "), 0) AS mine, " +
        "COALESCE(SUM(ip IS ?2 AND " + hour + " AND " + told + "), 0) AS told, COALESCE(SUM(" + hour + " AND " + told + "), 0) AS alerts " +
        "FROM audit_log WHERE action = 'attack' AND created_at > datetime('now', '-1 day')) " +
      "WHERE day < " + ATTACKS_DAY + " AND mine < " + ATTACKS_HOUR + " RETURNING " + told + " AS tell"
    ).bind(env.audit.actor, env.audit.ip, form === "contact" ? "form_contact" : "form_order", JSON.stringify(changes), notify ? 1 : 0),
    env.DB.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'attack' AND ip IS ?1 AND " + hour).bind(env.audit.ip),
  ]);
  return added.results.length ? { tell: !!added.results[0].tell, hour: mine.results[0].n } : null;
}

/* Вхід: один запис на сеанс Access (since — коли людина увійшла) */
export async function logSession(env, since) {
  await env.DB.prepare(
    "INSERT INTO audit_log (actor, ip, action, entity, entity_id) SELECT ?1, ?2, 'login', 'session', ?3 " +
    "WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE entity = 'session' AND entity_id = ?3 AND actor = ?1)"
  ).bind(env.audit.actor, env.audit.ip, String(since)).run();
}

/* GET /api/audit?before=<id> — 50 записів, найновіші перші */
export async function listAudit(env, url) {
  const before = Math.floor(Number(url.searchParams.get("before"))) || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare("SELECT * FROM audit_log WHERE id < ? ORDER BY id DESC LIMIT 50").bind(before).all();
  return json(results);
}

/* Cron: старіші за рік записи прибираємо */
export const purgeAudit = (env) =>
  env.DB.prepare("DELETE FROM audit_log WHERE created_at < datetime('now', ?)").bind("-" + AUDIT_DAYS + " days").run();
