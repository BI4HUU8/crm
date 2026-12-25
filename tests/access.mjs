/*
 * Вхід у CRM: без налаштувань або з поганим токеном не пускає нікого й нікуди, крім вебхуків.
 *
 *   node --test tests/access.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, limiter, context, network, logs } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair, base64url } from "jose";

const crm = (await import("../worker.js")).default;
const TEAM = "https://team.cloudflareaccess.com", AUD = "aud-crm", HOST = "https://crm.test";

const ours = await generateKeyPair("RS256"), theirs = await generateKeyPair("RS256");
const jwks = { keys: [{ ...(await exportJWK(ours.publicKey)), kid: "k1", alg: "RS256", use: "sig" }] };
let certs = () => Response.json(jwks);
network.net = (url) => url.href === TEAM + "/cdn-cgi/access/certs" ? certs() : null;

const now = () => Math.floor(Date.now() / 1000);
const DB = d1(); // одна на всі тести: воркер мігрує базу раз на процес
let n = 0;
const token = ({ key = ours.privateKey, kid = "k1", iss = TEAM, aud = [AUD], exp = now() + 600, ...claims } = {}) => {
	const jwt = new SignJWT({ email: "owner@example.com", jti: String(n++), ...claims }).setProtectedHeader({ alg: "RS256", kid }).setIssuer(iss).setAudience(aud).setIssuedAt(now() - 60);
	return (exp ? jwt.setExpirationTime(exp) : jwt).sign(key);
};
const setup = (extra) => ({
	ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, PUBLIC_ORIGIN: "https://pub.test", DB,
	ASSETS: { fetch: async () => new Response("адмінка") }, ...extra,
});
async function get(env, path, jwt, init = {}) {
	const ctx = context();
	const headers = { "cf-connecting-ip": "192.0.2.1", ...(jwt ? { "cf-access-jwt-assertion": jwt } : {}), ...init.headers };
	const res = await crm.fetch(new Request(HOST + path, { ...init, headers }), env, ctx);
	await ctx.settle();
	return res;
}
const PATHS = ["/", "/admin", "/admin/", "/admin/base.json", "/api/shell", "/api/deals", "/ui/reports.js", "/webhook", "/webhook/other", "/будь-що"];
async function refused(env, jwt, status, error, paths = PATHS) {
	for (const path of paths) {
		const res = await get(env, path, jwt);
		assert.equal(res.status, status, path);
		assert.deepEqual(await res.json(), { error }, path);
	}
}

test("без ACCESS_AUD або ACCESS_TEAM_DOMAIN — 503 і запис у лог, навіть зі справжнім токеном", async () => {
	const jwt = await token();
	for (const extra of [{ ACCESS_AUD: undefined }, { ACCESS_AUD: "" }, { ACCESS_AUD: "  " }, { ACCESS_TEAM_DOMAIN: undefined }, { ACCESS_TEAM_DOMAIN: "" }, { ACCESS_TEAM_DOMAIN: "team" }]) {
		logs.length = 0;
		await refused(setup(extra), jwt, 503, "auth_misconfigured");
		assert.match(logs.join("\n"), /auth_misconfigured/);
	}
});

test("Access не віддає ключі — 503, а не вхід", async () => { // перший запит: ключів у памʼяті ще немає
	certs = () => new Response("", { status: 500 });
	await refused(setup(), await token(), 503, "auth_unavailable", ["/api/shell"]);
	certs = () => Response.json(jwks);
});

test("без токена — 403 на всіх адресах, разом зі статикою адмінки", () => refused(setup(), null, 403, "unauthorized"));

test("підроблений, чужий і прострочений токен — 403", async () => {
	const good = await token();
	const [h, p, s] = good.split(".");
	const none = base64url.encode(JSON.stringify({ alg: "none" })) + "." + p + ".";
	const forged = h + "." + base64url.encode(JSON.stringify({ email: "evil@example.com", iss: TEAM, aud: [AUD], exp: now() + 600 })) + "." + s;
	const hmac = await new SignJWT({ email: "evil@example.com" }).setProtectedHeader({ alg: "HS256", kid: "k1" }).setIssuer(TEAM).setAudience(AUD)
		.setExpirationTime("1h").sign(new TextEncoder().encode(jwks.keys[0].n));
	const bad = {
		"не JWT": "abc", "без підпису": none, "змінений вміст": forged, "HS256 з відкритим ключем": hmac,
		"чужий ключ": await token({ key: theirs.privateKey }), "невідомий kid": await token({ kid: "k2" }),
		"чужий aud": await token({ aud: ["other"] }), "чужий iss": await token({ iss: "https://evil.cloudflareaccess.com" }),
		"прострочений": await token({ exp: now() - 60 }), "без строку дії": await token({ exp: null }),
		"ще не діє": await token({ nbf: now() + 600 }), "без імені": await token({ email: undefined }),
	};
	for (const [name, jwt] of Object.entries(bad)) {
		await test(name, () => refused(setup(), jwt, 403, "unauthorized", ["/", "/api/shell"]));
	}
});

test("справжній токен пускає, імʼя для журналу — з нього, а не із заголовків", async () => {
	const env = setup(), jwt = await token();
	assert.equal((await get(env, "/", jwt)).status, 200);
	assert.equal(await (await get(env, "/admin/", jwt)).text(), "адмінка");
	const headers = { "content-type": "application/json", "cf-access-authenticated-user-email": "evil@example.com" };
	assert.equal((await get(env, "/api/companies", jwt, { method: "POST", headers, body: '{"name":"Тест"}' })).status, 201);
	const { results } = await env.DB.prepare("SELECT actor, action, entity FROM audit_log ORDER BY id").all();
	assert.deepEqual(results, [
		{ actor: "owner@example.com", action: "login", entity: "session" },
		{ actor: "owner@example.com", action: "create", entity: "companies" },
	]);
	assert.equal((await (await get(env, "/api/shell", jwt)).json()).user, "owner@example.com");
});

test("адмінка: перенаправлення статики лишається в /admin/, а не веде в CRM", async () => {
	// так відповідає ASSETS: «*.html» — на адресу без розширення, шлях від кореня теки admin/
	const ASSETS = { fetch: async (req) => { const u = new URL(req.url); return u.pathname.endsWith(".html") ? new Response(null, { status: 307, headers: { location: u.pathname.slice(0, -5) + u.search } }) : new Response("сторінка " + u.pathname); } };
	const env = setup({ ASSETS }), jwt = await token();
	const res = await get(env, "/admin/redector.html?a=1", jwt);
	assert.equal(res.status, 307);
	assert.equal(res.headers.get("location"), "/admin/redector?a=1");
	assert.equal(await (await get(env, res.headers.get("location"), jwt)).text(), "сторінка /redector");
	assert.equal(await (await get(env, "/admin/index.html", jwt)).text(), "сторінка /");
	const away = setup({ ASSETS: { fetch: async () => new Response(null, { status: 302, headers: { location: "https://other.example/x" } }) } });
	assert.equal((await get(away, "/admin/x", jwt)).headers.get("location"), "https://other.example/x");
});

test("ключі Access беремо раз і тримаємо в памʼяті", async () => {
	network.log.length = 0;
	for (let i = 0; i < 5; i++) assert.equal((await get(setup(), "/ui/reports.js", await token())).status, 200);
	assert.deepEqual(network.log, []);
});

test("чужий сайт не пише в CRM навіть зі справжнім токеном", async () => {
	const res = await get(setup(), "/api/companies", await token(), { method: "POST", headers: { origin: "https://evil.example" }, body: '{"name":"x"}' });
	assert.equal(res.status, 403);
});

test("ліміти: понад норму — 429 з Retry-After, кожен окремо", async () => {
	const env = setup({ API_LIMIT: limiter(3), AUTH_FAIL_LIMIT: limiter(2), WEBHOOK_LIMIT: limiter(4) }), jwt = await token();
	const codes = async (count, path, ...rest) => {
		const out = [];
		for (let i = 0; i < count; i++) {
			const res = await get(env, path.replace("#", i), ...rest);
			if (res.status === 429) assert.equal(res.headers.get("retry-after"), "60");
			out.push(res.status);
		}
		return out;
	};
	assert.deepEqual(await codes(4, "/api/poll", jwt), [200, 200, 200, 429]);
	assert.deepEqual(await codes(1, "/api/shell", jwt), [200]); // інша адреса — свій лічильник
	assert.deepEqual(await codes(3, "/api/x#", null), [403, 403, 429]); // адреси різні, лічильник відмов спільний
	assert.deepEqual(await codes(1, "/api/shell", jwt), [200]); // хто увійшов, того чужі відмови не зачіпають
	assert.deepEqual(await codes(5, "/webhook/media/00000000-0000-4000-8000-00000000000#.jpeg", null), [404, 404, 404, 404, 429]);
	assert.deepEqual(await codes(1, "/webhook/telegram", null, { method: "POST", body: "{}" }), [403]); // фото не зʼїдають ліміт подій
	assert.deepEqual([...env.API_LIMIT.keys.keys()], ["192.0.2.1|/api/poll", "192.0.2.1|/api/shell"]);
});

test("вебхуки — без входу, але з власною перевіркою", async () => {
	const env = setup();
	assert.equal((await get(env, "/webhook/telegram", null, { method: "POST", body: "{}" })).status, 403);
	assert.equal((await get(env, "/webhook/instagram", null, { method: "POST", body: "{}" })).status, 403);
	assert.equal((await get(env, "/webhook/instagram?hub.mode=subscribe&hub.verify_token=x", null)).status, 403);
	assert.equal((await get(env, "/webhook/media/00000000-0000-4000-8000-000000000000.jpeg", null)).status, 404);
});
