/* Журнал дій: хто, коли і що змінив (таблиця audit_log; тригери в schema.sql не дають правити й видаляти записи).
   Кожен успішний запит /api/*, що міняє дані, і кожне вивантаження CSV потрапляють сюди самі (logRequest), тож новий
   маршрут підключати не треба. Обробник лише уточнює, що сталося: note(env, { id, changes }).
   Значення пишемо тільки для полів із PLAIN; про решту (імена, телефони, адреси, нотатки, токени) — лише назву поля:
   запис журналу не можна виправити чи стерти, тож персональним даним і секретам тут не місце. */
import { json } from "./shared.js";

export const AUDIT_DAYS = 365;

const PLAIN = {
  deals: ["amount", "currency", "stage", "payment_method", "close_date", "contact_id", "company_id", "conversation_id"],
  deal_items: ["deal_id", "slug", "name", "quantity", "unit_price_minor"],
  products: ["slug", "name", "price_minor", "stock", "min_stock", "track"],
  contacts: ["status", "company_id"],
  activities: ["type", "contact_id", "deal_id", "due_date", "done"],
};

/* Копія env, з якою обробники знають, хто діє */
export const actorEnv = (env, actor, ip) => ({ ...env, audit: { actor, ip: ip || null } });

/* Уточнення від обробника: action, entity, id, changes або skip — нічого не змінилося */
export function note(env, info) {
  if (env.audit) Object.assign(env.audit, info);
}

/* { поле: [було, стало] } для PLAIN, { поле: null } для решти */
export function diff(resource, fields, before, after) {
  const out = {};
  for (const k of fields) {
    const a = before[k] ?? null, b = after[k] ?? null;
    if (a !== b) out[k] = (PLAIN[resource] || []).includes(k) ? [a, b] : null;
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
