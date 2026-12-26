/* Видалення персональних даних на вимогу клієнта (Закон «Про захист персональних даних», ст. 8; GDPR, ст. 17).
   Клієнта не можна впізнати ні в контакті, ні в його замовленнях, посилках, завданнях і листуванні.
   Для обліку лишаються суми, товари, статуси, номери ТТН і час згоди на обробку. */
import { json, bad, getSettings, SQL_DIGITS } from "./shared.js";
import { ACTIVE_SHIPMENT } from "./novaposhta.js";
import { dropPhotosSql } from "./messengers.js";

const ERASED = "Дані видалено";

/* Завершальні статуси: «Виконані», «Відмовлено» і власні з позначкою closed */
function closedStages(settings) {
  let list = [];
  try { list = JSON.parse(settings.stages || "[]"); } catch (e) { /* стандартні */ }
  return ["won", "lost", ...(Array.isArray(list) ? list : []).filter((s) => s && s.closed).map((s) => s.key)];
}

/* POST /api/contacts/:id/erase */
export async function eraseContact(env, id) {
  const contact = await env.DB.prepare("SELECT id, phone_key FROM contacts WHERE id = ?").bind(id).first();
  if (!contact) return bad("Контакт не знайдено", 404);

  // Поки замовлення в роботі, дані потрібні, щоб його виконати; активну посилку ще й перезапише Нова Пошта —
  // але лише за токеном. Без нього статусів посилок немає, тож зважаємо тільки на статус замовлення
  const shipping = env.NOVA_POSHTA === "on" ? ACTIVE_SHIPMENT : "0";
  const { results: open } = await env.DB.prepare(
    "SELECT id FROM deals WHERE contact_id = ?1 AND (stage NOT IN (SELECT value FROM json_each(?2)) " +
    "OR id IN (SELECT deal_id FROM shipments WHERE " + shipping + ")) ORDER BY id"
  ).bind(id, JSON.stringify(closedStages(await getSettings(env)))).all();
  if (open.length) {
    return bad("Спершу завершіть замовлення №" + open.map((d) => d.id).join(", №") + (shipping === "0" ? ": ще в роботі" : ": вони або їхні посилки ще в роботі"), 409);
  }

  const deals = "(SELECT id FROM deals WHERE contact_id = ?1)";
  // Неприв'язана розмова з тим самим номером — теж його (так її показує й картка замовлення: dealConvFor в index.html).
  // Номер є ще в когось — чия вона, невідомо: лишаємо й кажемо про це
  const sameNumber = "contact_id IS NULL AND substr(" + SQL_DIGITS("conversations.phone") + ", -9) = ?";
  const tail = String(contact.phone_key || "").length === 9 && contact.phone_key;
  const other = tail && await env.DB.prepare("SELECT id FROM contacts WHERE phone_key = ? AND id <> ? ORDER BY id LIMIT 1").bind(tail, id).first();
  const kept = other && await env.DB.prepare("SELECT id FROM conversations WHERE " + sameNumber + " LIMIT 1").bind(tail).first();
  const own = tail && !other
    ? (await env.DB.prepare("SELECT id FROM conversations WHERE " + sameNumber + " AND id NOT IN (SELECT conversation_id FROM deals WHERE conversation_id IS NOT NULL AND contact_id <> ?)")
      .bind(tail, id).all()).results.map((c) => c.id) : [];
  // Розмова, яку менеджер привʼязав до замовлення, може належати іншому контакту — її не чіпаємо
  const chats = "(SELECT id FROM conversations WHERE contact_id = ?1 OR (contact_id IS NULL AND id IN " +
    "(SELECT conversation_id FROM deals WHERE contact_id = ?1))" + own.map((n) => " OR id = " + Number(n)).join("") + ")";
  const run = (sql) => env.DB.prepare(sql).bind(id);
  await env.DB.batch([
    run(dropPhotosSql(chats)),
    run("DELETE FROM messages WHERE conversation_id IN " + chats),
    run("DELETE FROM conversations WHERE id IN " + chats),
    run("UPDATE activities SET subject = '" + ERASED + "', notes = NULL WHERE contact_id = ?1 OR deal_id IN " + deals),
    run("UPDATE shipments SET recipient = NULL, phone = NULL, city = NULL, warehouse = NULL, raw = NULL WHERE contact_id = ?1 OR deal_id IN " + deals),
    run("UPDATE deals SET delivery = NULL, notes = NULL, chat_token = NULL, conversation_id = NULL WHERE contact_id = ?1"),
    run("UPDATE contacts SET first_name = '" + ERASED + "', last_name = NULL, email = NULL, phone = NULL, phone_key = NULL, title = NULL, notes = NULL, " +
      "delivery_city = NULL, delivery_warehouse = NULL, delivery_recipient = NULL, delivery_phone = NULL WHERE id = ?1"),
  ]);
  return json({ ok: true, ...(kept ? { shared_with: other.id } : {}) });
}
