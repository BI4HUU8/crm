/*
 * Фото для клієнтів: /webhook/media/<uuid>.jpeg відкрита без входу, тож адресу не можна ні вгадати, ні вивести з бази.
 *
 *   node --test tests/media.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, context, network } from "./worker-env.mjs";

const { ensureSchema } = await import("../schema.js");
const { default: SCHEMA_SQL } = await import("../schema.sql");
const { handleMessengersApi } = await import("../messengers.js");
const crm = (await import("../worker.js")).default;
const env = { DB: d1(), PUBLIC_ORIGIN: "https://pub.test" }, sent = [];
network.net = (url, init) => { sent.push(JSON.parse(init.body)); return Response.json({ ok: true, result: { message_id: sent.length } }); };
await ensureSchema(env, SCHEMA_SQL);
await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('tgc_token', '1:a')").run();
await env.DB.prepare("INSERT INTO conversations (channel, external_id) VALUES ('telegram', '7')").run();

const photo = "/9j/" + Buffer.from("справжнє фото, лише коротке").toString("base64");
const send = () => {
	const url = new URL("https://crm.test/api/conversations/1/messages");
	return handleMessengersApi(new Request(url, { method: "POST", body: JSON.stringify({ photo }) }), env, url, ["api", "conversations", "1", "messages"]);
};
const open = (path) => crm.fetch(new Request("https://crm.test" + path), env, context());

test("адреса — випадковий UUID v4, щоразу новий", async () => {
	for (let i = 0; i < 20; i++) assert.ok((await send()).ok);
	const { results } = await env.DB.prepare("SELECT id FROM media").all();
	assert.equal(new Set(results.map((r) => r.id)).size, 20);
	for (const { id } of results) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
	assert.deepEqual(new Set(sent.map((m) => m.photo)), new Set(results.map((r) => "https://pub.test/webhook/media/" + r.id + ".jpeg")));
});

test("фото віддається за точною адресою, решта — 404", async () => {
	const { id } = await env.DB.prepare("SELECT id FROM media LIMIT 1").first();
	const res = await open("/webhook/media/" + id + ".jpeg");
	assert.deepEqual([res.status, res.headers.get("content-type"), res.headers.get("x-content-type-options")], [200, "image/jpeg", "nosniff"]);
	for (const bad of ["1", "%25", id.slice(0, -1) + "_", id.replace(/.$/, (c) => c === "0" ? "1" : "0")]) assert.equal((await open("/webhook/media/" + bad + ".jpeg")).status, 404, bad);
	assert.equal((await open("/webhook/media/")).status, 404);
});
