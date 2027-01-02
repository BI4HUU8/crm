/* ============================================================
   Каталог складу для адмінки сайту: GET / POST /api/catalog
   Адмінка відкривається на цьому ж домені (/admin/) за Cloudflare Access,
   тому окремий токен не потрібен — захищає Access, як і решту /api/*.
   ============================================================ */
import { json, bad } from "./shared.js";
import { note } from "./audit.js";
import { stockBatch } from "./stock.js";

const MAX = 200;
const COLS = "slug, name, price_minor, stock, min_stock, track";
const isUint = (v) => Number.isInteger(v) && v >= 0;

/* Перевірка тіла POST: повертає { items } або { error } */
export function parseCatalog(body) {
  const list = body && Array.isArray(body.products) ? body.products : null;
  if (!list) return { error: "Очікується { products: [...] }" };
  if (!list.length) return { error: "Порожній список товарів" };
  if (list.length > MAX) return { error: "Не більше " + MAX + " товарів за раз" };
  const items = [], seen = new Set();
  for (const [i, p] of list.entries()) {
    const at = "Товар №" + (i + 1) + ": ";
    if (!p || typeof p !== "object") return { error: at + "некоректний запис" };
    const slug = p.slug;
    if (typeof slug !== "string" || !slug || slug.length > 100 || slug !== slug.trim()) {
      return { error: at + "slug — непорожній рядок до 100 символів без пробілів по краях" };
    }
    if (seen.has(slug)) return { error: at + "slug «" + slug + "» повторюється" };
    seen.add(slug);
    if (p.name != null && (typeof p.name !== "string" || p.name.length > 200)) return { error: at + "name — рядок до 200 символів" };
    if (!isUint(p.price_minor)) return { error: at + "price_minor — ціле число ≥ 0 (копійки)" };
    for (const k of ["stock", "min_stock", "expected_stock"]) {
      if (p[k] != null && !isUint(p[k])) return { error: at + k + " — ціле число ≥ 0" };
    }
    if (p.track != null && p.track !== 0 && p.track !== 1) return { error: at + "track — 0 або 1" };
    const hasStock = p.stock != null;
    items.push({
      slug,
      name: p.name == null ? null : p.name.trim() || null,
      price_minor: p.price_minor,
      min_stock: p.min_stock ?? null,
      track: p.track ?? null,
      stock: hasStock ? p.stock : null,
      expected: hasStock && p.expected_stock != null ? p.expected_stock : null,
      // Значення для нового товару: без кількості — без обліку, інакше залишок 0 блокував би замовлення
      new_stock: hasStock ? p.stock : 0,
      new_min: p.min_stock ?? 0,
      new_track: hasStock ? (p.track ?? 1) : 0,
    });
  }
  return { items };
}

/* Товари, яким у CRM змінили ID: { колишній: нинішній }. Адмінка за ним сама оновлює «ID у CRM» свого товару.
   slugs — лише ці; null — усі. Колишній ID, який уже отримав інший товар, — не колишній */
async function renamed(env, slugs = null) {
  const { results } = await env.DB.prepare(
    "SELECT a.slug AS was, p.slug AS now FROM product_aliases a JOIN products p ON p.id = a.product_id WHERE a.slug NOT IN (SELECT slug FROM products)" +
    (slugs ? " AND a.slug IN (SELECT value FROM json_each(?1))" : "")
  ).bind(...(slugs ? [JSON.stringify(slugs)] : [])).all();
  return Object.fromEntries(results.map((r) => [r.was, r.now]));
}

/* GET /api/catalog[?slugs=a,b,c] → { products, renamed } */
async function catalogGet(env, url) {
  const raw = url.searchParams.get("slugs");
  if (raw === null) {
    const { results } = await env.DB.prepare("SELECT " + COLS + " FROM products ORDER BY slug").all();
    return json({ products: results, renamed: await renamed(env) });
  }
  const slugs = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
  if (slugs.length > MAX) return bad("Не більше " + MAX + " slug за раз");
  if (!slugs.length) return json({ products: [], renamed: {} });
  const now = await renamed(env, slugs);
  const { results } = await env.DB.prepare(
    "SELECT " + COLS + " FROM products WHERE slug IN (SELECT value FROM json_each(?1)) ORDER BY slug"
  ).bind(JSON.stringify([...slugs, ...Object.values(now)])).all();
  return json({ products: results, renamed: now });
}

/* POST /api/catalog — upsert одним пакетом із 6 запитів незалежно від кількості товарів (D1 Free) */
async function catalogPost(request, env) {
  const body = await request.json().catch(() => null);
  if (!body) return bad("Некоректний запит");
  const { items: sent, error } = parseCatalog(body);
  if (error) return bad(error);
  // Адмінка ще не знає нового ID товару: пишемо в нього, а не створюємо другий товар зі старим
  const now = await renamed(env, sent.map((i) => i.slug)), own = new Set(sent.map((i) => i.slug));
  const items = [...new Map(sent.filter((i) => !own.has(now[i.slug])).map((i) => ({ ...i, slug: now[i.slug] || i.slug })).map((i) => [i.slug, i])).values()];

  const data = JSON.stringify(items);
  const J = (cols) => "(SELECT " + cols.map((c) => "json_extract(value, '$." + c + "') AS " + c).join(", ") + " FROM json_each(?1))";
  const [ins, upd, stk, cur] = await stockBatch(env, { reason: "sync" }, [
    // 1) нові товари
    env.DB.prepare(
      "INSERT OR IGNORE INTO products (slug, name, price_minor, stock, min_stock, track) " +
      "SELECT slug, name, price_minor, new_stock, new_min, new_track FROM " +
      J(["slug", "name", "price_minor", "new_stock", "new_min", "new_track"]) + " RETURNING slug"
    ).bind(data),
    // 2) назва й ціна завжди, мінімум і облік — якщо передані; пишемо лише рядки, що справді змінилися
    env.DB.prepare(
      "UPDATE products SET name = j.name, price_minor = j.price_minor, " +
      "min_stock = COALESCE(j.min_stock, products.min_stock), track = COALESCE(j.track, products.track) " +
      "FROM " + J(["slug", "name", "price_minor", "min_stock", "track"]) + " AS j " +
      "WHERE products.slug = j.slug AND (products.name IS NOT j.name OR products.price_minor <> j.price_minor " +
      "OR products.min_stock <> COALESCE(j.min_stock, products.min_stock) OR products.track <> COALESCE(j.track, products.track)) " +
      "RETURNING products.slug"
    ).bind(data),
    // 3) залишок — лише compare-and-set: застосовується, якщо в базі досі expected_stock (продажі списують паралельно)
    env.DB.prepare(
      "UPDATE products SET stock = j.stock FROM " + J(["slug", "stock", "expected"]) + " AS j " +
      "WHERE products.slug = j.slug AND j.stock IS NOT NULL AND j.expected IS NOT NULL " +
      "AND products.stock = j.expected AND products.stock <> j.stock RETURNING products.slug"
    ).bind(data),
    // 4) поточний стан цих товарів (у тій самій транзакції)
    env.DB.prepare(
      "SELECT " + COLS + " FROM products WHERE slug IN (SELECT json_extract(value, '$.slug') FROM json_each(?1)) ORDER BY slug"
    ).bind(data),
  ]);

  const added = new Set(ins.results.map((r) => r.slug));
  const changed = new Set([...upd.results, ...stk.results].map((r) => r.slug));
  const rows = new Map(cur.results.map((r) => [r.slug, r]));
  const out = { added: [], updated: [], unchanged: [], conflicts: [], products: cur.results, renamed: now };
  for (const i of items) {
    if (added.has(i.slug)) { out.added.push(i.slug); continue; }
    const actual = rows.get(i.slug)?.stock;
    const conflict = i.expected !== null && actual !== i.stock;
    if (conflict) out.conflicts.push({ slug: i.slug, expected: i.expected, actual });
    if (changed.has(i.slug)) out.updated.push(i.slug);
    else if (!conflict) out.unchanged.push(i.slug);
  }
  const changes = {};
  for (const k of ["added", "updated"]) if (out[k].length) changes[k] = [null, out[k].join(", ")];
  note(env, { action: "sync", entity: "products", changes, skip: !added.size && !changed.size });
  return json(out);
}

export async function handleCatalog(request, env, url) {
  if (request.method === "GET") return catalogGet(env, url);
  if (request.method === "POST") return catalogPost(request, env);
  return bad("Така дія тут не підтримується", 405);
}
