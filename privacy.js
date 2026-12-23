/* Видалення персональних даних на вимогу клієнта (Закон «Про захист персональних даних», ст. 8; GDPR, ст. 17).
   Клієнта не можна впізнати ні в контакті, ні в його замовленнях, посилках, завданнях і листуванні.
   Для обліку лишаються суми, товари, статуси, номери ТТН і час згоди на обробку. */
import { json, bad, getSettings } from "./shared.js";
import { ACTIVE_SHIPMENT } from "./novaposhta.js";

const ERASED = "Дані видалено";

/* Завершальні статуси: «Виконані», «Відмовлено» і власні з позначкою closed */
function closedStages(settings) {
  let list = [];
  try { list = JSON.parse(settings.stages || "[]"); } catch (e) { /* стандартні */ }
  return ["won", "lost", ...(Array.isArray(list) ? list : []).filter((s) => s && s.closed).map((s) => s.key)];
}

/* POST /api/contacts/:id/erase */
export async function eraseContact(env, id) {
  const contact = await env.DB.prepare("SELECT id FROM contacts WHERE id = ?").bind(id).first();
  if (!contact) return bad("Контакт не знайдено", 404);

  // Поки замовлення в роботі, дані потрібні, щоб його виконати; активну посилку ще й перезапише Нова Пошта
  const { results: open } = await env.DB.prepare(
    "SELECT id FROM deals WHERE contact_id = ?1 AND (stage NOT IN (SELECT value FROM json_each(?2)) " +
    "OR id IN (SELECT deal_id FROM shipments WHERE " + ACTIVE_SHIPMENT + ")) ORDER BY id"
  ).bind(id, JSON.stringify(closedStages(await getSettings(env)))).all();
  if (open.length) {
    return bad("Спершу завершіть замовлення №" + open.map((d) => d.id).join(", №") + ": вони або їхні посилки ще в роботі", 409);
  }

  const deals = "(SELECT id FROM deals WHERE contact_id = ?1)";
  // Розмова, яку менеджер привʼязав до замовлення, може належати іншому контакту — її не чіпаємо
  const chats = "(SELECT id FROM conversations WHERE contact_id = ?1 OR (contact_id IS NULL AND id IN " +
    "(SELECT conversation_id FROM deals WHERE contact_id = ?1)))";
  const run = (sql) => env.DB.prepare(sql).bind(id);
  await env.DB.batch([
    run("DELETE FROM messages WHERE conversation_id IN " + chats),
    run("DELETE FROM conversations WHERE id IN " + chats),
    run("UPDATE activities SET subject = '" + ERASED + "', notes = NULL WHERE contact_id = ?1 OR deal_id IN " + deals),
    run("UPDATE shipments SET recipient = NULL, phone = NULL, city = NULL, warehouse = NULL, raw = NULL WHERE contact_id = ?1 OR deal_id IN " + deals),
    run("UPDATE deals SET delivery = NULL, notes = NULL, chat_token = NULL, conversation_id = NULL WHERE contact_id = ?1"),
    run("UPDATE contacts SET first_name = '" + ERASED + "', last_name = NULL, email = NULL, phone = NULL, title = NULL, notes = NULL, " +
      "delivery_city = NULL, delivery_warehouse = NULL, delivery_recipient = NULL, delivery_phone = NULL WHERE id = ?1"),
  ]);
  return json({ ok: true });
}
