/*
 * Сервер: причина відмови (лише у «Відмовлено», «Звіти», CSV), позначки клієнта (запис, обʼєднання, Telegram, знеособлення), список закупівлі й його CSV.
 *
 *   node --test tests/refusals-tags-buying.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { d1, limiter, context, network, fresh } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const { cleanTags, CLIENT_TAGS, BAD_TAG, LOST_REASONS, RETURN_REASONS, NOT_TAKEN, PAY_USUAL, CARRIERS } = await import("../shared.js");
const { orderMessage } = await import("../telegram.js");
const { setDealStage } = await import("../stock.js");

const TEAM = "https://team.cloudflareaccess.com", keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
network.net = (url) => url.host === "team.cloudflareaccess.com" ? Response.json({ keys: [jwk] }) : null;

async function crm() {
	const DB = d1(), worker = (await fresh("worker.js")).default;
	const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", DB, API_LIMIT: limiter(1e9) };
	const raw = async (method, path, body) => {
		const ctx = context(), res = await worker.fetch(new Request("https://crm.test/api" + path, { method, headers: { "cf-access-jwt-assertion": jwt }, body: body && JSON.stringify(body) }), env, ctx);
		const text = await res.text();
		await ctx.settle();
		return { status: res.status, text };
	};
	const api = async (...a) => { const r = await raw(...a); return { status: r.status, body: JSON.parse(r.text) }; };
	const rows = async (sql) => (await DB.prepare(sql).all()).results;
	await api("GET", "/shell");
	return { DB, env, raw, api, rows, made: async (path, body) => { const r = await api("POST", path, body); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; }, csv: async (...a) => (await raw(...a)).text.replace(/^\uFEFF/, "").trimEnd().split("\r\n").map((l) => l.split(";")) };
}

test("причина відмови: лише у «Відмовлено», вихід із нього її стирає, у журналі — без тексту", async () => {
	const s = await crm(), d = await s.made("/deals", { title: "A", amount: 100, lost_reason: "Дорого" }), put = (body) => s.api("PUT", "/deals/" + d.id, body);
	assert.equal(d.lost_reason, null, "нове замовлення — не відмова");
	assert.equal((await put({ lost_reason: "Дорого" })).body.lost_reason, null);
	assert.equal((await put({ stage: "lost", lost_reason: "  Олена передумала " })).body.lost_reason, "Олена передумала");
	assert.equal((await s.rows("SELECT changes FROM audit_log ORDER BY id DESC LIMIT 1"))[0].changes, '{"stage":["new","lost"],"lost_reason":null}');
	assert.equal((await put({ amount: 90 })).body.lost_reason, "Олена передумала", "решта полів її не чіпає");
	assert.equal((await put({ lost_reason: "Дорого", was: { lost_reason: "інше" } })).status, 409, "змінили деінде");
	assert.equal((await put({ lost_reason: "" })).body.lost_reason, null);
	await put({ lost_reason: "Дорого" });
	assert.equal((await put({ stage: "contacted", lost_reason: "Дорого" })).body.lost_reason, null);
	assert.equal((await put({ stage: "lost" })).body.lost_reason, null, "стара причина не вертається");
	assert.equal((await s.made("/deals", { title: "B", amount: 1, stage: "lost", lost_reason: "Дорого" })).lost_reason, "Дорого");
	assert.equal((await put({ lost_reason: { a: 1 } })).status, 400);
});

test("посилку не забрали — причина ставиться сама, а забрали — її немає", async () => {
	const s = await crm(), d = await s.made("/deals", { title: "A", amount: 1, stage: "proposal" });
	assert.equal((await setDealStage(s.env, context(), d.id, "lost")).lost_reason, NOT_TAKEN);
	assert.equal((await setDealStage(s.env, context(), d.id, "won")).lost_reason, null);
});

test("«Звіти» і CSV: причини за період, найчастіші перші, невказані — в кінці", async () => {
	const s = await crm();
	for (const [stage, lost_reason, amount] of [["lost", "Дорого", 100], ["lost", "Передумали", 10], ["lost", "Дорого", 50.5], ["lost", "", 7], ["lost", "", 7], ["lost", "", 7], ["won", "", 1000]]) await s.made("/deals", { title: "A", stage, amount, lost_reason });
	const r = (await s.api("GET", "/reports")).body;
	assert.deepEqual(r.refusals, [{ reason: "Дорого", orders: 2, sum: 150.5 }, { reason: "Передумали", orders: 1, sum: 10 }, { reason: "", orders: 3, sum: 21 }]);
	assert.equal(r.refusals.reduce((n, x) => n + x.orders, 0), r.totals.lost_count);
	assert.deepEqual((await s.api("GET", "/reports?from=2020-01-01&to=2020-01-31")).body.refusals, []);
	const [head, ...rows] = await s.csv("GET", "/export?resource=deals&all=1"), at = head.indexOf("Причина відмови");
	assert.deepEqual(rows.map((x) => x[at]).filter(Boolean).sort(), ["Дорого", "Дорого", "Передумали"]);
});

test("позначки: звичні — першими й однаково написані, без повторів; задовгі й забагато — відмова, а не мовчазна втрата", async () => {
	assert.equal(cleanTags(" vip ,не  забирає; ОПТ,опт,VIP,"), "Опт, Не забирає, vip");
	assert.deepEqual([cleanTags(""), cleanTags(" , "), cleanTags(null)], [null, null, null]);
	const s = await crm(), c = await s.made("/contacts", { first_name: "Оля", phone: "0501112233", tags: "опт" });
	assert.equal(c.tags, "Опт");
	for (const [tags, why] of [["я".repeat(41), /до 40 знаків/], [Array.from({ length: 11 }, (_, i) => "т" + i).join(), /не більше 10/], [{ a: 1 }, /Некоректний/]]) {
		const r = await s.api("PUT", "/contacts/" + c.id, { tags });
		assert.deepEqual([r.status, why.test(r.body.error)], [400, true], r.body.error);
	}
	assert.equal((await s.api("PUT", "/contacts/" + c.id, { tags: "Опт, не забирає" })).body.tags, "Опт, Не забирає");
	assert.equal((await s.api("PUT", "/contacts/" + c.id, { last_name: "К" })).body.tags, "Опт, Не забирає");
	assert.equal((await s.api("PUT", "/contacts/" + c.id, { tags: "x", was: { tags: null } })).status, 409);
	const [head, row] = await s.csv("GET", "/export?resource=contacts");
	assert.equal(row[head.indexOf("Позначки")], "Опт, Не забирає");
	assert.ok(!(await s.rows("SELECT changes FROM audit_log WHERE entity = 'contacts'")).some((a) => /Опт|забирає/.test(a.changes)), "у журналі — лише назва поля");
	const twin = await s.made("/contacts", { first_name: "Оля", phone: "0501112233", tags: "Постійний, опт", allow_duplicate: true });
	await s.api("POST", "/contacts/" + c.id + "/merge", { from: twin.id });
	assert.equal((await s.rows("SELECT tags FROM contacts"))[0].tags, "Постійний, Опт, Не забирає");
	assert.equal((await s.api("PUT", "/contacts/" + c.id, { tags: "" })).body.tags, null);
});

test("Telegram: позначки клієнта — у повідомленні про замовлення, «Не забирає» — із застереженням", () => {
	const text = (tags) => orderMessage({ contact: { first_name: "Оля", tags }, deal: { id: 1, title: "A", amount: 1 }, items: [] });
	assert.match(text("Опт, " + BAD_TAG), /⚠️ <b>Опт, Не забирає<\/b>/);
	assert.match(text("<Опт>"), /🏷 <b>&lt;Опт&gt;<\/b>/);
	assert.ok(!/🏷|⚠️/.test(text(null)));
});

test("знеособлення: позначки зникають, із причин лишаються тільки звичні", async () => {
	const s = await crm(), c = await s.made("/contacts", { first_name: "Оля", tags: "Опт" }), p = await s.made("/products", { name: "Фара", price_minor: 100, stock: 10 });
	for (const lost_reason of ["Дорого", "Олена з Умані передумала"]) await s.made("/deals", { title: "A", amount: 1, contact_id: c.id, stage: "lost", lost_reason });
	const d = await s.made("/deals", { title: "B", contact_id: c.id, stage: "won", items: [{ slug: p.slug, quantity: 3 }] }), [item] = await s.rows("SELECT id FROM deal_items");
	for (const [n, reason] of [[3, "Брак"], [2, "Олені замалий"]]) assert.equal((await s.api("POST", "/deals/" + d.id + "/return", { items: [{ id: item.id, n: 1, was: n }], refund_minor: 0, reason, restock: true })).status, 201);
	assert.equal((await s.api("POST", "/contacts/" + c.id + "/erase")).status, 200);
	assert.equal((await s.rows("SELECT tags FROM contacts"))[0].tags, null);
	assert.deepEqual((await s.rows("SELECT lost_reason FROM deals ORDER BY id")).map((x) => x.lost_reason), ["Дорого", null, null]);
	assert.deepEqual((await s.rows("SELECT reason FROM deal_returns ORDER BY id")).map((x) => x.reason), ["Брак", null]);
	assert.deepEqual((await s.rows("SELECT note FROM stock_moves WHERE deal_id IS NOT NULL ORDER BY id")).map((x) => x.note), [null, "Брак", null]);
});

test("знеособлення: вписані руками оплата й перевізник зникають, звичні й спільні з іншими клієнтами — ні; у журналі дій їх немає", async () => {
	const s = await crm(), his = await s.made("/contacts", { first_name: "Оля" }), other = await s.made("/contacts", { first_name: "Ігор" }), ids = [];
	const order = async (contact_id, payment_method, method, carrier, number) => {
		const d = await s.made("/deals", { title: "A", amount: 1, stage: "won", contact_id, payment_method });
		await s.made("/deal_payments", { deal_id: d.id, amount_minor: 100, method });
		await s.made("/shipments", { deal_id: d.id, number, carrier });
		ids.push(d.id);
	};
	await order(his.id, "Картка Олі Коваль", "від Олі Коваль", "Чоловік Олі", "AA-1001");
	await order(his.id, "Готівка", "Частинами", "Meest", "AA-1002");
	await order(his.id, null, null, "Justin", "AA-1003");
	await order(other.id, "Частинами", "Картка Ігоря", "Justin", "AA-1004");
	assert.equal((await s.api("POST", "/contacts/" + his.id + "/erase")).status, 200);
	const col = async (sql) => (await s.rows(sql)).map((r) => r.v);
	assert.deepEqual(await col("SELECT payment_method AS v FROM deals ORDER BY id"), [null, "Готівка", null, "Частинами"]);
	assert.deepEqual(await col("SELECT method AS v FROM deal_payments ORDER BY id"), [null, "Частинами", null, "Картка Ігоря"]);
	assert.deepEqual(await col("SELECT carrier AS v FROM shipments ORDER BY id"), ["Інший перевізник", "Meest", "Justin", "Justin"]);
	const log = (await col("SELECT changes AS v FROM audit_log")).join("\n");
	assert.ok(!/Ол[іь]|Ігор/.test(log), log);
	assert.ok(log.includes('"payment_method":null') && log.includes('"payment_method":[null,"Готівка"]') && log.includes('"carrier":null') && log.includes('"carrier":[null,"Meest"]'), log);
});

test("список закупівлі: мінімум, нові замовлення, продане за 30 днів; без обліку й відмов", async () => {
	const s = await crm(), P = {};
	for (const [k, stock, min_stock, track, cost_minor] of [["вистачає", 9, 2, 1, null], ["мінімум", 2, 2, 1, 1000], ["обіцяне", 5, 1, 1, null], ["без обліку", 0, 5, 0, null], ["ніхто не бере", 0, 0, 1, null], ["лише в новому", 6, 1, 1, 50]]) P[k] = await s.made("/products", { name: k, price_minor: 100, stock, min_stock, track, cost_minor });
	const order = (k, quantity, stage) => s.made("/deals", { title: k, stage, items: [{ slug: P[k].slug, quantity }] });
	await order("обіцяне", 4, "new"); // лишається 1 = мінімум
	await order("лише в новому", 2, "new"); // лишається 4: вистачає
	await order("мінімум", 7, "lost"); // відмова — не попит
	const old = await order("мінімум", 1, "new");
	await s.rows(`UPDATE deals SET created_at = datetime('now', '-31 days') WHERE id = ${old.id}`); // давнє, але ще чекає на товар
	const { days, rows } = (await s.api("GET", "/products/purchase")).body;
	assert.equal(days, 30);
	assert.deepEqual(rows.map((r) => [r.name, r.stock, r.reserved, r.sold, r.need]), [["мінімум", 2, 1, 0, 1], ["обіцяне", 5, 4, 4, 4], ["ніхто не бере", 0, 0, 0, 0]]);
	await s.api("POST", "/products/" + P["обіцяне"].id + "/move", { kind: "in", qty: 4 });
	assert.ok(!(await s.api("GET", "/products/purchase")).body.rows.some((r) => r.name === "обіцяне"), "докупили порадене — зі списку зникло");

	const [head, ...csv] = await s.csv("POST", "/export?resource=purchase", { ids: [P["мінімум"].id, P["ніхто не бере"].id], qty: { [P["мінімум"].id]: 12, [P["ніхто не бере"].id]: 3 } });
	assert.deepEqual([head.slice(0, 3), head.at(-3)], [["ID", "Товар", "Докупити"], "Замовляли за 30 днів"]);
	assert.deepEqual(csv.map((r) => [r[1], r[2], r.at(-2), r.at(-1)]), [["мінімум", "12", "10", "120"], ["ніхто не бере", "3", "", ""]]);
	assert.equal((await s.api("GET", "/export?resource=purchase")).status, 404, "без вибраного — нічого");
	assert.equal((await s.api("POST", "/export?resource=purchase", { ids: ["1); DROP"] })).status, 400);
});

test("слова однакові на сервері й на екрані", () => {
	const page = readFileSync(new URL("../index.html", import.meta.url), "utf8"), list = (name) => new Function("return " + new RegExp("const (?:\\w+ = .*, )?" + name + " = (\\[[^\\]]*\\])").exec(page)[1])();
	assert.deepEqual([list("CLIENT_TAGS"), list("LOST_USUAL"), list("RETURN_USUAL"), list("PAY_USUAL"), list("CARRIERS")], [CLIENT_TAGS, LOST_REASONS, RETURN_REASONS, PAY_USUAL, CARRIERS]);
	assert.ok(page.includes('BAD_TAG = "' + BAD_TAG + '"') && CLIENT_TAGS.includes(BAD_TAG) && LOST_REASONS.includes(NOT_TAKEN));
});
