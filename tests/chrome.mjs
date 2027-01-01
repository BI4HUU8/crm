/*
 * Спільне для тестів: код із робочої теки або з коміту й справжня сторінка в Google Chrome (CHROME=шлях, якщо не google-chrome; CHROME_FLAGS — додаткові прапорці).
 * Сервера немає — файли підставляє протокол налагодження, у мережу сторінка не виходить. Годинник і Math.random зафіксовано.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { adminCsp } from "../shared.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://admin.test";
const NOW = "2026-12-23T12:00:00.000Z";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };

/* ---------- код: із робочої теки або з коміту ---------- */
export const work = (f) => (existsSync(join(ROOT, "admin", f)) ? readFileSync(join(ROOT, "admin", f), "utf8") : null);
export const commit = (ref) => (f) => {
	try { return execFileSync("git", ["show", `${ref}:admin/${f}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; }
};

/* ---------- Chrome ---------- */
export async function chrome() {
	const dir = mkdtempSync(join(tmpdir(), "generator-"));
	const p = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", ...(process.env.CHROME_FLAGS || "").split(" ").filter(Boolean), "about:blank"], { detached: true, stdio: ["ignore", "ignore", "pipe"] }); // своя група: вбиваємо разом із дочірніми процесами
	const url = await new Promise((ok, no) => {
		let s = "";
		p.stderr.on("data", (b) => { const m = /ws:\/\/\S+/.exec((s += b)); if (m) ok(m[0]); });
		p.on("error", no);
		p.on("exit", () => no(new Error("Chrome не запустився:\n" + s)));
	});
	const ws = new WebSocket(url);
	await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
	let id = 0;
	const wait = new Map(), on = new Map();
	ws.onmessage = ({ data }) => {
		const m = JSON.parse(data);
		if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
		else on.get(m.sessionId)?.(m);
	};
	const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
	// тест упав чи обірваний — не лишаються ні Chrome, ні його тимчасова тека (у live-системі вона займає памʼять)
	const clean = () => { try { process.kill(-p.pid, "SIGKILL"); } catch {} rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
	process.on("exit", clean);
	for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.once(sig, () => process.exit(code)); // без цього сигнал минає "exit"
	const close = async () => {
		const gone = new Promise((ok) => p.once("exit", ok));
		await send("Browser.close").catch(() => {});
		await gone;
		rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	};
	return { send, on, close };
}

/** Вкладка з чистим localStorage (або з памʼяттю вкладки same — як сусідня вкладка того самого браузера). files(шлях) дає файли адмінки;
 * net(запит) — відповіді решти адрес: { status, body, headers }, { fail: true } — звʼязок обірвався, або null (404). open(шлях) — перейти, run(вираз) — виконати, коли сторінка готова. */
export async function newTab(br, files, { net = () => null, same } = {}) {
	const browserContextId = same?.browserContextId || (await br.send("Target.createBrowserContext")).browserContextId;
	const { targetId } = await br.send("Target.createTarget", { url: "about:blank", browserContextId });
	const { sessionId } = await br.send("Target.attachToTarget", { targetId, flatten: true });
	const send = (m, p) => br.send(m, p, sessionId);
	const errors = [];
	br.on.set(sessionId, async ({ method, params }) => {
		if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
		if (method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
		if (method !== "Fetch.requestPaused") return;
		const u = new URL(params.request.url), f = decodeURIComponent(u.pathname.slice(1));
		let status = 200, body = null, type = MIME[extname(f)] || (extname(f) ? "text/plain" : "text/html"), extra = {};
		if (u.origin === ORIGIN) body = files(f);
		if (body != null) { if (f === "index.html") extra = { "content-security-policy": await adminCsp(body, ORIGIN + "/") }; } // файл адмінки; CSP — той самий, що дає worker.js
		else if (params.request.method === "OPTIONS") body = ""; // CORS: дозвіл на запит із токеном
		else { const r = await net({ url: u, method: params.request.method, body: params.request.postData }); if (r?.fail) return send("Fetch.failRequest", { requestId: params.requestId, errorReason: "InternetDisconnected" }).catch(() => {}); if (r) { status = r.status || 200; type = r.type || "application/json"; body = r.body; extra = r.headers || {}; } }
		send("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: body == null ? 404 : status, responseHeaders: [{ name: "content-type", value: type + "; charset=utf-8" }, { name: "access-control-allow-origin", value: "*" }, { name: "access-control-allow-headers", value: "*, Authorization" }, { name: "access-control-allow-methods", value: "*" }, { name: "access-control-expose-headers", value: "Retry-After, X-RateLimit-Remaining, X-RateLimit-Reset" }, ...Object.entries(extra).map(([name, value]) => ({ name, value: String(value) }))], body: Buffer.from(body ?? "").toString("base64") }).catch(() => {});
	});
	await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
	await send("Runtime.enable");
	await send("Page.enable");
	await send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const R = Date, now = R.parse("${NOW}"); Date = class extends R { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }; Math.random = () => 0.5; }` });
	/** Чекає, доки умова ready стане правдою (навіть якщо сторінка тим часом переходить на іншу адресу), і виконує вираз. */
	const run = async (expr, ready = 'typeof READY !== "undefined"') => {
		const until = Date.now() + 20000;
		let r;
		do {
			await new Promise((ok) => setTimeout(ok, 100));
			r = await send("Runtime.evaluate", { expression: `(async () => !(${ready}) ? null : JSON.stringify({ v: await (${expr}) }))()`, awaitPromise: true, returnByValue: true }).catch((e) => ({ exceptionDetails: { text: e.message } }));
		} while (!r.result?.value && (!r.exceptionDetails || /context was destroyed|navigated/i.test(r.exceptionDetails.text)) && Date.now() < until);
		if (r.exceptionDetails || !r.result?.value) throw new Error((r.exceptionDetails?.exception?.description || r.exceptionDetails?.text || "сторінка не відповіла") + "\n" + errors.join("\n"));
		return JSON.parse(r.result.value).v;
	};
	return {
		browserContextId, errors, run, send,
		open: (path) => send("Page.navigate", { url: `${ORIGIN}/${path}` }),
		close: async () => { await (same ? br.send("Target.closeTarget", { targetId }) : br.send("Target.disposeBrowserContext", { browserContextId })); br.on.delete(sessionId); },
	};
}
/** Відкрити сторінку в чистій вкладці й виконати expr. Помилки сторінки — у errors. */
export async function inPage(br, files, path, expr) {
	const tab = await newTab(br, files);
	await tab.open(path);
	try {
		return { value: await tab.run(expr), errors: tab.errors };
	} catch (e) {
		throw new Error("Сайт не зібрано: " + e.message);
	} finally {
		await tab.close();
	}
}

/** Файли справжньої адмінки: index.html як є, лише в кінці його модуля — рядок tail, якому видно все всередині. */
export const adminFiles = (code, data, theme, tail) => (f) => f === "base.json" ? JSON.stringify(data) : f === "components.json" ? JSON.stringify(theme)
	: ["starter.json", "kinds.json", "designs.json", "ig-words.json"].includes(f) ? code(f) : f === "index.html" ? code(f).replace(/<\/script>\s*<\/body>/, () => `${tail}\n</script>\n</body>`) : f.endsWith(".js") ? code(f) : null;
