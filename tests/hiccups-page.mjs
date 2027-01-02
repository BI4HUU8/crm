/*
 * Збої бази й поспіх очима менеджера: CRM відкрили, коли налаштування не прочитались; відповідь клієнту пішла, а в базу не записалась;
 * «→» одразу після вибору статусу; лічильник «Завантажено … із …» після чужого видалення.
 *
 *   node tests/hiccups-page.mjs
 */
import { site, page, tools, br, ok, result, net } from "./crm-page.mjs";
import { newTab } from "./chrome.mjs";

const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);
/* Наступні n запитів із цим шматком падають */
function failing(DB, part, n) {
	const { prepare, batch } = DB, hit = (sql) => sql.includes(part) && n > 0 && n--;
	DB.prepare = (sql) => { const st = prepare(sql); if (!hit(sql)) return st; const no = async () => { throw new Error("D1_ERROR: Network connection lost"); }; st.all = st.first = st.run = no; const bind = st.bind.bind(st); st.bind = (...a) => Object.assign(bind(...a), { all: no, first: no, run: no, lost: true }); return st; };
	DB.batch = async (list) => { if (list.some((x) => x.lost)) throw new Error("D1_ERROR: Network connection lost"); return batch(list); };
	return () => Object.assign(DB, { prepare, batch });
}
let sent = 0;
net.other = (url) => url.host === "api.telegram.org" ? (sent++, Response.json({ ok: true, result: { message_id: sent, date: 1 } })) : null;
try {
	{ // 1. налаштування не прочитались
		const s = await site("later");
		await s.api("POST", "/api/stages", { label: "Мій статус", menu: true });
		await s.api("PUT", "/api/settings", { companies: "1" });
		const heal = failing(s.DB, "SELECT key, value FROM settings", 1), tab = await newTab(br, () => null, { net: ({ url, method, body }) => s.call(method, url.pathname + url.search, body) });
		await tab.open("");
		const js = (code) => tab.run(`(async () => { const rest = (ms) => new Promise((r) => setTimeout(r, ms)); ${code} })()`, 'typeof state !== "undefined"'), MENU = `[...document.querySelectorAll("#nav button")].map((b) => b.textContent)`;
		same("збій під час відкриття: сказано, що даних немає, а не показано чужі статуси", await js(`for (let i = 0; i < 60 && !/Не вдалося/.test(view.innerText); i++) await rest(25); return [/Не вдалося завантажити дані/.test(view.innerText), ${MENU}.length, state.ready];`), [true, 0, false]);
		heal();
		same("… наступна перевірка відкриває CRM зі своїми статусами й розділами", await js(`await pollNewOrders(); const m = ${MENU}; return [m.includes("Мій статус"), m.includes("Компанії"), state.ready, /Не вдалося/.test(view.innerText), !document.querySelector("#netBanner").hidden];`), [true, true, true, false, false]);
		ok("помилок на сторінці немає", !tab.errors.length, tab.errors);
		await tab.close();
	}
	{ // 2. відповідь клієнту; 3. «→»
		const s = await site("later"), lamp = (await s.api("POST", "/api/products", { name: "Фара", price_minor: 100, stock: 10 })).body;
		await s.DB.prepare("INSERT INTO settings (key, value) VALUES ('tgc_token', '1:A')").run();
		await s.DB.prepare("INSERT INTO conversations (channel, external_id, name, contact_id) VALUES ('telegram', '9', 'Оля', " + s.deal.contact_id + ")").run();
		const id = (await s.api("POST", "/api/deals", { title: "A", stage: "contacted", contact_id: s.deal.contact_id, items: [{ slug: lamp.slug, quantity: 2 }] })).body.id;
		const p = await page(s), js = await tools(p), warned = `toasts().filter((t) => /отримав, але в історію CRM воно не записалося/.test(t)).length`;
		for (const [where, open, field, send] of [["«Повідомлення»", `openTab("messages"); await till(() => one("[data-conv]")); openConversation(1); await till(() => one("#convText"));`, "#convText", "#convSend"], ["картка", `openDealCard(${id}); await till(() => one("#dcText"));`, "#dcText", "#dcSend"]]) {
			await js(`document.querySelectorAll(".toast").forEach((t) => t.remove()); ${open} put("${field}", "Відправили"); return 1;`);
			sent = 0;
			const heal = failing(s.DB, "INSERT OR IGNORE INTO messages", 9);
			same(where + ": пішло, але не записалось — застереження, і надсилати вдруге нічого", await js(`one("${send}").click(); await till(() => ${warned}); await rest(200); return [${warned}, one("${field}").value, text("#convErr") + text("#dcErr")];`), [1, "", ""]);
			ok(where + ": клієнт отримав один раз", sent === 1, sent);
			heal();
		}
		const stage = async () => (await s.rows("SELECT d.stage, p.stock FROM deals d, products p WHERE d.id = " + id))[0];
		const quick = (pickFirst, more = "") => js(`lag = 60; openDealCard(${id}); await rest(250); const to = one("#nextStageBtn").textContent; pick(one("#cardStage"), "${pickFirst}"); ${more} one("#nextStageBtn").click(); await rest(900); const q = text("dialog.ask p"); document.querySelector("dialog.ask")?.close(); lag = 5; return [to, q, one("#cardStage").value, text("#formErr").split(",")[0]];`);
		same("«→» одразу після вибору статусу: без питання про «чужу» зміну, статус — той, що на кнопці", [await quick("new"), await stage()], [["→ Пакування", "", "qualified", ""], { stage: "qualified", stock: 8 }]);
		same("обрали в списку той самий статус, що й на кнопці, — одна зміна", [await quick("proposal"), await stage()], [["→ Відправлені", "", "proposal", ""], { stage: "proposal", stock: 8 }]);
		same("вибір не зберігся — «→» статусу не міняє й каже про це", [await quick("new", `lose = "PUT /api/deals/${id}";`), await stage()], [["→ Виконані", "", "proposal", "Зміну в картці не збережено"], { stage: "proposal", stock: 8 }]);
		same("змінили деінде — питання лишилось", [await js(`openDealCard(${id}); await rest(200); return 1;`) && await s.api("PUT", "/api/deals/" + id, { stage: "contacted" }) && await js(`one("#nextStageBtn").click(); await till(() => one("dialog.ask")); const q = text("dialog.ask p"); one('dialog.ask button[value=""]').click(); await rest(200); return /тим часом змінили/.test(q);`), (await stage()).stage], [true, "contacted"]);
		ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
		await p.tab.close();
	}
	{ // 4. записів більше за list_limit
		const s = await site("later"), all = [];
		for (let i = 0; i < 6; i++) all.push((await s.api("POST", "/api/deals", { title: "З" + i, amount: 1 })).body.id);
		await s.api("POST", "/api/shipments", { deal_id: all[0], number: "20450000000001" });
		await s.api("PUT", "/api/settings", { list_limit: "3" });
		const p = await page(s), js = await tools(p), note = `(/Завантажено [^.]+/.exec(view.innerText) || [""])[0]`;
		same("лічильник на початку", await js(`return ${note};`), "Завантажено 3 із 7 записів: старіших немає у списку й пошуку");
		await s.api("DELETE", "/api/deals/" + all[0]);
		same("видалили деінде старіше за завантажені — лічильник правильний", await js(`await pollNewOrders(); return [${note}, state.stats.deals, state.stats.shipments];`), ["Завантажено 3 із 6 записів: старіших немає у списку й пошуку", 6, 0]);
		await s.api("DELETE", "/api/deals/" + all[5]);
		await s.api("POST", "/api/deals", { title: "Нове", amount: 1 });
		same("видалили показане й додали нове", await js(`await pollNewOrders(); return state.stats.deals;`), 6);
		await p.tab.close();
	}
} finally { await br.close(); }
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
