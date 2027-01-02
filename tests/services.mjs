/*
 * «Послуги» (services.js): дати оплат і борг, оплата двічі, пауза, роботи, чекліст, нагадування, персональні дані, CSV.
 *
 *   node --test tests/services.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, limiter, context, network } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const crm = (await import("../worker.js")).default;
const { addMonths, isDay, periodsOwed, reminds, remindServices } = await import("../services.js");
const { localDay, addDays } = await import("../shared.js");
const TEAM = "https://team.cloudflareaccess.com", HOST = "https://crm.test";
const keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" })
	.setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
const DB = d1(), env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", DB, API_LIMIT: limiter(1e9) };
const sent = [];
let telegram = true;
network.net = async (url, init) => {
	if (url.host === "team.cloudflareaccess.com") return Response.json({ keys: [jwk] });
	if (url.host !== "api.telegram.org") return;
	if (telegram) sent.push(JSON.parse(init.body).text);
	return Response.json(telegram ? { ok: true, result: { message_id: 1 } } : { ok: false, description: "Forbidden" }, { status: telegram ? 200 : 403 });
};
async function call(method, path, body) {
	const ctx = context();
	const res = await crm.fetch(new Request(HOST + path, { method, headers: { "cf-access-jwt-assertion": jwt, "cf-connecting-ip": "192.0.2.1" }, body: body && JSON.stringify(body) }), env, ctx);
	await ctx.settle();
	const text = await res.text();
	return { status: res.status, text, body: /^[[{]/.test(text) ? JSON.parse(text) : null };
}
const rows = async (sql, ...args) => (await DB.prepare(sql).bind(...args).all()).results;
const put = (id, body) => call("PUT", "/api/services/" + id, body);
const make = async (body) => (await call("POST", "/api/services", { name: "Сайт", state: "active", price_minor: 10000, period_months: 1, ...body })).body;
const listed = async (id) => (await call("GET", "/api/services")).body.find((s) => s.id === id);
const pay = (id, body = {}) => call("POST", "/api/services/" + id + "/pay", { amount_minor: 10000, ...body });
assert.equal((await call("GET", "/api/shell")).status, 200); // база готова
const today = localDay(Date.now(), "Europe/Kyiv");
const must = (on) => call("PUT", "/api/settings", { services_must_pay: on ? "1" : "0" });

test("типово оплата добровільна: боргу за періоди немає, після перерви період іде від дня оплати", async () => {
	const s = await make({ next_pay: addDays(today, -100) });
	assert.equal((await listed(s.id)).debt_minor, 0);
	const one = (await pay(s.id)).body.service;
	assert.equal(one.next_pay, addMonths(today, 1), "за минулі місяці не платять");
	assert.equal((await pay(s.id)).body.service.next_pay, addMonths(today, 2, Number(today.slice(8))), "наперед — від оплаченого");
	assert.equal((await make({ started_at: addDays(today, 20) })).next_pay, today, "майбутній початок — ще не «оплачено»");
	await must(true); // далі — правила обовʼязкової оплати
});

test("дати: кінець місяця не зʼїжджає, неіснуючий день — не день", () => {
	const year = [1, 2, 3, 12, 13].map((n) => addMonths("2026-01-31", n, 31));
	assert.deepEqual(year, ["2026-02-28", "2026-03-31", "2026-04-30", "2027-01-31", "2027-02-28"]);
	assert.equal(addMonths("2026-02-28", 1, 31), "2026-03-31", "після лютого — знову 31-ше");
	assert.equal(addMonths("2027-12-15", 3), "2028-03-15");
	assert.deepEqual(["2026-02-31", "2026-13-01", "26-1-1", "", "2028-02-29"].map(isDay), [false, false, false, false, true]);
});

test("борг — за кожен початий період; сьогоднішня оплата ще не борг; на паузі далі не росте", () => {
	const s = { state: "active", price_minor: 100, period_months: 1, next_pay: "2026-10-15", pay_day: 15 };
	assert.deepEqual(["2026-10-14", "2026-10-15", "2026-10-16", "2026-11-15", "2026-11-16", "2027-01-20"].map((d) => periodsOwed(s, d)), [0, 0, 1, 1, 2, 4]);
	assert.equal(periodsOwed({ ...s, state: "paused", stopped_at: "2026-10-20" }, "2027-10-01"), 1);
	assert.deepEqual([{ state: "prep" }, { state: "closed" }, { price_minor: 0 }, { period_months: 0 }, { next_pay: null }].map((x) => periodsOwed({ ...s, ...x }, "2027-10-01")), [0, 0, 0, 0, 0]);
});

test("запуск: дата початку й перша оплата ставляться самі, давній початок боргу за роки не дає", async () => {
	const s = await make({ state: "prep", step: "Матеріали" });
	assert.deepEqual([s.state, s.step, s.started_at, s.next_pay], ["prep", "Матеріали", null, null]);
	const on = (await put(s.id, { state: "active" })).body;
	assert.deepEqual([on.step, on.started_at, on.next_pay, on.pay_day], [null, today, today, Number(today.slice(8))]);
	const old = await make({ started_at: "2020-01-01" });
	assert.deepEqual([old.started_at, old.next_pay, (await listed(old.id)).debt_minor], ["2020-01-01", today, 0]);
	const own = await make({ started_at: "2020-01-01", next_pay: addDays(today, -1) });
	assert.equal((await listed(own.id)).debt_minor, 10000, "дату вписали руками — вона й діє");
	const free = await make({ price_minor: 0, started_at: "2020-01-01" });
	assert.equal(free.next_pay, null);
	assert.equal((await put(free.id, { price_minor: 5000 })).body.next_pay, today, "ціна зʼявилася — платити відсьогодні");
});

test("оплата рухає дату від неї самої, а не від дня оплати; повтор і друга вкладка вдруге не записують", async () => {
	const was = addDays(today, -40), s = await make({ next_pay: was });
	assert.equal((await listed(s.id)).debt_minor, 20000);
	const both = await Promise.all([pay(s.id, { next_was: was }), pay(s.id, { next_was: was })]);
	assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
	const next = addMonths(was, 1);
	assert.deepEqual([(await listed(s.id)).next_pay, (await listed(s.id)).debt_minor], [next, 10000]);
	const three = await pay(s.id, { periods: 3, amount_minor: 27000, next_was: next, paid_at: addDays(today, -2) });
	assert.deepEqual([three.body.service.next_pay, three.body.entry.period_from, three.body.entry.paid_at], [addMonths(next, 3, Number(was.slice(8))), next, addDays(today, -2)]);
	for (const bad of [{ amount_minor: 0 }, { amount_minor: -5 }, { amount_minor: 1.5 }, { amount_minor: null }, { periods: 0 }, { periods: 1.5 }, { paid_at: addDays(today, 1) }, { paid_at: "2026-02-31" }]) {
		assert.equal((await pay(s.id, bad)).status, 400, JSON.stringify(bad));
	}
	assert.equal((await pay((await make({ period_months: 0 })).id)).status, 400, "без регулярної оплати");
	assert.equal((await pay(9999)).status, 404);
});

test("помилкову оплату видаляють з кінця, дата повертається; змінену руками дату не чіпаємо", async () => {
	const s = await make({ next_pay: "2026-11-30" });
	const [a, b] = [(await pay(s.id)).body.entry, (await pay(s.id)).body.entry];
	assert.deepEqual([a.period_to, b.period_to], ["2026-12-30", "2027-01-30"]);
	assert.equal((await call("DELETE", `/api/services/${s.id}/entries/${a.id}`)).status, 409);
	assert.equal((await call("DELETE", `/api/services/${s.id}/entries/${b.id}`)).body.back, "2026-12-30");
	await put(s.id, { next_pay: "2027-03-01" });
	assert.equal((await call("DELETE", `/api/services/${s.id}/entries/${a.id}`)).body.back, null);
	assert.deepEqual([(await listed(s.id)).next_pay, (await call("GET", "/api/services/" + s.id)).body], ["2027-03-01", []]);
	assert.equal((await call("DELETE", `/api/services/${s.id}/entries/${a.id}`)).status, 200, "уже видалено");
});

test("помилкова оплата після перерви: повертаються й дата, і число місяця, які були; давні оплати — без undo", async () => {
	await must(false);
	const drop = (id, entry) => call("DELETE", `/api/services/${id}/entries/${entry}`), now = async (id) => { const s = await listed(id); return [s.next_pay, s.pay_day]; };
	const s = await make({ next_pay: "2026-01-31" }), was = await now(s.id);
	const { entry } = (await pay(s.id)).body, next = (await pay(s.id)).body.entry;
	assert.equal(entry.period_from, today, "після перерви — від дня оплати");
	await drop(s.id, next.id);
	assert.deepEqual(await now(s.id), [entry.period_to, Number(today.slice(8))]);
	const gone = (await drop(s.id, entry.id)).body;
	assert.deepEqual([gone.back, gone.undone, await now(s.id), was], ["2026-01-31", true, was, ["2026-01-31", 31]]);
	// дати до оплати не було: порожня й повертається, і це не «міняли руками»
	const p = await make({ state: "prep" }), first = (await pay(p.id)).body.entry;
	assert.deepEqual([(await drop(p.id, first.id)).body, await now(p.id)], [{ ok: true, back: null, undone: true }, [null, null]]);
	// записана до оновлення бази
	const old = await make({ next_pay: addDays(today, 5) }), e = (await pay(old.id)).body.entry, day = (await now(old.id))[1];
	await DB.prepare("UPDATE service_entries SET undo = NULL WHERE id = ?").bind(e.id).run();
	assert.equal((await drop(old.id, e.id)).body.back, addDays(today, 5));
	assert.deepEqual(await now(old.id), [addDays(today, 5), day]);
	await must(true);
});

test("прибрали оплату: пауза, поставлена після неї, лишається; відновлена того ж дня послуга не втрачає днів простою й має дату", async () => {
	const drop = async (id, entry) => (await call("DELETE", `/api/services/${id}/entries/${entry}`)).body, raw = async (id) => (await rows("SELECT next_pay, stopped_at FROM services WHERE id = ?", id))[0];
	const ago = (s, n) => DB.prepare("UPDATE services SET stopped_at = ? WHERE id = ?").bind(addDays(today, -n), s.id).run();
	// оплата, пауза після неї, і аж тоді помітили, що оплата зайва
	const s = await make({ next_pay: addDays(today, 10) }), { entry } = (await pay(s.id)).body;
	await put(s.id, { state: "paused" });
	await ago(s, 5);
	assert.deepEqual(await drop(s.id, entry.id), { ok: true, back: addDays(today, 10), undone: true });
	assert.deepEqual(await raw(s.id), { next_pay: addDays(today, 10), stopped_at: addDays(today, -5) });
	assert.equal((await put(s.id, { state: "active" })).body.next_pay, addDays(today, 15), "пʼять днів паузи не згоріли");
	await must(false);
	// клієнт повернувся: оплата й «Працює» того самого дня. 20 днів, оплачених до паузи, лишаються його
	const p = await make({ next_pay: addDays(today, -10) });
	await put(p.id, { state: "paused" });
	await ago(p, 30);
	const again = (await pay(p.id)).body.entry;
	await put(p.id, { state: "active" });
	const [shown] = (await call("GET", "/api/services/" + p.id)).body;
	assert.deepEqual([shown.undone, shown.back], [true, addDays(today, 20)], "картка наперед каже ту саму дату");
	assert.equal((await drop(p.id, again.id)).back, addDays(today, 20));
	await must(true);
	// нова послуга: оплата в день запуску. Без неї платити однаково від запуску, а не ніколи
	const n = await make({ state: "prep" }), first = (await pay(n.id)).body.entry;
	await put(n.id, { state: "active" });
	assert.equal((await drop(n.id, first.id)).back, today);
	await put(n.id, { next_pay: addDays(today, -1) });
	assert.equal((await listed(n.id)).debt_minor, 10000, "борг рахується");
	// дату після оплати змінили руками: картка каже, що вона лишиться
	const h = await make({ next_pay: today });
	await pay(h.id);
	await put(h.id, { next_pay: addDays(today, 90) });
	assert.deepEqual((await call("GET", "/api/services/" + h.id)).body.map((e) => [e.undone, e.back]), [[false, null]]);
});

test("пауза: її дні не оплачуються; завершена — без боргу", async () => {
	const s = await make({ next_pay: addDays(today, 10) });
	assert.equal((await put(s.id, { state: "paused" })).body.stopped_at, today);
	await DB.prepare("UPDATE services SET stopped_at = ? WHERE id = ?").bind(addDays(today, -30), s.id).run();
	const on = (await put(s.id, { state: "active" })).body;
	assert.deepEqual([on.next_pay, on.pay_day, on.stopped_at], [addDays(today, 40), Number(addDays(today, 40).slice(8)), null]);
	const late = await make({ next_pay: addDays(today, -5) });
	const closed = (await put(late.id, { state: "closed" })).body;
	assert.deepEqual([closed.closed_at, (await listed(late.id)).debt_minor], [today, 0]);
	assert.deepEqual([(await put(late.id, { state: "active" })).body.closed_at, (await listed(late.id)).debt_minor], [null, 10000]);
});

test("простій не оплачується й тоді, коли до «Працює» повертаються через «Готується»", async () => {
	const s = await make({ next_pay: addDays(today, 10) }), back = (id, days) => DB.prepare("UPDATE services SET stopped_at = ? WHERE id = ?").bind(addDays(today, -days), id).run();
	await put(s.id, { state: "paused" });
	await back(s.id, 90);
	await put(s.id, { state: "prep", step: "Матеріали" });
	const on = (await put(s.id, { state: "active" })).body;
	assert.deepEqual([on.next_pay, on.stopped_at, (await listed(s.id)).debt_minor], [addDays(today, 100), null, 0]);
	assert.equal((await put(s.id, { state: "prep" })).body.stopped_at, today, "із «Працює» — теж простій");
	await back(s.id, 20);
	assert.equal((await put(s.id, { state: "active" })).body.next_pay, addDays(today, 120));
	await put(s.id, { state: "closed" });
	await put(s.id, { state: "prep" });
	await back(s.id, 50);
	await put(s.id, { next_pay: addDays(today, 7) });
	assert.equal((await put(s.id, { state: "active" })).body.next_pay, addDays(today, 7), "день, вписаний руками, не зсувається");
});

test("заплатили посеред паузи чи до запуску: після відновлення — рівно стільки, скільки оплачено; помилкову оплату прибрано — простій як був", async () => {
	await must(false);
	const stop = (id, days) => DB.prepare("UPDATE services SET stopped_at = ? WHERE id = ?").bind(addDays(today, -days), id).run(), month = addMonths(today, 1);
	const stopped = async (id) => (await rows("SELECT next_pay, stopped_at FROM services WHERE id = ?", id))[0];
	const s = await make({ next_pay: addDays(today, -70) });
	await put(s.id, { state: "paused" });
	await stop(s.id, 60);
	const wrong = (await pay(s.id)).body;
	assert.deepEqual([wrong.service.next_pay, wrong.service.stopped_at], [month, today]);
	await call("DELETE", "/api/services/" + s.id + "/entries/" + wrong.entry.id);
	assert.deepEqual(await stopped(s.id), { next_pay: addDays(today, -70), stopped_at: addDays(today, -60) });
	await pay(s.id);
	assert.equal((await put(s.id, { state: "active" })).body.next_pay, month, "60 днів паузи до оплати місяців не додають");
	// на день паузи лишалося 5 оплачених днів: вони не згорають, хоч за календарем той день давно минув
	const ahead = await make({ next_pay: addDays(today, -25) }), both = addMonths(addDays(today, 5), 1);
	await put(ahead.id, { state: "paused" });
	await stop(ahead.id, 30);
	assert.deepEqual([(await pay(ahead.id)).body.service.next_pay, (await put(ahead.id, { state: "active" })).body.next_pay], [both, both]);
	// ще готується: оплачений місяць починається із запуском
	const p = await make({ state: "prep" }), paid = (await pay(p.id, { paid_at: addDays(today, -20) })).body.service;
	assert.deepEqual([paid.next_pay, paid.stopped_at], [addMonths(addDays(today, -20), 1), addDays(today, -20)]);
	assert.equal((await put(p.id, { state: "active" })).body.next_pay, addDays(paid.next_pay, 20));
	await must(true);
});

test("ціну міняють будь-коли: записані оплати й дата лишаються, наступна — за новою", async () => {
	const s = await make({ next_pay: today });
	await pay(s.id);
	const next = (await put(s.id, { price_minor: 11000 })).body;
	assert.deepEqual([next.price_minor, next.next_pay], [11000, addMonths(today, 1)]);
	assert.deepEqual((await call("GET", "/api/services/" + s.id)).body.map((e) => e.amount_minor), [10000]);
	const work = (await call("POST", `/api/services/${s.id}/works`, { title: "Підключення", amount_minor: 10000 })).body;
	assert.equal((await call("PUT", `/api/services/${s.id}/works/${work.id}`, { amount_minor: 15000 })).body.amount_minor, 15000);
});

test("роботи: зроблена й не оплачена — борг; день оплати вдруге не міняється", async () => {
	const s = await make({ price_minor: 0 }), path = "/api/services/" + s.id + "/works";
	assert.equal((await call("POST", path, { title: " ", amount_minor: 1 })).status, 400);
	const w = (await call("POST", path, { title: "Підключення", amount_minor: 20000 })).body;
	const state = async () => { const r = await listed(s.id); return [r.debt_minor, r.open_works]; };
	assert.deepEqual(await state(), [0, 1]);
	await call("PUT", path + "/" + w.id, { done: true });
	assert.deepEqual(await state(), [20000, 0]);
	assert.equal((await call("PUT", path + "/" + w.id, { paid: true })).body.paid_at, today);
	await DB.prepare("UPDATE service_entries SET paid_at = '2026-01-05' WHERE id = ?").bind(w.id).run();
	assert.equal((await call("PUT", path + "/" + w.id, { paid: true, title: "Підключення сайту" })).body.paid_at, "2026-01-05");
	assert.deepEqual(await state(), [0, 0]);
	const other = await make();
	assert.equal((await call("PUT", `/api/services/${other.id}/works/${w.id}`, { done: false })).status, 404, "робота іншої послуги");
});

test("чекліст міняється по одному пункту; застарілий — 409", async () => {
	const s = await make({ checklist: [{ text: "Тексти" }, { text: " Фото  й відео " }, { text: "" }] });
	const tick = (i, text) => call("PUT", `/api/services/${s.id}/check`, { i, text, done: true });
	await Promise.all([tick(0, "Тексти"), tick(1, "Фото й відео")]);
	assert.deepEqual(JSON.parse((await listed(s.id)).checklist), [{ text: "Тексти", done: true }, { text: "Фото й відео", done: true }]);
	assert.deepEqual([(await tick(0, "Інше")).status, (await tick(7, "Тексти")).status, (await tick("0].x", "Тексти")).status], [409, 409, 400]);
});

test("форма: поле тим часом змінили деінде — 409 із нинішнім; «уже нагадали» про строк — не зміна", async () => {
	const s = await make({ notes: "було", deadlines: [{ label: "Домен", date: "2099-01-01" }] }), raw = (await rows("SELECT * FROM services WHERE id = ?", s.id))[0];
	await put(s.id, { notes: "з іншої вкладки" });
	const late = await put(s.id, { notes: "моє", was: { notes: raw.notes } });
	assert.deepEqual([late.status, late.body.changed, late.body.now], [409, "notes", "з іншої вкладки"]);
	assert.equal((await put(s.id, { price_minor: 20000, was: { price_minor: raw.price_minor } })).status, 200, "інше поле — без питань");
	assert.equal((await put(s.id, { notes: "з іншої вкладки", was: { notes: raw.notes } })).status, 200, "те саме значення — питати нема про що");
	assert.equal((await put(s.id, { notes: "моє", was: { notes: "з іншої вкладки" } })).body.notes, "моє");
	await DB.prepare("UPDATE services SET deadlines = ? WHERE id = ?").bind('[{"label":"Домен","date":"2099-01-01","told":true}]', s.id).run();
	assert.equal((await put(s.id, { deadlines: [{ label: "Домен", date: "2099-02-02" }], was: { deadlines: raw.deadlines } })).status, 200);
	assert.equal((await put(s.id, { deadlines: [], was: { deadlines: raw.deadlines } })).body.changed, "deadlines");
});

test("некоректне не зберігається", async () => {
	for (const bad of [{ name: " " }, { url: "javascript:alert(1)" }, { url: "ftp://a.b" }, { state: "нема" }, { price_minor: -1 }, { price_minor: "" }, { period_months: 1.5 }, { next_pay: "2026-02-30" },
		{ deadlines: [{ label: "", date: "2027-01-01" }] }, { deadlines: [{ label: "Домен", date: "завтра" }] }, { deadlines: "x" }, { fields: [{ label: "", value: "1" }] }]) {
		assert.equal((await call("POST", "/api/services", { name: "Сайт", ...bad })).status, 400, JSON.stringify(bad));
	}
	const s = await make({ url: "example.com", deadlines: [{ label: "Домен", date: "" }], fields: [{ label: "Репозиторій", value: "a/b" }] });
	assert.deepEqual([s.url, s.deadlines, s.fields], ["https://example.com", null, '[{"label":"Репозиторій","value":"a/b"}]']);
	assert.deepEqual([(await put(s.id, {})).status, (await put(9999, { name: "Х" })).status, (await call("PATCH", "/api/services/" + s.id, { name: "Х" })).status], [400, 404, 405]);
});

test("інші вкладки дізнаються про зміну й перечитують лише «Послуги»; у журналі немає назв і нотаток", async () => {
	const since = (await rows("SELECT MAX(id) AS id FROM audit_log"))[0].id;
	const s = await make({ name: "Сайт Олени", notes: "Таємне" });
	await pay(s.id);
	const { changes } = (await call("GET", `/api/poll?since=${since}&deal=0&note=0`)).body;
	assert.deepEqual([changes.full, changes.lists], [undefined, ["services"]]);
	const log = await rows("SELECT action, entity, changes FROM audit_log WHERE id > ? ORDER BY id", since);
	assert.deepEqual(log.map((r) => r.action + " " + r.entity), ["create services", "create service_entries"]);
	assert.ok(!/Олени|Таємне/.test(JSON.stringify(log)), JSON.stringify(log));
	assert.deepEqual(JSON.parse(log[1].changes).next_pay, [s.next_pay, addMonths(s.next_pay, 1)]);
});

test("звіт: 12 місяців, регулярні оплати й роботи окремо", async () => {
	await DB.prepare("DELETE FROM services").run();
	assert.deepEqual((await rows("SELECT COUNT(*) AS n FROM service_entries"))[0].n, 0, "разом із послугою зникають її оплати");
	const s = await make();
	await pay(s.id, { amount_minor: 9000 });
	const w = (await call("POST", `/api/services/${s.id}/works`, { title: "Зміни", amount_minor: 500 })).body;
	await call("PUT", `/api/services/${s.id}/works/${w.id}`, { paid: true });
	const lost = await make({ state: "prep" });
	await put(lost.id, { state: "closed" }); // не почалася — не «завершили»
	const { body } = await call("GET", "/api/services/report");
	assert.equal(body.length, 12);
	assert.deepEqual(body[0], { month: today.slice(0, 7), period_minor: 9000, work_minor: 500, started: 1, closed: 0 });
	assert.equal(body[11].month, addMonths(today.slice(0, 8) + "01", -11).slice(0, 7));
});

test("контакт: обʼєднання переносить послуги, дані стираються лише після завершення", async () => {
	const person = async (first_name) => (await call("POST", "/api/contacts", { first_name, phone: "0671234567", allow_duplicate: true })).body.id;
	const [a, b] = [await person("Олена"), await person("Олена К")];
	const s = await make({ name: "Сайт Олени", contact_id: b, notes: "дзвонити зранку", fields: [{ label: "Адреса", value: "Київ" }] });
	await call("POST", `/api/services/${s.id}/works`, { title: "Фото Олени", amount_minor: 100 });
	assert.equal((await call("GET", `/api/contacts/${b}/usage`)).body.services, 1);
	await call("POST", `/api/contacts/${a}/merge`, { from: b });
	assert.deepEqual([(await listed(s.id)).contact_id, (await listed(s.id)).client], [a, "Олена"]);
	assert.equal((await call("POST", `/api/contacts/${a}/erase`)).status, 409);
	await put(s.id, { state: "closed" });
	assert.equal((await call("POST", `/api/contacts/${a}/erase`)).status, 200);
	const left = JSON.stringify([await rows("SELECT * FROM services WHERE id = ?", s.id), await rows("SELECT * FROM service_entries WHERE service_id = ?", s.id)]);
	assert.ok(!/Олен|зранку|Київ/.test(left) && left.includes('"price_minor":10000'), left);
});

test("CSV послуг і оплат", async () => {
	const csv = (await call("GET", "/api/export?resource=services")).text, paid = (await call("GET", "/api/export?resource=service_entries")).text;
	assert.match(csv, /Працює;100;1;/);
	assert.match(paid, /;Період \d{4}-\d\d-\d\d – \d{4}-\d\d-\d\d;90;/);
});

test("дні нагадувань: заздалегідь, у сам день, далі раз на тиждень; пропущений cron нічого не губить", () => {
	const days = (lead) => Array.from({ length: 60 }, (_, i) => i - 25).filter((left) => reminds("2027-01-31", addDays("2027-01-31", -left - 1), addDays("2027-01-31", -left), lead));
	assert.deepEqual(days(30), [-21, -14, -7, 0, 1, 3, 7, 14, 30]);
	assert.deepEqual(days(3), [-21, -14, -7, 0, 1, 3]);
	assert.deepEqual(days(5), [-21, -14, -7, 0, 1, 3, 5]);
	assert.ok(reminds("2027-01-31", "2027-01-20", "2027-01-29", 3), "cron стояв, коли лишалося 3 дні");
	assert.ok(!reminds("2027-01-31", "2027-01-28", "2027-01-29", 3), "про 3 дні вже нагадали");
});

test("нагадування: раз на день після 9:00, лише коли розділ увімкнено; не дійшло — ще раз", async () => {
	await DB.prepare("DELETE FROM services").run();
	const now = Date.parse("2026-12-10T08:00:00Z"); // 10:00 у Києві
	const run = (at = now) => remindServices(env, at), seen = () => sent.splice(0);
	await make({ name: "Скоро <b>", next_pay: "2026-12-13" });
	await make({ name: "Сьогодні", next_pay: "2026-12-10" });
	await make({ name: "Борг", next_pay: "2026-11-05" }); // −35 днів
	await make({ name: "Далеко", next_pay: "2027-02-01" });
	await make({ name: "Готується", state: "prep", deadlines: [{ label: "Домен", date: "2027-01-09" }] });
	await make({ name: "Закрита", state: "closed", next_pay: "2026-12-10", deadlines: [{ label: "Договір", date: "2026-12-10" }] });
	await call("PUT", "/api/settings", { tg_token: "1:a", tg_chat_id: "5" });
	await run();
	assert.deepEqual(seen(), [], "розділ вимкнено");
	await call("PUT", "/api/settings", { services: "1" });
	await run(Date.parse("2026-12-10T06:00:00Z"));
	assert.deepEqual(seen(), [], "ще немає 9:00");
	telegram = false;
	await run();
	telegram = true;
	await run();
	const [text, ...more] = seen();
	assert.equal(more.length, 0);
	assert.equal(text, "<b>💳 Скоро оплата</b>\n• сьогодні — Сьогодні, 100 ₴\n• 13.12 — Скоро &lt;b&gt;, 100 ₴\n\n<b>❗ Оплату прострочено</b>\n• Борг — <b>200 ₴</b>, з 05.11\n\n<b>📅 Строки</b>\n• 09.01.2027 — Домен: Готується");
	await run(now + 36e5);
	assert.deepEqual(seen(), [], "сьогодні вже було");
	await run(now + 864e5);
	assert.deepEqual(seen(), [], "завтра нового немає");
	await must(false);
	await make({ name: "Домен", deadlines: [{ label: "Домен", date: "2027-01-12" }] });
	await make({ name: "Не платить", next_pay: "2026-11-01" });
	for (let i = 2; i < 50; i++) await run(now + i * 864e5);
	assert.deepEqual(seen(), ["<b>📅 Строки</b>\n• 12.01.2027 — Домен: Домен"], "лише строк, один раз за 30 днів");
	/* вписаний пізно: лишилося менше днів, ніж «нагадати за» */
	const near = await make({ name: "Пізній", deadlines: [{ label: "Домен", date: "2027-02-10" }, { label: "Колишній", date: "2026-01-01" }] });
	await run(now + 50 * 864e5);
	assert.deepEqual(seen(), ["<b>📅 Строки</b>\n• 10.02 — Домен: Пізній"], "про нього — одразу, про давно минулий — ні");
	await put(near.id, { name: "Пізній 2", deadlines: [{ label: "Домен", date: "2027-02-10" }] });
	await run(now + 51 * 864e5);
	assert.deepEqual(seen(), [], "вдруге — ні, навіть після редагування");
	await put(near.id, { deadlines: [{ label: "Домен", date: "2027-02-12" }] });
	await run(now + 52 * 864e5);
	assert.deepEqual(seen(), ["<b>📅 Строки</b>\n• 12.02 — Домен: Пізній 2"], "нова дата — нове нагадування");
	await call("PUT", "/api/settings", { tg_notify_services: "0", services_reminded: "2020-01-01" });
	await make({ name: "Ще", deadlines: [{ label: "Домен", date: "2027-02-28" }] });
	await run(now + 53 * 864e5);
	assert.deepEqual(seen(), [], "нагадування вимкнено");
	assert.equal((await rows("SELECT value FROM settings WHERE key = 'services_reminded'"))[0].value, "2027-01-31", "дату веде лише сервер");
});
