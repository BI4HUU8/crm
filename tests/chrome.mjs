/*
 * Спільне для тестів: код із робочої теки або з коміту й справжня сторінка в Google Chrome (CHROME=шлях, якщо не google-chrome).
 * Сервера немає — файли підставляє протокол налагодження, у мережу сторінка не виходить. Годинник і Math.random зафіксовано.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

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
	const p = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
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
	process.on("exit", () => p.kill()); // тест обірвано — Chrome не лишається
	const close = async () => {
		const gone = new Promise((ok) => p.once("exit", ok));
		await send("Browser.close").catch(() => {});
		await gone;
		rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	};
	return { send, on, close };
}

/** Відкрити сторінку, файли якої дає files(шлях), і виконати expr. Помилки сторінки — у errors. */
export async function inPage(br, files, path, expr) {
	const { browserContextId } = await br.send("Target.createBrowserContext"); // чистий localStorage
	const { targetId } = await br.send("Target.createTarget", { url: "about:blank", browserContextId });
	const { sessionId } = await br.send("Target.attachToTarget", { targetId, flatten: true });
	const send = (m, p) => br.send(m, p, sessionId);
	const errors = [];
	br.on.set(sessionId, ({ method, params }) => {
		if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
		if (method !== "Fetch.requestPaused") return;
		const u = new URL(params.request.url), f = decodeURIComponent(u.pathname.slice(1));
		const body = u.origin === ORIGIN ? files(f) : null;
		send("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: body == null ? 404 : 200, responseHeaders: [{ name: "content-type", value: (MIME[extname(f)] || "text/plain") + "; charset=utf-8" }], body: Buffer.from(body ?? "").toString("base64") }).catch(() => {});
	});
	await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
	await send("Runtime.enable");
	await send("Page.enable");
	await send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const R = Date, now = R.parse("${NOW}"); Date = class extends R { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }; Math.random = () => 0.5; }` });
	await send("Page.navigate", { url: `${ORIGIN}/${path}` });
	const until = Date.now() + 20000;
	let r;
	do {
		await new Promise((ok) => setTimeout(ok, 100));
		r = await send("Runtime.evaluate", { expression: `(async () => typeof READY === "undefined" ? null : JSON.stringify(await (${expr})))()`, awaitPromise: true, returnByValue: true }).catch((e) => ({ exceptionDetails: { text: e.message } }));
	} while (!r.result?.value && !r.exceptionDetails && Date.now() < until);
	await br.send("Target.disposeBrowserContext", { browserContextId });
	br.on.delete(sessionId);
	if (r.exceptionDetails || !r.result?.value) throw new Error("Сайт не зібрано: " + (r.exceptionDetails?.exception?.description || r.exceptionDetails?.text || "сторінка не відповіла") + "\n" + errors.join("\n"));
	return { value: JSON.parse(r.result.value), errors };
}

/** Файли справжньої адмінки: index.html як є, лише в кінці його модуля — рядок tail, якому видно все всередині. */
export const adminFiles = (code, data, theme, tail) => (f) => f === "base.json" ? JSON.stringify(data) : f === "components.json" ? JSON.stringify(theme)
	: f === "index.html" ? code(f).replace(/<\/script>\s*<\/body>/, () => `${tail}\n</script>\n</body>`) : f.endsWith(".js") ? code(f) : null;
