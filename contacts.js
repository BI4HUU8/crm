/* Контакти: обʼєднати дублі й порахувати, що зачепить видалення. Історія клієнта — GET /api/deals?contact=<id> (worker.js) */
import { json, bad, cleanTags } from "./shared.js";
import { note } from "./audit.js";

const fullName = (c) => [c.first_name, c.last_name].filter(Boolean).join(" ").trim();
/* Порожнє в контакті заповнюємо з другого. Місто з відділенням і отримувач із телефоном — парами: відділення Львова до Києва не підходить */
const FILL = [["last_name"], ["email"], ["phone"], ["title"], ["company_id"], ["delivery_city", "delivery_warehouse"], ["delivery_recipient", "delivery_phone"]];
const RANK = ["lead", "prospect", "churned", "customer"]; // із двох статусів лишається той, що каже про клієнта більше

/* POST /api/contacts/<id>/merge { from } — контакт from з тим самим телефоном зникає, а його замовлення, завдання, посилки, розмови й послуги
   переходять у <id>. Порожні поля <id> беруться з from; інше імʼя, компанія, email чи нотатки дописуються в нотатки — нічого не губиться.
   Усе одним пакетом. Різні телефони не обʼєднуємо: це різні люди, а повернути назад не можна */
export async function mergeContacts(env, id, body) {
  const from = Number(body && body.from);
  if (!Number.isInteger(from) || from <= 0 || from === id) return bad("Не вказано, з яким контактом обʼєднати");
  const { results } = await env.DB.prepare("SELECT c.*, f.name AS company FROM contacts c LEFT JOIN companies f ON f.id = c.company_id WHERE c.id IN (?, ?)").bind(id, from).all();
  const keep = results.find((c) => c.id === id), gone = results.find((c) => c.id === from);
  if (!keep || !gone) return bad("Контакту вже немає: його могли видалити чи обʼєднати", 404);
  if (!keep.phone_key || keep.phone_key !== gone.phone_key) return bad("Обʼєднати можна лише контакти з однаковим телефоном", 409);

  const set = {};
  for (const group of FILL) if (group.every((k) => !keep[k])) for (const k of group) if (gone[k]) set[k] = gone[k];
  if (RANK.indexOf(gone.status) > RANK.indexOf(keep.status)) set.status = gone.status;
  const tags = cleanTags([keep.tags, gone.tags].join(","));
  if (tags !== (keep.tags || null)) set.tags = tags;
  const differs = (k) => gone[k] && !(k in set) && String(gone[k]).trim().toLowerCase() !== String(keep[k] ?? "").trim().toLowerCase();
  const was = [
    fullName(gone).toLowerCase() !== fullName({ ...keep, ...set }).toLowerCase() && fullName(gone),
    !("company_id" in set) && differs("company") && "компанія «" + gone.company + "»",
    ...["email", "title", "delivery_city", "delivery_warehouse", "delivery_recipient", "delivery_phone"].filter(differs).map((k) => gone[k]),
  ].filter(Boolean);
  const notes = [keep.notes, was.length ? "З контакту №" + from + ": " + was.join(", ") : "", gone.notes !== keep.notes ? gone.notes : ""].filter((x) => String(x || "").trim());
  if (notes.join("\n") !== (keep.notes || "")) set.notes = notes.join("\n");

  const move = (table) => env.DB.prepare("UPDATE " + table + " SET contact_id = ?1 WHERE contact_id = ?2").bind(id, from);
  const keys = Object.keys(set);
  const out = await env.DB.batch([
    ...["deals", "activities", "shipments", "conversations", "services"].map(move),
    ...(keys.length ? [env.DB.prepare("UPDATE contacts SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ?").bind(...keys.map((k) => set[k]), id)] : []),
    env.DB.prepare("DELETE FROM contacts WHERE id = ?").bind(from),
  ]);
  note(env, { action: "merge", id, changes: { contact_id: [from, id] } });
  return json({ ok: true, orders: out[0].meta.changes });
}

/* GET /api/companies/<id>/usage — скільки контактів і замовлень лишаться без компанії, коли її видалять (ON DELETE SET NULL) */
export async function companyUsage(env, id) {
  return json(await env.DB.prepare("SELECT (SELECT COUNT(*) FROM contacts WHERE company_id = ?1) AS contacts, (SELECT COUNT(*) FROM deals WHERE company_id = ?1) AS orders").bind(id).first());
}

/* GET /api/contacts/<id>/usage — скільки замовлень у контакта і які з них (nameless) без нього лишаться без імені й телефону:
   створені в CRM своїх даних отримувача не мають. same — контакти з тим самим телефоном. Рахує база: у браузері завантажено не всі */
export async function contactUsage(env, id) {
  const [{ results }, same, services] = await env.DB.batch([env.DB.prepare(
    "SELECT id, CASE WHEN json_valid(delivery) THEN COALESCE(delivery ->> 'name', '') <> '' OR COALESCE(delivery ->> 'phone', '') <> '' ELSE 0 END AS own " +
    "FROM deals WHERE contact_id = ? ORDER BY id DESC"
  ).bind(id), env.DB.prepare(
    "SELECT id, first_name, last_name FROM contacts WHERE id <> ?1 AND phone_key <> '' AND phone_key = (SELECT phone_key FROM contacts WHERE id = ?1) ORDER BY id LIMIT 20"
  ).bind(id), env.DB.prepare("SELECT COUNT(*) AS n FROM services WHERE contact_id = ?").bind(id)]);
  return json({ orders: results.length, services: services.results[0].n, nameless: results.filter((d) => !d.own).map((d) => d.id), same: same.results.map((c) => ({ id: c.id, name: fullName(c) })) });
}
