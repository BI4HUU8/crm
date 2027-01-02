/* Видалення персональних даних на вимогу клієнта (Закон «Про захист персональних даних», ст. 8; GDPR, ст. 17).
   Клієнта не можна впізнати ні в контакті, ні в його замовленнях, посилках, завданнях, послугах і листуванні.
   Для обліку лишаються суми, товари, статуси, номери ТТН і час згоди на обробку.
   Назву замовлення могли вписати руками, з імʼям: вона складається заново з товарів. */
import { json, bad, getSettings, closedStages, SQL_DIGITS, LOST_REASONS, RETURN_REASONS, PAY_USUAL, CARRIERS } from "./shared.js";
import { ACTIVE_SHIPMENT } from "./novaposhta.js";
import { dropPhotosSql } from "./messengers.js";
import { orderTitle } from "./weborders.js";

const ERASED = "Дані видалено", OTHER_CARRIER = "Інший перевізник";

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

  const { results: running } = await env.DB.prepare("SELECT id FROM services WHERE contact_id = ? AND state <> 'closed' ORDER BY id").bind(id).all();
  if (running.length) return bad("Спершу завершіть послуги цього клієнта: №" + running.map((s) => s.id).join(", №"), 409);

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
  // Розмова, яку менеджер привʼязав до замовлення, може належати іншому контакту — її не чіпаємо.
  // Нічия, але привʼязана ще й до замовлення іншого клієнта — теж: лишаємо й кажемо, у якому вона замовленні
  const loose = "contact_id IS NULL AND id IN (SELECT conversation_id FROM deals WHERE contact_id = ?1)", foreign = "(SELECT conversation_id FROM deals WHERE conversation_id IS NOT NULL AND contact_id <> ?1)";
  const chats = "(SELECT id FROM conversations WHERE contact_id = ?1 OR (" + loose + " AND id NOT IN " + foreign + ")" + own.map((n) => " OR id = " + Number(n)).join("") + ")";
  const shared = await env.DB.prepare("SELECT MAX(d.id) AS id FROM deals d WHERE d.contact_id <> ?1 AND d.conversation_id IN (SELECT id FROM conversations WHERE " + loose +
    " OR contact_id IS NULL AND ?2 <> '' AND substr(" + SQL_DIGITS("phone") + ", -9) = ?2)").bind(id, tail || "").first();
  const titles = (await env.DB.prepare(
    "SELECT d.id, d.order_id IS NOT NULL AS web, (SELECT json_group_array(json_object('name', name, 'slug', slug)) FROM deal_items WHERE deal_id = d.id) AS items FROM deals d WHERE d.contact_id = ?"
  ).bind(id).all()).results.map((d) => ({ id: d.id, items: JSON.parse(d.items), web: d.web }))
    .map((d) => ({ id: d.id, title: d.items.length ? orderTitle(d.items, d.web) : ERASED }));
  const run = (sql) => env.DB.prepare(sql).bind(id);
  // Причину вписують і своїми словами, а в них буває імʼя: лишаємо тільки звичні
  const keepUsual = (k) => k + " = CASE WHEN " + k + " IN (SELECT value FROM json_each(?2)) THEN " + k + " END";
  const usual = JSON.stringify([...LOST_REASONS, ...RETURN_REASONS, ...RETURN_REASONS.map((r) => "Обмін: " + r), "Повернення скасовано"]); // два останні — примітки журналу складу (returns.js)
  // Спосіб оплати й перевізника теж вписують руками («Картка Олени»). Звичні й ті, що є і в інших клієнтів, потрібні для обліку; свої, разові, стираємо
  const others = (...selects) => "(" + selects.join(" UNION ") + " UNION SELECT value FROM json_each(?2))";
  // Посилка — того, чиє замовлення: його могли перевести на іншого клієнта, а в посилці лишився попередній
  const his = "(deal_id IN " + deals + " OR contact_id = ?1 AND COALESCE(deal_id, 0) NOT IN (SELECT id FROM deals WHERE contact_id <> ?1))";
  const pays = others("SELECT payment_method FROM deals WHERE contact_id IS NOT ?1 AND payment_method IS NOT NULL", "SELECT method FROM deal_payments WHERE method IS NOT NULL AND deal_id NOT IN " + deals);
  const dropOwn = (table, col, where, known, usualList, to = "NULL") => env.DB.prepare("UPDATE " + table + " SET " + col + " = " + to + " WHERE " + where + " AND " + col + " IS NOT NULL AND " + col + " NOT IN " + known)
    .bind(id, JSON.stringify(usualList));
  await env.DB.batch([
    dropOwn("deals", "payment_method", "contact_id = ?1", pays, PAY_USUAL),
    dropOwn("deal_payments", "method", "deal_id IN " + deals, pays, PAY_USUAL),
    dropOwn("shipments", "carrier", his, others("SELECT carrier FROM shipments WHERE carrier IS NOT NULL AND contact_id IS NOT ?1 AND COALESCE(deal_id, 0) NOT IN " + deals), [...CARRIERS, OTHER_CARRIER], "'" + OTHER_CARRIER + "'"), // порожньо — це Нова Пошта
    run(dropPhotosSql(chats)),
    run("DELETE FROM messages WHERE conversation_id IN " + chats),
    run("DELETE FROM conversations WHERE id IN " + chats),
    run("UPDATE activities SET subject = '" + ERASED + "', notes = NULL WHERE contact_id = ?1 OR deal_id IN " + deals),
    run("UPDATE service_entries SET title = '" + ERASED + "' WHERE title IS NOT NULL AND service_id IN (SELECT id FROM services WHERE contact_id = ?1)"),
    run("UPDATE services SET name = '" + ERASED + "', url = NULL, deadlines = NULL, fields = NULL, checklist = NULL, notes = NULL WHERE contact_id = ?1"),
    run("UPDATE shipments SET recipient = NULL, phone = NULL, city = NULL, warehouse = NULL, raw = NULL WHERE " + his),
    env.DB.prepare("UPDATE deals SET title = COALESCE((SELECT value ->> 'title' FROM json_each(?2) WHERE value ->> 'id' = deals.id), '" + ERASED + "'), " +
      "delivery = NULL, notes = NULL, chat_token = NULL, conversation_id = NULL WHERE contact_id = ?1").bind(id, JSON.stringify(titles)),
    env.DB.prepare("UPDATE deals SET " + keepUsual("lost_reason") + " WHERE contact_id = ?1 AND lost_reason IS NOT NULL").bind(id, usual),
    env.DB.prepare("UPDATE deal_returns SET " + keepUsual("reason") + " WHERE deal_id IN " + deals).bind(id, usual),
    env.DB.prepare("UPDATE stock_moves SET " + keepUsual("note") + " WHERE note IS NOT NULL AND deal_id IN " + deals).bind(id, usual),
    run("UPDATE contacts SET first_name = '" + ERASED + "', last_name = NULL, email = NULL, phone = NULL, phone_key = NULL, title = NULL, tags = NULL, notes = NULL, " +
      "delivery_city = NULL, delivery_warehouse = NULL, delivery_recipient = NULL, delivery_phone = NULL WHERE id = ?1"),
  ]);
  return json({ ok: true, ...(kept ? { shared_with: other.id } : {}), ...(shared.id ? { shared_deal: shared.id } : {}) });
}
