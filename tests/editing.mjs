/*
 * Правки в адмінці не псуються й не губляться: редактор тексту, перемалювання й збереження з фону, публікація, дата «Оновлено».
 * Також: дія з фото — один коміт, пошук товарів за номерами й категорією, бічна панель на телефоні, превʼю Google у темній темі;
 * новий запис лишається чернеткою, зняте зникає із сайту, ціна в доларах іде в CRM гривнями, блоки й фото — з клавіатури,
 * фото можна перетягнути, «По центру» доходить до сайту.
 * Ще: Enter нічого не натискає, коліщатко не міняє чисел, таблиця товарів на ноутбуці, згорнута панель, іконки в списку — ті, що на сайті,
 * чужий JSON і зламана чернетка, видалене фото до збереження, ліміти GitHub під час публікації, зламані посилання.
 *
 *   node tests/editing.mjs [частина назви тесту …]   — без назв ідуть усі; кілька запусків із різними назвами можна вести водночас
 *
 * Справжня адмінка з робочої теки в Google Chrome, GitHub і склад CRM — підробка в памʼяті (github.mjs): у мережу нічого не йде.
 * Текст набирається справжніми клавішами, бо розмітку створює сам браузер.
 */
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";
import { gitHub } from "./github.mjs";

const base = JSON.parse(work("base.json")), comp = work("components.json");
const REPO = { repo: "me/crm", branch: "main", dir: "admin", siteRepo: "me/shop", siteBranch: "main", mirror: false };
const KEY = "me/crm/admin";
const data = () => {
	const d = structuredClone(base);
	Object.assign(d.site, { title: "Тест", crmUrl: "https://admin.test", orderApiUrl: "" });
	Object.assign(d, { revisions: {}, admin: { github: REPO } });
	d.products = d.products.filter((p) => !p.deleted && p.status === "published").slice(0, 2); // чернетка власника першою в списку тестам не заважає
	d.products.forEach((p, i) => Object.assign(p, { title: `Товар ${i + 1}`, price: 100, currency: "UAH", crmId: `t${i + 1}`, crmLinked: true, crmSeen: { name: `Товар ${i + 1}`, price_minor: 10000 }, inStock: true, updated: "2026-12-01T00:00:00.000Z" }));
	d.products.forEach((p) => delete p.crmPending);
	const pg = d.pages.find((p) => p.slug === "home");
	pg.blocks = [{ _type: "marketing_text", _key: "txt", values: { headline: "Заголовок", body: { pt: "Старий текст" } } }];
	return d;
};
const row = (slug, stock, o = {}) => ({ slug, name: `Товар ${slug.slice(1)}`, price_minor: 10000, stock, min_stock: 0, track: 1, ...o });
const TAIL = `globalThis.READY = { D, S, Store, Sites, CRM, crmAuto, crmAutoSync, saveAll, deployGitHub, buildSite, rteToHtml, rteToMd, modal, closeModal, rerender, uploadMedia, buildSizes, deleteMedia, refreshIcons, importJSON, GH, linkIssues, linkProblem };`;

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Адмінка з товарами; crm — рядки складу, mutate(d) — змінити дані до запуску, shop — що вже лежить на сайті.
 * t.G — підроблений GitHub; питання confirm — у ASKED, відповідь на них — ANSWER. */
async function admin(br, { hash = "#/", crm = [row("t1", 1), row("t2", 1)], mutate = () => {}, shop = {} } = {}) {
	const G = gitHub(), d = data();
	mutate(d);
	const photos = new Set(JSON.stringify(d).match(/media\/[^"?#\\]+/g)); // усі фото з даних лежать у репозиторії
	G.create("me/crm", { "admin/base.json": JSON.stringify(d), "admin/components.json": comp, ...Object.fromEntries([...photos].map((p) => ["admin/" + decodeURIComponent(p), "фото"])) });
	G.create("me/shop", { "index.html": "старий сайт", ...shop });
	G.crm = crm;
	const files = adminFiles(work, d, JSON.parse(comp), TAIL);
	const t = await newTab(br, (f) => (f === "blank.html" ? "<!doctype html>" : files(f)), { net: G.net });
	await t.open("blank.html");
	await t.run(`(localStorage.setItem("admin:github:token", "t"), localStorage.setItem("admin:sites", ${JSON.stringify(JSON.stringify({ last: KEY, list: [{ name: "Тест", github: REPO }] }))}), 1)`, 'location.pathname === "/blank.html"');
	await t.open("index.html" + hash);
	await t.run(`(window.ASKED = [], window.ANSWER = true, window.confirm = (m) => (ASKED.push(m), ANSWER), 1)`, `typeof READY !== "undefined" && READY.Sites.key === "${KEY}"`);
	await t.run("1", "READY.crmAuto.last && !READY.crmAuto.busy && !READY.S.saving"); // перша автосинхронізація позаду
	t.G = G;
	t.saved = () => G.json("me/crm", "admin/base.json");
	/** Хтось інший закомітив base.json: сусідня вкладка, git, texts.py. */
	t.outside = (title) => G.write("me/crm", "admin/base.json", JSON.stringify(Object.assign(t.saved(), { site: { ...t.saved().site, title } })));
	t.type = (text) => t.send("Input.insertText", { text });
	t.key = async (key, code, modifiers = 0) => {
		const k = { key, code: key.length > 1 ? key : `Key${key.toUpperCase()}`, windowsVirtualKeyCode: code, modifiers, ...(key === "Enter" ? { text: "\r" } : {}) };
		await t.send("Input.dispatchKeyEvent", { type: "keyDown", ...k, ...(modifiers === 2 ? { commands: [{ b: "bold", i: "italic", a: "selectAll" }[key]].filter(Boolean) } : modifiers === 8 && key === "Enter" ? { commands: ["insertLineBreak"] } : {}) });
		await t.send("Input.dispatchKeyEvent", { type: "keyUp", ...k });
	};
	return t;
}
const ENTER = ["Enter", 13], SOFT = ["Enter", 13, 8], BOLD = ["b", 66, 2], ITALIC = ["i", 73, 2], ALL = ["a", 65, 2];
const TAB = ["Tab", 9], ESC = ["Escape", 27], DOWN = ["ArrowDown", 40], SAVE = ["s", 83, 2];
/** Де фокус: дія чи id елемента. */
const FOCUS = `(document.activeElement.id || document.activeElement.dataset.act || document.activeElement.closest("[data-act]")?.dataset.act || document.activeElement.className)`;
const idle = "!READY.S.saving && !READY.crmAuto.busy";

const page = base.pages.find((p) => p.slug === "home").id, product = data().products[0].id;
const AREA = `document.querySelector(".block .rt-area")`;
const PT = `READY.D.pages.find((p) => p.slug === "home").blocks[0].values.body.pt`;
const openBlock = async (t) => {
	await t.run(`(document.querySelector(".block:not(.open) .block-row")?.click(), 1)`, `document.querySelector(".block")`);
	await t.run(`(${AREA}.focus(), 1)`, AREA);
};
const clear = async (t) => { await t.run(`(${AREA}.innerHTML = "", ${AREA}.focus(), 1)`); };

const TESTS = [
	async function текстСторінки(br) {
		const t = await admin(br, { hash: `#/content/pages/${page}` });
		await openBlock(t);
		await clear(t);
		await t.type("рядок один"); await t.key(...SOFT); await t.type("рядок два"); await t.key(...ENTER); await t.type("абзац");
		ok("текст: Shift+Enter — новий рядок, Enter — новий абзац", (await t.run(PT)) === "рядок один\nрядок два\n\nабзац", await t.run(`[${PT}, ${AREA}.innerHTML]`));

		await clear(t);
		await t.type("дуже "); await t.key(...BOLD); await t.type("важливо"); await t.key(...BOLD); await t.type(" і "); await t.key(...ITALIC); await t.type("гарно"); await t.key(...ITALIC); await t.type(" разом");
		ok("текст: жирне й курсив у першому рядку лишаються одним абзацом", (await t.run(PT)) === "дуже **важливо** і *гарно* разом", await t.run(`[${PT}, ${AREA}.innerHTML]`));

		await clear(t);
		await t.key(...BOLD); await t.key(...ITALIC); await t.type("перший"); await t.key(...SOFT); await t.type("другий");
		ok("текст: жирне з перенесенням рядка позначено в кожному рядку", (await t.run(PT)) === "***перший***\n***другий***", await t.run(`[${PT}, ${AREA}.innerHTML]`));
		const html = await t.run(`READY.buildSite().find(([p]) => p === "index.html")[1]`);
		ok("текст: на сайті — жирний курсив, а не зірочки", html.includes("<strong><em>перший</em></strong><br><strong><em>другий</em></strong>") && !html.includes("***"));

		await clear(t);
		await t.run(`(document.querySelector('.block [data-cmd="ul"]').click(), 1)`);
		await t.type("один"); await t.key(...SOFT); await t.type("далі"); await t.key(...ENTER); await t.type("два");
		ok("список: пункти окремо, рядки всередині пункту не злиплися", (await t.run(PT)) === "- один далі\n- два", await t.run(`[${PT}, ${AREA}.innerHTML]`));

		await clear(t);
		await t.type("телефон"); await t.key(...ALL);
		await t.run(`(document.querySelector('.block [data-cmd="link"]').click(), document.querySelector(".block .rt-linkbar input").value = "tel:+380000000000", document.querySelector('.block [data-rte="ok"]').click(), 1)`);
		ok("текст: посилання збережено", (await t.run(PT)) === "[телефон](tel:+380000000000)", await t.run(`[${PT}, ${AREA}.innerHTML]`));

		const nested = await t.run(`(() => { const d = document.createElement("div"); d.innerHTML = "<div><ul><li>а<ul><li>б</li></ul></li><li></li><li>в</li></ul></div><p>г<br><br>ґ</p>"; return READY.rteToMd(d); })()`);
		ok("список: вкладені пункти не злипаються, порожні зникають", nested === "- а\n- б\n- в\n\nг\nґ", nested);

		const texts = [...base.products.map((p) => p.description), ...base.pages.flatMap((p) => (p.blocks || []).map((b) => b.values?.body?.pt))].filter(Boolean).map((x) => x.replace(/\u00a0/g, " "));
		const broken = await t.run(`${JSON.stringify(texts)}.map((x) => { const d = document.createElement("div"); d.innerHTML = READY.rteToHtml(x); return [READY.rteToHtml(x.replace(/[ \\t]+\\n/g, "\\n")), READY.rteToHtml(READY.rteToMd(d))]; }).filter(([a, b]) => a !== b)`);
		ok(`наявні тексти (${texts.length}) після редактора виглядають так само`, texts.length && !broken.length, broken[0]);
		return t;
	},
	async function набранеНеГубиться(br) {
		const t = await admin(br, { hash: `#/content/products/${product}` });
		await t.run(`(document.getElementById("f-title").focus(), document.getElementById("f-title").setSelectionRange(99, 99), 1)`, `document.getElementById("f-title")`);
		await t.type("А");
		t.G.crm = [row("t1", 0), row("t2", 0)];
		await t.run("READY.crmAutoSync(true)");
		await t.type("Б");
		const s = await t.run(`({ title: READY.D.products[0].title, field: document.getElementById("f-title").value, stock: READY.D.products.map((p) => p.inStock), focus: document.activeElement.id })`);
		ok("фон: літери після оновлення складу не губляться", s.title === "Товар 1АБ" && s.field === s.title && s.focus === "f-title", s);
		ok("фон: наявність при цьому оновлено", s.stock.join() === "false,false", s);
		await t.run(`(window.OLD = document.getElementById("f-title"), document.activeElement.blur(), 1)`);
		ok("фон: екран перемальовується, коли поле покинуто", await t.run("true", "!OLD.isConnected"));

		await t.run(`(READY.modal('<div class="modal" id="mine">вікно</div>'), 1)`);
		t.G.crm = [row("t1", 3), row("t2", 3)];
		await t.run("READY.crmAutoSync(true)");
		await sleep(700);
		ok("фон: відкрите вікно не закривається", await t.run(`!!document.getElementById("mine") && READY.D.products[0].inStock`));
		return t;
	},
	async function фонНеЗберігаєНедописане(br) {
		const t = await admin(br, { hash: `#/content/products/${product}` });
		// людина почала писати, доки CRM відповідала на запис
		t.G.crm = [row("t1", 0), row("t2", 5, { price_minor: 12000 })];
		await t.run(`(READY.D.products[0].price = 150, READY.Store.touch("base"), READY.saveAll())`);
		await t.run("1", "!READY.crmAuto.busy && !READY.S.saving && !READY.Store.dirtyAny");
		await sleep(300);
		t.G.crm = [row("t1", 4, { price_minor: 9000 }), row("t2", 0)];
		const release = t.G.pause("POST /api/catalog");
		await t.run(`(READY.D.products[0].price = 170, READY.Store.saved.base = JSON.stringify(READY.D), window.SYNC = READY.crmAutoSync(true), 1)`);
		await release.reached;
		await t.run(`(document.getElementById("f-title").focus(), 1)`);
		await t.type("Недопис");
		release();
		await t.run("SYNC.then(() => 1)");
		ok("фон: недописане не збережено, лишилось незбереженим", !JSON.stringify(t.saved()).includes("Недопис") && (await t.run("READY.Store.dirty.base")), t.saved().products[0].title);
		ok("фон: нічого не питав", !(await t.run("ASKED.length")), await t.run("ASKED"));

		// людина пише, доки йде сам запис у GitHub
		const git = t.G.pause("GET /repos/me/crm/git/ref/heads/main");
		await t.run(`(window.SAVE = READY.saveAll(), 1)`);
		await git.reached;
		await t.type(" пізніше");
		git();
		await t.run("SAVE.then(() => 1)");
		const title = await t.run("READY.D.products[0].title");
		ok("збереження: записано стан на мить натискання, пізніше — незбережене", !t.saved().products[0].title.includes("пізніше") && title.includes("пізніше") && (await t.run("READY.Store.dirty.base")), [t.saved().products[0].title, title]);
		return t;
	},
	async function фонНеЗатираєЧуже(br) {
		const t = await admin(br);
		t.outside("Змінено деінде");
		t.G.crm = [row("t1", 0), row("t2", 0)];
		const got = t.G.crmGot.length;
		await t.run("READY.crmAutoSync(true)");
		const s = await t.run(`({ asked: ASKED, dirty: READY.Store.dirtyAny, toast: document.querySelector(".toast")?.textContent })`);
		ok("чужі зміни: фон не питає й не перезаписує", !s.asked.length && t.saved().site.title === "Змінено деінде" && !s.dirty, s);
		ok("чужі зміни: просить оновити сторінку, у CRM старого не шле", s.toast?.includes("Оновіть сторінку") && t.G.crmGot.length === got, s);
		await t.run(`(ANSWER = false, READY.D.site.tagline = "моє", READY.Store.touch("base"), READY.saveAll())`);
		ok("чужі зміни: власне «Зберегти», як і раніше, питає", (await t.run("ASKED.length")) === 1 && t.saved().site.title === "Змінено деінде");
		return t;
	},
	async function складЗберігаєтьсяСам(br) {
		const t = await admin(br);
		t.G.crm = [row("t1", 0), row("t2", 1)];
		await t.run("READY.crmAutoSync(true)");
		ok("фон: без правок людини наявність зберігається сама", t.saved().products[0].inStock === false && !(await t.run("READY.Store.dirtyAny")));
		return t;
	},
	async function публікація(br) {
		const t = await admin(br, { hash: "#/export" });
		await t.run(`(READY.S.exportSel.add("backup"), READY.D.site.title = "Незбережена назва", READY.Store.touch("base"), ANSWER = false, READY.deployGitHub())`);
		ok("публікація: незбережене без згоди не викладається", G_same(t) && (await t.run("ASKED.length")) === 1 && t.saved().site.title === "Тест", await t.run("ASKED"));
		await t.run(`(ANSWER = true, READY.deployGitHub())`);
		const files = t.G.files("me/shop");
		ok("публікація: спершу зберігає, тоді викладає", t.saved().site.title === "Незбережена назва" && t.G.text("me/shop", "index.html").includes("Незбережена назва"), files.length);
		ok("публікація: резервної копії на сайті немає навіть із галочкою", files.length > 3 && !files.some((f) => f.startsWith("backup") || f === "base.json"), files.filter((f) => f.startsWith("backup")));
		const before = t.G.text("me/shop", "index.html");
		t.outside("Чуже");
		await t.run(`(READY.D.site.title = "Моя", READY.Store.touch("base"), ASKED.length = 0, window.confirm = (m) => (ASKED.push(m), !/змінено в сховищі/.test(m)), READY.deployGitHub())`);
		ok("публікація: не збереглося — не викладено", t.G.text("me/shop", "index.html") === before && t.saved().site.title === "Чуже", await t.run("ASKED"));
		return t;
	},
	async function новийЗапис(br) {
		const t = await admin(br, { hash: "#/content/products/new" });
		const count = () => t.run("READY.D.products.length"), n = await count();
		const go = (hash, until) => t.run(`(location.hash = "${hash}", 1)`).then(() => t.run("1", until));
		await go("#/content/products", `document.querySelector("tr[data-row]")`);
		ok("новий: незаймана форма сліду не лишає", (await count()) === n && !(await t.run("READY.Store.dirtyAny")));

		await go("#/content/products/new", `document.getElementById("f-title")`);
		await t.run(`(document.getElementById("f-title").focus(), 1)`);
		await t.type("Фільтр масляний");
		await go("#/media", `document.querySelector(".media-grid")`);
		const left = await t.run("({ n: READY.D.products.length, p: READY.D.products[0], dirty: READY.Store.dirtyAny, toast: document.querySelector('.toast')?.textContent })");
		ok("новий: пішли з форми — заповнене в списку чернеткою", left.n === n + 1 && left.p.title === "Фільтр масляний" && left.p.status === "draft" && left.p.slug === "filtr-masliany" + left.p.slug.slice(14) && left.dirty && left.toast.includes("чернеткою"), left);
		ok("новий: службових полів у записі немає, ID у CRM є", !("isNew" in left.p) && !("_manualSlug" in left.p) && !("_manualCrm" in left.p) && !!left.p.crmId, left.p);

		await t.run(`(Math.random = () => 0.7, location.hash = "#/content/products/new", 1)`);
		await t.run(`(document.getElementById("f-title").focus(), 1)`, `location.hash.endsWith("/new") && document.getElementById("f-title")?.value === ""`);
		t.G.crmStore = true;
		await t.type("Свічка");
		await t.key(...SAVE);
		await t.run("1", `${idle} && !READY.Store.dirtyAny`);
		const saved = t.saved().products[0], at = await t.run(`({ hash: location.hash, focus: document.activeElement.id, title: document.getElementById("f-title").value, bar: document.querySelector(".editor-bar").textContent })`);
		ok("новий: Ctrl+S створює чернетку й зберігає її в GitHub", saved.title === "Свічка" && saved.status === "draft" && at.hash === `#/content/products/${saved.id}`, [saved.title, at]);
		await t.type("!");
		const more = await t.run(`[READY.D.products[0].title, document.activeElement.id, READY.D.products.length]`);
		ok("новий: після збереження пишеться далі в тому самому полі, у той самий запис", at.focus === "f-title" && more.join() === `Свічка!,f-title,${n + 2}`, more);
		ok("новий: у CRM пішов сам", t.G.crmGot.some((p) => p.name === "Свічка"), t.G.crmGot);
		const PANEL = `document.getElementById("crm-panel").textContent`;
		await t.run("1", `${PANEL}.includes("У CRM зараз")`).catch(() => {});
		ok("новий: панель складу бачить його в CRM одразу", (await t.run(PANEL)).includes("У CRM зараз: 1 шт."), await t.run(PANEL));

		await t.run(`(document.activeElement.blur(), Math.random = () => 0.9, location.hash = "#/content/pages/new", 1)`);
		await t.run(`(document.getElementById("f-title").focus(), 1)`, `location.hash === "#/content/pages/new" && document.getElementById("f-title")?.value === ""`);
		await t.run(`((el) => (el.value = "tilky-adresa", el.dispatchEvent(new Event("input", { bubbles: true }))))(document.getElementById("f-slug"))`);
		const was = await t.run("READY.D.pages.length"), stop = await t.run(`READY.saveAll().then((r) => [r, document.activeElement.id, document.querySelector(".toast")?.textContent, READY.D.pages.length])`);
		ok("новий: без назви «Зберегти» просить назву й нічого не втрачає", stop[0] === false && stop[1] === "f-title" && stop[3] === was && (await t.run(`document.getElementById("f-slug").value`)) === "tilky-adresa", stop);
		await go("#/", `!document.getElementById("f-slug")`);
		const page0 = await t.run("READY.D.pages[0]");
		ok("новий: пішли без назви — лишається «Без назви» з тією самою адресою", page0.title === "Без назви" && page0.slug === "tilky-adresa" && page0.status === "draft", page0);
		await go(`#/content/pages/${page0.id}`, `document.getElementById("f-title")`);
		ok("новий: «Без назви» в полі назви — лише підказка", (await t.run(`document.getElementById("f-title").value + "|" + document.getElementById("f-title").placeholder`)) === "|Без назви");
		return t;
	},
	async function новийПереживаєПерезавантаження(br) {
		const t = await admin(br, { hash: "#/content/product_categories/new" });
		await t.run(`(document.getElementById("f-title").focus(), 1)`, `document.getElementById("f-title")`);
		await t.type("Гальма");
		await sleep(600); // чернетка пишеться із затримкою
		const n = await t.run("READY.D.categories.length");
		await t.run(`(READY.D = null, location.reload(), 1)`);
		const s = await t.run(`({ n: READY.D.categories.length, c: READY.D.categories[0], hash: location.hash, title: document.getElementById("f-title")?.value })`, `typeof READY !== "undefined" && READY.D && document.getElementById("f-title")`);
		ok("новий: сторінку оновили — запис на місці й відкритий", s.n === n + 1 && s.c.title === "Гальма" && s.c.status === "draft" && s.hash === `#/content/product_categories/${s.c.id}` && s.title === "Гальма", s);

		// фонове збереження (склад CRM) іде, доки форма відкрита: людині не кажемо, що все збережено
		await t.run(`(window.confirm = () => true, Math.random = () => 0.3, READY.saveAll())`);
		await t.run(`(location.hash = "#/content/products/new", 1)`, idle);
		await t.run(`(document.getElementById("f-title").focus(), 1)`, `document.getElementById("f-title")?.value === ""`);
		await t.type("Новинка");
		t.G.crm = [row("t1", 0), row("t2", 0)];
		await t.run(`(READY.Store.dirty.base = READY.Store.pending.base = false, READY.crmAutoSync(true))`);
		const bg = await t.run(`[READY.Store.dirty.base, READY.D.products.some((p) => p.title === "Новинка"), document.activeElement.id]`);
		ok("новий: фонове збереження форму не чіпає й лишає незбереженою", bg.join() === "true,false,f-title" && !JSON.stringify(t.saved()).includes("Новинка"), bg);
		return t;
	},
	async function зняте(br) {
		const old = `<!doctype html><main id="main" class="page-blocks">стара сторінка</main>`;
		const t = await admin(br, { hash: "#/export", shop: { "demo/index.html": old, "shop/stare/index.html": old, "staraadresa/index.html": `<meta http-equiv="refresh" content="0; url=/">`, "promo/index.html": "<h1>зроблено руками</h1>", "google123.html": "перевірка", "assets/old.css": "x", "README.md": "мій" } });
		const slug = await t.run("READY.D.products[0].slug");
		await t.run("READY.deployGitHub()");
		const has = (...x) => x.map((p) => t.G.files("me/shop").includes(p)).join();
		ok("зняте: сторінки, яких більше немає, прибрано без жодних галочок", has("demo/index.html", "shop/stare/index.html", "staraadresa/index.html", `shop/${slug}/index.html`) === "false,false,false,true", t.G.files("me/shop"));
		ok("зняте: покладене руками лишилось", has("promo/index.html", "google123.html", "assets/old.css", "README.md") === "true,true,true,true", t.G.files("me/shop"));
		const asked = await t.run("ASKED");
		ok("зняте: перед видаленням питає й називає сторінки", asked.length === 1 && asked[0].includes("сторінка /demo/") && !asked[0].includes("promo"), asked);
		await t.run(`(READY.D.products[0].status = "draft", READY.D.products[1].deleted = "2026-12-23", READY.Store.touch("base"), READY.deployGitHub())`);
		ok("зняте: товар зі статусом «Чернетка» і товар із кошика зникли з сайту", has(`shop/${slug}/index.html`, `shop/${await t.run("READY.D.products[1].slug")}/index.html`) === "false,false", t.G.files("me/shop"));
		ok("зняте: фід без товарів не лишається старим", !(t.G.text("me/shop", "feed.xml") || "").includes("<item>"));
		await t.run(`(READY.Store.dirtyAny, document.querySelector('[data-act="gh-deploy"]') && 1)`);
		await t.run(`(ANSWER = false, ASKED.length = 0, READY.D.products[1].deleted = null, READY.D.products[1].status = "published", READY.D.pages.find((p) => p.slug !== "home" && p.status === "published").status = "draft", READY.Store.touch("base"), window.confirm = (m) => (ASKED.push(m), !/буде прибрано/.test(m)), READY.deployGitHub())`);
		ok("зняте: відмова у вікні — на сайті нічого не змінилось", !t.G.files("me/shop").includes(`shop/${await t.run("READY.D.products[1].slug")}/index.html`) && (await t.run("ASKED")).some((m) => m.includes("буде прибрано")), await t.run("ASKED"));
		return t;
	},
	async function галочкиЕкспорту(br) {
		const t = await admin(br, { hash: "#/export" });
		await t.run(`(READY.S.exportSel.clear(), READY.S.exportSel.add("parts"), READY.S.exportFileLinks = true, READY.rerender(), READY.deployGitHub())`);
		const files = t.G.files("me/shop"), home = t.G.text("me/shop", "index.html");
		ok("галочки: «Опублікувати» викладає весь сайт, хоч би що позначено", files.includes("cart/index.html") && files.includes("sitemap.xml") && files.some((f) => f.startsWith("media/")) && !files.some((f) => f.startsWith("parts")), files.length);
		ok("галочки: адреси на сайті звичайні, без index.html", home.length > 1000 && !/href="[^"]*index\.html/.test(home), /href="[^"]*index\.html[^"]*"/.exec(home)?.[0]);
		ok("галочки: зайвих питань немає", (await t.run("ASKED.length")) === 0, await t.run("ASKED"));
		ok("галочки: для ZIP вони діють, як і діяли", (await t.run(`[READY.S.exportSel.size, READY.S.exportFileLinks, document.querySelector('[data-act-input="export-sel"][value="site"]').checked].join()`)) === "1,true,false");
		return t;
	},
	async function долариДляCRM(br) {
		const usd = (d) => Object.assign(d.products[0], { price: 20, currency: "USD", crmSeen: undefined, crmLinked: false });
		const t = await admin(br, { hash: "#/", mutate: usd, crm: [row("t2", 1)] });
		const sent = () => t.G.crmGot.filter((p) => p.name === "Товар 1").map((p) => p.price_minor);
		await t.run("READY.crmAutoSync(true)");
		ok("долари: без курсу ціна в CRM не йде", !sent().length, t.G.crmGot);
		await t.run(`(location.hash = "#/settings/crm", 1)`);
		await t.run(`((el) => (el.value = "41,5", el.dispatchEvent(new Event("input", { bubbles: true }))))(document.querySelector('input[placeholder="напр. 41,5"]'))`, `document.querySelector('input[placeholder="напр. 41,5"]')`);
		ok("долари: приклад під курсом", (await t.run(`document.getElementById("usd-example").textContent`)).replace(/\s/g, " ").includes("4 150"), await t.run(`document.getElementById("usd-example").textContent`));
		await t.run("READY.saveAll()");
		await t.run("1", idle);
		await sleep(200);
		await t.run("READY.crmAutoSync(true)");
		ok("долари: з курсом ціна в CRM — у гривнях", sent().at(-1) === 83000, t.G.crmGot);
		t.G.crm = [row("t1", 3, { price_minor: 90000 }), row("t2", 1)];
		await t.run("READY.crmAutoSync(true)");
		ok("долари: гривнева ціна з CRM доларову в адмінці не затирає", (await t.run("READY.D.products[0].price")) === 20, await t.run("READY.D.products[0]"));

		const cart = await t.run(`READY.buildSite().find(([p]) => p === "cart/index.html")[1]`), shown = await t.run(`READY.buildSite().find(([p]) => p === "shop/" + READY.D.products[0].slug + "/index.html")[1]`);
		ok("долари: на сайті ціна лишилась у доларах, курс — у кошику", /data-usd-rate="41\.5"/.test(cart) && /20\s*\$|\$\s*20/.test(shown.replace(/\u00a0/g, " ")), [/data-usd-rate="[^"]*"/.exec(cart)?.[0], /class="[^"]*price[^"]*"[^>]*>[^<]*/.exec(shown)?.[0]]);
		await t.run(`(READY.D.site.usdRate = "", 1)`);
		ok("долари: без курсу кошик його й не згадує", !/data-usd-rate/.test(await t.run(`READY.buildSite().find(([p]) => p === "cart/index.html")[1]`)));
		return t;
	},
	async function клавіатура(br) {
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => { const h = d.pages.find((p) => p.slug === "home"); h.blocks.push({ _type: "marketing_faq", _key: "faq", values: { headline: "Питання", items: [{ question: "Перше?", answer: "Так" }, { question: "Друге?", answer: "Ні" }] } }); } });
		/** Tab, доки фокус не стане на елемент, що підходить під sel (не більше ніж n разів). */
		const tabTo = async (sel, n = 60) => { for (let i = 0; i < n; i++) { await t.key(...TAB); if (await t.run(`document.activeElement.matches(${JSON.stringify(sel)})`)) return true; } return false; };
		const open = () => t.run(`[...document.querySelectorAll(".block")].map((b) => [b.classList.contains("open"), b.querySelector(".row-btn").ariaExpanded, b.querySelector(".block-body").offsetHeight > 0].join()).join("|")`);
		await t.run(`(document.getElementById("f-title").focus(), 1)`, `document.querySelector(".block")`);
		const got = await tabTo(".block-row .row-btn");
		await t.key(...ENTER);
		ok("клавіатура: блок відкривається через Tab і Enter", got && (await open()) === "true,true,true|false,false,false", [got, await open()]);
		await t.key(...ENTER);
		ok("клавіатура: другий Enter згортає", (await open()).startsWith("false,false,false"), await open());

		await tabTo('[data-act="block-menu"]');
		await t.key(...ENTER);
		await t.key(...DOWN); await t.key(...DOWN);
		const item = await t.run("document.activeElement.textContent.trim()");
		await t.key(...ENTER);
		ok("клавіатура: меню блоку — стрілки й Enter, блок переїхав, фокус із ним", item === "Перемістити вниз" && (await t.run(`READY.D.pages.find((p) => p.slug === "home").blocks.map((b) => b._key).join() + document.activeElement.dataset.i`)) === "faq,txt1", [item, await t.run(`READY.D.pages.find((p) => p.slug === "home").blocks.map((b) => b._key).join() + document.activeElement.dataset.i`)]);
		await t.key(...ENTER); await t.key(...ESC);
		ok("клавіатура: Esc закриває меню й повертає фокус", (await t.run(`!document.getElementById("dropdown") && ${FOCUS}`)) === "block-menu");

		await t.run(`(document.querySelector(".block-row .row-btn").click(), document.querySelector(".block .rep-item .row-btn").focus(), 1)`);
		await t.key(...ENTER);
		ok("клавіатура: рядок списку в блоці розгортається", await t.run(`!document.querySelector(".block .rep-sub").hidden && document.activeElement.ariaExpanded === "true"`));
		await t.run(`(document.querySelector('.block [data-act="sort-move"][title="Нижче"]').focus(), 1)`);
		await t.key(...ENTER);
		const moved = await t.run(`[READY.D.pages.find((p) => p.slug === "home").blocks[0].values.items.map((x) => x.question).join(), ${FOCUS}, document.activeElement.dataset.from]`);
		ok("клавіатура: «Нижче» переставляє, фокус лишається на рядку", moved.join() === "Друге?,Перше?,sort-move,1", moved);

		await t.run(`(location.hash = "#/media", 1)`);
		await t.run(`(document.querySelector(".media-tile").focus(), 1)`, `document.querySelector(".media-tile")`);
		await t.key(...ENTER);
		const box = await t.run(`(() => { const m = document.querySelector("#overlay .modal"); return m && [m.getAttribute("role"), m.getAttribute("aria-modal"), m.getAttribute("aria-label") === READY.D.media[0].filename, m.contains(document.activeElement), document.querySelector(".app").inert].join(); })()`);
		ok("клавіатура: фото в «Медіа» відкривається, фокус — у вікні", box === "dialog,true,true,true,true", box);
		for (let i = 0; i < 25; i++) await t.key(...TAB);
		ok("клавіатура: Tab із вікна на сторінку під ним не виходить", await t.run(`!document.querySelector(".app").contains(document.activeElement)`), await t.run(FOCUS));
		await t.key(...ESC);
		ok("клавіатура: Esc закриває вікно, фокус — на тому самому фото", await t.run(`!document.getElementById("overlay") && !document.querySelector(".app").inert && document.activeElement === document.querySelector(".media-tile")`), await t.run(FOCUS));
		await t.run(`(READY.S.mediaView = "list", READY.rerender(), document.querySelector("tr .row-btn").focus(), 1)`);
		await t.key(...ENTER);
		ok("клавіатура: і в «Медіа» списком", await t.run(`!!document.querySelector("#overlay .media-detail")`));
		await t.key(...ESC);

		await t.run(`(location.hash = "#/content/products/${product}", 1)`);
		await t.run(`(READY.D.products[0].image = null, READY.rerender(), document.querySelector(".dropzone").focus(), 1)`, `document.getElementById("f-title")`);
		await t.key(...ENTER);
		await t.run(`(document.querySelectorAll("#overlay .media-tile")[1].focus(), 1)`, `document.querySelector("#overlay .media-tile")`);
		await t.key(...ENTER);
		const first = await t.run(`[document.querySelectorAll("#overlay .media-tile")[1].ariaPressed, document.getElementById("pick-ok").disabled, READY.D.products[0].image]`);
		await t.key(...ENTER);
		ok("клавіатура: фото товару — Enter обирає, ще раз Enter ставить", first.join() === "true,false," && (await t.run("!document.getElementById('overlay') && READY.D.products[0].image === READY.D.media[1].src")), [first, await t.run("READY.D.products[0].image")]);
		ok("клавіатура: після вибору фокус — на тому самому полі фото", (await t.run(`!!document.activeElement.closest(".image-field")`)), await t.run(FOCUS));

		await t.run(`(location.hash = "#/menus/primary", 1)`);
		await t.run(`(document.querySelector(".rep-item .row-btn").focus(), 1)`, `document.querySelector(".rep-item .row-btn")`);
		await t.key(...ENTER);
		ok("клавіатура: пункт меню сайту розгортається", await t.run(`!document.querySelector(".rep-sub").hidden`));
		ok("клавіатура: усе, що клацається, — кнопки, посилання або рядки з кнопкою", !(await t.run(`[...document.querySelectorAll("[data-act]")].filter((x) => !x.matches("button, a, input, select") && !x.querySelector(".row-btn")).map((x) => x.outerHTML.slice(0, 80))`)).length);
		return t;
	},
	async function перетягтиФото(br) {
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: (d) => Object.assign(d.products[0], { image: null, gallery: [] }) });
		const dir = mkdtempSync(join(tmpdir(), "editing-"));
		try {
			const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
			const files = ["golovne", "dodatkove", "tretie", "media"].map((n) => { const f = join(dir, n + ".png"); writeFileSync(f, PNG); return f; });
			writeFileSync(join(dir, "text.txt"), "не фото");
			/** Перетягнути справжні файли на елемент sel; → чи підсвітилось поле. */
			const drop = async (sel, list) => {
				const [x, y] = await t.run(`((el) => { el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, (Math.max(r.top, 60) + Math.min(r.bottom, innerHeight)) / 2]; })(document.querySelector(${JSON.stringify(sel)}))`, `document.querySelector(${JSON.stringify(sel)})`);
				const data = { items: [], files: list, dragOperationsMask: 1 };
				await t.send("Input.dispatchDragEvent", { type: "dragEnter", x, y, data });
				await t.send("Input.dispatchDragEvent", { type: "dragOver", x, y, data });
				const on = await t.run(`document.querySelectorAll(".drop-on").length`);
				await t.send("Input.dispatchDragEvent", { type: "drop", x, y, data });
				return on;
			};
			await t.run(`(document.getElementById("f-title").focus(), document.getElementById("f-title").setSelectionRange(5, 5), 1)`, `document.getElementById("f-title")`);
			const on = await drop(".dropzone", [files[0]]);
			await t.run("1", `READY.D.products[0].image && ${idle}`);
			const s = await t.run(`[READY.D.products[0].image, READY.D.media[0].src, !!document.querySelector(".image-field img"), document.querySelectorAll(".drop-on").length]`);
			ok("перетягти: фото стає в поле, у «Медіа» й на екран", on === 1 && s.join() === "media/golovne.png,media/golovne.png,true,0" && t.G.files("me/crm").includes("admin/media/golovne.png"), [on, s]);
			await t.type("Х");
			ok("перетягти: поле, де писали, лишається з курсором на місці", (await t.run(`READY.D.products[0].title`)) === "ТоварХ 1", await t.run(`[READY.D.products[0].title, ${FOCUS}]`));
			await drop(".repeater", [files[1], files[2]]);
			await t.run("1", `READY.D.products[0].gallery.length === 2 && ${idle}`);
			ok("перетягти: на «Додаткові фото» — одразу кілька", (await t.run("READY.D.products[0].gallery.join()")) === "media/dodatkove.png,media/tretie.png", await t.run("READY.D.products[0].gallery"));
			const n = await t.run("READY.D.media.length");
			await drop("#f-sku", [files[0]]);
			await drop(".image-field", [join(dir, "text.txt")]);
			ok("перетягти: повз поле й не фото — нічого не псує", (await t.run("READY.D.media.length")) === n && (await t.run(`location.pathname + document.querySelector(".toast").textContent`)).includes("Це не фото"), await t.run(`document.querySelector(".toast")?.textContent`));
			await t.run(`(location.hash = "#/media", 1)`);
			await drop(".media-grid", [files[3]]);
			await t.run("1", `READY.D.media.length === ${n + 1} && ${idle}`);
			ok("перетягти: на «Медіа» — у медіатеку", await t.run(`READY.D.media[0].filename === "media.png" && !!document.querySelector('.media-tile[data-name="media.png"]')`));
			await t.run(`(location.hash = "#/content/pages/${page}", READY.D.pages.find((p) => p.id === "${page}").blocks.push({ _type: "marketing_split", _key: "sp", values: {} }), READY.S.openBlocks.add("sp"), 1)`);
			await drop('.block[data-k="sp"] .image-pick', [files[0]]);
			await t.run("1", `READY.D.pages.find((p) => p.id === "${page}").blocks[1].values.image?.image`);
			ok("перетягти: у фото блоку сторінки", /golovne/.test(await t.run(`READY.D.pages.find((p) => p.id === "${page}").blocks[1].values.image.image`)));
		} finally { rmSync(dir, { recursive: true, force: true }); }
		return t;
	},
	async function поЦентру(br) {
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: (d) => (d.products[0].description = "Старе") });
		const AR = `document.getElementById("f-description")`, MD = "READY.D.products[0].description", cmd = (c) => t.run(`(document.querySelector('.rte [data-cmd="${c}"]').click(), 1)`);
		await t.run(`(${AR}.innerHTML = "", ${AR}.focus(), 1)`, AR);
		await cmd("h3"); await t.type("Заголовок"); await cmd("center"); await t.key(...ENTER);
		await t.type("зліва"); await t.key(...ENTER);
		await cmd("center"); await t.type("перший"); await t.key(...SOFT); await t.type("другий"); await t.key(...ENTER);
		await cmd("quote"); await t.type("цитата");
		const md = await t.run(MD);
		ok("по центру: зберігається в описі разом із заголовком і цитатою", md === "## ->Заголовок<-\n\nзліва\n\n->перший\nдругий<-\n\n> ->цитата<-", [md, await t.run(`${AR}.innerHTML`)]);
		await t.run(`(${AR}.innerHTML = "", ${AR}.focus(), 1)`);
		await cmd("ul"); await t.type("раз"); await t.key(...ENTER); await t.type("два"); await cmd("center");
		const list = await t.run(MD);
		ok("по центру: пункт списку — теж", list === "- раз\n- ->два<-", [list, await t.run(`${AR}.innerHTML`)]);
		await cmd("center");
		ok("по центру: ще раз — назад", (await t.run(MD)) === "- раз\n- два", await t.run(`[${MD}, ${AR}.innerHTML]`));

		const text = "## ->Заголовок<-\n\nзліва\n\n->перший\nдругий<-\n\n> ->цитата<-\n\n- раз\n- ->два<-";
		await t.run(`(${MD} = ${JSON.stringify(text)}, READY.rerender(), 1)`);
		ok("по центру: редактор відкриває так само", (await t.run(`READY.rteToMd(${AR})`)) === text && (await t.run(`[...${AR}.querySelectorAll("h3, p, blockquote, li")].map((x) => getComputedStyle(x).textAlign).join()`)) === "center,start,center,center,start,center", await t.run(`[READY.rteToMd(${AR}), ${AR}.innerHTML]`));
		const site = await t.run(`Object.fromEntries(READY.buildSite().filter(([p]) => p === "shop/" + READY.D.products[0].slug + "/index.html" || /^(feed\.xml|llms-full\.txt|llms\.txt)$/.test(p)))`), html = Object.entries(site).find(([p]) => p.startsWith("shop/"))[1];
		ok("по центру: на сайті — той самий вигляд", ['<h3 class="text-center">Заголовок</h3>', "<p>зліва</p>", '<p class="text-center">перший<br>другий</p>', '<blockquote class="text-center">цитата</blockquote>', '<li>раз</li><li class="text-center">два</li>'].every((x) => html.includes(x)) && /\.text-center\s*\{\s*text-align:\s*center/.test(html), /<div class="prose">[\s\S]*?<\/div>/.exec(html)?.[0]);
		ok("по центру: міток немає ні в описі для пошуку, ні у фіді", !Object.values(site).some((x) => /->\s*(Заголовок|перший|цитата|два)|(-&gt;)|другий<-|&lt;-/.test(x)), Object.entries(site).map(([p, x]) => [p, /.{30}(->\s*(Заголовок|перший|цитата|два)|-&gt;|другий<-|&lt;-).{30}/s.exec(x)?.[0]]));
		return t;
	},
	async function датаЗміни(br) {
		const t = await admin(br, { hash: `#/content/products/${product}` });
		const was = t.saved(), at = (d, k, i) => d[k][i].updated;
		await t.run(`(document.getElementById("f-title").focus(), 1)`, `document.getElementById("f-title")`);
		await t.type("Нова ");
		await t.run("READY.saveAll()");
		const now = t.saved();
		ok("дата: змінений товар отримав нову, решта записів — ні", at(now, "products", 0) > at(was, "products", 0) && at(now, "products", 1) === at(was, "products", 1) && now.pages.every((p, i) => p.updated === was.pages[i].updated) && now.categories.every((c, i) => c.updated === was.categories[i].updated), [at(now, "products", 0), at(now, "products", 1)]);
		ok("дата: у редакторі видно нову", (await t.run(`document.getElementById("item-updated").textContent`)).includes("2026") && !(await t.run(`document.getElementById("item-updated").textContent`)).includes("01.12"), await t.run(`document.getElementById("item-updated").textContent`));
		const map = await t.run(`READY.buildSite().find(([p]) => p === "sitemap.xml")[1]`);
		ok("дата: у sitemap — теж", map.includes(at(now, "products", 0).slice(0, 10)), map.slice(0, 400));
		return t;
	},
	async function фотоОднимКомітом(br) {
		const t = await admin(br, { hash: "#/media" });
		const media = () => t.G.files("me/crm").filter((f) => /\/(photo|other|third)/.test(f)).map((f) => f.replace("admin/media/", "")).join(" ");
		/** Скільки комітів у гілку даних зробила дія. */
		const commits = async (expr) => { t.G.log.length = 0; await t.run(`(async () => { await (${expr}); return 1; })()`); return t.G.log.filter((x) => x === "PATCH /repos/me/crm/git/refs/heads/main").length; };
		await t.run(`(async () => {
			const png = async (name, w, h) => {
				const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d");
				for (let i = 0; i < 400; i++) { x.fillStyle = "hsl(" + i * 37 % 360 + " 70% 50%)"; x.fillRect(i * 97 % w, i * 61 % h, 90, 70); }
				return new File([await new Promise((r) => c.toBlob(r, "image/png"))], name, { type: "image/png" });
			};
			window.PNG = png;
			HTMLInputElement.prototype.click = function () { const d = new DataTransfer(); FILES_IN.forEach((f) => d.items.add(f)); this.files = d.files; this.onchange(); };
			window.FILES_IN = [await png("photo.png", 1200, 900)];
			return 1;
		})()`);
		const one = await commits("READY.uploadMedia()");
		ok("фото: одне фото з копіями — один коміт", one === 1 && media() === "photo-300.webp photo-800.webp photo.png", [one, media()]);
		const rec = await t.run("READY.D.media[0]");
		ok("фото: у медіатеці — адреси всіх трьох файлів", rec.src === "media/photo.png" && rec.sizes.md.src === "media/photo-800.webp" && rec.sizes.sm.src === "media/photo-300.webp" && rec.sizes.md.width === 800, rec);
		await t.run(`(async () => { window.FILES_IN = [await PNG("photo.png", 1200, 900), await PNG("other.png", 200, 200), new File(["x"], "third.exe", { type: "image/x-bad" })]; return 1; })()`);
		const many = await commits("READY.uploadMedia()");
		ok("фото: кілька фото — один коміт, однакова назва нічого не перезаписує, поганий файл не заважає решті", many === 1 && /photo-2\.png/.test(media()) && /photo-300-2\.webp/.test(media()) && /other\./.test(media()) && !/third/.test(media()), [many, media()]);
		const list = await t.run("READY.D.media.slice(0, 3).map((m) => [m.src, m.sizes?.sm?.src])");
		ok("фото: записи вказують на свої файли", list[1][0] === "media/photo-2.png" && list[1][1] === "media/photo-300-2.webp" && list[2][0] === "media/photo.png" && list[2][1] === "media/photo-300.webp", list);
		await t.run(`(READY.D.media.slice(0, 3).forEach((m, i) => (m.id = "m" + i)), 1)`); // годинник і random зафіксовано — id інакше однакові
		const sizes = await commits(`(delete READY.D.media[2].sizes, READY.buildSizes([READY.D.media[2]]))`);
		ok("фото: створити розміри — один коміт", sizes === 1 && (await t.run("Object.keys(READY.D.media[2].sizes).join()")) === "md,sm", sizes);
		const kept = await commits("READY.deleteMedia(READY.D.media[1].id)"), still = media();
		const gone = await commits("READY.saveAll()");
		ok("фото: видалене стирається з копіями лише під час збереження — тим самим комітом", kept === 0 && /photo-2\.png/.test(still) && gone === 1 && !/photo-2|photo-(800|300)-2/.test(media()), [kept, still, gone, media()]);
		await t.run(`(READY.D.site.favicon = "media/photo.png", delete READY.D.site.icons, 1)`);
		const icons = await commits("READY.refreshIcons()");
		ok("фото: усі іконки сайту — один коміт", icons === 1 && t.G.files("me/crm").filter((f) => /photo-icon-\d+\.png/.test(f)).length === 4, icons);
		await t.run(`(window.fetch0 = window.fetch, window.fetch = (u, o) => String(u).includes("git/blobs") ? Promise.reject(new Error("немає мережі")) : fetch0(u, o), PNG("fresh.png", 210, 210).then((f) => (window.FILES_IN = [f], 1)))`); // нова: відоме GitHub удруге не надсилається
		const n = await t.run("READY.D.media.length"), fail = await commits("READY.uploadMedia()");
		ok("фото: не записалося — у медіатеці порожнього запису немає", fail === 0 && (await t.run("READY.D.media.length")) === n, fail);
		return t;
	},
	async function видаленеФото(br) {
		const own = base.media.find((m) => m.src?.startsWith("media/")), id = own.id, file = "admin/" + decodeURIComponent(own.src);
		const t = await admin(br, { hash: "#/media" });
		const has = () => t.G.files("me/crm").includes(file), inLib = `READY.D.media.some((m) => m.id === "${id}")`;
		const drop = () => t.run(`(READY.deleteMedia("${id}"), READY.Store.saveDraft(), 1)`);
		const reload = async (how) => { await t.run(`(window.OLD = 1, ${how}, 1)`); await t.run("(window.confirm = () => true, 1)", 'typeof READY !== "undefined" && !window.OLD'); };
		await drop();
		const before = [await t.run(inLib), has()];
		await reload("READY.Store.discard()");
		ok("видалене фото: «Відкинути незбережені зміни» повертає його разом із файлом", before.join() === "false,true" && (await t.run(inLib)) && has(), before);
		await drop();
		await reload("location.reload()");
		const kept = await t.run("READY.Store.gone.length");
		await t.run("READY.saveAll()", idle);
		ok("видалене фото: переживає перезавантаження і стирається після збереження", kept > 0 && !has() && !t.saved().media.some((m) => m.id === id) && !(await t.run("READY.Store.gone.length")), [kept, has()]);
		return t;
	},
	async function enterНічогоНеНатискає(br) {
		const t = await admin(br, { hash: `#/content/products/${product}` });
		const n = await t.run(`(window.INPUTS = [...document.querySelectorAll(".editor input")].filter((x) => x.offsetParent && !/checkbox|radio|file|hidden/.test(x.type)), INPUTS.length)`, `document.getElementById("f-title")`);
		for (let i = 0; i < n; i++) { await t.run(`(INPUTS[${i}].isConnected && INPUTS[${i}].focus(), 1)`); await t.key(...ENTER); }
		const s = await t.run(`({ status: READY.D.products[0].status, pending: READY.Store.pendingAny, hash: location.hash, asked: ASKED.length })`);
		ok(`Enter: у жодному з ${n} полів товару не знімає його з публікації й нічого не міняє`, n > 5 && s.status === "published" && !s.pending && s.hash === `#/content/products/${product}` && !s.asked, [n, s]);
		return t;
	},
	async function коліщатко(br) {
		const t = await admin(br, { hash: `#/content/products/${product}` });
		const price = `document.querySelector('.editor input[type="number"]')`;
		const at = await t.run(`(() => { const el = ${price}; el.scrollIntoView({ block: "center" }); el.focus(); const r = el.getBoundingClientRect(); window.TOP = r.top; return { x: r.left + r.width / 2, y: r.top + r.height / 2, v: el.value }; })()`, price);
		await t.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y });
		await t.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at.x, y: at.y, deltaX: 0, deltaY: 60 });
		await sleep(400);
		const s = await t.run(`({ v: ${price}.value, focus: document.activeElement === ${price}, moved: ${price}.getBoundingClientRect().top !== TOP, pending: READY.Store.pendingAny })`);
		ok("коліщатко: ціну не міняє, сторінка гортається, курсор лишається в полі", s.v === at.v && s.focus && s.moved && !s.pending, [at.v, s]);
		await t.run(`(${price}.select(), 1)`);
		await t.type("777");
		ok("коліщатко: після нього в полі можна писати далі", (await t.run(`${price}.value`)) === "777");
		return t;
	},
	async function таблицяНаНоутбуці(br) {
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => { d.products[0].title = "Фара передня ліва Nissan X-Trail T32 Rogue 2014–2020 галогенова з лінзою, оригінал, б/в"; Object.assign(d.products[1], { price: 123456, status: "draft" }); } });
		const got = {};
		for (const w of [1536, 1440, 1366, 1280, 1024]) {
			await t.send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: false });
			got[w] = await t.run(`(() => { const box = document.querySelector(".list-table").parentElement, more = box.querySelector("tr[data-row]").lastElementChild; box.scrollLeft = 1e4; const r = more.getBoundingClientRect(), b = box.getBoundingClientRect(); const o = { hidden: box.scrollWidth - box.clientWidth, last: r.right <= b.right + 1 && b.right <= innerWidth, scrolls: getComputedStyle(box).overflowX }; box.scrollLeft = 0; return o; })()`, `document.querySelector(".list-table tr[data-row]")`);
		}
		ok("таблиця товарів: на ноутбуках від 1280 px видно всю", [1536, 1440, 1366, 1280].every((w) => !got[w].hidden && got[w].last), got);
		ok("таблиця товарів: на вужчому екрані її можна прокрутити до останньої кнопки", got[1024].last && got[1024].scrolls === "auto", got);
		return t;
	},
	async function згорнутаПанель(br) {
		const t = await admin(br, { hash: "#/content/pages" });
		await t.run(`(document.querySelector('[data-act="collapse"]').click(), 1)`);
		const s = await t.run(`(() => { const seen = (h) => { const a = document.querySelector('.nav a[href="' + h + '"]'); return !!a.offsetParent && !!a.title && a.querySelector("svg").getBoundingClientRect().width > 0; }; const side = document.querySelector(".sidebar").getBoundingClientRect(); return { goods: seen("#/content/products"), cats: seen("#/content/product_categories"), out: [...document.querySelectorAll(".sidebar a, .sidebar button")].filter((x) => x.offsetParent && x.getBoundingClientRect().right > side.right + 1).map((x) => x.textContent.trim()) }; })()`);
		ok("згорнута панель: «Товари» й «Категорії товарів» — іконками з підказкою, нічого не вилазить за край", s.goods && s.cats && !s.out.length, s);
		await t.run(`(document.querySelector('.nav a[href="#/content/products"]').click(), 1)`);
		ok("згорнута панель: іконка відкриває товари", await t.run("true", `document.querySelector(".list-table tr[data-row]") && location.hash === "#/content/products"`));
		return t;
	},
	async function іконкиПереваг(br) {
		const list = base.blockTypes.find((b) => b.type === "marketing_features").fields.find((f) => f.type === "repeater"), opts = list.subFields.find((f) => f.slug === "icon").options.map((o) => o.value ?? o);
		const rows = [{ title: "Без іконки", description: "" }, ...opts.map((icon) => ({ title: "І-" + icon, description: "", icon }))];
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => { d.pages.find((p) => p.slug === "home").blocks = [{ _type: "marketing_features", _key: "ft", values: { headline: "Переваги", [list.slug]: rows } }]; } });
		await t.run(`(document.querySelector(".block:not(.open) .block-row")?.click(), 1)`, `document.querySelector(".block")`);
		const html = await t.run(`READY.buildSite().find(([p]) => p === "index.html")[1]`);
		const svg = (x) => /<svg[^>]*>(.*?)<\/svg>/s.exec(x)?.[1];
		const site = rows.map((r) => { const at = html.indexOf(">" + r.title); return svg(html.slice(html.lastIndexOf("<svg", at), at)); });
		const now = await t.run(`[...document.querySelectorAll(".block .icon-now")].map((x) => [x.innerHTML, x.parentElement.querySelector("select")?.value])`);
		// порівнюємо намальоване: браузер інакше записує ті самі теги
		const norm = (x) => String(x).replace(/\s*\/>|><\/\w+>/g, ">").replace(/\s+/g, " ");
		ok("іконки: біля списку — та сама картинка, що на сайті", now.length === rows.length && now.every(([x], i) => site[i] && norm(svg(x)) === norm(site[i])), [now.length, rows.length, norm(svg(now[0]?.[0])), norm(site[0])]);
		ok("іконки: без вибору список показує ту, яку ставить сайт", now[0]?.[1] === "check", now[0]);
		const same = opts.filter((o, i) => opts.some((x, j) => j < i && site[i + 1] === site[j + 1]));
		ok("іконки: кожен варіант дає свою картинку", !same.length, same);
		return t;
	},
	async function чужийJSON(br) {
		const t = await admin(br, { hash: "#/export" });
		const give = (name, json) => t.run(`(async () => { HTMLInputElement.prototype.click = function () { const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(json)}], ${JSON.stringify(name)}, { type: "application/json" })); this.files = d.files; this.onchange(); }; await READY.importJSON(); return { toast: document.querySelector(".toast")?.textContent, pending: READY.Store.pendingAny, draft: !!localStorage.getItem(READY.Sites.at("draft")), asked: ASKED.length, title: READY.D.site.title }; })()`);
		const bad = [];
		for (const [name, json] of [["site.json", JSON.stringify({ site: { title: "Частина" }, pages: [], menus: [] })], ["base.json", JSON.stringify({ site: {}, pages: {} })], ["components.json", JSON.stringify({ styles: {}, blocks: {} })], ["x.json", "[1]"], ["y.json", "null"]]) bad.push(await give(name, json));
		ok("чужий JSON: дані не зачеплено, причину сказано", bad.every((x) => x.toast && !x.pending && !x.draft && !x.asked && x.title === "Тест"), bad);
		ok("чужий JSON: сказано, чого бракує і де взяти повний файл", /немає collections/.test(bad[0].toast) && /Експорт/.test(bad[0].toast), bad[0].toast);
		await t.run("(window.OLD = 1)");
		await give("base.json", JSON.stringify({ ...t.saved(), site: { ...t.saved().site, title: "З файлу" } })).catch(() => {}); // сторінка перезавантажується
		ok("свій JSON: імпортується й чекає на збереження", await t.run('READY.D.site.title === "З файлу" && READY.Store.pendingAny', 'typeof READY !== "undefined" && !window.OLD'));
		// чернетка, з якою екран не складається: лишилася від попереднього імпорту
		await t.run(`(() => { const k = READY.Sites.at("draft"), d = JSON.parse(localStorage.getItem(k)); READY.Store.saveDraft = () => true; localStorage.setItem(k, JSON.stringify({ ...d, base: { ...d.base, products: null, menus: null } })); window.OLD = 1; location.reload(); return 1; })()`);
		const stuck = await t.run(`document.getElementById("boot-stuck").innerText`, `!window.OLD && document.getElementById("boot-stuck")`);
		ok("зламана чернетка: замість вічного «Завантаження» — причина й вибір", /чернетк/i.test(stuck) && /Відкинути/.test(stuck) && /файлом/.test(stuck), stuck);
		await t.run(`(document.getElementById("stuck-drop").click(), 1)`, `document.getElementById("stuck-drop")`);
		ok("зламана чернетка: «Відкинути» відкриває збережене", await t.run('READY.D.site.title === "Тест" && !READY.Store.pendingAny && !document.getElementById("boot-stuck")'));
		t.errors.length = 0; // помилку зламаної чернетки викликано навмисно
		return t;
	},
	async function лімітиGitHub(br) {
		const N = 260;
		const t = await admin(br, { hash: "#/export", crm: [], mutate: (d) => { const [p] = d.products; d.products = Array.from({ length: N }, (_, i) => ({ ...p, id: "g" + i, slug: "tovar-" + i, title: "Товар " + i, crmId: "g" + i, crmLinked: false, crmSeen: undefined })); } });
		const posts = (what) => t.G.log.filter((x) => x === `POST /repos/me/shop/git/${what}`).length;
		const publish = async () => { t.G.log.length = 0; await t.run("(document.querySelector('.toast')?.remove(), READY.deployGitHub().then(() => (window.DONE = (window.DONE || 0) + 1)), 1)"); const n = (publish.n = (publish.n || 0) + 1); return t.run(`({ toast: document.querySelector(".toast")?.textContent || "", log: String(READY.S.exportLog).slice(0, 300) })`, `window.DONE === ${n}`); };
		// обмеження надовго: чекати годину немає сенсу — людина бачить, що сталося і коли повторити
		t.G.limits.push({ what: "POST /repos/me/shop/git/commits", times: 1, headers: { "retry-after": 3600 } });
		const no = await publish(), first = posts("blobs");
		ok("публікація: про довгий ліміт сказано словами, а не «немає прав»", /обмежив/.test(no.toast) && /60 хв/.test(no.toast) && G_same(t), no);
		// коротке: чекає стільки, скільки просить GitHub, і доводить до кінця
		t.G.limits.push({ what: "POST /repos/me/shop/git/trees", times: 1, headers: { "retry-after": 1 } }, { what: "POST /repos/me/shop/git/commits", times: 1, headers: { "x-ratelimit-remaining": 0, "x-ratelimit-reset": Date.parse("2026-12-23T12:00:01Z") / 1000 } });
		const yes = await publish(), files = t.G.files("me/shop");
		ok(`публікація: ${N} товарів після двох обмежень — на сайті`, /опубліковано/i.test(yes.toast) && files.filter((f) => /tovar-\d+\/index\.html$/.test(f)).length === N, [yes, files.length]);
		ok("публікація: сторінки йдуть пачками, а не по запиту на файл", first < 40 && posts("trees") <= Math.ceil(files.length / 100) + 5, [first, posts("trees"), files.length]);
		ok("публікація: після обриву картинки вдруге не надсилаються", first > 0 && posts("blobs") === 0, [first, posts("blobs")]);
		const texts = await t.run(`READY.buildSite().filter(([, x]) => typeof x === "string")`);
		ok("публікація: тексти записано без змін", texts.length > N && texts.every(([p, x]) => t.G.text("me/shop", p) === x), texts.filter(([p, x]) => t.G.text("me/shop", p) !== x).map(([p]) => p).slice(0, 5));
		const wait = await t.run(`(async () => { const now = performance.now(); READY.GH.writes = Array(READY.GH.perMinute).fill(now - 59000); await READY.GH.turn(); return performance.now() - now; })()`);
		ok("публікація: понад дозволене на хвилину чекає своєї черги", wait > 900 && wait < 4000, wait);
		return t;
	},
	async function посилання(br) {
		const own = "https://shop.test";
		const t = await admin(br, { hash: "#/", mutate: (d) => {
			Object.assign(d.site, { url: own, social: { instagram: "https://instagram.com/", facebook: "https://facebook.com/avto" } });
			d.pages = d.pages.filter((p) => p.slug === "home");
			const cta = (_key, o) => ({ _type: "marketing_hero", _key, values: { headline: "Г", anchor_id: "hero", ...o } });
			d.pages[0].blocks = [cta("h1", { primary_cta_label: "Купити", primary_cta_url: "/nema" }), cta("h2", { primary_cta_label: "Без адреси", primary_cta_url: "" }), cta("h3", { primary_cta_label: "", primary_cta_url: "/tezh-nema" }), { _type: "marketing_pricing", _key: "pr", values: { headline: "Ц", plans: [{ name: "Добрий", cta_label: "Взяти", cta_url: "/shop" }, { name: "Поганий", cta_label: "Взяти", cta_url: "/tsina" }] } }, { _type: "marketing_text", _key: "tx", values: { headline: "Т", body: { pt: "[добре](/shop) і [погано](/staryi)" } } }];
			d.products.forEach((p, i) => (p.description = i ? "" : "Дивись [тут](www.example.com)"));
			d.theme.topbarEnabled = false;
			d.menus = [{ id: "m1", name: "primary", label: "Головне", items: [{ id: "a", label: "Каталог", url: "/shop", children: [{ id: "b", label: "Зникла", url: "/znykla" }] }, { id: "c", label: "Ще", url: "#", children: [{ id: "d", label: "Герой", url: "/#hero" }] }] }];
		} });
		const urls = { "/shop": "", "/cart": "", "/": "", "/#hero": "", "/#nema": "ID секції", "#": "нікуди", "#hero": "", "tel:+380635685378": "", "tel:": "номер", "+380 63 568 53 78": "tel:", "mailto:a@b.ua": "", "a@b.ua": "mailto:", "mailto:x@halden.example": "зразок",
			"https://rozetka.com.ua/x": "", "rozetka.com.ua/x": "https://", "https://": "не дописано", "http://127.0.0.1:4321/home2": "розробника", "localhost:3000/x": "розробника", "https://example.com": "зразок", "shop": "/shop", "Замовити": "не адреса", "javascript:alert(1)": "код", "htps://x.ua": "невідомий", "viber://chat?number=1": "", "media/x.webp": "", "/price.pdf": "", [own + "/shop"]: "", [own + "/nema"]: "немає", "/footer": "службова", "": "адреси немає" };
		const got = await t.run(`Object.fromEntries(${JSON.stringify(Object.keys(urls))}.map((u) => [u, READY.linkProblem(u)]))`);
		const wrong = Object.entries(urls).filter(([u, w]) => (w ? !got[u].includes(w) : got[u] !== "")).map(([u, w]) => [u, w, got[u]]);
		ok(`посилання: ${Object.keys(urls).length} записів адреси розпізнано правильно`, !wrong.length, wrong);
		const list = await t.run("READY.linkIssues().map((x) => x.msg)");
		const want = ["«Купити» → /nema", "«Без адреси»", "«Взяти» → /tsina", "«погано» → /staryi", "Опис товару", "«Зникла» → /znykla", "«instagram»"];
		ok("посилання: знайдено в блоках, тексті, описі товару, підменю й соцмережах; кнопка без напису й «#» над підменю — не помилка", list.length === want.length && want.every((w) => list.some((m) => m.includes(w))), list);
		const dash = await t.run(`document.querySelector(".main, main").textContent`);
		ok("посилання: на головній видно, скільки зламаних", dash.includes(`зламаних: ${want.length}`), dash.slice(0, 600));
		await t.run(`(location.hash = "#/export", 1)`);
		const shown = await t.run(`[...document.querySelectorAll(".issue")].map((x) => x.textContent)`, `document.querySelector(".issue")`);
		ok("посилання: повний список — в «Експорті»", want.every((w) => shown.some((x) => x.includes(w))), shown);
		await t.run(`(location.hash = "#/content/pages/${page}", 1)`);
		const badges = await t.run(`[...document.querySelectorAll(".block-row")].map((x) => !!x.querySelector(".badge-warning"))`, `document.querySelectorAll(".block-row").length === 5`);
		const plans = await t.run(`(document.querySelectorAll(".block-row")[3].click(), [...document.querySelectorAll(".rep-item")].map((x) => !!x.querySelector(".badge-warning")))`);
		ok("посилання: у списку блоків і в рядках усередині блока позначено саме ті, де воно зламане", badges.join() === "true,true,false,true,true" && plans.join() === "false,true", [badges, plans]);
		await t.run(`(document.querySelector(".block:not(.open) .block-row").click(), 1)`);
		const field = `(window.FIELD ||= [...document.querySelectorAll(".block input")].find((x) => x.value === "/nema"))`, bad = `${field}.closest(".block").querySelector(".link-bad")`;
		const hint = await t.run(`(${field}.focus(), ${field}.select(), ${bad}?.textContent)`, field);
		await t.type("/shop");
		const fixed = await t.run(`!!${bad}`);
		await t.run(`(${field}.select(), 1)`); await t.type("/nem");
		const typing = await t.run(`!!${bad}`);
		await t.run(`(${field}.blur(), 1)`);
		const left = await t.run(`${field}.isConnected ? ${bad}?.textContent : document.querySelector(".link-bad")?.textContent`);
		ok("посилання: зауваження під полем зникає, щойно адресу виправлено, і зʼявляється, коли її дописали", /немає/.test(hint) && !fixed && !typing && /немає/.test(left), [hint, fixed, typing, left]);
		return t;
	},
	async function пошукТоварів(br) {
		const t = await admin(br);
		const cat = base.categories.find((c) => !c.deleted).id;
		await t.run(`(Object.assign(READY.D.products[0], { sku: "AB-77", oem: "32010-4BR1D, 90915 YZZD4", category: "${cat}" }), Object.assign(READY.D.products[1], { sku: "", oem: "", category: null }), location.hash = "#/content/products", 1)`);
		await t.run("1", `document.querySelector('[data-act-input="filter-cat"]')`);
		const find = (act, v) => t.run(`(() => { const el = document.querySelector('[data-act-input="${act}"]'); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return [...document.querySelectorAll("tr[data-row]:not([hidden])")].map((r) => r.querySelector(".title-cell").textContent.trim().slice(-1)).join(""); })()`);
		const got = {};
		for (const q of ["ab-77", "AB77", "320104br1d", "32010-4BR", "90915yzzd4", "товар 2", "товар", "zzz", ""]) got[q] = await find("filter-rows", q);
		ok("пошук: артикул і OEM, з дефісами й без, назва — як і була", JSON.stringify(got) === JSON.stringify({ "ab-77": "1", "AB77": "1", "320104br1d": "1", "32010-4BR": "1", "90915yzzd4": "1", "товар 2": "2", "товар": "12", "zzz": "", "": "12" }), got);
		const cats = [await find("filter-cat", cat), await find("filter-cat", "-"), await find("filter-cat", "")];
		ok("пошук: фільтр за категорією й «Без категорії»", cats.join("|") === "1|2|12", cats);
		await find("filter-cat", cat);
		ok("пошук: разом із текстом, вибір переживає перемалювання", (await find("filter-rows", "товар 2")) === "" && (await t.run(`(READY.rerender(), document.querySelector('[data-act-input="filter-cat"]').value)`)) === cat);
		return t;
	},
	async function телефонІТемнаТема(br) {
		const t = await admin(br, { hash: `#/content/products/${product}` });
		const shown = (sel) => t.run(`!!document.querySelector(${JSON.stringify(sel)})?.offsetParent || getComputedStyle(document.querySelector(${JSON.stringify(sel)})).position === "fixed" && getComputedStyle(document.querySelector(${JSON.stringify(sel)})).display !== "none"`);
		ok("панель: на компʼютері кнопки «Сховати» немає", !(await shown(".nav-hide")) && (await shown(".sidebar")));
		await t.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
		await t.run(`(document.getElementById("nav-btn").click(), 1)`);
		const open = [await shown(".sidebar"), await shown(".nav-hide"), await t.run(`document.getElementById("nav-btn").getAttribute("aria-expanded")`)];
		await t.run(`(document.querySelector(".nav-hide").click(), 1)`);
		const shut = [await shown(".sidebar"), await t.run(`document.getElementById("nav-btn").getAttribute("aria-expanded") + document.activeElement.id`)];
		ok("панель: на телефоні кнопка біля логотипа її ховає", open.join() === "true,true,true" && shut.join() === "false,falsenav-btn", [open, shut]);
		const contrast = await t.run(`["", "dark"].map((c) => {
			document.documentElement.className = c;
			const lum = (s) => { const [r, g, b] = s.match(/[0-9.]+/g).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
			const a = lum(getComputedStyle(document.querySelector("#serp .serp-box").children[1]).color), b = lum(getComputedStyle(document.body).backgroundColor);
			return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
		})`);
		ok("превʼю Google: назву видно в обох темах (контраст ≥ 4,5)", contrast.every((c) => c >= 4.5), contrast);
		return t;
	},
];
const G_same = (t) => t.G.text("me/shop", "index.html") === "старий сайт";

const only = process.argv.slice(2), run = TESTS.filter((x) => !only.length || only.some((o) => x.name.includes(o)));
if (!run.length) { console.log(`Немає такого тесту. Є: ${TESTS.map((x) => x.name).join(", ")}`); process.exit(1); }
const br = await chrome();
try {
	for (const test of run) { // по черзі: клавіші йдуть у видиму вкладку
		try {
			const t = await test(br);
			for (const e of t.errors) ok(`${test.name}: помилка на сторінці`, false, e);
			await t.close();
		} catch (e) { ok(`${test.name}: обірвався`, false, e.message); }
	}
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
