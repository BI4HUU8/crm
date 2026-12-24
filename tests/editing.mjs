/*
 * Правки в адмінці не псуються й не губляться: редактор тексту, перемалювання й збереження з фону, публікація, дата «Оновлено».
 * Також: дія з фото — один коміт, пошук товарів за номерами й категорією, бічна панель на телефоні, превʼю Google у темній темі;
 * новий запис лишається чернеткою, зняте зникає із сайту, ціна в доларах іде в CRM гривнями, блоки й фото — з клавіатури,
 * фото можна перетягнути, «По центру» доходить до сайту.
 * Ще: Enter нічого не натискає, коліщатко не міняє чисел, таблиця товарів на ноутбуці, згорнута панель, іконки в списку — ті, що на сайті,
 * чужий JSON і зламана чернетка, видалене фото до збереження, ліміти GitHub під час публікації, зламані посилання.
 * І ще: вибір посилання зі списку, масова ціна й категорія, форма зв'язку (блок і надсилання), «Готово до запуску».
 * Також: обрив мережі не вимикає збереження, новий товар не тягне за собою чуже недописане, «Відвідувачі бачать цю версію» — лише коли це так,
 * «Позначити всі» бере всі знайдені товари, форма запису вміщається на телефоні, SEO-заголовок головної йде в Google як є.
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
const TAIL = `globalThis.READY = { D, S, Store, Sites, CRM, crmAuto, crmAutoSync, saveAll, pub: typeof pub === "undefined" ? {} : pub, deployGitHub, buildSite, rteToHtml, rteToMd, modal, closeModal, rerender, uploadMedia, buildSizes, deleteMedia, refreshIcons, importJSON, GH, linkIssues, linkProblem, get LC() { return LC; } };`;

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
	async function обривМережі(br) {
		const t = await admin(br);
		const watch = () => t.run(`(window.ASKED = [], window.confirm = (m) => (ASKED.push(m), false), window.FILES = 0, HTMLAnchorElement.prototype.click = function () { if (this.download) FILES++; }, 1)`, `typeof READY !== "undefined" && READY.D`);
		const head = () => t.run(`({ state: document.getElementById("save-state").textContent, why: document.getElementById("save-state").title, btn: !document.getElementById("save-btn").hidden && !document.getElementById("save-btn").disabled, toast: document.querySelector(".toast")?.textContent.trim() || "", files: FILES, draft: !!localStorage.getItem(READY.Sites.at("draft")) })`);
		const set = (v) => t.run(`(READY.D.site.tagline = ${JSON.stringify(v)}, READY.Store.touch("base"), READY.Store.saveDraft(), 1)`);
		await watch();
		t.G.offline = true;
		await t.run(`(window.dispatchEvent(new Event("focus")), READY.Store.status().then(() => 1))`);
		const quiet = await head();
		await set("моє");
		const no = await t.run("READY.saveAll()"), off = await head();
		ok("обрив: без звʼязку «Зберегти» так і каже, файлу не скачує, правка лишається", no === false && /немає зв'язку з GitHub/.test(off.toast) && off.state === "Не збережено: GitHub недоступний" && /інтернет/.test(off.why) && off.btn && !off.files && off.draft && t.saved().site.tagline !== "моє", off);
		ok("обрив: доки незбереженого немає, шапка не турбує", quiet.state === "Усе збережено в GitHub", quiet);
		t.G.offline = false;
		await t.run(`(window.dispatchEvent(new Event("online")), 1)`);
		await t.run("1", `document.getElementById("save-state").textContent === "Не збережено: base.json"`);
		const yes = await t.run("READY.saveAll()"), on = await head();
		ok("обрив: звʼязок повернувся — зберігає без оновлення сторінки", yes === true && t.saved().site.tagline === "моє" && !on.files && on.state === "Усе збережено в GitHub", on);
		await t.run("1", idle);

		// коміт дійшов, а відповідь — ні: це не чужі зміни
		await set("дійшло");
		t.G.lose("PATCH /repos/me/crm/git/refs/heads/main");
		const cut = await t.run("READY.saveAll()"), there = t.saved().site.tagline;
		await set("дійшло й далі");
		const next = await t.run("READY.saveAll()");
		ok("обрив: запис дійшов, а відповідь загубилась — далі зберігає й про «чужі зміни» не питає", cut === false && there === "дійшло" && next === true && t.saved().site.tagline === "дійшло й далі" && !(await t.run("ASKED.length")), [cut, there, next, await t.run("ASKED")]);
		await t.run("1", idle);
		t.outside("Змінено деінде");
		await set("поверх");
		ok("обрив: справжні чужі зміни після того помічає", (await t.run("READY.saveAll()")) === false && (await t.run("ASKED.length")) === 1 && t.saved().site.title === "Змінено деінде", await t.run("ASKED"));

		// перша перевірка під час запуску не вдалася: версію даних знаємо й без неї
		await t.run(`(READY.Store.dropDraft(), READY.Store.saveDraft = () => true, READY.D = null, 1)`);
		t.G.lose("GET /repos/me/crm/git/ref/heads/main");
		await t.run(`(location.reload(), 1)`);
		await watch();
		await t.run("1", "READY.crmAuto.last && !READY.crmAuto.busy && !READY.S.saving");
		t.outside("Змінено ще раз");
		await set("поверх");
		ok("обрив під час запуску: зберегти можна, а чужі зміни все одно помічає", (await t.run("READY.saveAll()")) === false && (await t.run("ASKED.length")) === 1 && t.saved().site.title === "Змінено ще раз", [await t.run("ASKED"), await head()]);
		return t;
	},
	async function чужеНедописане(br) {
		const t = await admin(br, { hash: "#/content/products/new" });
		t.G.crmStore = true;
		const go = (hash, until) => t.run(`(location.hash = "${hash}", 1)`).then(() => t.run("1", until));
		const PRODUCT = `location.hash === "#/content/products/new" && document.getElementById("f-title")?.value === ""`;
		const create = async (title) => {
			await t.run(`(document.getElementById("f-title").focus(), 1)`, PRODUCT);
			await t.type(title);
			await t.run(`(document.querySelector('[data-act="item-create"][data-status="draft"]').click(), 1)`);
			await t.run("1", `READY.D.products.find((p) => p.title === "${title}")?.crmLinked && ${idle}`); // CRM відповіла
			await sleep(300);
		};
		const has = (title) => t.saved().products.some((p) => p.title === title);
		await create("Фара");
		ok("новий товар: іншого незбереженого немає — зберігається сам", has("Фара") && !(await t.run("READY.Store.dirtyAny")), t.saved().products.map((p) => p.title));

		await go(`#/content/pages/${page}`, `document.querySelector(".block")`);
		await t.run(`(document.getElementById("f-title").focus(), document.getElementById("f-title").setSelectionRange(99, 99), 1)`);
		await t.type(" недопис");
		await go("#/content/products/new", PRODUCT);
		await t.run(`(Math.random = () => 0.6, 1)`);
		await create("Дзеркало");
		const s = await t.run(`({ toast: document.querySelector(".toast")?.textContent, state: document.getElementById("save-state").textContent, asked: ASKED.length, draft: JSON.parse(localStorage.getItem(READY.Sites.at("draft")) || "{}").base })`);
		ok("новий товар: недописане на іншій сторінці в GitHub не пішло", !JSON.stringify(t.saved()).includes("недопис") && !has("Дзеркало") && !s.asked, t.saved().pages.map((p) => p.title));
		ok("новий товар: у CRM він є, тут лишається чернеткою, і про «Зберегти» сказано", t.G.crm.some((r) => r.name === "Дзеркало") && /Товар створено в CRM.*«Зберегти».*незбережені правки/.test(s.toast || "") && s.state === "Не збережено: base.json" && s.draft?.products.some((p) => p.title === "Дзеркало") && JSON.stringify(s.draft.pages).includes("недопис"), [s.toast, s.state]);
		await t.run("READY.saveAll()");
		await t.run("1", idle);
		ok("новий товар: «Зберегти» записує все разом", has("Дзеркало") && JSON.stringify(t.saved().pages).includes("недопис"));

		// панель «Склад (CRM)» наявного товару — за тим самим правилом
		const PANEL = `document.querySelector('[data-act="crm-save"]')`;
		const priceTo = async (v) => {
			await t.run(`((el) => { el.value = "${v}"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.getElementById("f-price_uah"))`, PANEL);
			await t.run(`(${PANEL}.click(), 1)`);
			await t.run("1", `READY.D.products.find((p) => p.id === "${product}").crmSeen?.price_minor === ${v * 100} && ${idle}`);
			await sleep(300);
		};
		const saved = () => t.saved().products.find((p) => p.id === product).price;
		await go(`#/content/products/${product}`, PANEL);
		await priceTo(140);
		ok("панель складу: змінено лише цей товар — зберігає", saved() === 140 && !(await t.run("READY.Store.dirtyAny")), saved());
		await go(`#/content/pages/${page}`, `document.querySelector(".block")`);
		await t.run(`(document.getElementById("f-title").focus(), 1)`);
		await t.type("чернетка ");
		await go(`#/content/products/${product}`, PANEL);
		await priceTo(150);
		ok("панель складу: є недописане деінде — не зберігає й каже про це", saved() === 140 && !JSON.stringify(t.saved()).includes("чернетка ") && (await t.run(`document.getElementById("crm-panel").textContent`)).includes("інші незбережені правки"), [saved(), await t.run(`document.getElementById("crm-panel").textContent`)]);
		return t;
	},
	async function вікноСинхронізації(br) {
		const t = await admin(br, { hash: "#/content/products", crm: [row("t1", 1), row("t2", 1), row("t9", 4, { name: "Лише в CRM" })] });
		t.G.crmStore = true;
		const sync = async (tick = "") => {
			await t.run(`(document.querySelector('[data-act="crm-sync"]').click(), 1)`, `document.querySelector('[data-act="crm-sync"]')`);
			await t.run(`(${tick || 1}, document.querySelector('[data-act="crm-sync-apply"]').click(), 1)`, `document.querySelector('[data-act="crm-sync-apply"]')`);
			return t.run(`document.querySelector(".modal").textContent`, `/Синхронізацію завершено/.test(document.querySelector(".modal")?.textContent)`);
		};
		const price = () => t.saved().products.find((p) => p.id === product).price;
		t.G.crm[0].price_minor = 12000;
		const alone = await sync();
		ok("вікно синхронізації: незбереженого немає — зберігає само", price() === 120 && !/ще не збережено/.test(alone) && !(await t.run("READY.Store.dirtyAny")), [price(), alone]);
		await t.run(`(READY.closeModal(), READY.D.site.tagline = "недописане", READY.Store.touch("base"), 1)`, idle);
		t.G.crm[0].price_minor = 13000;
		const other = await sync(`document.querySelector('[data-crm-import="t9"]').checked = true`);
		ok("вікно синхронізації: недописане разом із нею не зберігається, і про це сказано", price() === 120 && t.saved().site.tagline !== "недописане" && /Синхронізоване ще не збережено.*«Зберегти»/.test(other), [price(), other]);
		ok("вікно синхронізації: синхронізоване лишається чернеткою", await t.run(`READY.D.products.some((p) => p.title === "Лише в CRM") && READY.D.products.find((p) => p.id === "${product}").price === 130 && READY.Store.dirty.base`));
		await t.run("READY.saveAll()");
		ok("вікно синхронізації: «Зберегти» записує все разом", price() === 130 && t.saved().site.tagline === "недописане" && t.saved().products.some((p) => p.title === "Лише в CRM"));
		return t;
	},
	async function статусВерсії(br) {
		const hash = `#/content/products/${product}`, t = await admin(br, { hash });
		const card = async () => { await sleep(250); return t.run(`(document.getElementById("pub-state") || document.querySelector(".pub-box .top")).textContent.replace(/\\s+/g, " ").trim()`, `document.querySelector(".pub-box")`); };
		const act = (name) => t.run(`(document.querySelector('[data-act="${name}"]').click(), document.querySelector(".toast")?.textContent.trim())`);
		const SEEN = /Відвідувачі бачать/;
		let c = await card();
		ok("статус версії: опубліковане й не змінене — «бачать»", /Опублікована версія.*Відвідувачі бачать цю версію/.test(c), c);
		await t.run(`(document.getElementById("f-title").focus(), 1)`);
		await t.type("Нова ");
		c = await card();
		ok("статус версії: правка ще не збережена — «Не збережено»", /Не збережено.*коли збережете й опублікуєте сайт/.test(c) && !SEEN.test(c), c);
		t.G.offline = true; // невдале збереження ставить нову дату «Оновлено», але на сайті та сама версія
		const cut = await t.run("READY.saveAll()"), title = `document.getElementById("f-title")`;
		const typed = await t.run(`((el) => { const v = el.value; el.value = v.replace("Нова ", ""); el.dispatchEvent(new Event("input", { bubbles: true })); return v; })(${title})`);
		c = await card();
		ok("статус версії: не зберіг і повернув, як було, — далі «бачать»", cut === false && typed === "Нова Товар 1" && SEEN.test(c), [cut, typed, c]);
		t.G.offline = false;
		await t.run(`((el) => { el.value = "Нова Товар 1"; el.dispatchEvent(new Event("input", { bubbles: true })); READY.pub.at = 0; return 1; })(${title})`); // GitHub у цій вкладці ще не питали
		await t.run("READY.saveAll()");
		c = await card();
		ok("статус версії: збережено, а сайт не опубліковано — «побачать після»", /Збережено.*побачать цю версію після «Опублікувати сайт»/.test(c) && !SEEN.test(c), c);
		t.G.offline = true;
		await t.run(`(localStorage.setItem(READY.Sites.at("checked"), "2026-12-22T00:00:00Z"), READY.rerender(), 1)`);
		ok("статус версії: давнішої публікації замало", !SEEN.test(await card()), await card());
		t.G.offline = false;
		await t.run("READY.deployGitHub()");
		c = await card();
		ok("статус версії: опубліковано — картка оновилась сама, але сайт ще розкладається", /Опублікована версія.*за кілька хвилин/.test(c), c);
		await t.run(`(READY.Store.saved.base = READY.Store.saved.base.replaceAll("2026-12-23T12:00:00.000Z", "2026-12-23T10:00:00.000Z"), localStorage.setItem(READY.Sites.at("checked"), "2026-12-23T11:00:00Z"), READY.rerender(), 1)`);
		c = await card();
		ok("статус версії: минув час — «бачать»", /Відвідувачі бачать цю версію/.test(c), c);

		const off = await act("item-publish");
		c = await card();
		ok("статус версії: зняте лишається на сайті, доки його не опублікують", /Збережіть і опублікуйте/.test(off || "") && /Чернетка.*Із сайту зникне, коли збережете й опублікуєте/.test(c), [off, c]);
		const on = await act("item-publish");
		ok("статус версії: кнопка «Опублікувати» не каже, що вже опубліковано", /Збережіть і опублікуйте сайт/.test(on || "") && !/^Опубліковано/.test(on), on);

		await t.run(`(READY.S.listTab = "", location.hash = "#/content/products/new", 1)`);
		await t.run(`(document.getElementById("f-title").focus(), 1)`, `location.hash === "#/content/products/new" && document.getElementById("f-title")?.value === ""`);
		await t.type("Чернетка-новачок");
		await t.run(`(document.querySelector('[data-act="item-create"][data-status="draft"]').click(), 1)`);
		await t.run("1", idle);
		const box = await t.run(`document.querySelector(".pub-box").textContent`, `!location.hash.endsWith("/new") && document.querySelector(".pub-box")`);
		ok("статус версії: у чернетки, якої не публікували, немає дати публікації", /Чернетка/.test(box) && !/Дата публікації/.test(box), box);
		await t.run("READY.saveAll()");

		// сайт опублікували з іншого браузера: цей памʼятає лише давнішу публікацію
		const from = async (date) => {
			t.G.date = date;
			await t.run(`(localStorage.setItem(READY.Sites.at("checked"), "2026-12-01T00:00:00Z"), location.hash = "${hash}", 1)`, idle);
			await t.run(`(location.reload(), 1)`);
			await t.run("1", `document.querySelector(".pub-box") && typeof READY !== "undefined" && READY.crmAuto.last && !READY.crmAuto.busy`);
			return card();
		};
		const later = await from("2026-12-23T12:00:00Z"), sooner = await from("2026-12-23T11:59:00Z"); // збережено о 12:00
		ok("статус версії: публікацію з іншого браузера видно з GitHub", !/після «Опублікувати сайт»/.test(later) && /Опублікована версія/.test(later) && /після «Опублікувати сайт»/.test(sooner), [later, sooner]);
		await t.run(`(READY.GH.api = async () => { throw new Error("немає"); }, READY.pub.at = 0, READY.rerender(), 1)`);
		c = await card();
		ok("статус версії: GitHub мовчить — чесно «не вдалося перевірити»", /Не вдалося перевірити/.test(c), c);
		return t;
	},
	async function позначитиВсі(br) {
		const cat = base.categories.find((c) => !c.deleted).id;
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => { const p = d.products[0]; d.products = Array.from({ length: 45 }, (_, i) => ({ ...p, id: `B-${i}`, slug: `tovar-${i}`, title: `${i < 25 ? "Фара" : "Дзеркало"} ${i + 1}`, price: 100, compareAt: null, category: null, crmId: `b${i}`, crmLinked: false, crmSeen: undefined })); } });
		const tick = (sel) => t.run(`(document.querySelector('${sel}').click(), 1)`, `document.querySelector('${sel}')`);
		const ALLBOX = `[data-act-input="bulk-all"]`, all = () => tick(ALLBOX);
		const look = () => t.run(`(() => { const a = document.querySelector('${ALLBOX}'), vis = [...document.querySelectorAll("tr[data-row]:not([hidden])")]; return { count: document.getElementById("bulk-count").textContent, bar: !document.getElementById("bulk-bar").hidden, all: a.indeterminate ? "частина" : a.checked, rows: vis.length, ticked: vis.filter((r) => r.querySelector("input").checked).length }; })()`);
		const filter = (name, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); return 1; })(document.querySelector('[data-act-input="${name}"]'))`);
		const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
		await all();
		let s = await look();
		ok("позначити всі: усі 45, а не 20 на сторінці, і про невидимі сказано", same(s, { count: "Обрано: 45, на цій сторінці 20", bar: true, all: true, rows: 20, ticked: 20 }), s);
		await tick(`[data-act="pg"][data-go="last"]`);
		s = await look();
		ok("позначити всі: на іншій сторінці позначки на місці", same(s, { count: "Обрано: 45, на цій сторінці 5", bar: true, all: true, rows: 5, ticked: 5 }), s);
		await tick("tr[data-row]:not([hidden]) input");
		s = await look();
		ok("позначити всі: зняли одну — галочка в шапці стає частковою", s.count.startsWith("Обрано: 44") && s.all === "частина" && s.ticked === 4, s);
		await filter("filter-rows", "дзеркало");
		s = await look();
		ok("позначити всі: пошук лишає позначеними лише знайдені", s.count === "Обрано: 19" && s.rows === 20 && s.all === "частина", s);
		await all(); // часткова → усі знайдені
		await filter("filter-rows", "");
		s = await look();
		ok("позначити всі: після пошуку позначено саме знайдені 20", s.count === "Обрано: 20, на цій сторінці 0" && s.ticked === 0 && s.all === "частина", s);

		const titles = `READY.D.products.filter((p) => p.price !== 100).map((p) => p.title.split(" ")[0])`;
		await t.run(`(document.querySelector('[data-act="bulk-price"]').click(), 1)`);
		await t.run(`(() => { const el = document.querySelector("#bp-value"); el.value = "10"; el.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#bp-ok").click(); })()`, `document.querySelector("#bp-value")`);
		const priced = await t.run(titles);
		s = await look();
		ok("позначити всі: ціна змінилась в усіх позначених, вони лишились позначеними", priced.length === 20 && priced.every((x) => x === "Дзеркало") && s.count.startsWith("Обрано: 20"), [priced.length, s]);
		await t.run(`(document.querySelector('[data-act="bulk-cat"]').click(), [...document.querySelectorAll('[data-act="run"]')].reverse().find((x) => x.textContent.trim() === ${JSON.stringify(base.categories.find((c) => c.id === cat).title)}).click(), 1)`);
		ok("позначити всі: категорію змінено в усіх позначених", (await t.run(`READY.D.products.filter((p) => p.category === "${cat}").length`)) === 20);

		// список перемальовує фон (склад CRM): позначки не губляться
		t.G.crm = [row("b0", 0)];
		await t.run(`(READY.D.products[0].crmLinked = true, READY.D.products[0].inStock = true, document.activeElement?.blur?.(), document.querySelector("tr[data-row]").setAttribute("data-old", ""), READY.crmAutoSync(true))`, idle);
		await t.run("1", `!document.querySelector("tr[data-old]")`);
		s = await look();
		ok("позначити всі: фонове оновлення складу позначок не знімає", s.count.startsWith("Обрано: 20"), s);

		const bulk = (op, answer) => t.run(`(window.ASKED = [], window.ANSWER = ${answer}, document.querySelector('[data-act="bulk"][data-op="${op}"]').click(), { asked: ASKED, trash: READY.D.products.filter((p) => p.deleted).length, drafts: READY.D.products.filter((p) => p.status === "draft").length, toast: document.querySelector(".toast")?.textContent.trim() })`);
		const no = await bulk("trash", false), yes = await bulk("trash", true);
		ok("позначити всі: у кошик разом із невидимими — лише після питання з кількістю", no.trash === 0 && no.asked.length === 1 && /20.*на інших сторінках списку: 20/.test(no.asked[0]) && yes.trash === 20, [no, yes]);
		await all();
		const draft = await bulk("draft", true);
		ok("позначити всі: знято з публікації всі 25, і сказано, що сайт треба опублікувати", draft.drafts === 25 && /Знято з публікації: 25. Збережіть і опублікуйте сайт/.test(draft.toast), draft);
		await filter("filter-rows", "такого немає");
		await all();
		s = await look();
		ok("позначити всі: нічого не знайдено — нічого й не позначено", !s.bar && s.rows === 0, s);
		return t;
	},
	async function формаНаТелефоні(br) {
		const t = await admin(br), cat = base.categories.find((c) => !c.deleted).id;
		const pages = { товар: `products/${product}`, головна: `pages/${page}`, категорія: `product_categories/${cat}`, "новий товар": "products/new", "нова сторінка": "pages/new" };
		// за край не виходить нічого: ні сама сторінка, ні поле, ні кнопка в панелі; те, що гортається у власній рамці, — не рахується
		const LOOK = `(() => { const m = document.querySelector("main"), right = m.getBoundingClientRect().left + m.clientWidth, bar = document.querySelector(".editor-bar").getBoundingClientRect();
			const own = (e) => { for (let p = e.parentElement; p && p !== m; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) return true; return false; };
			const over = [...m.querySelectorAll(".editor *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > right + 1 && !own(e); }).map((e) => e.id || e.className || e.tagName);
			const low = [...document.querySelectorAll(".editor-bar .btn")].filter((b) => b.offsetWidth && b.getBoundingClientRect().bottom > bar.bottom).map((b) => b.textContent.trim());
			return { wide: Math.max(m.scrollWidth - m.clientWidth, document.documentElement.scrollWidth - innerWidth), over: over.slice(0, 3), low, save: [...document.querySelectorAll('.editor-bar [data-act="item-create"], .editor-bar [data-act="item-publish"]')].every((b) => b.offsetWidth) }; })()`;
		for (const w of [320, 390, 844]) {
			await t.send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: w < 761 });
			const bad = {};
			for (const [name, p] of Object.entries(pages)) {
				await t.run(`(location.hash = "#/content/${p}", 1)`);
				const r = await t.run(LOOK, `location.hash === "#/content/${p}" && document.querySelector(".editor-bar") && document.querySelector("#f-title")`);
				if (r.wide > 0 || r.over.length || r.low.length || !r.save) bad[name] = r;
			}
			ok(`телефон, ${w} px: форми запису вміщаються, кнопки на місці`, !Object.keys(bad).length, bad);
		}
		return t;
	},
	async function заголовокГоловної(br) {
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => { d.site.tagline = "Слоган"; delete d.pages.find((p) => p.slug === "home").seo; } });
		const FIELD = `[...document.querySelectorAll(".side-sec .field")].find((f) => f.querySelector("label")?.textContent === "SEO-заголовок").querySelector("input")`;
		const html = (path) => t.run(`READY.buildSite().find(([p]) => p === "${path}")[1].match(/<title>([^<]*)/)[1]`);
		const ph = await t.run(`${FIELD}.placeholder`, FIELD), plain = await html("index.html");
		ok("SEO-заголовок головної: порожнє поле показує справжній заголовок", ph === plain && plain.startsWith("Тест") && plain.endsWith("Слоган"), [ph, plain]);
		await t.run(`(${FIELD}.focus(), 1)`);
		await t.type("Запчастини у Львові");
		const serp = await t.run(`document.querySelector("#serp .serp-box").children[1].textContent`), title = await html("index.html");
		ok("SEO-заголовок головної: вписане йде в Google як є, і превʼю показує те саме", title === "Запчастини у Львові" && serp === title, [title, serp]);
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
	async function вибірПосилання(br) {
		const cat = base.categories.find((c) => !c.deleted && c.status === "published");
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => {
			d.products[0].sku = "AB-77";
			d.site.business = { ...d.site.business, phone: "+38 (063) 111-22-33" };
			const contact = d.pages.find((p) => p.slug === "contact");
			contact.blocks.push({ _type: "marketing_text", _key: "anc", values: { headline: "Як доїхати", anchor_id: "doyizd", body: { pt: "Текст" } } });
			d.pages.find((p) => p.slug === "home").blocks = [{ _type: "marketing_hero", _key: "hero", values: { headline: "Привіт", primary_cta_label: "Далі", primary_cta_url: "/nema" } }, { _type: "shop_featured", _key: "feat", values: { headline: "Хіт" } }, { _type: "marketing_text", _key: "txt", values: { body: { pt: "сюди" } } }];
		} });
		const B = (i) => `READY.D.pages.find((p) => p.slug === "home").blocks[${i}].values`;
		await t.run(`(document.querySelectorAll(".block .block-row").forEach((x) => x.click()), 1)`, `document.querySelector(".block")`);
		const pickAt = (sel) => t.run(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); b.click(); return !!document.querySelector("#link-list"); })()`);
		const rows = () => t.run(`[...document.querySelectorAll("#link-list .link-row")].map((x) => x.dataset.url)`);
		const search = (q) => t.run(`(() => { const i = document.querySelector('[data-act-input="filter-links"]'); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event("input", { bubbles: true })); return [...document.querySelectorAll("#link-list .link-row")].map((x) => x.dataset.url); })()`);
		const take = (url) => t.run(`(document.querySelector('#link-list .link-row[data-url="${url}"]').click(), !document.querySelector("#link-list"))`);
		const HERO = `.link-in:has(input[value="/nema"]) [data-act="link-pick"]`;
		const before = await t.run(`!!document.querySelector(".block .link-bad")`), open = await pickAt(HERO), all = await rows();
		const want = ["/", "/contact", `/category/${cat.slug}`, `/shop/${data().products[0].slug}`, "/contact#doyizd", "tel:+380631112233"];
		const paths = await t.run(`READY.buildSite().map(([p]) => p)`), live = await t.run(`[...document.querySelectorAll("#link-list .link-row:not(:has(.badge))")].map((x) => x.dataset.url)`);
		ok("вибір посилання: у списку сторінки, категорії, товари, розділи й телефон", open && want.every((u) => all.includes(u) || (/category/.test(u) && all.some((x) => x.endsWith("/" + cat.slug)))), [want, all]);
		ok("вибір посилання: кожна адреса зі списку на сайті є, чернетки позначено", live.length > 10 && live.length < all.length && live.filter((u) => u.startsWith("/")).every((u) => { const p = decodeURIComponent(u.split("#")[0].slice(1)); return paths.includes(p ? `${p}/index.html` : "index.html"); }), [live, paths]);
		const byCode = await search("ab77"), byName = await search("контакт"), none = await search("щщщ");
		ok("вибір посилання: пошук за назвою й артикулом", byCode.length === 1 && byCode[0].endsWith(data().products[0].slug) && byName.includes("/contact") && !none.length, [byCode, byName, none]);
		await search("");
		const shut = await take("/contact");
		ok("вибір посилання: обране — у полі й у даних, зауваження зникло", shut && (await t.run(`${B(0)}.primary_cta_url`)) === "/contact" && before && !(await t.run(`!!document.querySelector(".block .link-bad")`)), await t.run(B(0)));
		await pickAt(`.link-in [data-kind="products"]`);
		const goods = await rows();
		await take(data().products[1].slug);
		ok("вибір посилання: поле товару отримує товар, а не адресу", goods.length === 2 && (await t.run(`${B(1)}.product_slug`)) === data().products[1].slug, [goods, await t.run(B(1))]);
		await t.run(`((a) => { a.focus(); getSelection().selectAllChildren(a); })(document.querySelector(".block .rt-area")), 1`);
		await t.run(`(document.querySelector('.block [data-cmd="link"]').click(), 1)`);
		await pickAt(".rt-linkbar .link-in [data-act=link-pick]");
		await take("/contact");
		await t.run(`(document.querySelector('.block [data-rte="ok"]').click(), 1)`);
		ok("вибір посилання: у тексті — на виділені слова", (await t.run(`${B(2)}.body.pt`)) === "[сюди](/contact)", await t.run(B(2)));
		await t.run(`(READY.D.menus.find((m) => m.name === "primary").items = [{ label: "Пункт", url: "/", children: [{ label: "Під", url: "" }] }], location.hash = "#/menus/primary", 1)`);
		await t.run("1", `document.querySelectorAll('[data-act="link-pick"]').length || document.querySelector(".menu-item, [data-act='menu-toggle']")`);
		const seen = await t.run(`document.querySelectorAll('[data-act="link-pick"]').length`);
		if (seen < 2) await t.run(`(document.querySelectorAll('[aria-expanded="false"]').forEach((x) => x.closest("main, .content, .page")?.contains(x) && x.click()), 1)`);
		await t.run(`(document.querySelector('.link-in:has([aria-label="URL підпункту"]) [data-act="link-pick"]').click(), 1)`, `document.querySelector('[aria-label="URL підпункту"]')`);
		await take("/contact");
		ok("вибір посилання: підпункт меню", (await t.run(`READY.D.menus.find((m) => m.name === "primary").items[0].children[0].url`)) === "/contact");
		await t.run(`(location.hash = "#/settings/redirects", 1)`);
		return t;
	},
	async function масовіЗміни(br) {
		const cats = base.categories.filter((c) => !c.deleted);
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => { Object.assign(d.products[0], { price: 199, compareAt: null }); Object.assign(d.products[1], { price: 0 }); d.products.push({ ...d.products[0], id: "P-3", slug: "tretii", title: "Товар 3", price: 1000, compareAt: 1500, currency: "USD", crmId: "", crmLinked: false }); } });
		const P = `Object.fromEntries(READY.D.products.map((p) => [p.title.slice(-1), [p.price, p.compareAt ?? null]]))`;
		const mark = () => t.run(`(document.querySelectorAll('tr[data-row] input[type="checkbox"]').forEach((x) => x.checked || x.click()), document.querySelectorAll('[data-act="bulk-price"], [data-act="bulk-cat"]').length)`, `document.querySelector('tr[data-row] input[type="checkbox"]')`);
		const set = (o) => t.run(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(o)})) { const el = document.querySelector('#bp-' + k); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } return { ok: document.querySelector("#bp-ok").disabled ? "" : document.querySelector("#bp-ok").textContent, list: document.querySelector("#bp-list").innerText, hint: document.querySelector("#bp-hint").textContent }; })()`);
		const open = () => t.run(`(document.querySelector('[data-act="bulk-price"]').click(), !!document.querySelector("#bp-list"))`), apply = () => t.run(`(document.querySelector("#bp-ok").click(), ${P})`);
		const buttons = await mark();
		await open();
		const bad = await set({ value: "абв" }), minus = await set({ value: "-10", old: "sale" });
		ok("масова ціна: не число — кнопка вимкнена; товар без ціни пропущено", buttons === 2 && !bad.ok && /не число/.test(bad.hint) && minus.ok === "Змінити ціни: 2" && /немає ціни/.test(minus.list), [buttons, bad, minus]);
		const sale = await apply();
		ok("масова ціна: −10 % із закресленою нинішньою ціною", JSON.stringify(sale) === JSON.stringify({ 1: [179, 199], 2: [0, null], 3: [900, 1000] }), sale);
		ok("масова ціна: товари лишаються позначеними", (await t.run(`document.getElementById("bulk-count").textContent`)) === "Обрано: 3" && !(await t.run(`document.getElementById("bulk-bar").hidden`)));
		await mark(); await open();
		await set({ op: "sum", value: "50,5", round: "0.01", old: "clear" });
		const sum = await apply();
		ok("масова ціна: + 50,50 до копійок, стару ціну прибрано", JSON.stringify(sum) === JSON.stringify({ 1: [229.5, null], 2: [0, null], 3: [950.5, null] }), sum);
		await mark(); await open();
		const zero = await set({ op: "sum", value: "-5000" });
		await set({ op: "set", value: "300" });
		const same = await apply();
		ok("масова ціна: від'ємної не буває; одна ціна — усім, і товару без ціни", !zero.ok && /нульовою/.test(zero.list) && Object.values(same).every(([p]) => p === 300), [zero, same]);
		const choose = (label) => t.run(`(() => { document.querySelector('[data-act="bulk-cat"]').click(); const b = [...document.querySelectorAll('[data-act="run"]')].reverse().find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return "немає пункту"; b.click(); return READY.D.products.map((p) => p.category); })()`);
		await mark();
		const cat = await choose(cats[1].title);
		await mark();
		const none = await choose("Без категорії");
		ok("масова категорія: усім позначеним; «Без категорії» — прибирає", Array.isArray(cat) && cat.every((c) => c === cats[1].id) && Array.isArray(none) && none.every((c) => c === null), [cat, none]);
		t.G.crmStore = true;
		await t.run(`READY.saveAll().then(() => 1)`);
		await t.run("1", idle + " && READY.D.products[0].crmSeen?.price_minor === 30000");
		const saved = t.saved().products, crm = t.G.crm.find((r) => r.slug === "t1");
		ok("масова ціна: збережено, нова ціна пішла в CRM", saved.every((p) => p.price === 300) && crm.price_minor === 30000, [saved.map((p) => p.price), crm]);
		return t;
	},
	async function формаЗвязку(br) {
		const API = "https://api.test/api/public/order", FORM = { _type: "marketing_form", _key: "f", values: { headline: "Напишіть нам" } };
		const old = (d) => { d.blockTypes = d.blockTypes.filter((b) => b.type !== "marketing_form"); for (const c of d.collections) for (const f of c.fields) if (f.validation?.allowedTypes) f.validation.allowedTypes = f.validation.allowedTypes.filter((x) => x !== "marketing_form"); for (const k of Object.keys(d.site.texts)) if (/^(form|messageLabel)/.test(k)) delete d.site.texts[k]; };
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => { old(d); Object.assign(d.site, { orderApiUrl: API, turnstileSiteKey: "" }); } });
		await t.run(`(document.querySelector('[data-act="block-add"], [data-act="add-block"], [data-act="block-picker"]').click(), 1)`, `document.querySelector(".block")`);
		const added = await t.run(`(() => { const b = [...document.querySelectorAll(".modal button")].find((x) => /Форма зв'язку/.test(x.textContent)); b?.click(); return READY.D.pages.find((p) => p.slug === "home").blocks.map((b) => b._type); })()`);
		ok("форма: у старих даних блока не було — адмінка його має й додає", added.includes("marketing_form"), added);
		const site = (patch = "") => t.run(`(() => { ${patch}; return READY.buildSite().find(([p]) => p === "index.html")[1]; })()`);
		const html = await site(`READY.D.pages.find((p) => p.slug === "home").blocks = [${JSON.stringify(FORM)}]`);
		const sent = [];
		let answer = { status: 503, body: JSON.stringify({ error: "boom" }) };
		const s = await newTab(br, (f) => (f === "site.html" ? html : null), { net: ({ url, method, body }) => (/\/contact$/.test(url.pathname) && method === "POST" ? (sent.push({ url: url.href, ...JSON.parse(body) }), answer) : null) });
		await s.open("site.html");
		const fill = (o, submit = true) => s.run(`(async () => { const f = document.querySelector("[data-contact-form] form"); for (const [k, v] of Object.entries(${JSON.stringify(o)})) k === "consent" ? (f.elements[k].checked = v) : (f.elements[k].value = v); ${submit ? "f.requestSubmit();" : ""} await new Promise((r) => setTimeout(r, 300)); return { st: document.querySelector("[data-contact-status]").textContent, form: getComputedStyle(f).display !== "none", done: !document.querySelector("[data-contact-done]").hidden, message: f.elements.message.value }; })()`, `document.querySelector("[data-contact-form] form")`);
		const T = base.site.texts;
		const empty = await fill({ name: "Оля" }), noWay = await fill({ message: "Чи є фара?", consent: true }), short = await fill({ phone: "063" });
		ok("форма: без повідомлення, контакту чи з коротким номером не йде", !sent.length && noWay.st === T.formNoContact && short.st === T.phoneError && empty.form, [empty, noWay, short]);
		const fail = await fill({ phone: "+380 63 111 22 33" });
		answer = { status: 200, body: '{"ok":true}' };
		const good = await fill({});
		ok("форма: збій сервера — повідомлення, написане ціле", fail.st === T.formError && fail.form && fail.message === "Чи є фара?", fail);
		ok("форма: надіслано на …/contact разом зі згодою, далі подяка", good.done && !good.form && sent.length === 2 && sent[1].url === "https://api.test/api/public/contact" && sent[1].name === "Оля" && sent[1].message === "Чи є фара?" && sent[1].consent.given && sent[1].consent.text.startsWith(T.formConsent.slice(0, 20)), [good, sent]);
		for (const e of s.errors) ok("форма: помилка на сайті", false, e);
		await s.close();
		const key = await site(`READY.D.site.turnstileSiteKey = "0xKEY"`), off = await site(`READY.D.site.orderApiUrl = ""`);
		ok("форма: «я не робот» тимчасово вимкнено (TODO: повернути — тоді з ключем віджет має бути), без адреси API форми немає", /<form/.test(key) && !/<div class="cf-turnstile/.test(key) && !/challenges\.cloudflare\.com/.test(key) && !/<form/.test(off));
		return t;
	},
	async function готовоДоЗапуску(br) {
		const t = await admin(br, { mutate: (d) => {
			const text = (v, k = "b") => ({ _type: "marketing_text", _key: k, values: v });
			d.categories = d.categories.map((c) => ({ ...c, status: "draft" })); // приклади категорій тут ні до чого
			Object.assign(d.site, { business: {}, orderApiUrl: "http://127.0.0.1:8787/order", lang: "uk", tagline: "Запчастини" });
			d.theme = { ...d.theme, topbarEnabled: false };
			d.menus.forEach((m) => { m.items = [{ label: "BMW and Mercedes", url: "/" }]; });
			for (const p of d.pages) if (!["home", "contact", "footer"].includes(p.slug)) p.status = "draft";
			d.pages.find((p) => p.slug === "footer").blocks = [];
			d.pages.find((p) => p.slug === "home").blocks = [text({ headline: "Своє", body: { pt: "Добрий день. Працюємо з Toyota, Lexus і Range Rover Sport." } }), { _type: "marketing_hero", _key: "h", values: { headline: "Головна", primary_cta_label: "Далі", primary_cta_url: "" } }];
			d.pages.find((p) => p.slug === "contact").blocks = [text({ headline: "Welcome to our store", body: { pt: "Lorem ipsum\n\n- Телефон:\n- Пошта: на картці\n\nхочу пропрпр" } })];
			d.products[1].title = "Тест копія";
			d.products[0].faq = [{ q: "Запитання?", a: "Відповідь!" }];
			d.products[0].description = "Доставка велосипедів по місту";
			d.products[1].price = 0;
		} });
		const list = (patch = "") => t.run(`(() => { ${patch}; return READY.LC.launchCheck().filter((x) => x.level !== "ok" && !x.hidden).map((x) => x.level + ": " + x.msg); })()`, "READY.LC");
		await t.run("1", `document.querySelector('.badge[href="#/launch"]')`);
		const badge = await t.run(`document.querySelector('.badge[href="#/launch"]').textContent`), was = await list();
		const need = [/error: Сторінка «Контакти» — не українською.*Welcome to our store/, /заглушка.*Lorem ipsum/, /Товар «Товар 1» — заглушка.*«Запитання\?», «Відповідь!»/, /не заповнено: «Телефон:»/, /error: Адреса API замовлень.*127\.0\.0\.1/, /error: Телефону на сайті немає ніде/, /error: .*«Далі»/, /error: Товари без ціни.*Тест копія/, /warn: «Тест копія» схоже на тестовий/];
		ok("готово до запуску: чужий текст, заглушка, 127.0.0.1, телефон, кнопка без адреси, товар без ціни", need.every((r) => was.some((x) => r.test(x))), [need.filter((r) => !was.some((x) => r.test(x))).map(String), was]);
		ok("готово до запуску: своє й назви марок — не чужі", !was.some((x) => /«Головна» — не укр|Range Rover|Меню/.test(x)), was);
		ok("готово до запуску: на головній видно, скільки заважає", badge === `заважає: ${was.filter((x) => x.startsWith("error")).length}`, badge);
		await t.run(`(location.hash = "#/launch", 1)`);
		const shown = await t.run(`document.querySelectorAll(".issue-row").length`, `document.querySelector(".launch-area")`);
		await t.run(`([...document.querySelectorAll(".issue-row")].find((x) => /тестовий/.test(x.textContent)).querySelector("button").click(), 1)`);
		const hid = await t.run(`[document.querySelectorAll("div.launch-area .issue-row").length, document.querySelectorAll("details.launch-area .issue-row").length, READY.D.admin.launchOk.length]`, `document.querySelector("details.launch-area")`);
		await t.run(`(document.querySelector("details.launch-area button").click(), 1)`);
		const back = await t.run(`[document.querySelectorAll("div.launch-area .issue-row").length, READY.D.admin.launchOk ?? null]`, `!document.querySelector("details.launch-area")`);
		ok("готово до запуску: «Так і треба» ховає зауваження, «Повернути» — повертає", shown === was.length && hid.join() === [shown - 1, 1, 1].join() && back[0] === shown && back[1] === null, [shown, was.length, hid, back]);
		const now = await list(`
			const D = READY.D, home = D.pages.find((p) => p.slug === "home"), c = D.pages.find((p) => p.slug === "contact");
			D.site.business = { phone: "+38 (063) 111-22-33", email: "" }; D.site.orderApiUrl = "https://api.test/order";
			c.blocks[0].values = { headline: "Вітаємо", body: { pt: "- Телефон: +38 (063) 111-22-33\\n- Пошта: shop@site.ua" } };
			delete D.products[0].faq; home.blocks[1].values.primary_cta_url = "/contact"; Object.assign(D.products[1], { title: "Фара", price: 10 });`);
		ok("готово до запуску: виправлене зникає зі списку", !now.some((x) => need.some((r) => r.test(x))) && !now.some((x) => /^error/.test(x)), now);
		const word = await list(`READY.D.admin.launchWords = "вело, розвело"`), clean = await list(`READY.D.products[0].description = "Розвело руками"; READY.D.admin.launchWords = "вело"`);
		ok("готово до запуску: «Чужі слова» шукає за початком слова", word.filter((x) => /чуже слово «вело» \(1\): «Доставка велосипедів/.test(x)).length === 1 && !clean.some((x) => /чуже слово/.test(x)), [word, clean]);
		const fake = await list(`READY.D.site.business.phone = "+380000000000"`), ru = await list(`READY.D.site.business.phone = "+380631112233"; READY.D.pages.find((p) => p.slug === "home").blocks[0].values.headline = "Мы продаём запчасти, были и будем"`);
		ok("готово до запуску: номер-зразок і російська на українському сайті", fake.some((x) => /номер-зразок/.test(x)) && ru.some((x) => /не українською/.test(x)), [fake, ru]);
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
