/* Підробка GitHub і складу CRM у памʼяті — для тестів адмінки (sites.mjs, editing.mjs). */
import { createHash } from "node:crypto";

const sha1 = (b) => createHash("sha1").update(b).digest("hex");
export const blobSha = (b) => sha1(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b]));

/** Стільки GitHub, скільки треба адмінці: репозиторії, гілки, коміти, файли. canCreate — чи має токен право створювати репозиторії. */
export function gitHub({ login = "me", canCreate = true } = {}) {
	const repos = new Map(), blobs = new Map(), trees = new Map(), commits = new Map(), log = [];
	const G = { log, reads: [], canCreate, crm: [], crmGot: [], date: "2026-12-20T10:00:00Z", dates: {} }; // log — записи, reads — прочитані файли, date — коли був останній коміт, dates — те саме для окремого репозиторію
	const blob = (b) => { const s = blobSha(b); blobs.set(s, b); return s; };
	const commit = (r, branch, files, parents) => {
		const tree = sha1(JSON.stringify([...files]) + log.length), sha = sha1("c" + tree + parents);
		trees.set(tree, files); commits.set(sha, { tree, parents, message: "" }); r.refs.set(branch, sha);
		return sha;
	};
	G.create = (name, files, branch = "main") => {
		const r = { name, private: false, refs: new Map() };
		repos.set(name.toLowerCase(), r);
		if (files) commit(r, branch, new Map(Object.entries(files).map(([p, t]) => [p, blob(Buffer.from(t))])), []);
		return r;
	};
	const filesOf = (r, branch) => trees.get(commits.get(r.refs.get(branch))?.tree);
	G.has = (name) => repos.has(name.toLowerCase());
	G.files = (name, branch = "main") => [...(filesOf(repos.get(name.toLowerCase()), branch) || new Map()).keys()].sort();
	G.text = (name, path, branch = "main") => { const s = filesOf(repos.get(name.toLowerCase()), branch)?.get(path); return s ? blobs.get(s).toString() : null; };
	G.json = (...a) => JSON.parse(G.text(...a));
	/** Чийсь коміт поза адмінкою. */
	G.write = (name, path, text, branch = "main") => { const r = repos.get(name.toLowerCase()); commit(r, branch, new Map(filesOf(r, branch)).set(path, blob(Buffer.from(text))), [r.refs.get(branch)]); };
	/** Затримати наступний запит "МЕТОД шлях": reached — він прийшов, виклик — відпустити. */
	const holds = [];
	G.pause = (what) => { let go, came; const hold = { what, free: new Promise((r) => (go = r)) }; go.reached = new Promise((r) => (came = r)); hold.came = came; holds.push(hold); return go; };
	/** Обмежити запити: G.limits.push({ what: "МЕТОД шлях", times, headers }) — стільки разів відповісти 403, як це робить GitHub. */
	G.limits = [];
	/** Мережа зникла: G.offline = true — до GitHub нічого не доходить; G.lose("МЕТОД шлях") — наступний такий запит дійде, а відповідь загубиться. */
	G.offline = false;
	const lost = [];
	G.lose = (what) => lost.push(what);
	G.net = async (q) => {
		if (G.offline && q.url.host === "api.github.com") return { fail: true };
		const r = await answer(q), i = lost.indexOf(`${q.method} ${decodeURIComponent(q.url.pathname)}`);
		return i < 0 ? r : (lost.splice(i, 1), { fail: true });
	};
	const J = (body, status = 200) => ({ status, body: JSON.stringify(body) });
	const err = (status, message) => J({ message }, status);
	const answer = async ({ url, method, body }) => {
		const i = holds.findIndex((h) => h.what === `${method} ${decodeURIComponent(url.pathname)}`);
		if (i >= 0) { const [h] = holds.splice(i, 1); h.came(); await h.free; }
		if (url.pathname === "/api/catalog" && G.crmDown) return J({ error: "збій" }, 500);
		if (url.pathname === "/api/catalog") { // склад CRM: спільний для всіх сайтів, які до неї підключено
			const got = method === "POST" ? JSON.parse(body).products : [];
			G.crmGot.push(...got);
			// G.crmStore — склад справді записує товари, як у CRM; без нього лише каже, що отримав
			const added = G.crmStore ? got.filter((p) => !G.crm.some((r) => r.slug === p.slug)).map((p) => p.slug) : [];
			const conflicts = []; // залишок наявного — лише коли в CRM досі той, що бачив відправник (expected_stock), як у catalog.js
			if (G.crmStore) for (const { expected_stock: seen, stock, ...p } of got) {
				const r = G.crm.find((x) => x.slug === p.slug);
				if (!r) { G.crm.push({ stock: stock ?? 0, min_stock: 0, track: 1, ...p }); continue; }
				Object.assign(r, p);
				if (seen !== undefined && r.stock === seen) r.stock = stock; else if (seen !== undefined && r.stock !== stock) conflicts.push({ slug: r.slug, expected: seen, actual: r.stock });
			}
			return { body: JSON.stringify(method !== "POST" ? { products: G.crm, renamed: G.renamed } : { products: G.crmStore ? G.crm.filter((r) => got.some((p) => p.slug === r.slug)) : [], added, conflicts }) };
		}
		if (url.host === "raw.githubusercontent.com") { log.push(`RAW ${url.pathname}`); return null; }
		if (url.host !== "api.github.com") return null;
		const p = decodeURIComponent(url.pathname), d = body ? JSON.parse(body) : null;
		if (method !== "GET") log.push(`${method} ${p}`);
		const lim = G.limits.find((l) => l.times > 0 && l.what === `${method} ${p}`);
		if (lim) { lim.times--; return { ...err(403, "You have exceeded a secondary rate limit."), headers: lim.headers }; }
		if (p === "/user") return J({ login });
		if (p === "/user/repos") {
			if (!G.canCreate) return err(403, "Resource not accessible by personal access token");
			const r = G.create(`${login}/${d.name}`); r.private = d.private;
			return J({ full_name: r.name, default_branch: "main", private: r.private }, 201);
		}
		const m = /^\/repos\/([^/]+\/[^/]+)(?:\/(.*))?$/.exec(p), r = m && repos.get(m[1].toLowerCase());
		if (!r) return err(404, "Not Found");
		const [, , rest = ""] = m, empty = !r.refs.size;
		if (!rest) return J({ full_name: r.name, default_branch: "main", private: r.private, permissions: { push: true } });
		let x;
		if ((x = /^contents\/(.+)$/.exec(rest))) {
			if (method === "PUT") { const f = new Map(filesOf(r, d.branch) || []); f.set(x[1], blob(Buffer.from(d.content, "base64"))); commit(r, d.branch, f, []); return J({}, 201); }
			G.reads.push(p);
			const s = filesOf(r, url.searchParams.get("ref"))?.get(x[1]);
			return s ? { type: "application/octet-stream", body: blobs.get(s) } : err(404, "Not Found");
		}
		if (rest.startsWith("git/") && empty) return err(409, "Git Repository is empty.");
		if ((x = /^git\/ref\/heads\/(.+)$/.exec(rest))) return r.refs.has(x[1]) ? J({ object: { sha: r.refs.get(x[1]) } }) : err(404, "Not Found");
		if ((x = /^git\/commits\/(\w+)$/.exec(rest))) return J({ sha: x[1], tree: { sha: commits.get(x[1]).tree } });
		if ((x = /^git\/trees\/(\w+)$/.exec(rest))) { const f = trees.get(x[1]) || trees.get(commits.get(x[1])?.tree); return J({ tree: [...f].map(([path, sha]) => ({ path, sha, type: "blob", size: blobs.get(sha).length })) }); }
		if (rest === "git/blobs") return J({ sha: blob(Buffer.from(d.content, d.encoding === "base64" ? "base64" : "utf8")) }, 201);
		if (rest === "git/trees") {
			const f = new Map(trees.get(d.base_tree) || []);
			for (const e of d.tree) e.sha === null ? f.delete(e.path) : f.set(e.path, e.sha || blob(Buffer.from(e.content)));
			const sha = sha1(JSON.stringify([...f])); trees.set(sha, f);
			return J({ sha }, 201);
		}
		if (rest === "git/commits") { const sha = sha1(JSON.stringify(d) + log.length); commits.set(sha, { tree: d.tree, parents: d.parents, message: d.message }); return J({ sha }, 201); }
		if (rest === "git/refs") { r.refs.set(d.ref.replace("refs/heads/", ""), d.sha); return J({}, 201); }
		if ((x = /^git\/refs\/heads\/(.+)$/.exec(rest))) return commits.get(d.sha).parents[0] === r.refs.get(x[1]) ? (r.refs.set(x[1], d.sha), J({})) : err(422, "Update is not a fast forward");
		if (rest === "commits" && !r.refs.has(url.searchParams.get("sha"))) return err(404, "Not Found"); // гілки ще немає
		if (rest === "commits") { // історія гілки, новіші першими; дата — спільна для всіх
			const list = [];
			for (let sha = r.refs.get(url.searchParams.get("sha")); sha && list.length < (Number(url.searchParams.get("per_page")) || 30); sha = commits.get(sha).parents[0]) list.push({ sha, commit: { message: commits.get(sha).message, committer: { date: G.dates[r.name] || G.date } } });
			return J(list);
		}
		return err(404, "Not Found");
	};
	return G;
}
