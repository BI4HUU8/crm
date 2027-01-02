/*
 * Спільне для тестів інтерфейсу CRM: справжній воркер і справжній index.html у Google Chrome (chrome.mjs), база — у памʼяті.
 * net.other(url, init) — відповідь на решту запитів назовні (Нова Пошта тощо).
 */
import { d1, limiter, context, network, fresh } from "./worker-env.mjs";
import { chrome, newTab } from "./chrome.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const TEAM = "https://team.cloudflareaccess.com", HOST = "https://admin.test"; // адреса вкладки в chrome.mjs
const keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" })
	.setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);

export const net = { other: () => null };
network.net = async (url, init) => url.host === "team.cloudflareaccess.com" ? Response.json({ keys: [jwk] }) : net.other(url, init);

export const result = { bad: 0 };
export const ok = (name, good, got) => { if (!good) result.bad++; console.log((good ? "✔ " : "✖ ") + name + (good ? "" : "\n   " + JSON.stringify(got))); };

const DELIVERY = { name: "Оля Коваль", phone: "0501112233", method: "Нова Пошта — відділення", type: "np_branch", city: "Умань", region: "Черкаська обл.", cityRef: "city-1", branch: "Відділення №3: вул. Тестова, 1", branchRef: "wh-3" };
export async function site(mode) {
	const DB = d1(), crm = (await fresh("worker.js")).default; // своя копія воркера: у спільній базу вже вважали б готовою
	const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", PUBLIC_ORIGIN: "https://pub.test", NOVA_POSHTA: mode, DB, API_LIMIT: limiter(1e9) };
	const call = async (method, path, body, headers = {}) => {
		const ctx = context();
		const res = await crm.fetch(new Request(HOST + path, { method, headers: { "cf-access-jwt-assertion": jwt, "cf-connecting-ip": "192.0.2.1", ...headers }, body: body || undefined }), env, ctx);
		const text = await res.text();
		await ctx.settle();
		return { status: res.status, type: (res.headers.get("content-type") || "").split(";")[0], body: text, headers: res.headers.get("content-security-policy") ? { "content-security-policy": res.headers.get("content-security-policy") } : {} };
	};
	const api = async (method, path, body) => { const r = await call(method, path, body && JSON.stringify(body)); return { status: r.status, body: JSON.parse(r.body) }; };
	const rows = async (sql) => (await DB.prepare(sql).all()).results;
	const cron = async () => { const ctx = context(); await crm.scheduled({}, env, ctx); await ctx.settle(); };
	await api("GET", "/api/shell");
	const contact = (await api("POST", "/api/contacts", { first_name: "Оля", last_name: "Коваль", phone: "0501112233" })).body;
	const deal = (await api("POST", "/api/deals", { title: "Фара", amount: 900, contact_id: contact.id, delivery: DELIVERY })).body;
	return { call, api, rows, cron, deal, DB };
}
export const br = await chrome();
/* Розділи «Налаштувань» у CRM згорнуто, а тести читають їхній текст і ставлять у них курсор, тож тут їх розгорнуто. folded — як у власника */
const FOLDS = ["general", "svc", "auto", "np", "np_sender", "tg", "msg", "msg_order", "msg_texts", "msg_tg", "msg_ig", "stages"];
export async function page(s, folded = false) {
	const tab = await newTab(br, () => null, { net: ({ url, method, body }) => s.call(method, url.pathname + url.search, body) });
	await tab.open("");
	const run = (expr) => tab.run(expr, 'typeof state !== "undefined" && state.ready && !state.loading');
	if (!folded) await run(`(Object.assign(state.folds, ${JSON.stringify(Object.fromEntries(FOLDS.map((k) => [k, true])))}), 1)`);
	const until = (cond) => run(`(async () => { for (let i = 0; i < 60; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
	const go = (name) => run(`(() => { document.querySelector('#nav [data-tab="${name}"]').click(); return document.querySelector("#view").innerText; })()`);
	return { tab, run, until, go };
}
/* Повільна й обірвана мережа у вкладці та короткі помічники для перевірок. Повертає js(код): код виконується на сторінці, там є await і return.
   lag — затримка запиту, мс; down — звʼязку немає; lose — обірвати один запит, у «МЕТОД адреса» якого є цей шматок (з методом, якщо таку саму адресу читає фонове оновлення); broken — на такі відповідати збоєм бази; posts — скільки POST пішло */
export async function tools(p) {
	const js = (code) => p.run(`(async () => { ${code} })()`);
	await js(`const real = window.fetch;
		Object.assign(window, { lag: 5, down: false, lose: "", broken: "", posts: 0,
			one: (q) => document.querySelector(q), text: (q) => one(q)?.innerText ?? "", toasts: () => [...document.querySelectorAll(".toast")].map((t) => t.textContent),
			rest: (ms) => new Promise((r) => setTimeout(r, ms)), till: async (f) => { for (let i = 0; i < 80; i++) { if (f()) return true; await rest(25); } return false; },
			put: (q, v) => { const el = one(q); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, pick: (el, v) => { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); } });
		window.fetch = async (url, init) => {
			const path = (init?.method || "GET") + " " + url;
			if (init?.method === "POST") posts++;
			await rest(lag);
			if (down) throw new TypeError("обрив");
			if (lose && path.includes(lose)) { lose = ""; throw new TypeError("обрив"); }
			return broken && path.includes(broken) ? Response.json({ error: "збій бази" }, { status: 500 }) : real(url, init);
		};`);
	return js;
}
