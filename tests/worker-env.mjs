/*
 * Спільне для тестів воркерів: справжній код crm і crm-public у Node без сервера й мережі.
 * База — SQLite у памʼяті з тим самим schema.sql, вхід Cloudflare Access — токени, підписані власним ключем,
 * усі інші запити назовні — через net(url, init), який задає тест.
 */
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export const vars = {}; // env із модуля cloudflare:workers
globalThis.__workerVars = vars;
const CF = "data:text/javascript," + encodeURIComponent(
	"export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }\nexport const env = globalThis.__workerVars;");

registerHooks({
	resolve(name, ctx, next) {
		if (name === "cloudflare:workers") return { url: CF, shortCircuit: true };
		const found = next(name, ctx), copy = name.startsWith(".") && /\?copy=\d+$/.exec(ctx.parentURL || "");
		return copy ? { ...found, url: found.url + copy[0] } : found;
	},
	load: (url, ctx, next) => /\.(html|sql|ui\.js)(\?|$)/.test(url) // текстові модулі, як rules у wrangler.jsonc
		? { format: "module", shortCircuit: true, source: "export default " + JSON.stringify(readFileSync(new URL(url), "utf8")) }
		: next(url, ctx),
});

/* Щойно запущена копія воркера: усі його модулі мають власні, ще порожні змінні */
let copies = 0;
export const fresh = (file) => import(new URL("../" + file, import.meta.url).href + "?copy=" + ++copies);

/* ---------- D1 ---------- */
const plain = (v) => typeof v === "boolean" ? Number(v) : v;
class Statement {
	constructor(db, sql, args = []) { Object.assign(this, { db, sql, args }); }
	bind(...args) {
		if (args.length > 100) throw new Error("D1_ERROR: too many SQL variables"); // межа D1; у самого SQLite вона значно вища
		return new Statement(this.db, this.sql, args.map(plain));
	}
	exec() {
		const st = this.db.prepare(this.sql);
		if (st.columns().length) return { success: true, results: st.all(...this.args).map((r) => ({ ...r })) };
		return { success: true, results: [], meta: { changes: Number(st.run(...this.args).changes) } };
	}
	async all() { return this.exec(); }
	async run() { return this.exec(); }
	async first() { return this.exec().results[0] ?? null; }
}
export function d1() {
	const db = new DatabaseSync(":memory:");
	return {
		prepare: (sql) => new Statement(db, sql),
		async batch(list) {
			db.exec("BEGIN");
			try { const out = list.map((s) => s.exec()); db.exec("COMMIT"); return out; }
			catch (e) { db.exec("ROLLBACK"); throw e; }
		},
	};
}

/* ---------- Ліміт: рахує, як binding ratelimit, але без часу ---------- */
export function limiter(limit) {
	const seen = new Map();
	return { keys: seen, async limit({ key }) { seen.set(key, (seen.get(key) || 0) + 1); return { success: seen.get(key) <= limit }; } };
}

/* ---------- Контекст: settle() чекає на все, що пішло у waitUntil ---------- */
export function context() {
	const jobs = [];
	return { waitUntil: (p) => jobs.push(p), settle: async () => { while (jobs.length) await jobs.shift(); } };
}

/* ---------- Мережа: справжніх запитів немає ---------- */
export const network = { net: null, log: [] };
globalThis.fetch = async (input, init) => {
	const url = new URL(input instanceof Request ? input.url : input);
	network.log.push(url.href);
	const res = network.net && await network.net(url, init);
	if (!res) throw new TypeError("немає мережі: " + url.origin);
	return res;
};
/* Попередження воркера — у масив, щоб перевіряти їх і не засмічувати вивід */
export const logs = [];
for (const k of ["warn", "error"]) console[k] = (...a) => logs.push(a.join(" "));
