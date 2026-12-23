/*
 * Кілька сайтів в одній адмінці: перемикач, окремі чернетки, «Новий сайт» і захист від запису в чужий сайт.
 *
 *   node tests/sites.mjs
 *
 * Справжня адмінка з робочої теки в Google Chrome (див. chrome.mjs), а замість GitHub — його підробка в памʼяті (gitHub):
 * у мережу нічого не йде, справжні репозиторії не змінюються.
 */
import { createHash } from "node:crypto";
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const sha1 = (b) => createHash("sha1").update(b).digest("hex");
const blobSha = (b) => sha1(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b]));

/** Стільки GitHub, скільки треба адмінці: репозиторії, гілки, коміти, файли. canCreate — чи має токен право створювати репозиторії. */
function gitHub({ login = "me", canCreate = true } = {}) {
	const repos = new Map(), blobs = new Map(), trees = new Map(), commits = new Map(), log = [];
	const G = { log, canCreate, crm: [], crmGot: [] };
	const blob = (b) => { const s = blobSha(b); blobs.set(s, b); return s; };
	const commit = (r, branch, files, parents) => {
		const tree = sha1(JSON.stringify([...files]) + log.length), sha = sha1("c" + tree + parents);
		trees.set(tree, files); commits.set(sha, { tree, parents }); r.refs.set(branch, sha);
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
	const J = (body, status = 200) => ({ status, body: JSON.stringify(body) });
	const err = (status, message) => J({ message }, status);
	G.net = ({ url, method, body }) => {
		if (url.pathname === "/api/catalog") { // склад CRM: спільний для всіх сайтів, які до неї підключено
			if (method === "POST") G.crmGot.push(...JSON.parse(body).products);
			return { body: JSON.stringify(method === "POST" ? { products: [] } : { products: G.crm }) };
		}
		if (url.host === "raw.githubusercontent.com") { log.push(`RAW ${url.pathname}`); return null; }
		if (url.host !== "api.github.com") return null;
		const p = decodeURIComponent(url.pathname), d = body ? JSON.parse(body) : null;
		if (method !== "GET") log.push(`${method} ${p}`);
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
		if (rest === "git/commits") { const sha = sha1(JSON.stringify(d) + log.length); commits.set(sha, { tree: d.tree, parents: d.parents }); return J({ sha }, 201); }
		if (rest === "git/refs") { r.refs.set(d.ref.replace("refs/heads/", ""), d.sha); return J({}, 201); }
		if ((x = /^git\/refs\/heads\/(.+)$/.exec(rest))) return commits.get(d.sha).parents[0] === r.refs.get(x[1]) ? (r.refs.set(x[1], d.sha), J({})) : err(422, "Update is not a fast forward");
		if (rest === "commits" && !r.refs.has(url.searchParams.get("sha"))) return err(404, "Not Found"); // гілки ще немає
		if (rest === "commits") return J([{ commit: { committer: { date: "2026-12-20T10:00:00Z" } } }]);
		return err(404, "Not Found");
	};
	return G;
}

/* ---------- два сайти: «Магазин А» (його дані лежать і поруч з адмінкою) і «Магазин Б» ---------- */
const base = JSON.parse(work("base.json")), comp = work("components.json");
const site = (title, github) => { const d = structuredClone(base); d.site.title = title; d.site.crmUrl = d.site.orderApiUrl = ""; d.revisions = {}; d.admin = { github }; return d; };
const GA = { repo: "me/crm", branch: "main", dir: "admin", siteRepo: "me/shop-a", siteBranch: "main", mirror: false };
const GB = { repo: "me/site-b", branch: "main", dir: "", siteRepo: "me/shop-b", siteBranch: "main" };
const A = site("Магазин А", GA), B = site("Магазин Б", GB);
const world = (o) => {
	const G = gitHub(o);
	G.create("me/crm", { "admin/base.json": JSON.stringify(A), "admin/components.json": comp, "worker.js": "// CRM" });
	G.create("me/site-b", { "base.json": JSON.stringify(B), "components.json": comp });
	G.create("me/shop-a", { "index.html": "А" }); G.create("me/shop-b", { "index.html": "Б" });
	return G;
};
const TAIL = `globalThis.READY = { D, S, Store, Sites, GH, CRM, crmAuth, render, saveAll, deployGitHub, buildSite, validateSite, mediaRefs, siteClash, crmAutoSync, openPagePreview, dataKey, pubKey, parseKey };`;
const admin = adminFiles(work, A, JSON.parse(comp), TAIL);
const files = (f) => (f === "starter.json" ? work(f) : admin(f));

const out = [];
const ok = (name, x, more = "") => out.push([!!x, name, x ? "" : JSON.stringify(more)?.slice(0, 400)]);
const AKEY = "me/crm/admin", BKEY = "me/site-b";
const LIST = JSON.stringify({ last: AKEY, list: [{ name: "Магазин А", github: GA }, { name: "Магазин Б", github: GB }] });
/** Вкладка, де localStorage уже має store (ключ → рядок). */
async function tab(br, G, store, path = "index.html", same) {
	const t = await newTab(br, (f) => (f === "blank.html" ? "<!doctype html>" : files(f)), { net: G.net, same });
	await t.open("blank.html");
	await t.run(`Object.entries(${JSON.stringify(store || {})}).forEach(([k, v]) => localStorage.setItem(k, v))`, 'location.pathname === "/blank.html"');
	await t.open(path);
	t.on = (key, expr) => t.run(expr, `typeof READY !== "undefined" && READY.Sites.key === ${JSON.stringify(key)}`);
	return t;
}
const TOKEN = { "admin:github:token": "t" };
const edit = (title) => `(READY.D.site.title = ${JSON.stringify(title)}, READY.Store.touch("base"), 1)`;
const STATE = `({ title: READY.D.site.title, dirty: READY.Store.dirtyAny, repo: READY.GH.repo, siteRepo: READY.GH.siteRepo, url: location.search, stale: !!document.getElementById("stale-draft"), name: document.getElementById("site-name")?.textContent, restored: READY.Store.restored })`;
const click = (sel) => `(document.querySelector(${JSON.stringify(sel)}).click(), 1)`;
const typeIn = (id, v) => `(() => { const e = document.getElementById(${JSON.stringify(id)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`;
const message = (t) => t.run(`document.getElementById("site-msg").textContent`, `!document.getElementById("site-go").disabled && document.getElementById("site-msg")?.textContent && !READY.S.siteBusy`);

const TESTS = [
	async function перехідЗіСтароїВерсії(br) {
		const G = world(), draft = structuredClone(A);
		draft.site.title = "Стара чернетка";
		const shaA = blobSha(Buffer.from(JSON.stringify(A)));
		const t = await tab(br, G, { ...TOKEN, "admin:storage": "github", "admin:github": JSON.stringify(GA), "admin:crm:token": "crm-1", "admin:draft:v1": JSON.stringify({ ts: 1, from: { base: shaA }, base: draft }) });
		const s = await t.on(AKEY, STATE);
		ok("перехід: старий сайт став першим у списку", s.repo === "me/crm" && s.url === "?site=me/crm/admin", s);
		ok("перехід: незбережена чернетка лишилась його чернеткою", s.title === "Стара чернетка" && s.dirty && s.restored, s);
		const ls = await t.run("Object.keys(localStorage).sort()");
		ok("перехід: спільних ключів більше немає", !ls.some((k) => ["admin:draft:v1", "admin:crm:token"].includes(k)) && ls.includes(`admin:site:${AKEY}:draft`), ls);
		ok("перехід: токен складу перейшов до сайту", await t.run(`READY.crmAuth.token === "crm-1"`));
		return t;
	},
	async function чернеткиНеЗмішуються(br) {
		const G = world(), t = await tab(br, G, { ...TOKEN, "admin:sites": LIST });
		await t.on(AKEY, edit("А змінено"));
		await t.run(click(".site-switch"));
		const menu = await t.run(`[...document.querySelectorAll("#dropdown > *")].map((x) => x.textContent.trim() + "|" + (x.getAttribute("href") || ""))`);
		ok("меню: обидва сайти, «Новий сайт» і позначка незбереженого", menu[0] === "Магазин А не збережено|/index.html?site=me/crm/admin" && menu[1] === "Магазин Б|/index.html?site=me/site-b" && menu.some((x) => x.startsWith("Новий сайт|#/sites/new")), menu);
		await t.run(click('#dropdown a[href$="site=me/site-b"]')); // одразу після правки: 0,4 с до запису чернетки ще не минуло
		const b = await t.on(BKEY, STATE);
		ok("Б: відкрились власні дані, чернетку А не запропоновано", b.title === "Магазин Б" && !b.dirty && !b.stale && !b.restored && b.name === "Магазин Б", b);
		await t.run(edit("Б змінено"));
		await t.run("READY.saveAll()");
		ok("Б: збереження пише лише в його репозиторій", G.json("me/site-b", "base.json").site.title === "Б змінено" && G.json("me/crm", "admin/base.json").site.title === "Магазин А" && !G.log.some((x) => x.includes("/me/crm")), G.log);
		ok("Б: після збереження чернетки немає, а чернетка А ціла", await t.run(`localStorage.getItem("admin:site:me/site-b:draft") === null && !!localStorage.getItem("admin:site:me/crm/admin:draft")`));
		await t.open(`index.html?site=${AKEY}`);
		const a = await t.on(AKEY, STATE);
		ok("А: чернетка чекала на своєму сайті", a.title === "А змінено" && a.dirty && !a.stale, a);
		return t;
	},
	async function двіВкладки(br) {
		const G = world(), one = await tab(br, G, { ...TOKEN, "admin:sites": LIST });
		await one.on(AKEY, "1");
		const two = await tab(br, G, null, `index.html?site=${BKEY}`, one);
		await two.on(BKEY, edit("Б з другої вкладки"));
		await one.run(edit("А з першої вкладки"));
		await one.run("READY.saveAll()"); await two.run("READY.saveAll()");
		ok("вкладки: кожна зберігає у свій сайт", G.json("me/crm", "admin/base.json").site.title === "А з першої вкладки" && G.json("me/site-b", "base.json").site.title === "Б з другої вкладки");
		await one.run("(setTimeout(() => location.reload()), 1)");
		await new Promise((r) => setTimeout(r, 300));
		ok("вкладки: оновлення сторінки не перемикає сайт", (await one.on(AKEY, STATE)).title === "А з першої вкладки");
		await two.close();
		return one;
	},
	async function новийСайт(br) {
		const G = world(), t = await tab(br, G, { ...TOKEN, "admin:sites": LIST });
		await t.on(AKEY, edit("А не збережено"));
		await t.run(`(location.hash = "#/sites/new", 1)`);
		await t.run(typeIn("sf-name", 'Дім "Тепло" & \\ko'), `document.getElementById("sf-name")`);
		ok("новий: назву репозиторію підказано", (await t.run(`document.getElementById("sf-repo").value`)) === "me/dim-teplo-ko", await t.run(`document.getElementById("sf-repo").value`));
		await t.run(typeIn("sf-tagline", "Пледи й подушки"));
		await t.run(click("#site-go"));
		const s = await t.on("me/dim-teplo-ko", STATE), d = G.json("me/dim-teplo-ko", "base.json");
		ok("новий: репозиторій створено, у ньому дані й компоненти", G.files("me/dim-teplo-ko").join() === "README.md,base.json,components.json" && G.text("me/dim-teplo-ko", "components.json") === JSON.stringify(JSON.parse(comp)), G.files("me/dim-teplo-ko"));
		ok("новий: відкрито саме його, без чужої чернетки", s.title === 'Дім "Тепло" & \\ko' && !s.dirty && !s.stale && s.siteRepo === "me/dim-teplo-ko", s);
		const state = () => t.run(`document.querySelector("#main .card").textContent.replace(/\\s+/g, " ")`, `READY.Sites.key === "me/dim-teplo-ko" && /опубл/.test(document.querySelector("#main .card")?.textContent) && !/перевіряю|Публікую/.test(document.querySelector("#main .card").textContent)`);
		const st = await state();
		ok("новий: на головній «ще не опубліковано»", st.includes("ще не опубліковано") && !st.includes("після публікації"), st);
		ok("новий: налаштування публікації власні, CRM не підключено", d.admin.github.siteBranch === "gh-pages" && !d.site.crmUrl && !d.site.orderApiUrl && !(await t.run("READY.CRM.ready()")), d.admin);
		ok("новий: нічого з чужого магазину", !/Auto Save|be4huu|запчаст|Lexus|Nissan|media\/|\{\{/i.test(JSON.stringify({ ...d, blockTypes: [], site: { ...d.site, texts: {} } })));
		ok("новий: запуск не робить його незбереженим і схема повна", await t.run(`JSON.stringify(READY.D) === READY.Store.saved.base`));
		const v = await t.run("READY.validateSite().map((x) => x.msg)");
		ok("новий: перевірка вмісту просить лише URL сайту", v.length === 1 && v[0].includes("URL сайту"), v);
		const built = await t.run(`(() => { const f = READY.buildSite(); return { names: f.map(([p]) => p), home: f.find(([p]) => p === "index.html")[1], refs: READY.mediaRefs(f) }; })()`);
		ok("новий: сайт збирається з каталогом і кошиком, чернетки не потрапили", ["index.html", "shop/index.html", "shop/pryklad-tovaru/index.html", "shop/category/pryklad-katehorii/index.html", "cart/index.html"].every((x) => built.names.includes(x)) && !built.names.some((x) => /^(contact|pro-nas|privacy)/.test(x)), built.names);
		ok("новий: назва й слоган на головній, битих картинок немає", built.home.includes("Дім &quot;Тепло&quot; &amp; \\ko") && built.home.includes("Пледи й подушки") && !built.refs.length, built.refs);
		await t.run("READY.deployGitHub()");
		ok("новий: публікація — у його gh-pages, магазин А не зачеплено", G.files("me/dim-teplo-ko", "gh-pages").includes("index.html") && G.files("me/dim-teplo-ko").length === 3 && G.text("me/shop-a", "index.html") === "А", G.log.slice(-6));
		const pub = await state();
		ok("новий: після публікації — «усе опубліковано»", pub.includes("усе опубліковано"), pub);
		const list = await t.run("READY.Sites.list.map((x) => x.name)");
		ok("новий: у списку три сайти", list.length === 3 && list[2] === 'Дім "Тепло" & \\ko', list);
		await t.open(`index.html?site=${AKEY}`);
		ok("новий: чернетка А ціла", (await t.on(AKEY, STATE)).title === "А не збережено");
		return t;
	},
	async function новийСайтВідмови(br) {
		const G = world({ canCreate: false }), t = await tab(br, G, { ...TOKEN, "admin:sites": LIST }, "index.html#/sites/new");
		await t.on(AKEY, "1");
		const attempt = async (repo, siteRepo = "") => {
			const n = G.log.length;
			await t.run(`(() => { document.getElementById("site-msg").textContent = ""; for (const [k, v] of [["name", "Новий"], ["repo", ${JSON.stringify(repo)}], ["siteRepo", ${JSON.stringify(siteRepo)}]]) { const e = document.getElementById("sf-" + k); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); } document.getElementById("site-go").click(); return 1; })()`);
			return { msg: await message(t), wrote: G.log.slice(n).filter((x) => x !== "POST /user/repos") };
		};
		let r = await attempt("me/novyi");
		ok("відмови: без права створювати — покрокова підказка", r.msg.includes("не дозволено створити") && r.msg.includes("Repository access") && !r.wrote.length && !G.has("me/novyi"), r);
		for (const [repo, siteRepo, part] of [["me/site-b", "", "уже є в списку"], ["me/shop-a", "", "публікується сайт «Магазин А»"], ["me/zovsim-novyi", "me/shop-a", "«Магазин А»"], ["me/zovsim-novyi", "me/crm", "«Магазин А»"], ["novyi", "", "власник/назва"]]) {
			r = await attempt(repo, siteRepo);
			ok(`відмови: дані ${repo}${siteRepo ? `, сайт ${siteRepo}` : ""}`, r.msg.includes(part) && !r.wrote.length, r);
		}
		G.create("me/chuzhyi", { "base.json": "{}", "components.json": "{}" });
		r = await attempt("me/chuzhyi");
		ok("відмови: репозиторій, де вже є дані сайту, не перезаписується", r.msg.includes("уже є дані сайту") && !r.wrote.length && G.text("me/chuzhyi", "base.json") === "{}", r);
		G.create("me/novyi"); // власник створив порожній репозиторій сам
		await attempt("me/novyi").catch(() => {});
		ok("відмови: порожній репозиторій, створений вручну, підходить", (await t.on("me/novyi", STATE)).title === "Новий" && G.files("me/novyi").includes("base.json"));
		return t;
	},
	async function скопійованийСайт(br) {
		const G = world();
		G.create("me/copy", { "base.json": JSON.stringify(A), "components.json": comp }); // копія даних А разом із його налаштуваннями публікації
		const t = await tab(br, G, { ...TOKEN, "admin:sites": LIST }, "index.html#/sites/add");
		await t.on(AKEY, typeIn("sf-repo", "https://github.com/me/copy"));
		await t.run(click("#site-go"));
		const s = await t.on("me/copy", STATE);
		ok("копія: не публікується в магазин оригіналу", s.siteRepo === "me/copy" && s.dirty, s);
		await t.run(`(READY.GH.cfg.siteRepo = "me/shop-a", READY.GH.cfg.siteBranch = "main", READY.deployGitHub())`);
		ok("копія: публікацію в чужий магазин зупинено", G.text("me/shop-a", "index.html") === "А" && !G.log.some((x) => x.includes("shop-a")) && (await t.run(`document.querySelector(".toast").textContent`)).includes("«Магазин А»"), G.log);
		return t;
	},
	async function картинки(br) {
		const G = world(), t = await tab(br, G, { ...TOKEN, "admin:sites": LIST }, `index.html?site=${BKEY}#/content/products`);
		const src = `[...document.querySelectorAll("img.thumb")].map((x) => x.src)`;
		const b = await t.on(BKEY, src);
		ok("картинки: у Б — з його репозиторію, а не однойменні з А", b.length && b.every((x) => x.startsWith("https://raw.githubusercontent.com/me/site-b/main/media/") || x.startsWith("blob:")), b);
		await t.run(`(location.hash = "#/media", 1)`);
		const bg = await t.run(`[...document.querySelectorAll('.img[style*="media/"]')].map((x) => x.style.backgroundImage)`, `document.querySelector(".img")`);
		ok("картинки: медіатека Б — теж", bg.length && bg.every((x) => x.includes("/me/site-b/main/media/")), bg.slice(0, 3));
		const pv = await t.run(`(() => { const p = READY.D.pages.find((x) => x.slug === "home"); READY.openPagePreview(p); const d = document.getElementById("pv-frame").contentDocument; return [...d.querySelectorAll("img")].map((x) => x.src); })()`);
		ok("картинки: у перегляді сторінки Б — теж", pv.length && pv.every((x) => x.startsWith("https://raw.githubusercontent.com/me/site-b/main/media/") || x.startsWith("blob:")), pv);
		await t.open(`index.html?site=${AKEY}#/content/products`);
		const a = await t.on(AKEY, src);
		ok("картинки: в А — поруч з адмінкою, як і було", a.length && a.every((x) => x.startsWith("https://admin.test/")), a);
		return t;
	},
	async function спільнаCRM(br) {
		const G = world(), d = structuredClone(B), [p1, p2, p3] = d.products.filter((p) => !p.deleted);
		d.site.crmUrl = "https://admin.test";
		for (const p of [p1, p2, p3]) { delete p.crmLinked; delete p.crmSeen; delete p.crmPending; p.currency = "UAH"; }
		Object.assign(p1, { crmId: "1", title: "Плед" }); Object.assign(p2, { crmId: "b-2", title: "Подушка" }); Object.assign(p3, { crmId: "3", title: "Фара", price: 250 });
		d.products = [p1, p2, p3];
		G.create("me/site-b", { "base.json": JSON.stringify(d), "components.json": comp });
		G.crm = [{ slug: "1", name: "Бампер з магазину А", price_minor: 550000, stock: 1, min_stock: 0, track: 1 }, { slug: "3", name: "Фара", price_minor: 270000, stock: 1, min_stock: 0, track: 1 }];
		const t = await tab(br, G, { ...TOKEN, "admin:sites": LIST.replace('"name":"Магазин А"', '"name":"Магазин А","crm":"https://admin.test"') }, `index.html?site=${BKEY}`);
		await t.on(BKEY, "READY.crmAutoSync(true)");
		ok("CRM: товар з тим самим ID, але іншою назвою чи ціною (стара копія сайту) мовчки не перезаписано", G.crmGot.length && !G.crmGot.some((x) => x.slug === "1" || x.slug === "3") && G.crmGot.some((x) => x.slug === "b-2"), G.crmGot);
		await t.run(`(location.hash = "#/settings/crm", 1)`);
		ok("CRM: у налаштуваннях видно, що її вже використовує інший сайт", (await t.run(`document.querySelector("#main .notice").textContent`, `document.querySelector("#main .notice")`)).includes("«Магазин А»"));
		return t;
	},
	async function списокСайтів(br) {
		const G = world(), t = await tab(br, G, { ...TOKEN, "admin:sites": LIST, "admin:site:me/site-b:draft": JSON.stringify({ ts: 1, from: {}, base: B }) }, "index.html#/sites");
		const rows = await t.on(AKEY, `[...document.querySelectorAll(".site-row")].map((x) => x.textContent.replace(/\\s+/g, " ").trim())`);
		ok("список: дані й місце публікації кожного", rows.length === 2 && rows[0].includes("відкрито") && rows[0].includes("me/shop-a") && rows[1].includes("не збережено") && rows[1].includes("me/shop-b"), rows);
		await t.run(click('[data-key="me/site-b"]'));
		const ls = await t.run(`({ n: READY.Sites.list.length, keys: Object.keys(localStorage).filter((k) => k.includes("site-b")) })`);
		ok("список: прибраний сайт забуто в браузері, репозиторій цілий", ls.n === 1 && !ls.keys.length && G.files("me/site-b").length === 2 && !G.log.length, ls);
		await t.run(`(location.hash = "#/settings/storage", 1)`);
		const ro = await t.run(`[...document.querySelectorAll("#main input[readonly]")].map((x) => x.value)`, `document.querySelector("#main input[readonly]")`);
		ok("сховище: місце даних підключеного сайту не редагується", ro.join() === "me/crm,main,admin", ro);
		await t.open("index.html?site=me/site-b");
		const boot = await t.run(`document.querySelector(".boot-err").textContent + "|" + document.getElementById("boot-repo").value + "|" + !!document.querySelector('.boot-err a[href$="site=me/crm/admin"]')`, `document.querySelector(".boot-err")`);
		ok("посилання на невідомий сайт: питає, а не відкриває саме, і пропонує інші", boot.includes("немає в списку") && boot.endsWith("|me/site-b|true"), boot);
		await t.run(click("#boot-gh"), `document.getElementById("boot-gh")`);
		ok("посилання на невідомий сайт: після підтвердження відкрито", (await t.on(BKEY, STATE)).title === "Магазин Б");
		return t;
	},
	async function безГітхабу(br) {
		const G = world(), t = await tab(br, G, {});
		await t.run(edit("Зміни без GitHub"), `typeof READY !== "undefined" && READY.Sites.key === ""`);
		G.create("me/empty");
		await t.run(`(Object.assign(READY.GH.cfg, { repo: "me/empty", branch: "", dir: "" }), READY.GH.auth.token = "t", READY.GH.saveCfg(), location.hash = "#/settings/storage", 1)`);
		await t.run(click('[data-act="gh-connect"]'), `document.querySelector('[data-act="gh-connect"]')`);
		const s = await t.on("me/empty", STATE);
		ok("підключення: дані й незбережене перейшли в репозиторій", s.title === "Зміни без GitHub" && !s.dirty && G.json("me/empty", "base.json").site.title === "Зміни без GitHub", s);
		return t;
	},
];

const br = await chrome();
try {
	await Promise.all(TESTS.map(async (test) => {
		try {
			const t = await test(br);
			for (const e of t.errors) ok(`${test.name}: помилка на сторінці`, false, e);
			await t.close();
		} catch (e) { ok(`${test.name}: обірвався`, false, e.message); }
	}));
	for (const [x, name, more] of out) console.log(`${x ? "✓" : "✗"} ${name}${more ? `\n    ${more}` : ""}`);
} finally {
	await br.close();
}
const bad = out.filter(([x]) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
