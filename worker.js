import HTML from "./public/index.html";

const RESOURCES = {
  companies: ["name", "domain", "industry", "notes"],
  contacts: ["first_name", "last_name", "email", "phone", "title", "company_id", "status", "notes",
    "delivery_city", "delivery_warehouse", "delivery_recipient", "delivery_phone"],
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

/* ---------- Нова Пошта ---------- */

const NP_URL = "https://api.novaposhta.ua/v2.0/json/";

async function npCall(token, modelName, calledMethod, methodProperties) {
  const res = await fetch(NP_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: token, modelName, calledMethod, methodProperties }),
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new Error("Нова Пошта: некоректна відповідь");
  return data;
}

const npError = (data) => {
  const errs = (data && data.errors) || [];
  return errs.length ? errs.join("; ") : "Помилка Нової Пошти";
};

async function npTrackOne(token, number) {
  const data = await npCall(token, "TrackingDocument", "getStatusDocuments", {
    Documents: [{ DocumentNumber: String(number).trim() }],
  });
  if (!data.success) throw new Error(npError(data));
  const d = (data.data || [])[0];
  if (!d) return null;
  return {
    number: d.Number || String(number).trim(),
    status: d.Status || "",
    status_code: d.StatusCode || "",
    city: d.CityRecipient || "",
    warehouse: d.WarehouseRecipient || "",
    recipient: d.RecipientFullName || "",
    phone: d.RecipientPhone || "",
    cost: Number(d.DocumentCost) || 0,
    date: d.RecipientDateTime || d.ScheduledDeliveryDate || "",
  };
}

/* Схема створюється/доповнюється автоматично — міграція не потрібна */
let schemaReady = null;
function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS shipments (" +
        "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
        "deal_id INTEGER, contact_id INTEGER, " +
        "number TEXT NOT NULL, status TEXT, status_code TEXT, " +
        "city TEXT, warehouse TEXT, recipient TEXT, phone TEXT, " +
        "cost REAL, raw TEXT, " +
        "created_at TEXT DEFAULT CURRENT_TIMESTAMP, " +
        "updated_at TEXT DEFAULT CURRENT_TIMESTAMP)"
      ).run();
      for (const col of ["delivery_city", "delivery_warehouse", "delivery_recipient", "delivery_phone"]) {
        try { await env.DB.prepare("ALTER TABLE contacts ADD COLUMN " + col + " TEXT").run(); } catch (e) {}
      }
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

async function listShipments(env) {
  const { results } = await env.DB.prepare("SELECT * FROM shipments ORDER BY id DESC").all();
  return results;
}

async function saveShipment(request, env) {
  const body = await request.json().catch(() => null);
  if (!body || !body.number) return bad("Вкажіть номер посилки");
  const number = String(body.number).trim();
  const token = (await getSettings(env)).np_token || "";

  let tracked = null;
  let trackError = null;
  if (token) {
    try { tracked = await npTrackOne(token, number); }
    catch (e) { trackError = e.message; }
  }

  const city = body.city || (tracked && tracked.city) || null;
  const warehouse = body.warehouse || (tracked && tracked.warehouse) || null;
  const recipient = body.recipient || (tracked && tracked.recipient) || null;
  const phone = body.phone || (tracked && tracked.phone) || null;
  const status = tracked ? tracked.status : null;
  const statusCode = tracked ? tracked.status_code : null;
  const raw = JSON.stringify(tracked || {});

  const existing = await env.DB.prepare("SELECT * FROM shipments WHERE number = ?").bind(number).first();
  let row;
  if (existing) {
    row = await env.DB.prepare(
      "UPDATE shipments SET deal_id=?, contact_id=?, status=?, status_code=?, city=?, warehouse=?, recipient=?, phone=?, raw=?, updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING *"
    ).bind(
      Number(body.deal_id) || existing.deal_id,
      Number(body.contact_id) || existing.contact_id,
      status, statusCode, city, warehouse, recipient, phone, raw, existing.id
    ).first();
  } else {
    row = await env.DB.prepare(
      "INSERT INTO shipments (deal_id,contact_id,number,status,status_code,city,warehouse,recipient,phone,raw) VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING *"
    ).bind(
      Number(body.deal_id) || null, Number(body.contact_id) || null,
      number, status, statusCode, city, warehouse, recipient, phone, raw
    ).first();
  }

  // адреса доставки запам'ятовується в контакті — для наступної покупки
  const contactId = Number(body.contact_id) || (row && row.contact_id);
  if (contactId && (city || warehouse || recipient || phone)) {
    await env.DB.prepare(
      "UPDATE contacts SET " +
      "delivery_city=COALESCE(NULLIF(?,''),delivery_city), " +
      "delivery_warehouse=COALESCE(NULLIF(?,''),delivery_warehouse), " +
      "delivery_recipient=COALESCE(NULLIF(?,''),delivery_recipient), " +
      "delivery_phone=COALESCE(NULLIF(?,''),delivery_phone) WHERE id=?"
    ).bind(city || "", warehouse || "", recipient || "", phone || "", contactId).run();
  }

  return json({ shipment: row, tracked, error: trackError }, 201);
}

async function refreshShipment(env, id) {
  const token = (await getSettings(env)).np_token || "";
  if (!token) return bad("Не задано API-токен Нової Пошти");
  const row = await env.DB.prepare("SELECT * FROM shipments WHERE id = ?").bind(id).first();
  if (!row) return bad("Not found", 404);
  const t = await npTrackOne(token, row.number);
  if (!t) return bad("Номер не знайдено");
  const updated = await env.DB.prepare(
    "UPDATE shipments SET status=?, status_code=?, " +
    "city=COALESCE(NULLIF(?,''),city), warehouse=COALESCE(NULLIF(?,''),warehouse), " +
    "recipient=COALESCE(NULLIF(?,''),recipient), raw=?, updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING *"
  ).bind(t.status, t.status_code, t.city, t.warehouse, t.recipient, JSON.stringify(t), id).first();
  return json(updated);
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
  const [companies, contacts, deals, activities, deal_items, shipments, settings, stats] = await Promise.all([
    env.DB.prepare("SELECT * FROM companies ORDER BY name COLLATE NOCASE").all(),
    env.DB.prepare("SELECT * FROM contacts ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM deals ORDER BY id DESC").all(),
    env.DB.prepare("SELECT * FROM activities ORDER BY done ASC, due_date ASC, id DESC").all(),
    env.DB.prepare("SELECT * FROM deal_items ORDER BY id").all(),
    env.DB.prepare("SELECT * FROM shipments ORDER BY id DESC").all(),
    getSettings(env),
    env.DB.prepare(STATS_SQL).first(),
  ]);
  return {
    companies: companies.results,
    contacts: contacts.results,
    deals: deals.results,
    activities: activities.results,
    deal_items: deal_items.results,
    shipments: shipments.results,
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

  /* ---- Нова Пошта ---- */
  if (resource === "np") {
    const action = parts[2];
    if (action === "track" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) || {};
      const token = (await getSettings(env)).np_token || "";
      if (!token) return json({ error: "Не задано API-токен Нової Пошти. Додайте його в Налаштуваннях." });
      const numbers = Array.isArray(body.numbers) ? body.numbers : body.number ? [body.number] : [];
      if (!numbers.length) return json({ error: "Вкажіть номер посилки" });
      try {
        const documents = [];
        for (const n of numbers) {
          const t = await npTrackOne(token, n);
          if (t) documents.push(t);
        }
        return json({ documents });
      } catch (e) {
        return json({ error: String(e.message || e) });
      }
    }
    if (action === "check" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) || {};
      const token = String(body.token || (await getSettings(env)).np_token || "").trim();
      if (!token) return json({ ok: false, error: "Токен порожній" });
      try {
        const data = await npCall(token, "TrackingDocument", "getStatusDocuments", {
          Documents: [{ DocumentNumber: "20450000000000" }],
        });
        const errs = (data.errors || []).join(" ");
        if (!data.success && /api|key|ключ|token/i.test(errs)) return json({ ok: false, error: errs || "Токен недійсний" });
        return json({ ok: true });
      } catch (e) {
        return json({ ok: false, error: String(e.message || e) });
      }
    }
    return bad("Unknown NP action", 404);
  }

  /* ---- Посилки ---- */
  if (resource === "shipments") {
    if (request.method === "GET") return json(await listShipments(env));
    if (request.method === "POST") return saveShipment(request, env);
    const shipId = parts[2] ? Number(parts[2]) : null;
    if (!shipId) return bad("Missing id");
    if (request.method === "PUT" || request.method === "PATCH") return refreshShipment(env, shipId);
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM shipments WHERE id = ?").bind(shipId).run();
      return json({ ok: true });
    }
    return bad("Method not allowed", 405);
  }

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
        await ensureSchema(env);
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
