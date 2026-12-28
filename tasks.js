/* Нагадування про завдання в Telegram: раз на день, із REMIND_HOUR за часом CRM. Кличе cron (worker.js).
   Вимикається в «Автоматизації» (tg_notify_tasks). Не надіслалося — наступний запуск cron спробує ще раз */
import { getSettings, saveSettings, localStamp, timeZone } from "./shared.js";
import { sendTelegram, tgConfig, tgEsc } from "./telegram.js";

const REMIND_HOUR = 9;
const MAX_LINES = 30; // решту видно в CRM; повідомлення Telegram — до 4096 символів
const cut = (v, max) => { const c = [...String(v ?? "").replace(/\s+/g, " ").trim()]; return c.length > max ? c.slice(0, max).join("") + "…" : c.join(""); };

/* rows — відкриті завдання з терміном до today включно; total — скільки їх усього (показуємо не більше MAX_LINES) */
export function tasksMessage(rows, today, total = rows.length) {
  const line = (t) => {
    const who = [t.first_name, t.last_name].filter(Boolean).join(" "), day = String(t.due_date).slice(0, 10);
    return "• " + (day < today ? day.split("-").reverse().slice(0, 2).join(".") + " — " : "") + tgEsc(cut(t.subject, 100)) +
      (t.deal_id ? " · замовлення №" + t.deal_id : "") + (who ? " · " + tgEsc(cut(who, 60)) : "") + (t.phone ? ", " + tgEsc(cut(t.phone, 30)) : "");
  };
  const part = (title, list) => list.length ? ["<b>" + title + "</b>\n" + list.map(line).join("\n")] : [];
  return "⏰ <b>Завдання: " + total + "</b>\n\n" + [
    ...part("На сьогодні", rows.filter((t) => String(t.due_date).slice(0, 10) === today)),
    ...part("Прострочені", rows.filter((t) => String(t.due_date).slice(0, 10) < today)),
  ].join("\n\n") + (total > rows.length ? "\n\n… і ще " + (total - rows.length) + " — у CRM, «Завдання»" : "");
}

export async function remindTasks(env, now = Date.now()) {
  const s = await getSettings(env);
  if (s.tg_notify_tasks === "0") return;
  const at = localStamp(now, timeZone(s)), today = at.slice(0, 10);
  if (Number(at.slice(11, 13)) < REMIND_HOUR || s.tasks_reminded === today) return;
  const { token, chatIds } = await tgConfig(env, s);
  if (!token || !chatIds.length) return; // Telegram не підключено
  const { results } = await env.DB.prepare(
    "SELECT a.subject, a.due_date, a.deal_id, c.first_name, c.last_name, c.phone, COUNT(*) OVER () AS total " +
    "FROM activities a LEFT JOIN contacts c ON c.id = a.contact_id WHERE a.done = 0 AND a.due_date <> '' AND substr(a.due_date, 1, 10) <= ?1 " +
    "ORDER BY a.due_date DESC, a.id DESC LIMIT " + MAX_LINES
  ).bind(today).all();
  if (!results.length) return;
  const sent = await sendTelegram(env, tasksMessage(results, today, results[0].total), "tasks", s);
  if (sent.ok) await saveSettings(env, { tasks_reminded: today });
}
