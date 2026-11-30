import HTML from "../public/index.html";

/**
 * Minimal CRM API on Cloudflare Workers + D1.
 * Routes:
 *   GET    /api/bootstrap        -> all data + stats in one round trip
 *   GET    /api/:resource        -> list
 *   POST   /api/:resource        -> create
 *   PUT    /api/:resource/:id    -> update
 *   DELETE /api/:resource/:id    -> delete
 */

const RESOURCES = {
  companies: ["name", "domain", "industry", "notes"],
  contacts: ["first_name", "last_name", "email", "phone", "title", "company_id", "status", "notes"],
  deals: ["title", "company_id", "contact_id", "amount", "currency", "stage", "close_date", "notes"],
  activities: ["type", "subject", "notes", "contact_id", "deal_id", "due_date", "done"],
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const bad = (message, status = 400) => json({ error: message }, status);

function pick(resource, body) {
  const fields = RESOURCES[resource];
  const out = {};
  for (const f of fields) {
    if (body[f] === undefined) continue;
    let v = body[f];
    if (v === "" || v === null) {
      out[f] = null;
      continue;
    }
    if (["company_id", "contact_id", "deal_id"].includes(f)) v = Number(v) || null;
    if (f === "amount") v = Number(v) || 0;
    if (f === "done") v = v ? 1 : 0;
    out[f] = v;
  }
  return out;
}

async function bootstrap(env) {
  const [companies, contacts, deals, activities, stats] = await Promise.all([
    env.DB.prepare("SELECT * FROM companies ORDER BY name COLLATE NOCASE").all(),
    env.DB.prepare("SELECT * FROM contacts ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM deals ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM activities ORDER BY done ASC, due_date ASC, id DESC").all(),
    env.DB.prepare(`SELECT
        (SELECT COUNT(*) FROM contacts) AS contacts,
        (SELECT COUNT(*) FROM companies) AS companies,
        (SELECT COUNT(*) FROM deals WHERE stage NOT IN ('won','lost')) AS open_deals,
        (SELECT COALESCE(SUM(amount),0) FROM deals WHERE stage NOT IN ('won','lost')) AS pipeline,
        (SELECT COALESCE(SUM(amount),0) FROM deals WHERE stage = 'won') AS won,
        (SELECT COUNT(*) FROM activities WHERE done = 0) AS open_tasks`).first(),
  ]);
  return {
    companies: companies.results,
    contacts: contacts.results,
    deals: deals.results,
    activities: activities.results,
    stats,
  };
}

async function handleApi(request, env, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", resource, id?]
  const resource = parts[1];

  if (resource === "bootstrap") return json(await bootstrap(env));
  if (!RESOURCES[resource]) return bad("Unknown resource", 404);

  const id = parts[2] ? Number(parts[2]) : null;
  const method = request.method;

  if (method === "GET") {
    const { results } = await env.DB.prepare(`SELECT * FROM ${resource} ORDER BY id DESC`).all();
    return json(results);
  }

  if (method === "POST") {
    const body = await request.json().catch(() => null);
    if (!body) return bad("Invalid JSON");
    const data = pick(resource, body);
    const keys = Object.keys(data);
    if (!keys.length) return bad("No fields provided");
    const sql = `INSERT INTO ${resource} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")}) RETURNING *`;
    const row = await env.DB.prepare(sql).bind(...keys.map((k) => data[k])).first();
    return json(row, 201);
  }

  if (method === "PUT" || method === "PATCH") {
    if (!id) return bad("Missing id");
    const body = await request.json().catch(() => null);
    if (!body) return bad("Invalid JSON");
    const data = pick(resource, body);
    const keys = Object.keys(data);
    if (!keys.length) return bad("No fields provided");
    const sql = `UPDATE ${resource} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? RETURNING *`;
    const row = await env.DB.prepare(sql).bind(...keys.map((k) => data[k]), id).first();
    if (!row) return bad("Not found", 404);
    return json(row);
  }

  if (method === "DELETE") {
    if (!id) return bad("Missing id");
    await env.DB.prepare(`DELETE FROM ${resource} WHERE id = ?`).bind(id).run();
    return json({ ok: true });
  }

  return bad("Method not allowed", 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        return json({ error: String(err.message || err) }, 500);
      }
    }
    return new Response(HTML, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  },
};
