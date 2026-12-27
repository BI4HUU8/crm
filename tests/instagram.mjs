/*
 * Дописи Instagram для «Наповнення»: GET /api/messengers/instagram/media і …/photo (messengers.js). Замість Meta — підробка.
 *
 *   node --test tests/instagram.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, network } from "./worker-env.mjs";

const { ensureSchema } = await import("../schema.js");
const { default: SCHEMA_SQL } = await import("../schema.sql");
const { handleMessengersApi } = await import("../messengers.js");
const env = { DB: d1(), PUBLIC_ORIGIN: "https://pub.test" }, asked = [];
await ensureSchema(env, SCHEMA_SQL);
let answer = () => ({});
network.net = (url, init) => { const u = new URL(url); asked.push([u, init?.headers?.authorization]); const a = answer(u); return a instanceof Response ? a : Response.json(a); };
const get = async (path, headers) => {
	const url = new URL("https://crm.test/api/messengers/instagram/" + path), r = await handleMessengersApi(new Request(url, { headers }), env, url, url.pathname.split("/").filter(Boolean));
	return { status: r.status, type: r.headers.get("content-type"), j: /json/.test(r.headers.get("content-type")) ? await r.json() : null };
};
const POST = { id: "1", caption: "Сукня", media_type: "CAROUSEL_ALBUM", media_url: "https://a.cdninstagram.com/0.jpg", permalink: "https://www.instagram.com/p/Ab_c-1/", timestamp: "2026-12-20T10:00:00+0000",
	children: { data: [{ media_type: "IMAGE", media_url: "https://a.cdninstagram.com/0.jpg" }, { media_type: "VIDEO", media_url: "https://a.cdninstagram.com/v.mp4", thumbnail_url: "https://a.cdninstagram.com/1.jpg" }] } };

test("без токена — пояснення, у мережу нічого не йде", async () => {
	const r = await get("media");
	assert.equal(r.status, 400); assert.match(r.j.error, /не підключено/); assert.equal(asked.length, 0);
});
test("разовий токен: дописи, фото каруселі, код допису — з посилання; токен не збережено", async () => {
	answer = (u) => (u.pathname.endsWith("/me") ? { username: "shop" } : { data: [POST], paging: { next: "https://…", cursors: { after: "c2" } } });
	const r = await get("media", { "x-ig-token": "IGtest" });
	assert.deepEqual(r.j, { account: "shop", next: "c2", posts: [{ id: "Ab_c-1", url: POST.permalink, caption: "Сукня", time: POST.timestamp, pics: ["https://a.cdninstagram.com/0.jpg", "https://a.cdninstagram.com/1.jpg"], video: false }] });
	assert.ok(asked.every(([u, a]) => u.hostname === "graph.instagram.com" && a === "Bearer IGtest" && !u.href.includes("IGtest")));
	assert.equal((await env.DB.prepare("SELECT count(*) n FROM settings WHERE key = 'ig_token'").first()).n, 0);
	answer = (u) => (u.pathname.endsWith("/me") ? { username: "shop" } : { data: [POST], paging: { cursors: { after: "c3" } } });
	assert.equal((await get("media", { "x-ig-token": "IGtest" })).j.next, "", "остання сторінка: курсор є, далі нічого");
});
test("чужий профіль: токену Instagram — відмова, токену сторінки Facebook — через business_discovery", async () => {
	answer = () => ({ username: "shop" });
	assert.match((await get("media?username=other", { "x-ig-token": "IGtest" })).j.error, /лише дописи @shop/);
	asked.length = 0;
	answer = (u) => (u.pathname.endsWith("/me") ? { instagram_business_account: { id: "17", username: "shop" } } : { business_discovery: { username: "other", media: { data: [POST], paging: { cursors: { after: "z" } } } } });
	const r = await get("media?username=@other&after=y", { "x-ig-token": "EAtest" });
	assert.equal(r.j.account, "other"); assert.equal(r.j.next, "z"); assert.equal(r.j.posts.length, 1);
	assert.match(asked[1][0].searchParams.get("fields"), /^business_discovery\.username\(other\)\{username,media\.limit\(30\)\.after\(y\)\{/);
});
test("Meta не приймає токен — сказано, що робити", async () => {
	answer = () => ({ error: { message: "Cannot call API", code: 200 } });
	const r = await get("media", { "x-ig-token": "EAtest" });
	assert.equal(r.status, 502); assert.match(r.j.error, /код 200\)\. Meta не приймає цей токен: візьміть новий/);
});
test("назва акаунта й курсор не можуть дописати щось у запит", async () => {
	asked.length = 0;
	for (const q of ["username=a){x}", "username=a%26b", "after=c){id}"]) assert.equal((await get("media?" + q, { "x-ig-token": "EAtest" })).status, 400, q);
	assert.equal(asked.length, 0);
});
test("фото: лише сервери Instagram і лише картинки", async () => {
	asked.length = 0;
	for (const u of ["http://a.cdninstagram.com/1.jpg", "https://evil.test/1.jpg", "https://cdninstagram.com.evil.test/1.jpg", "https://a.cdninstagram.com:8443/1.jpg", "x"]) assert.equal((await get("photo?url=" + encodeURIComponent(u))).status, 400, u);
	assert.equal(asked.length, 0);
	answer = () => new Response("x", { headers: { "content-type": "image/jpeg" } });
	assert.deepEqual(await get("photo?url=" + encodeURIComponent("https://a.fbcdn.net/1.jpg")), { status: 200, type: "image/jpeg", j: null });
	answer = () => new Response("<script>", { headers: { "content-type": "text/html" } });
	assert.equal((await get("photo?url=" + encodeURIComponent("https://a.fbcdn.net/1.jpg"))).status, 502);
});
