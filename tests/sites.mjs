/*
 * Кілька сайтів в одній адмінці: перемикач, окремі чернетки, «Новий сайт» і захист від запису в чужий сайт.
 *
 *   node tests/sites.mjs
 *
 * Справжня адмінка з робочої теки в Google Chrome (див. chrome.mjs), а замість GitHub — його підробка в памʼяті (github.mjs):
 * у мережу нічого не йде, справжні репозиторії не змінюються.
 */
import { execFileSync } from "node:child_process";
import { work, commit, chrome, newTab, adminFiles } from "./chrome.mjs";
import { gitHub, blobSha } from "./github.mjs";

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
const files = (f) => (f === "components.json" ? comp : admin(f)); // байт у байт: адмінка впізнає заводський файл за git sha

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
	async function чернеткиДвохВкладокОдногоСайту(br) {
		const G = world(), DRAFT = `JSON.parse(localStorage.getItem("admin:site:${AKEY}:draft") || "null")`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const one = await tab(br, G, { ...TOKEN, "admin:sites": LIST });
		await one.on(AKEY, "1");
		const two = await tab(br, G, null, `index.html?site=${AKEY}`, one);
		await two.on(AKEY, "1");
		const put = async (t, title) => { await t.run(edit(title)); await t.run("1", "READY.Store._t === 0"); await wait(200); }; // чернетку записано, сусідня вкладка про це знає
		const draft = () => one.run(`${DRAFT}?.base.site.title ?? null`);
		const leaves = (t) => t.run(`(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return !e.defaultPrevented; })()`);

		await put(one, "Перша"); await put(two, "Друга");
		ok("дві вкладки: чию чернетку перекрито, та без питання не закриється", (await draft()) === "Друга" && !(await leaves(one)) && (await leaves(two)), [await draft(), await leaves(one), await leaves(two)]);
		await one.run("READY.saveAll()");
		await wait(300);
		ok("дві вкладки: збереження не стирає чужої чернетки", G.json("me/crm", "admin/base.json").site.title === "Перша" && (await draft()) === "Друга", await draft());

		await put(one, "Перша ще раз");
		await one.run("READY.saveAll()");
		await wait(300);
		ok("дві вкладки: місце звільнилось — друга записала свою чернетку знову", (await draft()) === "Друга" && (await leaves(two)), await draft());
		await two.open("blank.html");
		await two.run("1", 'location.pathname === "/blank.html"');
		await two.open(`index.html?site=${AKEY}`);
		const again = await two.run(`document.getElementById("stale-draft").textContent`, `document.getElementById("stale-draft")`);
		ok("дві вкладки: після оновлення правка на місці, адмінка питає, що взяти", again.includes("Відрізняються: налаштування"), again);
		await two.run(click("#stale-draft-open"), `document.getElementById("stale-draft")`);
		ok("дві вкладки: взята чернетка — знову своя", (await two.on(AKEY, STATE)).title === "Друга" && (await two.run(`${DRAFT}.tab === READY.Store.tab`)));
		await two.run("(READY.Store.discard(), 1)");
		await wait(300);
		ok("дві вкладки: відкинуте не повертається", !(await two.on(AKEY, STATE)).dirty && (await draft()) === null, await draft());

		await one.run("(READY.Store.discard(), 1)");
		await wait(300);
		await one.on(AKEY, edit("Лише тут"));
		await one.run("1", "READY.Store._t === 0");
		await one.run("(setTimeout(() => location.reload()), 1)");
		await wait(300);
		const own = await one.on(AKEY, STATE);
		ok("одна вкладка: оновлення сторінки чернетку береже, і вона своя", own.title === "Лише тут" && own.dirty && !own.stale && !(await one.run("READY.Store.foreignDraft")), own);
		await one.run("READY.saveAll()");
		ok("одна вкладка: після збереження чернетки немає", (await draft()) === null);
		await two.close();
		return one;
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
	async function новийСайтОдягу(br) {
		const G = world(), t = await tab(br, G, { ...TOKEN, "admin:sites": LIST }, "index.html#/sites/new");
		await t.on(AKEY, "1");
		await t.run(typeIn("sf-name", "Мій одяг"), `document.getElementById("sf-name") && document.querySelectorAll("#sf-kind option").length > 1`);
		const kinds = await t.run(`[...document.querySelectorAll("#sf-kind option")].map((o) => o.value)`);
		await t.run(typeIn("sf-kind", "clothes"));
		const about = await t.run(`document.getElementById("sf-kind").closest(".field").textContent`);
		ok("одяг: вид магазину обирають зі списку, пояснення поруч", kinds.join() === ",clothes,shoes,kids,auto,home" && about.includes("Розміри зі своїм залишком"), [kinds, about]);
		await t.run(click("#site-go"));
		await t.on("me/mii-odiah", STATE);
		const d = G.json("me/mii-odiah", "base.json"), f = d.collections.find((c) => c.slug === "products").fields.map((x) => x.slug);
		ok("одяг: у даних — поля, товари з розмірами двох кольорів і вертикальні фото", ["model", "color", "variants", "size_chart"].every((x) => f.includes(x)) && !f.includes("warranty") && d.products.length === 2 && d.products.every((p) => p.variants.length === 3) && d.theme.photoRatio === "portrait" && !/\{\{/.test(JSON.stringify(d.products)), [f, d.products?.[0]]);
		const issues = await t.run(`READY.validateSite().filter((x) => x.level === "error").map((x) => x.msg)`);
		ok("одяг: перевірка сайту без помилок", !issues.length, issues);
		const files = await t.run(`READY.buildSite().filter(([f]) => /^shop\\/|^index/.test(f)).map(([f, x]) => [f, /data-options/.test(x.replace(/<script[^]*?<\\/script>/g, "")), /data-filter/.test(x), /ratio-4x5/.test(x)])`);
		ok("одяг: на сайті — вибір розміру, фільтри, вертикальні фото", files.filter(([f, o]) => o).length === 2 && files.some(([f, , x]) => f === "shop/index.html" && x) && files.some((x) => x[3]), files);
		await t.run(`(location.hash = "#/launch", 1)`);
		const launch = await t.run(`document.getElementById("main").innerText`, `/Готово|Замін|зразк/i.test(document.getElementById("main").innerText) && !/Завантаж/.test(document.getElementById("main").innerText)`);
		ok("одяг: «Готово до запуску» називає приклади, які треба замінити", d.products.every((p) => launch.includes(p.title)), launch.slice(0, 1500));
		return t;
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
		ok("новий: репозиторій створено, у ньому дані й компоненти", G.files("me/dim-teplo-ko").join() === ".assetsignore,README.md,base.json,components.json,wrangler.jsonc" && G.text("me/dim-teplo-ko", "components.json") === comp, G.files("me/dim-teplo-ko"));
		ok("новий: відкрито саме його, без чужої чернетки", s.title === 'Дім "Тепло" & \\ko' && !s.dirty && !s.stale && s.siteRepo === "me/dim-teplo-ko", s);
		const state = () => t.run(`document.querySelector("#main .card").textContent.replace(/\\s+/g, " ")`, `READY.Sites.key === "me/dim-teplo-ko" && /опубл/.test(document.querySelector("#main .card")?.textContent) && !/перевіряю|Публікую/.test(document.querySelector("#main .card").textContent)`);
		const st = await state();
		ok("новий: на головній «ще не опубліковано»", st.includes("ще не опубліковано") && !st.includes("після публікації"), st);
		ok("новий: налаштування публікації власні, CRM не підключено", d.admin.github.siteBranch === "main" && !d.admin.github.siteRepo && !d.site.crmUrl && !d.site.orderApiUrl && !(await t.run("READY.CRM.ready()")), d.admin);
		ok("новий: нічого з чужого магазину", !/Auto Save|be4huu|запчаст|Lexus|Nissan|media\/|\{\{/i.test(JSON.stringify({ ...d, blockTypes: [], site: { ...d.site, texts: {} } })));
		ok("новий: запуск не робить його незбереженим і схема повна", await t.run(`JSON.stringify(READY.D) === READY.Store.saved.base`));
		const allowed = d.collections.find((c) => c.slug === "pages").fields.find((f) => f.type === "blocks").validation.allowedTypes, gone = d.blockTypes.map((b) => b.type).filter((x) => !allowed.includes(x));
		ok("новий: «Додати блок» показує всі блоки адмінки (новий блок допиши в starter.json → allowedTypes)", !gone.length, gone);
		const v = await t.run("READY.validateSite().map((x) => x.msg)");
		ok("новий: перевірка вмісту просить лише URL сайту", v.length === 1 && v[0].includes("URL сайту"), v);
		const built = await t.run(`(() => { const f = READY.buildSite(); return { names: f.map(([p]) => p), home: f.find(([p]) => p === "index.html")[1], refs: READY.mediaRefs(f) }; })()`);
		ok("новий: сайт збирається з каталогом і кошиком, чернетки не потрапили", ["index.html", "shop/index.html", "shop/pryklad-tovaru/index.html", "shop/category/pryklad-katehorii/index.html", "cart/index.html"].every((x) => built.names.includes(x)) && !built.names.some((x) => /^(contact|pro-nas|privacy|publichna|obmin)/.test(x)), built.names);
		ok("новий: назва й слоган на головній, битих картинок немає", built.home.includes("Дім &quot;Тепло&quot; &amp; \\ko") && built.home.includes("Пледи й подушки") && !built.refs.length, built.refs);
		await t.run("READY.deployGitHub()");
		const own = G.files("me/dim-teplo-ko");
		ok("новий: сайт і дані в одному репозиторії й одній гілці, магазин А не зачеплено", ["index.html", "404.html", "shop/index.html", "base.json", "components.json", "wrangler.jsonc"].every((x) => own.includes(x)) && !G.log.some((x) => x === "POST /repos/me/dim-teplo-ko/git/refs") && G.text("me/shop-a", "index.html") === "А", [own, G.log.slice(-6)]);
		ok("новий: дані сайту сховано від відвідувачів", ["/base.json", "/components.json", "/revisions/*.json", "wrangler.jsonc", ".git"].every((x) => G.text("me/dim-teplo-ko", ".assetsignore").split("\n").includes(x)));
		ok("новий: wrangler.jsonc — назва репозиторію", G.text("me/dim-teplo-ko", "wrangler.jsonc").includes('"name": "dim-teplo-ko"'));
		const pub = await state();
		ok("новий: після публікації — «усе опубліковано»", pub.includes("усе опубліковано"), pub);
		const list = await t.run("READY.Sites.list.map((x) => x.name)");
		ok("новий: у списку три сайти", list.length === 3 && list[2] === 'Дім "Тепло" & \\ko', list);
		await t.open(`index.html?site=${AKEY}`);
		ok("новий: чернетка А ціла", (await t.on(AKEY, STATE)).title === "А не збережено");
		return t;
	},
	async function разомІзДаними(br) {
		const G = world(), R = "me/razom", github = { repo: R, branch: "main", dir: "", siteBranch: "main" }, d = structuredClone(B);
		d.site.title = "Разом"; d.admin = { github };
		const photos = [...new Set(JSON.stringify(d).match(/media\/[^"?#\\]+/g))].map((p) => decodeURIComponent(p));
		const madePage = '<main id="main" class="page-blocks">';
		G.create(R, { "base.json": JSON.stringify(d), "components.json": comp, "revisions/zapys.json": "[]", "media/lyshe-v-chernettsi.webp": "фото", "stara-storinka/index.html": madePage, "zaivyi.css": "x", ...Object.fromEntries(photos.map((p) => [p, "фото"])) });
		// підключити на іншому компʼютері: у браузері про сайт ще нічого не відомо
		const t = await tab(br, G, { ...TOKEN, "admin:sites": LIST }, "index.html#/sites/add");
		await t.on(AKEY, typeIn("sf-repo", R));
		await t.run(click("#site-go"));
		const s = await t.on(R, `(window.ASKED = [], window.confirm = (m) => (ASKED.push(m), true), ${STATE})`);
		ok("разом: дані підтягнуто з репозиторію сайту, місце публікації — звідти ж", s.title === "Разом" && !s.dirty && s.siteRepo === R && (await t.run("READY.pubKey(READY.GH.cfg) === READY.dataKey(READY.GH.cfg)")), s);
		const page = d.pages.find((p) => p.slug === "home").id;
		await t.run(`(READY.D.pages.find((p) => p.id === "${page}").title = "Нова назва", READY.Store.touch("base"), READY.saveAll())`);
		ok("разом: «Зберегти» пише base.json і revisions/ у репозиторій сайту", G.json(R, "base.json").pages.find((p) => p.id === page).title === "Нова назва" && G.files(R).includes(`revisions/${page}.json`), G.files(R).filter((x) => x.startsWith("revisions/")));
		const card = () => t.run(`document.querySelector("#main .card").textContent.replace(/\\s+/g, " ")`, `/опубл/.test(document.querySelector("#main .card")?.textContent) && !/перевіряю|Публікую/.test(document.querySelector("#main .card").textContent)`);
		await t.run(`(location.hash = "#/", 1)`);
		const saved = await card();
		ok("разом: збереження — ще не публікація", saved.includes("ще не опубліковано"), saved);
		const keep = ["base.json", "components.json"].map((f) => G.text(R, f));
		// «Зберегти» в іншій вкладці посеред публікації пересуває ту саму гілку
		const go = G.pause(`PATCH /repos/${R}/git/refs/heads/main`), done = t.run("(ASKED.length = 0, READY.deployGitHub().then(() => 1))");
		await go.reached;
		G.write(R, "media/shchoino.webp", "фото"); go();
		await done;
		const now = G.files(R), asked = await t.run("ASKED.join()");
		ok("разом: публікація не чіпає даних, історії й фото чернеток", ["base.json", "components.json"].every((f, i) => G.text(R, f) === keep[i]) && ["revisions/zapys.json".replace("zapys", page), "media/lyshe-v-chernettsi.webp", "media/shchoino.webp"].every((x) => now.includes(x)) && !/base\.json|components\.json|revisions|media\//.test(asked), [asked, now.slice(0, 40)]);
		ok("разом: зняті сторінки й зайве прибрано, сайт на місці", now.includes("index.html") && now.includes("shop/index.html") && !now.includes("stara-storinka/index.html") && !now.includes("zaivyi.css"), now.slice(0, 40));
		ok("разом: після публікації — «усе опубліковано»", (await card()).includes("усе опубліковано"));
		await t.run(`(Object.keys(localStorage).filter((k) => /:(published|checked|last)$/.test(k)).forEach((k) => localStorage.removeItem(k)), setTimeout(() => location.reload()), 1)`);
		await new Promise((r) => setTimeout(r, 300));
		await t.on(R, "1");
		ok("разом: публікацію видно і з іншого браузера", (await card()).includes("усе опубліковано"), await card());
		await t.run(`(READY.D.site.tagline = "Після публікації", READY.Store.touch("base"), READY.saveAll())`);
		ok("разом: після публікації «Зберегти» працює далі", G.json(R, "base.json").site.tagline === "Після публікації" && G.files(R).includes("index.html"));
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
		// фото на raw.githubusercontent.com тут немає, тож адмінка шукає заміну: однойменний файл сайту А, що лежить поруч з нею, брати не можна
		const own = async (sel) => (await t.run(`new Promise((r) => setTimeout(() => r([...document.querySelectorAll("${sel}")].map((x) => x.src)), 700))`, `document.querySelector("${sel}")?.dataset.fb`));
		const mine = (list) => list.length && list.every((x) => x.startsWith("https://raw.githubusercontent.com/me/site-b/main/media/") || x.startsWith("blob:"));
		const grid = await own(".media-tile .img img");
		ok("картинки: медіатека Б — теж", mine(grid), grid.slice(0, 3));
		await t.run(`(document.querySelector('[data-act="media-view"][data-v="list"]').click(), 1)`);
		const list = await own("#main img.thumb");
		await t.run(`(document.querySelector('[data-act="media-open"]').click(), 1)`);
		const one = await own(".media-detail img");
		ok("картинки: медіатека Б списком і вікно файлу — теж", mine(list) && mine(one), [list.slice(0, 3), one]);
		await t.run(`(document.querySelector('#overlay [data-act="close"]').click(), 1)`);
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
		const token = `localStorage.getItem("admin:github:token")`, tryOpen = (repo, tok) => t.run(`(async () => { window.alert = (m) => (window.SAID = m); window.SAID = ""; document.getElementById("boot-repo").value = ${JSON.stringify(repo)}; document.getElementById("boot-token").value = ${JSON.stringify(tok)}; document.getElementById("boot-gh").click(); for (let i = 0; i < 100 && !window.SAID; i++) await new Promise((r) => setTimeout(r, 50)); return [window.SAID, ${token}]; })()`, `document.getElementById("boot-gh")`);
		const wrong = [await tryOpen("me/nema-takoho", "khybnyi"), await tryOpen("ne-repo", "khybnyi"), await tryOpen("me/site-b", "")];
		ok("екран помилки: токен, з яким не відкрилося, робочого не затирає", wrong.every(([said, tok]) => said && tok === "t"), wrong);
		await t.run(`(document.getElementById("boot-repo").value = "me/site-b", document.getElementById("boot-token").value = "t", 1)`, `document.getElementById("boot-gh")`);
		await t.run(click("#boot-gh"), `document.getElementById("boot-gh")`);
		ok("посилання на невідомий сайт: після підтвердження відкрито", (await t.on(BKEY, STATE)).title === "Магазин Б");
		return t;
	},
	async function старіСтилі(br) {
		const old = commit("d188e7b")("components.json"), sha = (x) => blobSha(Buffer.from(x)).slice(0, 8);
		const log = execFileSync("git", ["log", "--format=%h", "--", "admin/components.json"], { cwd: new URL("..", import.meta.url), encoding: "utf8" }).trim().split("\n");
		const known = /FACTORY_COMP = (\[.*?\])/.exec(work("index.html"))[1], lost = [...new Set([comp, ...log.map((c) => commit(c)("components.json"))].map(sha))].filter((x) => !known.includes(x));
		ok("стилі: усі заводські components.json є у FACTORY_COMP", !lost.length, `допишіть у FACTORY_COMP: ${lost}`);
		const look = `({ now: JSON.stringify(READY.Store.comp.styles).includes('".cart__honeypot"'), dirty: READY.Store.pendingAny, bad: READY.validateSite().some((x) => x.level === "error" && x.msg.includes("Компоненти цього сайту старі")), css: READY.buildSite().some(([, x]) => String(x).includes(".cart__honeypot")) })`;
		const open = async (text) => {
			const G = world();
			G.create("me/site-b", { "base.json": JSON.stringify(B), "components.json": text });
			const t = await tab(br, G, { ...TOKEN, "admin:sites": LIST }, `index.html?site=${BKEY}`);
			return { G, t, s: await t.on(BKEY, look) };
		};
		const same = await open(old);
		ok("стилі: незмінена стара копія — сайт збирається з нинішніми", same.s.now && same.s.css && !same.s.bad, same.s);
		ok("стилі: незбережених змін від цього немає, файл сайту цілий", !same.s.dirty && same.G.text("me/site-b", "components.json") === old && !same.G.log.length, same.s);
		const own = await open(old.replace(/\n$/, "\n\n"));
		ok("стилі: правлену копію не підмінено, перевірка попереджає", !own.s.now && own.s.bad && !own.s.dirty, own.s);
		await own.t.close();
		return same.t;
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
