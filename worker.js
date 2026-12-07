import HTML from "./3541597c515016acc19a37a1f99532f957d965a4-index.html";

const RESOURCES = {
  companies: ["name", "domain", "industry", "notes"],
  contacts: ["first_name", "last_name", "email", "phone", "title", "company_id", "status", "notes"],
  deals: ["title", "company_id", "contact_id", "amount", "currency", "stage", "close_date", "notes"],
  activities: ["type", "subject", "notes", "contact_id", "deal_id", "due_date", "done"],
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "Content-Type,Accept",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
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

async function getSettings(env) {
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
    const out = {};
    for (const row of results) out[row.key] = row.value;
    return out;
  } catch (e) {
    return {};
  }
}

const STATS_SQL =
  "SELECT " +
  "(SELECT COUNT(*) FROM contacts) AS contacts, " +
  "(SELECT COUNT(*) FROM companies) AS companies, " +
  "(SELECT COUNT(*) FROM deals WHERE stage NOT IN ('won','lost')) AS open_deals, " +
  "(SELECT COALESCE(SUM(amount),0) FROM deals WHERE stage NOT IN ('won','lost')) AS pipeline, " +
  "(SELECT COALESCE(SUM(amount),0) FROM deals WHERE stage = 'won') AS won, " +
  "(SELECT COUNT(*) FROM activities WHERE done = 0) AS open_tasks";

async function bootstrap(env) {
  const [companies, contacts, deals, activities, deal_items, settings, stats] = await Promise.all([
    env.DB.prepare("SELECT * FROM companies ORDER BY name COLLATE NOCASE").all(),
    env.DB.prepare("SELECT * FROM contacts ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM deals ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM activities ORDER BY done ASC, due_date ASC, id DESC").all(),
    env.DB.prepare("SELECT * FROM deal_items ORDER BY id").all(),
    getSettings(env),
    env.DB.prepare(STATS_SQL).first(),
  ]);
  return {
    companies: companies.results,
    contacts: contacts.results,
    deals: deals.results,
    activities: activities.results,
    deal_items: deal_items.results,
    settings,
    stats,
  };
}

async function createOrder(request, env) {
  const body = await request.json().catch(() => null);
  if (!body || body.website) return bad("Invalid request");
  if (!body.name || !body.email) return bad("name and email are required");
  if (!Array.isArray(body.items) || !body.items.length) return bad("items are required");

  const parts = String(body.name).trim().split(/\s+/);
  const firstName = parts.shift() || "Customer";
  const lastName = parts.join(" ") || null;

  const items = body.items.map((item) => ({
    slug: String(item.slug || "").trim() || null,
    name: String(item.name || item.slug || "").trim() || null,
    quantity: Math.max(1, Number(item.quantity) || 1),
    unitPriceMinor: Math.max(0, Number(item.unitPriceMinor) || 0),
  }));
  const amountMinor = items.reduce((sum, item) => sum + item.quantity * item.unitPriceMinor, 0);

  const contact = await env.DB.prepare(
    "INSERT INTO contacts (first_name,last_name,email,phone,status,notes) VALUES (?,?,?,?,?,?) RETURNING *"
  ).bind(firstName, lastName, body.email || null, body.phone || null, "lead", "Created from web order").first();

  const title = items.length === 1 ? items[0].name || items[0].slug : "Web order (" + items.length + " items)";
  const deal = await env.DB.prepare(
    "INSERT INTO deals (title,contact_id,amount,currency,stage,notes) VALUES (?,?,?,?,?,?) RETURNING *"
  ).bind(title, contact.id, amountMinor / 100, "UAH", "new", "Website order\n" + (body.website || "")).first();

  for (const item of items) {
    await env.DB.prepare(
      "INSERT INTO deal_items (deal_id,slug,name,quantity,unit_price_minor) VALUES (?,?,?,?,?)"
    ).bind(deal.id, item.slug, item.name, item.quantity, item.unitPriceMinor).run();
  }

  await env.DB.prepare(
    "INSERT INTO activities (type,subject,notes,contact_id,deal_id,done) VALUES (?,?,?,?,?,0)"
  ).bind("task", "New web order #" + deal.id, "Order items: " + items.length, contact.id, deal.id).run();

  return json({ contact, deal, items }, 201);
}

async function handleApi(request, env, url) {
  const parts = url.pathname.split("/").filter(Boolean);
  const resource = parts[1];

  if (resource === "orders" && request.method === "POST") return createOrder(request, env);
  if (resource === "bootstrap") return json(await bootstrap(env));

  if (resource === "settings") {
    if (request.method === "GET") return json(await getSettings(env));
    if (request.method === "PUT" || request.method === "POST" || request.method === "PATCH") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return bad("Invalid JSON");
      const stmt = env.DB.prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      );
      for (const [k, v] of Object.entries(body)) await stmt.bind(String(k), String(v)).run();
      return json(await getSettings(env));
    }
    return bad("Method not allowed", 405);
  }

  if (!RESOURCES[resource]) return bad("Unknown resource", 404);

  const id = parts[2] ? Number(parts[2]) : null;
  const method = request.method;

  if (method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM " + resource + " ORDER BY id DESC").all();
    return json(results);
  }

  if (method === "POST") {
    const body = await request.json().catch(() => null);
    if (!body) return bad("Invalid JSON");
    const data = pick(resource, body);
    const keys = Object.keys(data);
    if (!keys.length) return bad("No fields provided");
    const sql = "INSERT INTO " + resource + " (" + keys.join(",") + ") VALUES (" + keys.map(() => "?").join(",") + ") RETURNING *";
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
    const sql = "UPDATE " + resource + " SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ? RETURNING *";
    const row = await env.DB.prepare(sql).bind(...keys.map((k) => data[k]), id).first();
    if (!row) return bad("Not found", 404);
    return json(row);
  }

  if (method === "DELETE") {
    if (!id) return bad("Missing id");
    await env.DB.prepare("DELETE FROM " + resource + " WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return bad("Method not allowed", 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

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
