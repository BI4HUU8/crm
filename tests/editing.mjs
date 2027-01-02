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
 * Ще: зависле збереження закінчується, історія версій — у revisions/, відновлена версія не відвʼязує товар від CRM, адреса в блоці йде за записом,
 * загублена дужка в стилях не роздягає сайт, усі екрани вміщаються на телефоні, сірий текст читається.
 * І ще: залишок після помилки CRM, завислий запит до CRM, «усе опубліковано» з неточним годинником, порожні блоки й фото, яких немає,
 * адреса фото для копіювання, фото відкинутих змін не лишаються в репозиторії.
 * Також: категорія з товарами й згаданий у блоках запис ідуть у кошик лише після питання, фото записів із кошика не «ніде».
 * І ще: фото в рядку блока можна прибрати, копія не краде «ID секції» й canonical, видалений рядок не розгортає сусіда, логотип з чужого сайту,
 * пошук сторінок за адресою, «назад» у кошик, IndexNow через CRM, позначка зламаного посилання на телефоні.
 * І ще: однакові адреси в кошику, «Вище»/«Нижче» під час пошуку, вікно, відкрите під час синхронізації з CRM, «Без назви» — не на сайт,
 * нові замовлення на головній, назва вкладки браузера.
 * Ще: 3000 товарів у списку, пошук без збігів, повідомлення не стирають помилок, ціна 0, «⋯» блока без наведення.
 * Магазин одягу: розміри нового й наявного товару, їхній склад у CRM, конфлікт залишку, ціна з CRM, історія версій, копія.
 * Розміри фото (sizes.js): свої числа, хибні числа, оновлення копій наявних фото.
 * Обрізання фото (crop.js): рамка мишкою, клавішами й числами, заміна скрізь, копія, повторне обрізання, повернення оригіналу.
 * Знову обрізане фото: щоразу нова назва файлу, фото у відновленій версії, чуже вікно, копії, які саме створюються, фото, видалене під час запису.
 * І ще: публікація без непрочитаного фото — не «усе опубліковано», чернетки у вікні меню позначено, поля не стиснуті на жодній ширині.
 * Ще: новий товар чи розмір не затирає позиції, яка в CRM уже є під цим ID, і не обнуляє мінімумів; посилання viber: і tg: у тексті, стертий заголовок,
 * фото .jfif, зразок у Google під час набору, крайній блок «вгору», друга чужа зміна.
 * І ще: ревізія не повертає наявності всупереч складу й не підміняється, поки відкрите її вікно; курсив поруч із лапкою, літерою чи жирним;
 * ціна лише в розмірах у списку, товар із CRM без ціни, стара відповідь каталогу CRM.
 * Ще: копія товару чи розмір із чужим ID не затирає позиції CRM, стерта кількість, публікується саме збережене, навіть коли пишуть далі,
 * фото з чужої теки media/, порожні налаштування публікації.
 * І ще: вікно синхронізації не переписує чужих позицій, зниклий товар із чужим ID, застарілий каталог CRM, відновлене з кошика, головна під час збереження,
 * зайнята адреса зі старої версії, масова ціна й дешевий розмір, Ctrl+K українською, підпис згорнутого блока.
 * «Готово до запуску» (launch.js): готові таблиці розмірів, характеристики товару, верхня смуга, банер cookie, коди замість телефону, повернення окремим блоком, «Так і треба».
 * Ще: вікно синхронізації, поки яке відкрите, CRM змінилася, і чужа річ під своїм ID; «Зберегти» під час запису; фото, видалене під час збереження;
 * задовгий ID у CRM, розмір, який зник із CRM, публікація в docs/ тієї самої гілки.
 * І ще: два фото з однаковою назвою водночас, збережене під час публікації — не «усе опубліковано», вписана кількість розмірів, та сама річ двічі у вікні
 * синхронізації, свій ID і адреса чернетки без назви, розмір без назви, фото з покинутої форми, публікація без підключеного GitHub, ID у CRM — лише товарам.
 *
 *   node tests/editing.mjs [частина назви тесту …]   — без назв ідуть усі; кілька запусків із різними назвами можна вести водночас
 *
 * Справжня адмінка з робочої теки в Google Chrome, GitHub і склад CRM — підробка в памʼяті (github.mjs): у мережу нічого не йде.
 * Текст набирається справжніми клавішами, бо розмітку створює сам браузер.
 */
import { mkdtempSync, readdirSync, writeFileSync, rmSync } from "node:fs";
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
/** Поля магазину одягу (kinds.json) — у схему. */
const clothes = (d) => {
	for (const [slug, list] of Object.entries(JSON.parse(work("kinds.json")).find((k) => k.id === "clothes").fields)) d.collections.find((c) => c.slug === slug).fields.push(...list.map(({ after, ...f }) => f));
};
const row = (slug, stock, o = {}) => ({ slug, name: `Товар ${slug.slice(1)}`, price_minor: 10000, stock, min_stock: 0, track: 1, ...o });
const TAIL = `globalThis.READY = { crmLinkNew, dash, usedIn, ghClash, PROTECTED, D, C, S, Store, Sites, CRM, crmAuto, crmAutoSync, saveAll, pub: typeof pub === "undefined" ? {} : pub, deployGitHub, buildSite, rteToHtml, rteToMd, modal, closeModal, toast, price, rerender, uploadMedia, buildSizes, deleteMedia, refreshIcons, importJSON, GH, linkIssues, linkProblem, dashLoad, validateSite, openMenuAdd, reading, fmtDate, mediaRefs, get LC() { return LC; } };`;

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Адмінка з товарами; crm — рядки складу, mutate(d) — змінити дані до запуску, shop — що вже лежить на сайті, web(запит) — відповіді інших сайтів.
 * t.G — підроблений GitHub; питання confirm — у ASKED, відповідь на них — ANSWER. */
async function admin(br, { hash = "#/", crm = [row("t1", 1), row("t2", 1)], mutate = () => {}, shop = {}, web = () => null } = {}) {
	const G = gitHub(), d = data();
	mutate(d);
	const photos = new Set(JSON.stringify(d).match(/media\/[^"?#\\]+/g)); // усі фото з даних лежать у репозиторії
	G.create("me/crm", { "admin/base.json": JSON.stringify(d), "admin/components.json": comp, ...Object.fromEntries([...photos].map((p) => ["admin/" + decodeURIComponent(p), "фото"])) });
	G.create("me/shop", { "index.html": "старий сайт", ...shop });
	G.crm = crm;
	const files = adminFiles((f) => (f === "index.html" ? work(f).replace("const COMPONENTS = false;", "const COMPONENTS = true;") : work(f)), d, JSON.parse(comp), TAIL); // екран «Компоненти» вимкнено, та перевіряється й він
	const t = await newTab(br, (f) => (f === "blank.html" ? "<!doctype html>" : files(f)), { net: async (q) => (await web(q)) || G.net(q) });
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
	async function новийIdЗCRM(br) {
		const t = await admin(br), ids = () => t.saved().products.slice(0, 2).map((p) => p.crmId).join();
		t.G.crm = [row("t1-new", 1), row("t2", 1)];
		t.G.renamed = { t1: "t1-new" };
		await t.run("READY.crmAutoSync(true)");
		await t.run("1", idle);
		ok("новий ID у CRM: товар перейшов на нього сам, збережено, другого рядка в CRM немає", ids() === "t1-new,t2" && !t.G.crmGot.some((p) => p.slug === "t1") && !await t.run("READY.Store.dirtyAny"), [ids(), t.G.crmGot]);
		t.G.renamed = { t1: "t1-new", t2: "t1-new" };
		await t.run("READY.crmAutoSync(true)");
		await t.run("1", idle);
		ok("новий ID у CRM: зайнятий іншим товаром ID не береться", ids() === "t1-new,t2", ids());
		// є незбережене — ID оновлено на екрані, а зберігає людина
		t.G.crm = [row("t1-new", 1), row("t2-new", 1)];
		t.G.renamed = { t1: "t1-new", t2: "t2-new" };
		await t.run(`(READY.D.products[0].title = "Недопис", READY.Store.touch("base"), READY.crmAutoSync(true))`);
		await t.run("1", idle);
		const now = await t.run("[READY.D.products[1].crmId, READY.Store.dirtyAny]");
		ok("новий ID у CRM: недописане саме не зберігається", now.join() === "t2-new,true" && ids() === "t1-new,t2", [now, ids()]);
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
	async function завислийGitHub(br) {
		const t = await admin(br);
		const set = (v) => t.run(`(READY.D.site.tagline = ${JSON.stringify(v)}, READY.Store.touch("base"), 1)`);
		const limit = (o) => t.run(`(Object.assign(READY.GH.timeout, ${JSON.stringify(o)}), 1)`);
		const state = () => t.run(`({ toast: document.querySelector(".toast")?.textContent.trim() || "", saving: READY.S.saving, dirty: READY.Store.dirty.base, btn: !document.getElementById("save-btn").disabled })`);
		const usual = await t.run("READY.GH.timeout");
		await limit({ reply: 1, body: 1 });

		await set("перше");
		const check = t.G.pause("GET /repos/me/crm/git/ref/heads/main"); // зависла перевірка перед записом
		const no = await t.run("READY.saveAll()"), off = await state();
		check();
		ok("зависання: збереження закінчується, каже чому, а правка лишається", usual.reply >= 20 && no === false && /GitHub не відповів за 1 с/.test(off.toast) && !off.saving && off.dirty && off.btn, [usual, no, off]);
		ok("зависання: ще раз «Зберегти» — записує", (await t.run("READY.saveAll()")) === true && t.saved().site.tagline === "перше", await state());

		await set("друге");
		const late = t.G.pause("PATCH /repos/me/crm/git/refs/heads/main"); // завис сам запис, а GitHub виконав його вже потім
		const cut = await t.run("READY.saveAll()"), before = t.saved().site.tagline;
		late();
		await sleep(100);
		const after = t.saved().site.tagline;
		await set("третє");
		const next = await t.run("READY.saveAll()");
		ok("зависання: запис, що дійшов із запізненням, — не «чужі зміни»", cut === false && before === "перше" && after === "друге" && next === true && t.saved().site.tagline === "третє" && !(await t.run("ASKED.length")), [cut, before, after, next, await t.run("ASKED")]);

		await limit({ upload: 5000 });
		await set("четверте");
		const slow = t.G.pause("POST /repos/me/crm/git/trees");
		await t.run("(window.SAVE = READY.saveAll(), 1)");
		await slow.reached;
		await sleep(1600);
		slow();
		ok("зависання: великому запису часу дає більше", (await t.run("SAVE")) === true && t.saved().site.tagline === "четверте", await state());

		await set("пʼяте");
		await t.run(`(window.REAL = window.fetch, window.fetch = async (u, o) => { const r = await REAL(u, o); return String(u).includes("/git/ref/") ? new Response(new ReadableStream({ start(c) { o.signal.addEventListener("abort", () => c.error(o.signal.reason)); } })) : r; }, 1)`);
		const half = await t.run("READY.saveAll()"), stuck = await state();
		await t.run("(window.fetch = REAL, 1)");
		ok("зависання: відповідь, яка завмерла на півдорозі, — теж", half === false && /GitHub не відповів за 1 с/.test(stuck.toast) && !stuck.saving && (await t.run("READY.saveAll()")) === true && t.saved().site.tagline === "пʼяте", [half, stuck]);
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
		await t.run(`(READY.Store.saved.base = READY.Store.saved.base.replaceAll("2026-12-23T12:00:00.000Z", "2026-12-23T10:00:00.000Z"), localStorage.setItem(READY.Sites.at("checked"), "2026-12-23T11:00:00Z"), ((k) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), at: "2026-12-23T11:00:00Z", from: "2026-12-23T11:00:00Z" })))(READY.Sites.at("last")), READY.rerender(), 1)`);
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
			await t.run(`(localStorage.setItem(READY.Sites.at("checked"), "2026-12-01T00:00:00Z"), localStorage.setItem(READY.Sites.at("last"), JSON.stringify({ sha: "давніша", version: "давніша", at: "2026-12-01T00:00:00Z", from: "2026-12-01T00:00:00Z" })), location.hash = "${hash}", 1)`, idle);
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
		await t.run(`(document.querySelector('[data-act="bulk-cat"]').click(), [...document.querySelectorAll('[data-act="ref-set"]')].find((x) => x.textContent.trim() === ${JSON.stringify(base.categories.find((c) => c.id === cat).title)}).click(), 1)`);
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
	async function публікаціяЗіСтароїВкладки(br) {
		const t = await admin(br);
		const go = () => t.run(`(document.querySelectorAll(".toast").forEach((x) => x.remove()), READY.deployGitHub().then((r) => [r ?? null, document.querySelector(".toast")?.textContent.trim(), localStorage.getItem(READY.Sites.at("published")), READY.S.deploying]))`);
		t.outside("Новіша назва");
		const old = await go();
		ok("стара вкладка: новіше на сайті не відкочує, каже оновити сторінку", G_same(t) && old[0] === null && /не опубліковано: base\.json змінено.*Оновіть сторінку/.test(old[1]) && old[2] === null && !old[3], old);
		await t.open("blank.html");
		await t.run("1", 'location.pathname === "/blank.html"');
		await t.open("index.html");
		await t.run("(window.confirm = () => true, 1)");
		await t.run("1", "READY.crmAuto.last && !READY.crmAuto.busy && !READY.S.saving");
		const now = await go();
		ok("стара вкладка: після оновлення публікує новіше", now[0]?.ok && t.G.text("me/shop", "index.html").includes("Новіша назва"), now);
		t.G.write("me/crm", "admin/components.json", comp + "\n");
		const css = await t.run(`(READY.D.site.title = "Своя правка", READY.Store.touch("base"), 1)`).then(go);
		ok("стара вкладка: своє збережено, але стилі тим часом змінили — не публікує", css[0] === null && /components\.json змінено/.test(css[1]) && t.saved().site.title === "Своя правка" && !t.G.text("me/shop", "index.html").includes("Своя правка"), css);
		t.G.offline = true;
		const off = await go();
		t.G.offline = false;
		ok("GitHub не відповів — не публікує", off[0] === null && /Публікація не вдалася/.test(off[1]) && !off[3], off);
		return t;
	},
	async function автосинхронізаціяНеСтираєЧужоїЧернетки(br) {
		const t = await admin(br);
		await t.run(`(localStorage.setItem(READY.Sites.at("draft"), JSON.stringify({ ts: 1, tab: "інша", from: {}, base: { ...READY.D, site: { ...READY.D.site, title: "З іншої вкладки" } } })), 1)`);
		const left = () => t.run(`JSON.parse(localStorage.getItem(READY.Sites.at("draft")) || "null")?.base.site.title ?? null`);
		t.G.crm.find((r) => r.slug === "t1").price_minor = 25000; // ціну змінили лише в CRM: синхронізація збереже її сама
		const go = t.G.pause("PATCH /repos/me/crm/git/refs/heads/main");
		await t.run("(READY.crmAutoSync(true), 1)");
		await go.reached;
		await sleep(700); // довше, ніж чекає запис чернетки
		const during = await left();
		go();
		await t.run("1", idle);
		ok("автосинхронізація зберігає своє, а чернетка іншої вкладки ціла", t.saved().products[0].price === 250 && t.saved().site.title === "Тест" && during === "З іншої вкладки" && (await left()) === during, [t.saved().products[0].price, during, await left()]);
		return t;
	},
	async function стертаЦінаУСкладіНеЙдеНаСайт(br) {
		const t = await admin(br), row = t.G.crm.find((r) => r.slug === "t1"), was = row.price_minor;
		row.price_minor = 0; // ціну стерли в CRM
		t.G.crmStore = true;
		for (let i = 0; i < 20 && !row.price_minor; i++) { await t.run("READY.crmAutoSync(true).then(() => 1)"); await sleep(100); } // перша синхронізація ще може йти
		ok("стерта в CRM ціна: в адмінці своя лишається, у CRM вона повертається", was > 0 && (await t.run("READY.D.products[0].price")) === was / 100 && row.price_minor === was, [was, await t.run("READY.D.products[0].price"), row]);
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
		await t.type("Щойно вписане");
		t.G.crm = [row("t1", 0), row("t2", 0)];
		await t.run(`(READY.Store.dirty.base = READY.Store.pending.base = false, READY.crmAutoSync(true))`);
		const bg = await t.run(`[READY.Store.dirty.base, READY.D.products.some((p) => p.title === "Щойно вписане"), document.activeElement.id]`);
		ok("новий: фонове збереження форму не чіпає й лишає незбереженою", bg.join() === "true,false,f-title" && !JSON.stringify(t.saved()).includes("Щойно вписане"), bg);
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
	async function обрізанняФото(br) {
		const t = await admin(br, { hash: "#/media", mutate: (d) => { d.revisions = {}; } });
		const files = () => t.G.files("me/crm").filter((f) => /media\/shot/.test(f)).map((f) => f.replace("admin/media/", "")).join(" ");
		const click = (sel) => t.run(`(document.querySelector('${sel}').click(), 1)`, `document.querySelector('${sel}:not([disabled])')`);
		const rec = () => t.run("READY.D.media.find((m) => m.id === 'shot')"), at = `READY.D.media.find((m) => m.id === "shot")`;
		const loaded = () => t.run(`performance.getEntriesByType("resource").some((r) => r.name.endsWith("/crop.js"))`);
		const size = () => t.run(`["crop-w", "crop-h"].map((id) => +document.getElementById(id).value).join("x")`, `document.querySelector("#crop-w")`);
		const set = (id, v) => t.run(`(() => { const e = document.getElementById("${id}"); e.value = "${v}"; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); return 1; })()`);
		// ліва половина фото червона, права синя: видно, яку частину вирізано
		await t.run(`(async () => {
			const c = Object.assign(document.createElement("canvas"), { width: 1200, height: 900 }), x = c.getContext("2d");
			x.fillStyle = "#f00"; x.fillRect(0, 0, 600, 900); x.fillStyle = "#00f"; x.fillRect(600, 0, 600, 900);
			const f = new File([await new Promise((r) => c.toBlob(r, "image/png"))], "shot.png", { type: "image/png" });
			await READY.uploadMedia([f]);
			const m = READY.D.media[0], p = READY.D.products[0];
			Object.assign(m, { id: "shot", alt: "Опис" });
			p.image = m.src; p.gallery = [m.src]; p.description = "![фото](/" + m.src + ") і https://other.test/" + m.src;
			READY.D.pages.find((x) => x.slug === "home").blocks.push({ _type: "marketing_hero", _key: "h", values: { headline: "Г", image: { image: m.src } } });
			READY.D.site.logo = READY.D.site.logoSource = m.src;
			await READY.saveAll();
			READY.rerender();
			return 1;
		})()`);
		const src0 = (await rec()).src;
		ok("обрізання: до першого «Обрізати» модуль не вантажиться", !(await loaded()));
		await click('.media-tile[data-id="shot"]');
		await click('[data-act="media-crop"]');
		ok("обрізання: вікно відкривається з рамкою на все фото, «Обрізати» ще не натиснути", (await size()) === "1200x900" && (await loaded()) && (await t.run(`document.querySelector('[data-crop="cut"]').disabled`)), await size());
		const box = await t.run(`(() => { const r = document.querySelector(".crop-box").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
		const mouse = async (x1, y1, x2, y2) => { for (const [type, x, y] of [["mousePressed", x1, y1], ["mouseMoved", (x1 + x2) / 2, (y1 + y2) / 2], ["mouseMoved", x2, y2], ["mouseReleased", x2, y2]]) await t.send("Input.dispatchMouseEvent", { type, x: box[0] + box[2] * x, y: box[1] + box[3] * y, button: "left", buttons: 1, clickCount: 1 }); };
		await mouse(1, 1, 0.5, 0.5);
		const [w1, h1] = (await size()).split("x").map(Number);
		ok("обрізання: мишкою за кут", Math.abs(w1 - 600) < 6 && Math.abs(h1 - 450) < 6, [w1, h1]);
		await set("crop-ratio", "1"); await set("crop-w", "400");
		ok("обрізання: пропорції тримають і поле ширини", (await size()) === "400x400", await size());
		await mouse(0.3, 0.3, 3, 3);
		await t.run(`(document.querySelector(".crop-frame").focus(), 1)`);
		await t.key("ArrowLeft", 37);
		ok("обрізання: рамка не виходить за фото, стрілки її рухають", (await size()) === "400x400" && Math.abs((await t.run(`parseFloat(document.querySelector(".crop-frame").style.left)`)) - 788 / 12) < 0.01, await t.run(`document.querySelector(".crop-frame").style.cssText`));
		await click('[data-crop="cut"]');
		await t.run("1", `${at}.before && document.querySelector('[data-act="media-uncrop"]') && ${idle}`);
		const m1 = await rec();
		ok("обрізання: запис той самий, файл новий, оригінал памʼятає", m1.src !== src0 && m1.width === 400 && m1.height === 400 && m1.alt === "Опис" && m1.before.src === src0 && m1.before.width === 1200 && !!m1.sizes?.sm && !m1.sizes.md, m1);
		const px = await t.run(`(async () => { const b = await READY.Store.read(${at}.src), i = await createImageBitmap(b), c = document.createElement("canvas").getContext("2d"); c.drawImage(i, 0, 0); return [i.width, i.height, ...c.getImageData(100, 100, 1, 1).data]; })()`);
		ok("обрізання: вирізано саме те, що в рамці", px[0] === 400 && px[1] === 400 && px[2] < 40 && px[4] > 200, px);
		const use = await t.run(`(() => { const p = READY.D.products[0]; return [p.image, p.gallery[0], p.description, READY.D.pages.find((x) => x.slug === "home").blocks.at(-1).values.image.image, READY.D.site.logoSource]; })()`);
		ok("обрізання: нове фото стоїть скрізь, адреса чужого сайту ціла", use.join("|") === [m1.src, m1.src, `![фото](/${m1.src}) і https://other.test/${src0}`, m1.src, m1.src].join("|"), use);
		await t.run("READY.saveAll()", idle);
		ok("обрізання: після збереження оригінал з копіями лишився в media/", [src0.slice(6), "shot-800.webp", "shot-300.webp"].every((f) => files().split(" ").includes(f)) && t.saved().media.find((m) => m.id === "shot").before.src === src0, files());

		await click('[data-act="media-crop"]');
		ok("обрізання: удруге — з оригіналу, рамка на старому місці", (await size()) === "400x400" && /1200 × 900/.test(await t.run(`document.getElementById("crop-note").textContent`)));
		await set("crop-w", "300"); await set("crop-h", "200");
		await click('[data-crop="copy"]');
		await t.run("1", `READY.D.media[0].id !== "shot" && ${idle}`);
		const copy = await t.run("READY.D.media[0]");
		ok("обрізання: копія — окремий запис, саме фото не змінилося", copy.width === 300 && copy.height === 200 && !copy.before && (await rec()).src === m1.src && (await t.run("READY.D.products[0].image")) === m1.src, copy);

		await t.run(`(READY.closeModal(), 1)`);
		await click('.media-tile[data-id="shot"]');
		await click('[data-act="media-crop"]');
		await size(); await set("crop-w", "250");
		await click('[data-crop="cut"]');
		await t.run("1", `${at}.width === 250 && document.querySelector('[data-act="media-uncrop"]') && ${idle}`);
		const m2 = await rec();
		await click('[data-act="media-uncrop"]');
		await t.run("1", `!${at}.before && !document.querySelector('[data-act="media-uncrop"]') && ${idle}`);
		const back = await rec();
		await t.run("READY.saveAll()", idle);
		const left = files().split(" ").map((f) => "media/" + f);
		ok("обрізання: «Повернути оригінал» — той самий файл скрізь, обрізані стерто збереженням", back.src === src0 && back.width === 1200 && back.sizes.md && (await t.run("READY.D.products[0].image")) === src0 && !left.includes(m1.src) && !left.includes(m2.src) && left.includes(src0) && left.includes(copy.src), [back, left]);
		return t;
	},
	async function обрізанняЗнову(br) {
		const t = await admin(br, { hash: "#/media", mutate: (d) => { d.revisions = {}; } });
		const at = `READY.D.media.find((m) => m.id === "shot")`, rec = () => t.run(at);
		const files = () => t.G.files("me/crm").map((f) => f.replace("admin/", ""));
		const click = (sel) => t.run(`(document.querySelector('${sel}').click(), 1)`, `document.querySelector('${sel}:not([disabled])')`);
		const set = (id, v) => t.run(`(() => { const e = document.getElementById("${id}"); e.value = "${v}"; e.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
		const said = () => t.run(`document.querySelector(".toast")?.textContent.trim() || ""`);
		const save = () => t.run("READY.saveAll()", idle);
		const tick = () => t.run(`((now) => { Date.now = () => now; return 1; })(Date.now() + 1000)`); // годинник зафіксовано, а назва файлу — від часу
		const details = async () => { await t.run("(READY.closeModal(), 1)"); await click('.media-tile[data-id="shot"]'); };
		const frame = async (w, h) => { await tick(); await details(); await click('[data-act="media-crop"]'); await t.run("1", `document.getElementById("crop-w")`); await set("crop-w", w); await set("crop-h", h); return t.run(`document.getElementById("crop-note").textContent`); };
		const cut = async (w, h) => {
			const was = (await rec()).src, note = await frame(w, h);
			await click('[data-crop="cut"]');
			await t.run("1", `${at}.src !== "${was}" && document.querySelector('[data-act="media-uncrop"]') && !READY.S.photoBusy`);
			return { src: (await rec()).src, note };
		};
		await t.run(`(async () => {
			const c = Object.assign(document.createElement("canvas"), { width: 1200, height: 900 });
			c.getContext("2d").fillRect(0, 0, 600, 900);
			await READY.uploadMedia([new File([await new Promise((r) => c.toBlob(r, "image/png"))], "shot.png", { type: "image/png" })]);
			const m = READY.D.media[0], p = READY.D.products[0];
			m.id = "shot";
			Object.assign(p, { title: "Давня назва", image: m.src, gallery: [m.src], description: "![фото](/" + m.src + ")" });
			await READY.saveAll();
			READY.rerender();
			return 1;
		})()`);

		const a = (await cut(1000, 400)).src;
		await save();
		await click('[data-act="media-uncrop"]');
		await t.run("1", `!${at}.before && !READY.S.photoBusy`);
		await t.run(`(READY.D.products[0].title = "Нова назва", READY.Store.touch("base"), 1)`);
		await save();
		const free = !files().includes(a), b = (await cut(500, 800)).src;
		await save();
		ok("обрізання знову: назва файлу нова, навіть коли стара вже вільна", free && b !== a && files().includes(b), [free, a, b]);

		const id = await t.run("READY.D.products[0].id"), i = t.G.json("me/crm", `admin/revisions/${encodeURIComponent(id)}.json`).findIndex((r) => r.data.image === a);
		await t.run(`(READY.closeModal(), location.hash = "#/content/products/${id}", 1)`);
		const rev = `document.querySelectorAll("#rev-panel .rev-row")[${i}]`, diff = await t.run(`${rev}.textContent`, `location.hash.endsWith("${id}") && ${rev}`);
		await t.run(`(${rev}.querySelector('[data-act="rev-restore"]').click(), 1)`);
		const p = await t.run("READY.D.products[0]");
		ok("обрізання знову: у відновленій версії — нинішнє фото, а не стерте", i >= 0 && p.title === "Давня назва" && p.image === b && p.gallery[0] === b && p.description === `![фото](/${b})` && /назва/.test(diff) && !/фото|галерея|опис/.test(diff), [i, diff, p.image, p.gallery, p.description]);
		await save();

		await t.run(`(location.hash = "#/media", 1)`);
		await details();
		await t.run(`(document.querySelector('[data-act="media-crop"]').click(), READY.modal('<div class="modal"><h3>Інше вікно</h3></div>'), 1)`);
		await sleep(800);
		const top = await t.run(`document.querySelector("#overlay h3").textContent`);
		ok("обрізання знову: вікно, відкрите, доки фото вантажилося, лишається", top === "Інше вікно", top);

		await t.run(`(READY.D.admin.mediaSizes = { max: 1000, md: 600, sm: 200 }, 1)`);
		const sizes = t.G.pause("POST /repos/me/crm/git/trees");
		await t.run(`(window.SIZED = READY.buildSizes([${at}]).then(() => 1), 1)`);
		await sizes.reached;
		const note = await frame(1100, 800);
		ok("обрізання знову: примітка каже, яким фото стане після зменшення", /стане 1000 × 727\./.test(note) && /1100 × 800/.test(note), note);
		await click('[data-crop="cut"]');
		await t.run("1", `${at}.src !== "${b}"`);
		sizes();
		await t.run("SIZED");
		await t.run("1", "!READY.S.photoBusy");
		const m = await rec(), stem = (src) => src.replace(/\.\w+$/, "");
		ok("обрізання знову: копії, які саме створювалися зі старого фото, нового не чіпають", m.width === 1000 && m.height === 727 && [m.sizes.md, m.sizes.sm].every((v) => v.src.startsWith(stem(m.src))), m);
		await save();
		ok("обрізання знову: непотрібні копії стерто збереженням", !files().some((f) => f.startsWith(stem(b))) && [m.src, m.sizes.md.src, m.sizes.sm.src, m.before.src].every((f) => files().includes(f)), files().filter((f) => /shot/.test(f)));

		const slow = t.G.pause("POST /repos/me/crm/git/trees");
		await frame(700, 700);
		await click('[data-crop="cut"]');
		await slow.reached;
		await sleep(2700);
		const wait = await said();
		ok("обрізання знову: «записую…» видно, доки запис триває", /Обрізаю й записую/.test(wait), wait);
		await t.run(`(READY.deleteMedia("shot"), 1)`);
		slow();
		await t.run("1", `/тим часом видалили/.test(document.querySelector(".toast")?.textContent) && !READY.S.photoBusy`);
		await save();
		ok("обрізання знову: фото видалили під час запису — обрізаного не лишається", !(await t.run(`!!${at}`)) && !files().some((f) => /shot/.test(f)), files().filter((f) => /shot/.test(f)));
		return t;
	},
	async function розміриФото(br) {
		const t = await admin(br, { hash: "#/media", mutate: (d) => { d.media = d.media.filter((m) => /^image\/svg/.test(m.mime)); } });
		const shots = () => t.G.files("me/crm").filter((f) => /media\/(big|small|next)/.test(f)).map((f) => f.replace("admin/media/", "")).sort().join(" ");
		const long = (name) => t.run(`(() => { const m = READY.D.media.find((m) => m.filename === "${name}.png"); return [m, m.sizes?.md, m.sizes?.sm].map((v) => (v ? Math.max(v.width, v.height) : 0)).join("/"); })()`);
		const loaded = () => t.run(`performance.getEntriesByType("resource").some((r) => r.name.endsWith("/sizes.js"))`);
		const open = async () => { await t.run(`(document.querySelector('[data-act="media-sizes-set"]').click(), 1)`, `document.querySelector('[data-act="media-sizes-set"]')`); await t.run("1", `document.getElementById("size-max")`); };
		const fill = (max, md, sm) => t.run(`(() => { for (const [k, v] of Object.entries(${JSON.stringify({ max, md, sm })})) document.getElementById("size-" + k).value = v; document.querySelector('[data-size="ok"]').click(); return document.getElementById("size-bad")?.textContent || ""; })()`);
		await t.run(`(async () => {
			window.PNG = async (name, w, h) => {
				const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d");
				for (let i = 0; i < 300; i++) { x.fillStyle = "hsl(" + i * 37 % 360 + " 70% 50%)"; x.fillRect(i * 97 % w, i * 61 % h, 90, 70); }
				return new File([await new Promise((r) => c.toBlob(r, "image/png"))], name + ".png", { type: "image/png" });
			};
			await READY.uploadMedia([await PNG("big", 1600, 1200), await PNG("small", 700, 500)]);
			READY.D.media.forEach((m, i) => (m.id = "s" + i)); // годинник і random зафіксовано — id інакше однакові
			await READY.saveAll();
			return 1;
		})()`);
		ok("розміри: типово 800 і 300, менші за копію фото її не мають", (await long("big")) === "1600/800/300" && (await long("small")) === "700/0/300", [await long("big"), await long("small")]);
		const before = await loaded(); await open();
		ok("розміри: вікно вантажиться лише при відкритті й показує нинішні числа", !before && (await loaded()) && (await t.run(`["max", "md", "sm"].map((k) => document.getElementById("size-" + k).value).join()`)) === "3000,800,300");
		const bad = [await fill(3000, 300, 400), await fill(1000, 1000, 300), await fill("", 800, 300), await fill(3000, 800.5, 300), await fill(99999, 800, 300)];
		ok("розміри: хибні числа не приймаються й пояснено чому", bad.every(Boolean) && !(await t.run("READY.D.admin.mediaSizes ?? null")), bad);

		await t.run("(window.ASKED = [], window.ANSWER = false, 1)");
		await fill(1200, 600, 400);
		ok("розміри: відмова — копії старих фото ті самі, кнопка каже, скільки оновити", (await t.run("ASKED.length")) === 1 && (await long("big")) === "1600/800/300" && /: 2$/.test(await t.run(`document.querySelector('[data-act="media-sizes-all"]').textContent.trim()`)), await t.run("ASKED"));
		t.G.log.length = 0;
		await t.run(`(async () => { await READY.buildSizes(READY.D.media); return 1; })()`);
		const one = t.G.log.filter((x) => x === "PATCH /repos/me/crm/git/refs/heads/main").length, kept = shots();
		ok("розміри: копії оновлено одним комітом, основні фото не змінилися", one === 1 && (await long("big")) === "1600/600/400" && (await long("small")) === "700/600/400" && kept.includes("big-800.webp"), [one, await long("big"), await long("small"), kept]);
		await t.run("READY.saveAll()", idle);
		ok("розміри: старі копії стерто збереженням, числа записано в base.json", !/-(800|300)\./.test(shots()) && /big-600\.webp/.test(shots()) && JSON.stringify(t.saved().admin.mediaSizes) === '{"max":1200,"md":600,"sm":400}', shots());
		await t.run(`(async () => { await READY.uploadMedia([await PNG("next", 1600, 1200)]); return 1; })()`);
		ok("розміри: нове фото — вже за новими числами", (await long("next")) === "1200/600/400", await long("next"));

		await t.run(`(READY.D.theme.testCSS = "url(/" + READY.D.media.find((m) => m.filename === "big.png").sizes.sm.src + ")", window.ANSWER = true, 1)`);
		await open();
		await t.run(`(document.querySelector('[data-size="def"]').click(), document.querySelector('[data-size="ok"]').click(), 1)`);
		await t.run("1", `!READY.D.media.some((m) => m.sizes?.sm && Math.max(m.sizes.sm.width, m.sizes.sm.height) !== 300) && ${idle}`);
		await t.run("READY.saveAll()", idle);
		ok("розміри: «Типові» повертає 800 і 300, копія, вписана в стилі, лишається", (await long("big")) === "1600/800/300" && (await long("small")) === "700/0/300" && !t.saved().admin.mediaSizes && /big-400\.webp/.test(shots()) && !/small-400|big-600/.test(shots()), [await long("big"), await long("small"), shots()]);
		const said = () => t.run(`[...document.querySelectorAll(".toast")].at(-1)?.textContent.trim() || ""`);
		await t.run(`(async () => { for (const n of ["big", "small"]) { const m = READY.D.media.find((m) => m.filename === n + ".png"); delete m.width; delete m.height; if (n === "big") delete m.sizes; } await READY.buildSizes(READY.D.media); return 1; })()`);
		ok("розміри: фото без записаного розміру (чужий base.json) теж отримує копії", (await long("big")) === "1600/800/300" && (await long("small")) === "700/0/300" && /Копії 800 і 300 готові для 1 /.test(await said()), [await long("big"), await long("small"), await said()]);
		await t.run(`(async () => { delete READY.D.media.find((m) => m.filename === "small.png").width; delete READY.D.media.find((m) => m.filename === "small.png").height; await READY.buildSizes(READY.D.media); return 1; })()`);
		ok("розміри: копії вже є, бракувало лише записаного розміру — так і сказано", (await long("small")) === "700/0/300" && /розмір фото записано/.test(await said()), await said());
		await t.run(`(async () => { await READY.buildSizes(READY.D.media); return 1; })()`);
		ok("розміри: «Усі розміри вже є» — лише коли це справді так", /Усі розміри вже є/.test(await said()), await said());
		const alien = await t.run(`(READY.D.admin.mediaSizes = { max: "<b>", md: 1, sm: 9 }, READY.rerender(), document.querySelector('[data-act="media-sizes-set"]').textContent.trim())`);
		ok("розміри: хибні числа в чужому base.json — типові", alien === "3000 / 800 / 300", alien);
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
	async function зникнення(br) {
		const [c1, c2] = base.categories.filter((c) => !c.deleted && c.status === "published"), cat = `READY.D.categories.find((c) => c.id === "${c1.id}")`;
		const t = await admin(br, { hash: "#/content/product_categories", mutate: (d) => {
			d.pages = d.pages.filter((p) => p.slug === "home");
			d.pages[0].blocks = [
				{ _type: "marketing_hero", _key: "h", values: { headline: "Г", primary_cta_label: "До категорії", primary_cta_url: `/shop/category/${c1.slug}` } },
				{ _type: "marketing_text", _key: "x", values: { headline: "Т", body: { pt: `Дивись [другий товар](/shop/${d.products[1].slug}/)` } } }];
			d.menus = [{ id: "m1", name: "primary", label: "Головне", items: [{ id: "a", label: "Мотори", url: `/shop/category/${c1.slug}/` }] }];
			d.theme.topbarEnabled = true; d.theme.topbarLinks = `Смуга|/shop/category/${c1.slug}`;
			d.products.forEach((p) => Object.assign(p, { category: c1.id, description: "" }));
			d.categories.forEach((c) => (c.description = ""));
		} });
		const trash = (id, answer, col = "product_categories") => t.run(`(() => { window.ASKED = []; window.ANSWER = ${answer}; const b = document.createElement("button"); Object.assign(b.dataset, { act: "row-op", op: "trash", col: "${col}", id: "${id}" }); document.getElementById("main").append(b); b.click(); return ASKED; })()`);
		const no = await trash(c1.id, false), state = await t.run(`[${cat}.deleted || null, ${cat}.status]`);
		ok("зникнення: категорія з товарами — питає про товари й посилання в меню, смузі та блоках", no.length === 1 && ["(2)", "«Товар 1»", "«Товар 2»", "«Мотори»", "«До категорії»", "«Смуга»"].every((x) => no[0].includes(x)), no);
		ok("зникнення: відмова нічого не змінює", state.join() === ",published" && !(await t.run("READY.Store.dirtyAny")), state);
		const free = await trash(c2.id, false);
		ok("зникнення: порожня й ніде не згадана категорія — без питань", free.length === 0 && (await t.run(`!!READY.D.categories.find((c) => c.id === "${c2.id}").deleted`)), free);
		const yes = await trash(c1.id, true);
		ok("зникнення: згода — у кошику, товари цілі", yes.length === 1 && (await t.run(`!!${cat}.deleted && READY.D.products.every((p) => !p.deleted)`)), yes);
		const goods = await trash(await t.run("READY.D.products[1].id"), false, "products");
		ok("зникнення: товар, згаданий у тексті сторінки, — питає; уже зламаного не повторює", goods.length === 1 && goods[0].includes("«другий товар»") && !goods[0].includes("Мотори"), goods);
		return t;
	},
	async function фотоЗКошика(br) {
		const src = base.media.find((m) => m.src?.startsWith("media/")).src, id = base.media.find((m) => m.src === src).id;
		const t = await admin(br, { hash: "#/media", mutate: (d) => {
			const clean = (o) => JSON.parse(JSON.stringify(o).replaceAll(JSON.stringify(src).slice(1, -1), "media/insha.webp"));
			for (const k of ["pages", "products", "categories", "site"]) d[k] = clean(d[k]);
			Object.assign(d.products[1], { image: src, deleted: "2026-12-20T00:00:00.000Z" });
		} });
		const used = await t.run(`READY.usedIn(${JSON.stringify(src)}).replace(/<[^>]+>/g, "")`);
		ok("фото з кошика: не «ніде», а «у кошику: 1»", used === "у кошику: 1", used);
		const asked = await t.run(`(window.ASKED = [], window.ANSWER = false, READY.deleteMedia("${id}"), ASKED)`);
		ok("фото з кошика: перед видаленням названо товар, про сайт — ні", asked.length === 1 && asked[0].includes("у кошику: «Товар 2»") && !asked[0].includes("використовується на сайті"), asked);
		return t;
	},
	async function даніВТеціСайту(br) {
		const t = await admin(br, { hash: "#/export" });
		// [тека даних, тека сайту, гілка сайту, чи заважає]
		const cases = [["admin", "", "main", true], ["admin", "admin", "main", true], ["", "", "main", false], ["", "media", "main", true], ["", "docs", "main", false], ["admin", "docs", "main", false], ["admin", "adm", "main", false], ["admin", "", "gh-pages", false]];
		t.G.write("me/crm", "admin/generator.js", "// адмінка"); // у цій самій теці лежить сама адмінка: сайт замінив би її index.html
		await t.run("READY.Store.status().then(() => 1)");
		const got = await t.run(`(() => { const c = READY.GH.cfg, was = { ...c }; const r = ${JSON.stringify(cases)}.map(([dir, siteDir, siteBranch]) => (Object.assign(c, { siteRepo: "me/crm", dir, siteDir, siteBranch }), READY.ghClash())); Object.assign(c, was); return [...r, READY.ghClash()]; })()`);
		ok("дані в теці сайту: сайт у корінь над admin/ чи на місце адмінки — не можна; разом зі своїми даними, docs/ поруч чи окрема гілка — можна", got.join() === [...cases.map((x) => x[3]), false].join(), got);
		const before = t.G.files("me/crm").join();
		const said = await t.run(`(Object.assign(READY.GH.cfg, { siteRepo: "me/crm", siteBranch: "main", siteDir: "", mirror: true }), window.ASKED = [], READY.deployGitHub().then(() => [ASKED.length, document.querySelector(".toast")?.textContent.trim()]))`);
		ok("дані в теці сайту: публікація зупиняється, у репозиторії нічого не змінилось", said[0] === 0 && /Дані адмінки лежать у теці/.test(said[1]) && t.G.files("me/crm").join() === before, said);
		const own = readdirSync(new URL("../admin/", import.meta.url)).filter((f) => /\.js$/.test(f) || ["index.html", "base.json", "components.json", "starter.json", "kinds.json", "designs.json"].includes(f)), safe = await t.run("READY.PROTECTED");
		ok("дані в теці сайту: усі файли адмінки захищено від стирання", own.length > 10 && own.every((f) => safe.includes(f)), own.filter((f) => !safe.includes(f)));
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
		const weight = files.filter((f) => /\.(html|json|xml|txt)$/.test(f)).reduce((n, f) => n + (t.G.text("me/shop", f) || "").length, 0); // пачка — до 100 файлів і 2 МБ
		ok("публікація: сторінки йдуть пачками, а не по запиту на файл", first < 40 && posts("trees") <= Math.ceil(files.length / 100) + Math.ceil(weight / 2e6) + 5, [first, posts("trees"), files.length, weight]);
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
	async function адресаВБлоці(br) {
		const block = (_type, _key, values) => ({ _type, _key, values });
		let cats, goods;
		const t = await admin(br, { hash: "#/", mutate: (d) => {
			cats = d.categories = d.categories.filter((c) => !c.deleted && c.status === "published").slice(0, 2);
			goods = d.products;
			cats.forEach((c, i) => Object.assign(c, { title: `Категорія ${i + 1}`, slug: ["cat-a", "cat-ab"][i] }));
			goods.forEach((p, i) => Object.assign(p, { slug: `tovar-${i + 1}`, category: cats[i].id }));
			d.pages = d.pages.filter((p) => p.slug === "home");
			d.pages[0].blocks = [block("shop_products", "g1", { headline: "Сітка один", category_slug: "cat-a" }), block("shop_products", "g2", { headline: "Сітка два", category_slug: "cat-ab" }), block("shop_products", "g0", { headline: "Сітка всі", category_slug: "" }), block("shop_featured", "f1", { headline: "Радимо", product_slug: "tovar-2" })];
			d.menus = [];
		} });
		const values = () => t.run(`READY.D.pages[0].blocks.map((b) => b.values.category_slug ?? b.values.product_slug).join("|")`);
		/** Що показує кожен блок на зібраній головній: номери товарів. */
		const shown = () => t.run(`(() => { const d = new DOMParser().parseFromString(READY.buildSite().find(([p]) => p === "index.html")[1], "text/html"); return ["Сітка один", "Сітка два", "Сітка всі", "Радимо"].map((h) => { const s = [...d.querySelectorAll("main section")].find((x) => x.querySelector(".heading")?.textContent === h); return s ? [...new Set([...s.querySelectorAll('a[href*="tovar-"], a[href*="novyi-"]')].map((a) => a.getAttribute("href").match(/(\\d)\\/?$/)[1]))].join("") : "немає"; }).join("|"); })()`);
		ok("адреса в блоці: спершу кожна сітка показує своє", (await shown()) === "1|2|12|2", await shown());

		const slug = async (hash, steps) => {
			await t.run(`(location.hash = ${JSON.stringify(hash)}, 1)`);
			await t.run(`(document.getElementById("f-slug").focus(), document.getElementById("f-slug").select(), 1)`, `location.hash === ${JSON.stringify(hash)} && document.getElementById("f-slug")`);
			for (const s of steps) typeof s === "string" ? await t.type(s) : await t.key(...s);
		};
		await t.run(`(location.hash = "#/content/product_categories/${cats[0].id}", 1)`);
		await t.run(`((el) => { el.focus(); el.setSelectionRange(el.value.length, el.value.length); return 1; })(document.getElementById("f-slug"))`, `document.getElementById("f-slug")`);
		for (const c of "bc") await t.type(c); // cat-a → cat-ab (така вже є в сусідньої) → cat-abc
		ok("адреса в блоці: блок пішов за новою адресою, блоки сусідньої категорії й «усі товари» — ні", (await values()) === "cat-abc|cat-ab||tovar-2", await values());
		await slug(`#/content/product_categories/${cats[0].id}`, [["Backspace", 8], ..."nova"]);
		ok("адреса в блоці: поле стерли й набрали наново", (await values()) === "nova|cat-ab||tovar-2" && (await shown()) === "1|2|12|2", [await values(), await shown()]);
		await slug(`#/content/products/${goods[1].id}`, ["novyi-2"]);
		ok("адреса в блоці: рекомендований товар — так само", (await values()) === "nova|cat-ab||novyi-2" && (await shown()) === "1|2|12|2", [await values(), await shown()]);
		await t.run("READY.saveAll()");
		await slug(`#/content/product_categories/${cats[0].id}`, ["shche-nova"]);
		const olds = await t.run(`READY.D.categories[0].oldSlugs.join()`);
		ok("адреса в блоці: змінили вдруге — перенаправлення є і з першої адреси, і зі збереженої", olds === "cat-a,nova" && (await values()).startsWith("shche-nova|"), [olds, await values()]);

		await t.run(`(READY.D.pages[0].blocks[0].values.category_slug = "cat-a", READY.D.pages[0].blocks[3].values.product_slug = "tovar-2", 1)`); // стара версія сторінки чи чужий JSON
		ok("адреса в блоці: зі старою адресою блок показує те саме", (await shown()) === "1|2|12|2" && !(await t.run("READY.linkIssues().length")), await t.run("READY.linkIssues()"));
		await t.run(`(READY.D.pages[0].blocks[0].values.category_slug = "nema", READY.D.pages[0].blocks[3].values.product_slug = "nema", READY.D.products[0].active = false, 1)`);
		ok("адреса в блоці: такої категорії чи товару немає — не показує чужого", (await shown()) === "|2|2|немає", await shown());
		const said = await t.run("READY.linkIssues().map((x) => x.msg)");
		ok("адреса в блоці: перевірка про це каже", said.length === 2 && /«Сітка товарів» → nema: категорії з такою адресою немає/.test(said[0]) && /«Рекомендований товар» → nema: товару з такою адресою немає/.test(said[1]), said);
		await t.run(`(READY.D.pages[0].blocks[3].values.product_slug = "tovar-1", 1)`);
		const hidden = await t.run("READY.linkIssues().map((x) => x.msg)");
		ok("адреса в блоці: прихований товар — так і написано", hidden.length === 2 && /«Товар 1» приховано з магазину/.test(hidden[1]), hidden);
		await t.run(`(location.hash = "#/content/pages/${page}", 1)`);
		await t.run(`(document.querySelector(".block-row").click(), 1)`, `document.querySelectorAll(".block-row").length === 4`);
		const field = `[...document.querySelectorAll(".block.open input")].find((x) => x.value === "nema" || x.value === "cat-ab")`;
		const hint = await t.run(`document.querySelector(".block.open .link-bad")?.textContent`, field);
		await t.run(`(${field}.focus(), ${field}.select(), 1)`); await t.type("cat-ab");
		ok("адреса в блоці: під полем видно, що не так, і зауваження зникає, коли виправлено", /немає/.test(hint || "") && !(await t.run(`!!document.querySelector(".block.open .link-bad")`)), hint);
		return t;
	},
	async function ревізіяІСклад(br) {
		// у давніх ревізіях ID у CRM ще старий або порожній, адреса — інша
		const old = (o) => ({ at: "2026-11-01T10:00:00.000Z", data: { slug: "davnia", title: "Давня назва", price: 70, currency: "UAH", active: true, inStock: true, ...o } });
		let goods;
		const t = await admin(br, { hash: "#/", crm: [row("t1", 1)], mutate: (d) => {
			goods = d.products;
			goods[0].slug = "nynishnia";
			Object.assign(goods[1], { crmLinked: false });
			delete goods[1].crmSeen;
			d.revisions = { [goods[0].id]: [old({ crmId: "stare-id", oldSlugs: ["zovsim-stara"] })], [goods[1].id]: [old({ slug: "druha", crmId: "inshyi-id" })] };
		} });
		const open = (i) => t.run(`(location.hash = "#/content/products/${goods[i].id}", 1)`).then(() => t.run(`document.querySelector("#rev-panel").textContent.replace(/\\s+/g, " ")`, `location.hash.endsWith("${goods[i].id}") && document.querySelector("#rev-panel .rev-row")`));
		const said = await open(0);
		await t.run(`(document.querySelector('[data-act="rev-view"]').click(), 1)`);
		const diff = await t.run(`document.querySelector(".rev-table").textContent`, `document.querySelector(".rev-table")`);
		ok("ревізія і склад: ID у CRM і старі адреси серед відмінностей не показано", /відрізняється/.test(said) && /ціна/i.test(diff) && !/ID в CRM|старі адреси/.test(said + diff), [said, diff]);
		await t.run(`(document.querySelector('.modal [data-act="rev-restore"]').click(), 1)`);
		const p = await t.run(`(({ slug, title, price, crmId, crmLinked, oldSlugs, status }) => ({ slug, title, price, crmId, crmLinked, oldSlugs, status }))(READY.D.products[0])`);
		ok("ревізія і склад: назва, ціна й адреса — з ревізії, ID у CRM — нинішній", p.title === "Давня назва" && p.price === 70 && p.slug === "davnia" && p.crmId === "t1" && p.crmLinked === true && p.status === "published", p);
		ok("ревізія і склад: з адреси, що була до відновлення, є перенаправлення", p.oldSlugs?.join() === "nynishnia", p);
		const now = await t.run(`document.querySelector("#rev-panel .rev-cur")?.textContent`);
		ok("ревізія і склад: відновлена версія — «збігається з поточною»", /збігається/.test(now || ""), await t.run(`document.querySelector("#rev-panel").textContent`));
		await open(1);
		await t.run(`(document.querySelector('[data-act="rev-restore"]').click(), 1)`);
		const free = await t.run("READY.D.products[1].crmId");
		ok("ревізія і склад: товар, якого в CRM ще немає, бере ID з ревізії", free === "inshyi-id", free);
		return t;
	},
	async function ревізіїУФайлах(br) {
		const [one, two] = data().products, v = (at, title, more) => ({ at: `2026-12-${at}T10:00:00.000Z`, data: { ...one, title }, ...more });
		const t = await admin(br, { hash: `#/content/products/${one.id}`, mutate: (d) => { d.revisions = { [one.id]: [v("03", "в3"), v("02", "в2"), v("01", "в1")], [two.id]: [v("01", "друга в1")], NEMA: [v("01", "нічия")] }; } }); // давні дані: уся історія в base.json
		const path = (id) => `admin/revisions/${id}.json`, file = (id) => t.G.text("me/crm", path(id)) && t.G.json("me/crm", path(id)).map((r) => r.data.title);
		const read = () => t.G.reads.filter((p) => p.includes("/revisions/")).length, commits = () => t.G.log.filter((x) => x.startsWith("PATCH /repos/me/crm/")).length;
		const panel = (until = "true") => t.run(`({ rows: [...document.querySelectorAll("#rev-panel .rev-row small")].map((x) => x.textContent), text: document.getElementById("rev-panel").innerText })`, `document.getElementById("rev-panel") && (${until})`);
		const title = (s, id = one.id) => t.run(`(READY.D.products.find((p) => p.id === "${id}").title = ${JSON.stringify(s)}, READY.Store.touch("base"), 1)`);
		const save = () => t.run("READY.saveAll()").then((x) => t.run(JSON.stringify(x), idle));
		const reload = async (hash = `#/content/products/${one.id}`) => {
			await t.run(`(window.OLD = 1, history.replaceState(null, "", "${hash}"), location.reload(), 1)`);
			await t.run(`(window.ASKED = [], window.ANSWER = true, window.confirm = (m) => (ASKED.push(m), ANSWER), 1)`, `typeof READY !== "undefined" && !window.OLD`);
		};
		const drop = (n) => t.run(`(document.querySelectorAll('#rev-panel [data-act="rev-restore"]')[${n}].click(), 1)`);

		const was = await panel();
		await title("Четверта");
		const n = commits(), yes = await save(), after = await panel();
		ok("ревізії: давня історія з base.json показана й без файлів", was.rows.length === 3 && !read(), was);
		ok("ревізії: перше збереження переносить історію у файли — одним комітом, без зайвого", yes === true && commits() === n + 1 && !("revisions" in t.saved()) && file(one.id).join() === "Четверта,в3,в2,в1" && file(two.id).join() === "друга в1" && !file("NEMA"), [yes, commits() - n, Object.keys(t.saved()), file(one.id), file(two.id), file("NEMA")]);
		ok("ревізії: панель одразу показує нову версію, не перечитуючи", after.rows.length === 4 && /збігається/.test(after.rows[0]) && !read() && !(await t.run("READY.D.revisions || READY.Store.dirtyAny")), [after, read()]);

		const slow = t.G.pause(`GET /repos/me/crm/contents/${path(one.id)}`);
		await reload();
		await slow.reached;
		const wait = await panel();
		slow();
		const got = await panel(`document.querySelectorAll("#rev-panel .rev-row").length`);
		ok("ревізії: читається файл лише відкритого запису", /Читаю історію/.test(wait.text) && !/Історії ще немає/.test(wait.text) && got.rows.length === 4 && !/Читаю/.test(got.text) && read() === 1, [wait, got, read()]);

		await title("Недописане");
		await drop(2); // найдавніша, «в1»: кнопок три, бо перший рядок — нинішня версія
		const back = await t.run(`[READY.D.products[0].title, READY.D.revisions["${one.id}"].map((r) => r.note).join(), localStorage.getItem(READY.Sites.at("draft"))?.includes("Четверта")]`, `READY.Store._t === 0 || READY.Store.saveDraft()`);
		const mid = await panel(), kept = await save();
		ok("ревізії: відновлення з файлу працює, а незбережений стан не губиться", back[0] === "в1" && back[1] === "перед відновленням" && mid.rows.length === 5 && kept === true && file(one.id).join() === "в1,Недописане,Четверта,в3,в2,в1" && !(await t.run("READY.D.revisions")), [back, mid.rows, file(one.id)]);
		ok("ревізії: у чернетці браузера історії з файлів немає", back[2] === false, back);

		t.G.lose(`GET /repos/me/crm/contents/${path(one.id)}`);
		await reload();
		const bad = await panel(`/не прочитано/.test(document.getElementById("rev-panel").innerText)`), once = read();
		await sleep(400);
		const calm = read() === once;
		await t.run(`(document.querySelector('[data-act="rev-retry"]').click(), 1)`);
		const again = await panel(`document.querySelectorAll("#rev-panel .rev-row").length`);
		ok("ревізії: не прочиталися — сказано чому, сам не смикає, «ще раз» допомагає", /немає зв'язку/.test(bad.text) && calm && again.rows.length === 6 && !/не прочитано/.test(again.text), [bad, calm, again]);

		await title("Друга нова", two.id);
		t.G.lose(`GET /repos/me/crm/contents/${path(two.id)}`);
		const no = await save(), still = [t.saved().products[1].title, file(two.id).join()], then = await save();
		ok("ревізії: без історії не зберігає, правка лишається, ще раз — записує обидві", no === false && still.join() === `${two.title},друга в1` && then === true && t.saved().products[1].title === "Друга нова" && file(two.id).join() === "Друга нова,друга в1", [no, still, then, file(two.id)]);

		// сусідній браузер дописав історію, а в цьому — чернетка ще з давніх часів, з усією історією в base.json
		t.G.write("me/crm", path(one.id), JSON.stringify([v("23", "сусідня"), ...Array.from({ length: 19 }, (_, i) => v("02", `стара ${i}`))]));
		await t.run(`(READY.D.revisions = { "${one.id}": ${JSON.stringify([v("23", "сусідня"), v("22", "із чернетки"), v("01", "в1")])} }, 1)`);
		await title("Разом");
		const both = await save(), all = file(one.id);
		ok("ревізії: дві історії зливаються без повторів, не більше 20, новіші першими", both === true && all.length === 20 && all.slice(0, 4).join() === "Разом,сусідня,із чернетки,стара 0" && !all.includes("в1") && !(await t.run("ASKED.length")), all);

		// хтось закомітив і дані, і історію якраз під час запису: перепитує, а перезапис чужої історії не губить
		const race = t.G.pause("POST /repos/me/crm/git/trees");
		await title("Поверх");
		await t.run("(window.SAVE = READY.saveAll(), 1)");
		await race.reached;
		t.outside("Змінено деінде");
		t.G.write("me/crm", path(one.id), JSON.stringify([v("23", "щойно чужа"), ...t.G.json("me/crm", path(one.id))]));
		race();
		const over = await t.run("SAVE"), asked = await t.run("ASKED");
		await t.run("1", idle);
		ok("ревізії: перезапис поверх чужих змін чужу історію лишає", over === true && asked.length === 1 && /base\.json, історію версій змінено/.test(asked[0]) && t.saved().site.title === "Тест" && file(one.id)[0] === "Поверх" && file(one.id).includes("щойно чужа"), [over, asked, file(one.id).slice(0, 4)]);

		await t.run(`(READY.D.products = READY.D.products.filter((p) => p.id !== "${two.id}"), READY.Store.touch("base"), 1)`);
		const m = commits(), gone = await save();
		ok("ревізії: видалений назавжди запис забирає й свою історію — тим самим комітом", gone === true && commits() === m + 1 && !file(two.id) && !!file(one.id), t.G.files("me/crm").filter((p) => p.includes("revisions")));

		// ZIP: резервна копія — разом з історією
		await t.run(`(window.BLOBS = [], URL.createObjectURL = (b) => (BLOBS.push(b), "blob:x"), HTMLAnchorElement.prototype.click = () => {}, READY.S.exportSel = new Set(["backup"]), location.hash = "#/export", 1)`);
		await t.run(`(document.querySelector('[data-act="export-run"]').click(), 1)`, `document.querySelector('[data-act="export-run"]')`);
		const zip = await t.run("BLOBS[0].text()", "BLOBS.length");
		ok("ревізії: у резервній копії історія є", zip.includes("backup/base.json") && zip.includes(`backup/revisions/${one.id}.json`) && zip.includes("із чернетки"));

		// без GitHub усе лишається в одному файлі
		await t.run(`(READY.Store.io = { kind: "site", label: () => "файли", status: async () => null }, BLOBS.length = 0, 1)`);
		await title("Без GitHub");
		await save();
		await title("Без GitHub 2");
		await save();
		const lone = await t.run("Promise.all(BLOBS.map((b) => b.text().then(JSON.parse)))");
		ok("ревізії: без GitHub лишаються в завантаженому base.json", lone.length === 2 && lone[1].revisions[one.id].map((r) => r.data.title).join() === "Без GitHub 2,Без GitHub,Поверх", lone.map((d) => d.revisions?.[one.id]?.map((r) => r.data.title)));
		return t;
	},
	async function дужкаВКомпонентах(br) {
		const t = await admin(br, { hash: "#/components/tokens" });
		/** Скільки правил CSS діє на головній зібраного сайту. */
		const rules = () => t.run(`(() => { const css = READY.buildSite().find(([p]) => p === "index.html")[1].match(/<style>([\\s\\S]*?)<\\/style>/)[1], s = new CSSStyleSheet(); s.replaceSync(css); const n = (l) => [...l].reduce((k, r) => k + 1 + (r.cssRules ? n(r.cssRules) : 0), 0); return n(s.cssRules); })()`);
		const field = (name, i = 0) => `[...document.querySelectorAll(".cx-ed .decl")].find((r) => r.querySelector("input").value === "${name}").querySelectorAll('input[type="text"]')[${i}]`;
		const token = () => t.run(`READY.C.styles.tokens.rules[0].rules.find((n) => n.selector === ":root").decls["--color-bg"]`);
		const caret = (el, at = "el.value.length") => t.run(`((el) => { el.focus(); el.setSelectionRange(${at}, ${at}); return 1; })(${el})`, `document.querySelector(".cx-ed .decl")`);
		const note = (el) => t.run(`${el}.closest(".decl, .sel, .hd").querySelector(".hint")?.textContent || ""`);
		const full = await rules(), was = await token();
		await caret(field("--color-bg", 1));
		await t.key("Backspace", 8);
		const typing = [await token(), await note(field("--color-bg", 1))];
		await t.key(...TAB);
		const left = [await note(field("--color-bg", 1)), await t.run(`${field("--color-bg", 1)}.value`), await t.run(`${field("--color-bg", 1)}.getAttribute("aria-invalid")`)];
		ok("дужка: недописане не потрапляє в дані, а зауваження — лише коли з поля вийшли", full > 80 && was.endsWith(")") && typing.join() === `${was},` && (await rules()) === full && !(await t.run("READY.Store.dirty.comp")), [full, was, typing]);
		ok("дужка: під полем сказано, що не так, набране лишилося", /Не записано: не закрито дужку \(/.test(left[0]) && left[1] === was.slice(0, -1) && left[2] === "true", left);
		await caret(field("--color-bg", 1));
		await t.type(")"); // дужку повернули
		const back = [await note(field("--color-bg", 1)), await token()];
		await t.run(`(${field("--color-bg", 1)}.select(), 1)`);
		await t.type("light-dark(#abcdef, #123456)");
		await t.key(...TAB);
		ok("дужка: виправлене записується, зауваження зникає", back.join() === `,${was}` && (await token()) === "light-dark(#abcdef, #123456)" && !(await note(field("--color-bg", 1))), [back, await token()]);

		// селектор, умова, назва й нова властивість — так само
		await t.run(`(location.hash = "#/components/style/btn", 1)`);
		const sel = `document.querySelector(".cx-ed .rule .sel input")`, first = await t.run(`${sel}.value`, `location.hash.endsWith("/btn") && ${sel}`);
		const put = (el, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("change", { bubbles: true })); return el.closest(".decl, .sel, .hd").querySelector(".hint")?.textContent || ""; })(${el})`);
		const css = () => t.run(`JSON.stringify(READY.C.styles.btn)`), before = await css();
		const name = `document.querySelector(".cx-ed .rule .decl input")`, own = await t.run(`${name}.value`);
		const said = [await put(sel, first + "("), await put(sel, " "), await put(name, own + ";"), await put(name, own), await put(sel, first)];
		ok("дужка: селектор і назва властивості — так само", /дужку \(/.test(said[0]) && /порожньо/.test(said[1]) && /зайвий знак/.test(said[2]) && !said[3] && !said[4] && (await css()) === before, said);
		await t.run(`([...document.querySelectorAll(".cx-ed .rule .tools button")][0].click(), 1)`);
		const row = `[...document.querySelectorAll(".cx-ed .rule .decl")].find((r) => r.querySelector('[placeholder="property"]'))`;
		await t.run(`(${row}.querySelector('[placeholder="property"]').value = "content", 1)`);
		const bad = await put(`${row}.querySelector('[placeholder="value"]')`, `"немає другої лапки`);
		const same = (await css()) === before;
		await t.run(`((el) => { el.value = '"→"'; el.dispatchEvent(new Event("change", { bubbles: true })); return 1; })(${row}.querySelector('[placeholder="value"]'))`);
		ok("дужка: нова властивість — теж", /лапку "/.test(bad) && same && (await css()).includes(`"content":"\\"→\\""`), [bad, await css()]);

		// зламане прийшло з файлом: решта сайту ціла, а «Зберегти» й «Опублікувати» питають
		const file = JSON.parse(comp), root = file.styles.tokens.rules[0].rules.find((n) => n.selector === ":root");
		root.decls["--color-bg"] = "light-dark(#fff, #0c0b0a";
		await t.run(`(window.OLD = 1, HTMLInputElement.prototype.click = function () { const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(JSON.stringify(file))}], "components.json", { type: "application/json" })); this.files = d.files; this.onchange(); }, READY.importJSON(), 1)`);
		await t.run("1", 'typeof READY !== "undefined" && !window.OLD && READY.Store.pendingAny && READY.crmAuto.last && !READY.crmAuto.busy'); // імпорт перезавантажує сторінку
		const now = await token();
		ok("дужка: з чужим файлом сайт лишається з оформленням", now === "light-dark(#fff, #0c0b0a" && (await rules()) === full, [now, await rules(), full]);
		await t.run(`(window.ASKED = [], window.ANSWER = false, window.confirm = (m) => (ASKED.push(m), ANSWER), 1)`);
		const saved = await t.run("READY.saveAll()"), asked = await t.run("ASKED.join()");
		ok("дужка: перед збереженням перепитує й каже де", saved === false && /«tokens»/.test(asked) && /--color-bg/.test(asked) && /не закрито дужку/.test(asked), [saved, asked]);
		await t.run(`(ASKED.length = 0, Object.assign(READY.D.theme, { enabled: true, brandLight: "#112233", fontBodyCustom: "'Inter, sans-serif", fontDisplayCustom: "", fontHeadingCustom: "", customCss: ".a { color: red" }), 1)`); // шрифти заголовків у темі магазину можуть бути й Inter
		await t.run("READY.saveAll()");
		const themed = await t.run("ASKED.join()"), page = await t.run(`READY.buildSite().find(([p]) => p === "index.html")[1]`);
		ok("дужка: те саме в «Темі сайту» — кольори цілі, про шрифт і свій CSS сказано", page.includes("--color-brand: light-dark(#112233") && !page.includes("'Inter") && /Основний текст.*лапку '/.test(themed) && /Додатковий CSS.*дужку {/.test(themed), themed);
		await t.run(`(location.hash = "#/components/tokens", 1)`);
		await t.run("1", `location.hash === "#/components/tokens" && document.querySelector(".cx-ed .decl")`);
		ok("дужка: зламане з файлу позначено в самому полі", /дужку \(/.test(await note(field("--color-bg", 1))), await note(field("--color-bg", 1)));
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
	async function ціниРозмірів(br) {
		const size = (name, price) => ({ id: name, name, price, sku: "", crmId: "", inStock: true }), old = "2026-01-05T00:00:00.000Z";
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => {
			d.collections.find((c) => c.slug === "products").fields.push({ slug: "variants", label: "Розміри", type: "variants", required: false, validation: { sets: [] }, site: { label: "Розмір", place: "specs" } });
			Object.assign(d.products[0], { title: "А", price: 500, compareAt: null, variants: [size("S", null), size("M", 550)] });
			Object.assign(d.products[1], { title: "Б", price: null, compareAt: null, variants: [size("S", 400), size("M", 450)], status: "draft", published: old });
			d.products.length = 2;
		} });
		const P = `READY.D.products.map((p) => [p.price, ...p.variants.map((v) => v.price)].join())`;
		const bulk = async (o) => {
			await t.run(`(document.querySelectorAll('tr[data-row] input[type="checkbox"]').forEach((x) => x.checked || x.click()), document.querySelector('[data-act="bulk-price"]').click(), 1)`, `document.querySelector('tr[data-row] input[type="checkbox"]')`);
			const seen = await t.run(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(o)})) { const el = document.querySelector('#bp-' + k); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } return document.querySelector(".modal").innerText.replace(/\\s+/g, " "); })()`);
			return [seen, await t.run(`(document.querySelector("#bp-ok").disabled ? document.querySelector('.modal [data-act="close"]').click() : document.querySelector("#bp-ok").click(), ${P})`)];
		};
		const [, up] = await bulk({ value: "10" }), [low] = await bulk({ op: "sum", value: "-5000" });
		ok("масова ціна: +10 % — і там, де ціни лише в розмірах", up.join(" ") === "550,,605 ,440,495", up);
		ok("масова ціна: лише розміри — видно «від», нижче нуля не буває", /від 440/.test(low) && /нульовою/.test(low) && !/немає ціни/.test(low), low);
		const [, one] = await bulk({ op: "set", value: "550" }), [again] = await bulk({ op: "set", value: "550" });
		ok("масова ціна: «одна ціна» прибирає ціни розмірів і в товару, що вже стільки коштує", one.join(" ") === "550,, 550,,", one);
		ok("масова ціна: підказка називає дію так, як у списку; вдруге міняти нічого", !/Встановити/.test(again) && !/Змінити ціни: /.test(again), again);
		await t.run(`(document.querySelectorAll('tr[data-row] input[type="checkbox"]').forEach((x) => x.checked || x.click()), document.querySelector('[data-act="bulk"][data-op="publish"]').click(), 1)`);
		const back = await t.run(`(({ status, published }) => [status, published])(READY.D.products.find((p) => p.title === "Б"))`);
		ok("повернутий на сайт товар не стає «Новинкою»: дата публікації — перша", back.join() === "published," + old, back);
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
		const choose = (label) => t.run(`(() => { document.querySelector('[data-act="bulk-cat"]').click(); const b = [...document.querySelectorAll('[data-act="ref-set"]')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return "немає пункту"; b.click(); return READY.D.products.map((p) => p.category); })()`);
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
	async function вибірЗПошуком(br) {
		const cats = base.categories.filter((c) => !c.deleted), [to, other] = cats; // 1500 товарів: непарні вже в іншій категорії, три — в обраній
		const t = await admin(br, { hash: `#/content/product_categories/${to.id}`, mutate: (d) => {
			const p0 = d.products[0];
			d.products = [...d.products, ...Array.from({ length: 1500 }, (_, i) => ({ ...p0, id: `R-${i}`, slug: `r-${i}`, title: i % 100 ? `Деталь ${i}` : `Фара <b>${i}</b>`, sku: `QX-${i}Z`, crmId: "", crmLinked: false, category: i < 3 ? to.id : i % 2 ? other.id : null }))];
			d.products[0].category = d.products[1].category = to.id;
		} });
		const press = (sel) => t.run(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`, `document.querySelector(${JSON.stringify(sel)})`);
		const look = `({ rows: [...document.querySelectorAll("#ref-list .link-row")].map((x) => x.innerText.replace(/\\s+/g, " ").trim()), on: document.querySelectorAll("#ref-list input:checked").length, ok: document.getElementById("ref-ok")?.textContent, off: document.getElementById("ref-ok")?.disabled, hint: document.querySelector("#ref-list .hint")?.textContent || "" })`;
		const find = (q) => t.run(`(() => { const i = document.querySelector('[data-act-input="filter-refs"]'); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event("input", { bubbles: true })); return ${look}; })()`);
		const tick = (id) => press(`#ref-list input[value="${id}"]`);
		const catsNow = (...ids) => t.run(`${JSON.stringify(ids)}.map((id) => READY.D.products.find((p) => p.id === id).category)`);

		await press('[data-act="pick-ref"]');
		const all = await t.run(look);
		ok("вибір товарів: рядків мало, скільки всього — сказано, фокус у пошуку", all.rows.length === 40 && /1497/.test(all.hint) && all.off && (await t.run(`document.activeElement?.dataset.actInput`)) === "filter-refs", all);
		const code = await find("qx1234z"), name = await find("фара"), none = await find("щщщ");
		ok("вибір товарів: пошук за артикулом і назвою, розмітка в назві — текстом", code.rows.length === 1 && code.rows[0].startsWith("Деталь 1234") && name.rows.length === 14 && name.rows[0].includes("<b>") && !none.rows.length && /Нічого/.test(none.hint), [code, name, none]);
		const odd = await find("деталь 1235");
		ok("вибір товарів: видно, з якої категорії товар перейде", odd.rows[0].includes(`зараз: ${other.title}`), odd);
		await tick("R-1235"); await find("qx1234z"); await tick("R-1234"); await find("деталь 777"); await tick("R-777"); await tick("R-777");
		const back = await find("");
		ok("вибір товарів: позначене в різних пошуках не губиться й стоїть першим, зняте — зняте", back.on === 2 && back.ok === "Додати: 2" && !back.off && back.rows.slice(0, 2).every((x) => /123[45]/.test(x)), back);
		await press('#overlay [data-act="close"]');
		ok("вибір товарів: «Закрити» нічого не міняє", JSON.stringify(await catsNow("R-1234", "R-1235")) === JSON.stringify([null, other.id]) && !(await t.run("READY.Store.dirty.base")));
		await press('[data-act="pick-ref"]');
		ok("вибір товарів: після закриття вибір починається з нуля", (await t.run(look)).on === 0);
		await find("qx1234z"); await tick("R-1234"); await find("qx1235z"); await tick("R-1235"); await press("#ref-ok");
		ok("вибір товарів: обидва в категорії, решта на місці, зміни незбережені", JSON.stringify(await catsNow("R-1234", "R-1235", "R-777", "R-778")) === JSON.stringify([to.id, to.id, other.id, null]) && (await t.run(`!document.getElementById("overlay") && READY.Store.dirty.base && /Деталь 1235/.test(document.getElementById("main").textContent)`)));

		await t.run(`(location.hash = "#/content/products", 1)`);
		await press('tr[data-row] input[type="checkbox"]');
		await press('[data-act="bulk-cat"]');
		const list = await t.run(look), found = await find(other.title), miss = await find("щщщ");
		ok("масова категорія: пошук за назвою, «Без категорії» видно завжди", list.rows.length === cats.length + 1 && found.rows.includes(other.title) && found.rows.length < list.rows.length && miss.rows.join() === "Без категорії" && list.ok == null, [list, found, miss]);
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
		const empty = await fill({ name: "Оля", surname: "Коваль" }), noWay = await fill({ message: "Чи є фара?", consent: true }), short = await fill({ phone: "063" });
		ok("форма: без повідомлення, контакту чи з коротким номером не йде", !sent.length && noWay.st === T.formNoContact && short.st === T.phoneError && empty.form, [empty, noWay, short]);
		const fail = await fill({ phone: "+380 63 111 22 33" });
		answer = { status: 200, body: '{"ok":true}' };
		const good = await fill({});
		ok("форма: збій сервера — повідомлення, написане ціле", fail.st === T.formError && fail.form && fail.message === "Чи є фара?", fail);
		ok("форма: надіслано на …/contact разом зі згодою, далі подяка", good.done && !good.form && sent.length === 2 && sent[1].url === "https://api.test/api/public/contact" && sent[1].name === "Оля Коваль" && sent[1].firstName === "Оля" && sent[1].lastName === "Коваль" && sent[1].message === "Чи є фара?" && sent[1].consent.given && sent[1].consent.text.startsWith(T.formConsent.slice(0, 20)), [good, sent]);
		for (const e of s.errors) ok("форма: помилка на сайті", false, e);
		await s.close();
		const key = await site(`READY.D.site.turnstileSiteKey = "0xKEY"`), off = await site(`READY.D.site.orderApiUrl = ""`);
		ok("форма: «я не робот» тимчасово вимкнено (TODO: повернути — тоді з ключем віджет має бути), без адреси API форми немає", /<form/.test(key) && !/<div class="cf-turnstile/.test(key) && !/challenges\.cloudflare\.com/.test(key) && !/<form/.test(off.replace(/<script[^]*?<\/script>/g, "")));
		return t;
	},
	async function формаВДозволених(br) { // сайт, створений «Новим сайтом» до 28.12.2026: тип блока є, а в allowedTypes його немає
		const types = (d) => d.collections.find((c) => c.slug === "pages").fields.find((f) => f.type === "blocks").validation;
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => { const v = types(d); v.allowedTypes = v.allowedTypes.filter((x) => x !== "marketing_form"); } });
		await t.run(`(document.querySelector('[data-act="block-add"], [data-act="add-block"], [data-act="block-picker"]').click(), 1)`, `document.querySelector(".block")`);
		const s = await t.run(`({ inList: [...document.querySelectorAll(".modal .picker-item")].filter((x) => x.dataset.type === "marketing_form").length, types: READY.D.blockTypes.filter((b) => b.type === "marketing_form").length, dirty: READY.Store.dirtyAny })`);
		ok("форма: блок є, дозволу немає — у «Додати блок» він один раз, незбережених змін від цього немає", s.inList === 1 && s.types === 1 && !s.dirty, s);
		return t;
	},
	async function кнопкаВМеню(br) { // класи з підказки мають бути у стилях сайту: інакше пункт лишається звичайним посиланням
		const t = await admin(br, { hash: "#/menus" });
		const cls = await t.run(`[...document.querySelectorAll("#main p.hint .tag")].at(-1).textContent`, `document.querySelector("#main p.hint .tag")`);
		const html = await t.run(`(READY.D.menus.find((m) => m.name === "primary").items = [{ label: "Звичайний", url: "/", classes: "" }, { label: "Кнопка", url: "/", classes: ${JSON.stringify(cls)} }], READY.buildSite().find(([p]) => p === "index.html")[1])`);
		await t.run(`(location.hash = "#/menus/primary", 1)`);
		const hint = await t.run(`document.querySelector('.rep-sub input[placeholder^="btn"]')?.placeholder`, `document.querySelector(".rep-sub")`);
		const s = await newTab(br, (f) => (f === "site.html" ? html : null));
		await s.open("site.html");
		const [link, btn] = await s.run(`[...document.querySelectorAll(".nav__links a")].map((a) => { const c = getComputedStyle(a); return { bg: c.backgroundColor, pad: parseFloat(c.paddingLeft), h: a.getBoundingClientRect().height }; })`, `document.querySelector(".nav__links a")`);
		ok("меню: пункт із класами з підказки — кнопка в шапці, у полі ті самі класи", hint === cls && link.bg === "rgba(0, 0, 0, 0)" && btn.bg !== link.bg && btn.pad > link.pad, [cls, hint, link, btn]);
		await s.close();
		// Під мишкою й поруч з іншими пунктами — у кожному вигляді шапки й у мобільному меню
		const kinds = { "": "", solid: "header--solid", minimal: "header--minimal", dark: "header--night" }, bad = [];
		for (const [kind, cls] of Object.entries(kinds)) for (const width of [1280, 375]) {
			const page = await t.run(`(READY.D.theme.headerStyle = "${kind}", READY.buildSite().find(([p]) => p === "index.html")[1])`); // CSS сторінки — лише для її шапки
			if (!page.includes(`class="site-header ${cls}"`)) bad.push(["немає шапки", kind]);
			const v = await newTab(br, (f) => (f === "site.html" ? page : null)), box = width > 960 ? ".nav__links" : ".nav__panel";
			await v.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
			await v.open("site.html");
			const look = () => v.run(`(async () => { await new Promise((r) => setTimeout(r, 400)); const [a, b] = document.querySelectorAll("${box} a"), c = getComputedStyle(b), mid = (e) => { const r = document.createRange(); r.selectNodeContents(e); const q = r.getBoundingClientRect(); return q.y + q.height / 2; }, r = b.getBoundingClientRect(), brand = b.appendChild(document.createElement("i")); brand.style.color = "var(--color-brand-strong)"; const strong = getComputedStyle(brand).color; brand.remove(); return { over: b.matches(":hover"), color: c.color, bg: c.backgroundColor, strong, line: c.textDecorationLine === "none" ? "" : c.textDecorationColor, off: Math.abs(mid(a) - mid(b)), x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`, `document.readyState === "complete" && (${width > 960} || (document.querySelector(".nav__panel").hidden && document.querySelector(".nav__menu-btn").click(), !document.querySelector(".nav__panel").hidden))`);
			const was = await look();
			await v.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: was.x, y: was.y });
			const now = await look();
			if (!now.over || now.color !== was.color || now.bg !== now.strong || (now.line && !/, 0\)$/.test(now.line)) || (width > 960 && was.off > 1)) bad.push([kind, width, was, now]);
			await v.close();
		}
		ok("меню: кнопка врівень з іншими пунктами, під мишкою лишається кнопкою в усіх виглядах шапки", !bad.length, bad);
		return t;
	},
	async function складНеЗдається(br) {
		const t = await admin(br, { hash: "#/content/products", crm: [row("t1", 7), row("t2", 0)] });
		const cells = (ready = "true") => t.run(`[...document.querySelectorAll("td[data-stock]")].map((x) => x.textContent.trim()).join()`, ready);
		t.G.crmDown = true;
		await t.run(`(window.later = [], window.setTimeout0 = window.setTimeout, window.setTimeout = (f, ms, ...a) => ms === 30000 ? (later.push(f), 0) : setTimeout0(f, ms, ...a), READY.CRM.reset(), location.hash = "#/media", 1)`);
		await t.run(`(location.hash = "#/content/products", 1)`, `!document.querySelector("td[data-stock]")`);
		const bad = await cells(`document.querySelector("td[data-stock]") && later.length`);
		t.G.crmDown = false;
		await t.run("(later.pop()(), 1)");
		ok("залишок: після помилки CRM список сам питає ще раз", bad === "—,—" && (await cells("READY.CRM.all")) === "7,0", bad);
		t.G.crmDown = true;
		await t.run(`(READY.CRM.reset(), READY.rerender(), 1)`);
		await cells("later.length");
		t.G.crmDown = false;
		await t.run("READY.crmAutoSync(true)");
		ok("залишок: автосинхронізація теж оновлює комірки", (await cells(idle)) === "7,0", await cells());

		const links = await t.run(`[...document.querySelectorAll(".brand a")].map((a) => a.getAttribute("href")).join()`);
		ok("панель: «CRM» угорі веде в CRM цього сайту", links === "#/,https://admin.test", links);

		const go = t.G.pause("GET /api/catalog");
		const slow = await t.run(`(async () => { READY.CRM.timeout = 0.3; const at = performance.now(); try { await READY.CRM.req("GET"); return "відповіла"; } catch (e) { return [e.message, performance.now() - at < 5000]; } finally { READY.CRM.timeout = 30; } })()`);
		go();
		ok("CRM: завислий запит закінчується помилкою", /^CRM не відповіла за 0\.3 с/.test(slow[0]) && slow[1], slow);
		return t;
	},
	async function годинникБраузера(br) {
		const t = await admin(br); // годинник сторінки — 23.12.2026, 12:00
		const card = async () => { await t.run(`(document.getElementById("main").innerHTML = "", READY.dashLoad(true))`); return t.run(`[...document.querySelectorAll(".row")].find((x) => x.textContent.includes("Сайт для покупців")).textContent`, `/Сайт для покупців[^]*(опубліковано|публікації|перевірити)/.test(document.getElementById("main").textContent)`); };
		t.G.dates = { "me/shop": "2026-12-23T09:00:00Z", "me/crm": "2026-12-23T08:00:00Z" };
		await t.run("READY.deployGitHub()");
		const now = await card();
		t.outside("Змінено деінде");
		t.G.dates["me/crm"] = "2026-12-23T11:00:00Z"; // після публікації, але за годинником браузера (12:00) — ще до неї
		const later = await card();
		ok("головна: годинник браузера поспішає — «усе опубліковано» лише коли це так", now.includes("усе опубліковано") && later.includes("збережено після публікації"), [now, later]);
		return t;
	},
	async function публікаціяБезЗмін(br) {
		const t = await admin(br);
		t.G.dates = { "me/shop": "2026-12-23T09:00:00Z", "me/crm": "2026-12-23T11:00:00Z" }; // дані зберегли пізніше, та сайт від цього не змінився
		await t.run("READY.deployGitHub()");
		await t.run("READY.deployGitHub()");
		const toast = await t.run(`document.querySelector(".toast").textContent`);
		await t.run("READY.dashLoad(true)");
		const card = await t.run(`document.getElementById("main").textContent`, `/усе опубліковано|після публікації<|збережено після/.test(document.getElementById("main").textContent)`);
		ok("головна: публікація без змін — теж «усе опубліковано»", /Без змін/.test(toast) && card.includes("усе опубліковано"), [toast, card.slice(0, 400)]);
		return t;
	},
	async function зауваженняПеревірки(br) {
		const t = await admin(br, { mutate: (d) => {
			d.pages.find((p) => p.slug === "home").blocks = [
				{ _type: "marketing_text", _key: "a", values: { headline: "Заголовок", body: { pt: "Текст" } } }, { _type: "marketing_text", _key: "b", values: { body: { pt: "" } } },
				{ _type: "marketing_code", _key: "c", values: { html: "", css: "", js: "" } }, { _type: "marketing_code", _key: "d", values: { js: "console.log(1)" } }, { _type: "marketing_faq", _key: "e", values: { headline: "Питання", items: [{ question: "", answer: "" }] } },
				{ _type: "shop_products", _key: "f", values: {} }, { _type: "marketing_hero", _key: "g", values: { headline: "Фото", image: "https://cdn.test/media/chuzhe.jpg" } }, { _type: "marketing_quote", _key: "h", values: {} },
			];
		} });
		const list = (ready) => t.run(`READY.validateSite().map((x) => x.msg)`, ready);
		const gaps = (await list()).filter((x) => /«Головна» — блок \d/.test(x)).map((x) => /блок (\d) «[^»]+» (.{8})/.exec(x)?.slice(1).join(" ")), photo = (l) => l.filter((x) => /фото немає/.test(x));
		ok("перевірка: порожні блоки й порожній список видно, заповнені — ні", gaps.join() === "2 порожній,3 порожній,5 список «,8 порожній", await list());
		ok("перевірка: фото на місці, чужа адреса — без зауважень", !photo(await list()).length, photo(await list()));
		await t.run("READY.deployGitHub()");
		const said = await t.run(`document.querySelector(".toast").textContent`), n = await t.run(`READY.validateSite().filter((x) => x.level === "warn").length`);
		ok("публікація: каже, скільки зауважень і яке перше", new RegExp("опубліковано.*Зауважень: " + n + " — ").test(said) && /в «Експорті»/.test(said), [said, n]);
		const lost = await t.run(`(() => { const p = READY.D.products[0], src = p.image?.image ?? p.image; READY.Store.io.tree.delete("admin/" + src); return [src.slice(6), p.title]; })()`);
		ok("перевірка: фото товару, якого немає в репозиторії", photo(await list()).some((x) => x.includes(lost[0]) && x.includes(lost[1])), photo(await list()));
		await t.run("READY.Store.io.refresh()");
		const gone = await t.run(`(() => { const p = READY.D.products[1], src = p.image?.image ?? p.image; READY.deleteMedia(READY.D.media.find((m) => m.src === src).id); return [src.slice(6), p.title]; })()`);
		ok("перевірка: видалене з медіатеки фото товару — ще до збереження", photo(await list()).some((x) => x.includes(gone[0]) && x.includes(gone[1])), photo(await list()));
		return t;
	},
	async function адресаФото(br) {
		const t = await admin(br, { hash: "#/media" });
		await t.run(`(Object.defineProperty(navigator, "clipboard", { value: { writeText: async (u) => (window.COPIED = u) } }), 1)`);
		const copy = async (src) => { await t.run(`(window.COPIED = "", document.querySelector(".toast")?.remove(), document.getElementById("main").insertAdjacentHTML("beforeend", '<button id="cp" data-act="copy-url" data-src="' + ${JSON.stringify(src)} + '"></button>'), document.getElementById("cp").click(), document.getElementById("cp").remove(), 1)`); return t.run(`[COPIED, document.querySelector(".toast").textContent.trim()]`, `document.querySelector(".toast")`); };
		const used = await t.run(`(READY.D.site.url = "https://shop.test/sub/", READY.D.products[0].image?.image ?? READY.D.products[0].image)`);
		const a = await copy(used), b = await copy("media/нема де.webp"), c = await copy("https://cdn.test/x.png");
		ok("копіювати URL: адреса на сайті, а не в адмінці", a[0] === "https://shop.test/sub/" + used && a[1] === "URL скопійовано" && c[0] === "https://cdn.test/x.png", [a, c]);
		ok("копіювати URL: файлу на сайті немає — про це сказано", b[0] === "https://shop.test/sub/media/" + encodeURIComponent("нема де.webp") && /файлу зараз немає/.test(b[1]), b);
		const none = await (t.run(`(READY.D.site.url = "", 1)`), copy(used));
		ok("копіювати URL: без «URL сайту» — пояснення, а не адреса адмінки", !none[0].includes("admin.test") && (none[0].startsWith("https://raw.") || /URL сайту/.test(none[1])), none);

		await t.run(`(READY.D.site.crmUrl = "", READY.D.media.unshift({ id: "bare", src: "media/%D1%84.webp" }), READY.rerender(), 1)`);
		const names = await t.run(`["grid", "list"].map((v) => { READY.S.mediaView = v; READY.rerender(); return document.querySelector('[data-id="bare"]')?.dataset.name; })`);
		ok("медіа: файл без назви й типу екрана не ламає", names.join() === "ф.webp,ф.webp", names);
		await t.run(`(document.querySelector('[data-id="bare"]').click(), 1)`);
		ok("медіа: і вікно такого файлу відкривається", (await t.run(`document.querySelector("#overlay h3").textContent`, `document.querySelector("#overlay h3")`)) === "ф.webp");
		return t;
	},
	async function відкинутеФото(br) {
		const t = await admin(br, { hash: "#/media" });
		const files = () => t.G.files("me/crm").filter((f) => /\/(kept|lost)/.test(f)).map((f) => f.replace("admin/media/", "")).join(" ");
		const reload = async (how) => { await t.run(`(window.OLD = 1, ${how}, 1)`); await t.run("(window.confirm = () => true, 1)", 'typeof READY !== "undefined" && !window.OLD'); await t.run("1", `READY.crmAuto.last && ${idle}`); };
		const upload = (name) => t.run(`(async () => {
			const c = Object.assign(document.createElement("canvas"), { width: 900, height: 700 }), x = c.getContext("2d");
			for (let i = 0; i < 300; i++) { x.fillStyle = "hsl(" + i * ${name.length * 7} % 360 + " 70% 50%)"; x.fillRect(i * 97 % 900, i * 61 % 700, 90, 70); }
			await READY.uploadMedia([new File([await new Promise((r) => c.toBlob(r, "image/png"))], "${name}.png", { type: "image/png" })]);
			READY.Store.saveDraft(); return 1;
		})()`);
		await upload("lost-one");
		const up = files();
		await reload("location.reload()");
		const draft = await t.run("READY.Store.added.length");
		await reload("READY.Store.discard()");
		const after = files();
		await upload("kept-one");
		await t.run("READY.saveAll()", idle);
		ok("відкинуте фото: зникає з репозиторію разом із копіями під час наступного збереження", /lost-one.*lost-one-800|lost-one-800.*lost-one/.test(up) && draft === 3 && after === up && !/lost/.test(files()), [up, draft, after, files()]);
		ok("відкинуте фото: збережене лишається, список порожній", /kept-one-800/.test(files()) && t.saved().media[0].src.startsWith("media/kept-one") && (await t.run("[READY.Store.added.length, READY.Store.orphans.length].join()")) === "0,0", files());
		await upload("lost-two");
		await t.run(`(READY.D.site.favicon = "", READY.D.products[0].description = "![](media/lost-two.png)", READY.Store.saveDraft(), READY.Store.leave(READY.Store.added), READY.Store.added = [], READY.saveAll())`, idle);
		ok("відкинуте фото: згадане в даних не стирається", /lost-two/.test(files()), files());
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
		const need = [/error: Сторінка «Контакти» — не українською.*Welcome to our store/, /заглушка.*Lorem ipsum/, /Товар «Товар 1» — заглушка.*«Запитання\?», «Відповідь!»/, /не заповнено: «Телефон:»/, /error: Адреса API замовлень.*127\.0\.0\.1/, /error: Телефону на сайті немає ніде/, /error: .*«Далі»/, /warn: Товари без ціни.*Тест копія/, /warn: «Тест копія» схоже на тестовий/];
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
		const demo = await list(`READY.D.pages.find((p) => p.slug === "home").blocks.push({ _type: "marketing_text", _key: "z", values: { headline: "Зразок тексту", body: { pt: "Зразок тексту: одне коротке речення." } } })`);
		ok("готово до запуску: тексти-зразки блоків видно", demo.some((x) => /^error: .*заглушка.*«Зразок тексту»/.test(x)) && demo.some((x) => /^error: .*текст-зразок.*«Зразок тексту: одне коротке речення\.»/.test(x)), demo);
		await t.run(`(READY.D.pages.find((p) => p.slug === "home").blocks.pop(), 1)`);
		/* Оферта й повернення: немає → чернетка → без посилання → недописана → готова. Для кожного стану — зауваження про сторінки й текст-зразок. */
		const law = await t.run(`(async () => {
			const D = READY.D, was = [D.pages, structuredClone(D.menus)], src = (await (await fetch("starter.json")).json()).legal, step = [];
			const legal = src.map((p, i) => ({ id: "LEGAL" + i, slug: p.slug, title: p.title, status: "draft", updated: "2026-12-01T00:00:00.000Z", blocks: [{ _type: "marketing_text", _key: "t", values: { headline: p.title, body: { pt: p.body } } }] }));
			const look = () => step.push(READY.LC.launchCheck().filter((x) => x.key === "offer" || x.key === "returns" || /:LEGAL/.test(x.key) || x.msg.startsWith("Оферта й умови")).map((x) => x.key + "|" + x.msg));
			D.pages = D.pages.filter((p) => !/ofert|povern|obmin|dostavka/.test(p.slug)); for (const m of D.menus) m.items = m.items.filter((i) => !/ofert|povern|obmin/.test(i.url)); look();
			D.pages = [...D.pages, ...legal]; look();
			for (const p of legal) p.status = "published"; look();
			D.menus[0].items.push(...legal.map((p) => ({ label: p.title, url: "/" + p.slug }))); look();
			for (const p of legal) { const b = p.blocks[0].values.body; b.pt = b.pt.split("\\n").filter((l) => !/^(Впишіть|Вкажіть|Опишіть) /.test(l)).map((l) => (/^- .*:$/.test(l) ? l + " є" : l)).join("\\n"); } look();
			legal[1].status = "draft"; look();
			const home = D.pages.find((p) => p.slug === "home"); home.blocks.push({ _type: "marketing_text", _key: "r", values: { headline: "Доставка", body: { pt: "## Обмін і повернення\\n\\nПишіть нам." } } }); D.menus[0].items.push({ label: "Головна", url: "/home" }); look(); home.blocks.pop();
			[D.pages, D.menus] = was; return step;
		})()`), has2 = (l, ...re) => re.every((r) => l.some((x) => r.test(x)));
		ok("оферта й повернення: немає, чернетка, опубліковано без посилання — кожне видно", has2(law[0], /^offer\|Публічної оферти на сайті немає/, /^returns\|Умов обміну/) && has2(law[1], /^offer\|.*чернетка/, /^returns\|.*чернетка/) && has2(law[2], /^offer\|.*не веде/, /^returns\|.*не веде/), law.slice(0, 3));
		ok("оферта й повернення: недописане — помилка, решта готового тексту — не зразок", has2(law[3], /^sample:LEGAL0/, /^blank:LEGAL0.*Код ЄДРПОУ/, /^sample:LEGAL1/) && !law[3].some((x) => /^(offer|returns)\|/.test(x)) && law[4].join() === "Оферта й умови повернення є на сайті|Оферта й умови повернення є на сайті", law.slice(3, 5));
		ok("оферта й повернення: розділ у самій оферті умов не замінює, а на іншій сторінці — так", has2(law[5], /^returns\|.*чернетка/) && law[6].join().startsWith("Оферта й умови"), law.slice(5));
		const word = await list(`READY.D.admin.launchWords = "вело, розвело"`), clean = await list(`READY.D.products[0].description = "Розвело руками"; READY.D.admin.launchWords = "вело"`);
		ok("готово до запуску: «Чужі слова» шукає за початком слова", word.filter((x) => /чуже слово «вело» \(1\): «Доставка велосипедів/.test(x)).length === 1 && !clean.some((x) => /чуже слово/.test(x)), [word, clean]);
		const langs = await t.run(`(() => { const D = READY.D, c = D.pages.find((p) => p.slug === "contact"), was = [D.site.lang, c.blocks[0].values, { ...D.site.texts }], out = {};
			const say = (lang, texts) => { D.site.lang = lang; Object.assign(D.site.texts, was[2], texts); c.blocks[0].values = { headline: "x", body: { pt: ({ own: { en: "Welcome to our store, we have what you need", de: "Willkommen in unserem Laden, wir sind für Sie da", pl: "Witamy w naszym sklepie, mamy to, czego nie ma nikt" }, en: "Is our data secure? You can ask us for the details", uk: "Ласкаво просимо до нашої крамниці" })[c.say]?.[lang] ?? ({ en: "Is our data secure? You can ask us for the details", uk: "Ласкаво просимо до нашої крамниці" })[c.say] } }; return READY.LC.launchCheck().filter((x) => x.level === "error").map((x) => x.msg); };
			for (const [lang, not] of [["en", "не англійською"], ["pl", "не польською"], ["de", "не німецькою"]]) for (const s of ["own", "en", "uk"]) { c.say = s; const m = say(lang); out[lang + "/" + s] = [m.some((x) => x.startsWith("Сторінка «Контакти» — " + not)), m.some((x) => x.startsWith("Написи сайту — " + not))]; }
			delete c.say; [D.site.lang, c.blocks[0].values] = was; Object.assign(D.site.texts, was[2]); out.uk = READY.LC.launchCheck().some((x) => /Написи сайту — не/.test(x.msg)); return out; })()`);
		ok("готово до запуску: чужу мову видно й на сайті англійською, польською, німецькою; неперекладені написи — теж", ["en", "pl", "de"].every((l) => !langs[l + "/own"][0] && langs[l + "/en"][0] === (l !== "en") && langs[l + "/uk"][0] && langs[l + "/uk"][1]) && !langs.uk, langs);
		const pics = await list(`{
			const D = READY.D, m = D.media.find((x) => x.src === (D.products[0].image?.image ?? D.products[0].image)), c = D.categories[0];
			m.alt = "Office corridor with glass walls and concrete columns"; D.media.push({ id: "x", src: "media/nide.webp", alt: "Rows of solar panels on a roof in warm light" });
			Object.assign(c, { status: "published", image: null, title: "Кузов" }); D.products[0].category = c.id;
			D.pages.find((p) => p.slug === "home").blocks[1].values.image = D.media.find((x) => x !== m && !x.alt && !x.caption && x.sizes).src;
			D.site.social = { facebook: "https://facebook.com/velomagazyn" }; D.admin.launchWords = "velomag";
			READY.Store.io.tree.delete("admin/" + (D.products[1].image?.image ?? D.products[1].image));
		}`);
		const want = [/error: Описи фото — не українською \(1\): «Office corridor/, /warn: Категорії без фото \(1\): «Кузов»/, /warn: Сторінка «[^»]+» — фото без опису \(1\)/, /error: Соцмережі — чуже слово «velomag»/, /error: Товар[^—]*— фото немає в media/];
		ok("готово до запуску: опис фото чужою мовою, категорія без фото, фото без опису, соцмережі, фото, якого немає", want.every((r) => pics.some((x) => r.test(x))) && !pics.some((x) => /solar/.test(x)), [want.filter((r) => !pics.some((x) => r.test(x))).map(String), pics]);
		const fake = await list(`READY.D.site.business.phone = "+380000000000"`), ru = await list(`READY.D.site.business.phone = "+380631112233"; READY.D.pages.find((p) => p.slug === "home").blocks[0].values.headline = "Мы продаём запчасти, были и будем"`);
		ok("готово до запуску: номер-зразок і російська на українському сайті", fake.some((x) => /номер-зразок/.test(x)) && ru.some((x) => /не українською/.test(x)), [fake, ru]);
		return t;
	},
	async function готовоДоЗапускуДеталі(br) { // хибні помилки й пропущені місця
		const word = (v, k = "b") => ({ _type: "marketing_text", _key: k, values: v });
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => {
			clothes(d);
			Object.assign(d.site, { business: { phone: "+380631112233" }, orderApiUrl: "https://api.test/order", lang: "uk", tagline: "Запчастини", social: {}, analytics: {}, consent: {} });
			d.theme = { ...d.theme, topbarEnabled: false };
			d.menus.forEach((m) => { m.items = []; });
			for (const p of d.pages) if (!["home", "contact", "footer", "cart"].includes(p.slug)) p.status = "draft";
			for (const p of d.pages) if (["home", "contact", "footer"].includes(p.slug)) p.blocks = p.slug === "footer" ? [] : [word({ headline: "Своє", body: { pt: "Добрий день." } })];
			d.categories = d.categories.slice(0, 1).map((c) => ({ ...c, status: "published", size_chart: "" }));
			d.products.forEach((p) => Object.assign(p, { category: d.categories[0].id, description: "Опис" }));
			d.admin.launchWords = "вело";
		} });
		/* kinds.json не прочитався: перевірка про це каже, а «Перевірити знову» читає його ще раз. */
		await t.run(`(window.realFetch = fetch, window.fetch = (u, o) => (/kinds\.json/.test(u) ? Promise.reject(new Error("немає звʼязку")) : realFetch(u, o)), READY.D.products[0].title = "Приклад товару, білий", READY.D.products[1].title = "Приклад товару", location.hash = "#/launch", 1)`);
		const look = `[...document.querySelectorAll(".launch-area .issue")].map((x) => x.textContent).filter((x) => /зраз|Не прочитано/.test(x))`;
		const off = await t.run(look, `document.querySelector(".launch-area")`);
		await t.run(`(window.fetch = realFetch, [...document.querySelectorAll("button")].find((x) => /Перевірити знову/.test(x.textContent)).click(), document.activeElement.blur(), 1)`);
		const on = await t.run(look, `[...document.querySelectorAll(".launch-area .issue")].some((x) => /Приклад товару, білий/.test(x.textContent))`).catch((e) => [e.message]);
		ok("готово до запуску: kinds.json не прочитався — про це сказано, зразки starter.json знайдено, «Перевірити знову» читає ще раз", off.some((x) => /Не прочитано kinds\.json/.test(x)) && off.some((x) => /текст-зразок.*«Приклад товару»/.test(x)) && !off.some((x) => /зразків із шаблонів немає/.test(x)) && on.some((x) => /«Приклад товару, білий»/.test(x)) && !on.some((x) => /Не прочитано/.test(x)), [off, on]);
		await t.run(`(READY.D.products[0].title = "Фара", READY.D.products[1].title = "Бампер", 1)`);
		/** Зауваження після правки patch; дані потім повертаються. */
		const probe = (patch, all = false) => t.run(`(async () => { const D = READY.D, keep = ["site", "theme", "pages", "products", "categories", "menus"], was = structuredClone(Object.fromEntries(keep.map((k) => [k, D[k]]))), [p, p2] = D.products, c = D.categories[0], home = D.pages.find((x) => x.slug === "home"), contact = D.pages.find((x) => x.slug === "contact"), cart = D.pages.find((x) => x.slug === "cart");
			const text = (headline, pt) => ({ _type: "marketing_text", _key: headline, values: { headline, body: { pt } } });
			try { await (async () => { ${patch} })(); return READY.LC.launchCheck().filter((x) => ${all} || (x.level !== "ok" && !x.hidden)).map((x) => x.level + ": " + x.msg); } finally { Object.assign(D, was); } })()`);
		const has1 = (l, ...re) => re.every((r) => l.some((x) => r.test(x))), none = (l, ...re) => !re.some((r) => l.some((x) => r.test(x)));
		const clean = await probe("");
		ok("готово до запуску: чисті дані — без помилок", none(clean, /^error/), clean);

		const kit = await probe(`const k = await (await fetch("kinds.json")).json(); c.size_chart = k.find((x) => x.id === "kids").kit.charts.height;`);
		const head = await probe(`const k = await (await fetch("kinds.json")).json(), a = Object.values(k.find((x) => x.id === "clothes").starter.categories)[0].size_chart; c.size_chart = a.split("\\n")[0] + "\\nS | 80–83 | 60–63 | 86–89";`);
		const raw = await probe(`const k = await (await fetch("kinds.json")).json(); c.size_chart = Object.values(k.find((x) => x.id === "clothes").starter.categories)[0].size_chart;`);
		ok("готово до запуску: готова таблиця розмірів і своя під типовим заголовком — не зразок, незмінений приклад — зразок", none(kit, /зраз/) && none(head, /зраз/) && has1(raw, /^error: Категорія.*текст-зразок/), [kit, head, raw]);

		const spec = await probe(`p.material = "Lorem ipsum"; p.care = "Велосипед не прати"; p2.variants = [{ id: "v1", name: "TODO", inStock: true }]; p2.care = "Wash it with cold water and do not iron";`);
		ok("готово до запуску: характеристики, розміри й догляд товару перевіряються", has1(spec, /Товар «Фара» — заглушка.*Lorem ipsum/, /Товар «Фара» — чуже слово «вело»/, /Товар «Бампер» — заглушка.*TODO/, /Товар «Бампер» — не українською.*Wash it/), spec);

		const bar = await probe(`D.site.business = {}; D.pages.push({ ...contact, id: "OF", slug: "publichna-oferta", title: "Публічна оферта" }); Object.assign(D.theme, { topbarEnabled: true, topbarText: "", topbarPhone: "", topbarLinks: "Оферта | /publichna-oferta\\nCall us for the best price | tel:+380631112233" });`);
		ok("готово до запуску: посилання верхньої смуги — телефон, шлях до оферти й текст", none(bar, /Телефону на сайті немає/, /оферт.*не веде/i) && has1(bar, /Верхня смуга — не українською.*Call us/), bar);
		const ck = `D.site.consent = { text: "We use cookies to improve our site", accept: "Accept" };`, cookie = [await probe(`D.site.analytics = { ga4: "G-ABCDEFGHIJ" }; ${ck}`), await probe(ck)];
		ok("готово до запуску: банер cookie — лише коли він на сайті є", has1(cookie[0], /^error: Банер cookie — не українською \(2\)/) && none(cookie[1], /Банер cookie/), cookie);
		const title = await probe(`cart.title = "Your cart with the items";`);
		ok("готово до запуску: заголовок сторінки кошика", has1(title, /^error: .*не українською.*Your cart with the items/), title);

		const num = {};
		for (const s of ["Працюємо 09-00 - 18-00", "Код деталі 045 115 466", "Оновлено 01-02-2027", "OEM 0986452041"]) num[s] = [await probe(`p.description = ${JSON.stringify(s)};`), await probe(`D.site.business = {}; p.description = ${JSON.stringify(s)};`)];
		ok("готово до запуску: години, дати й коди деталей — не телефон", Object.values(num).every(([a, b]) => none(a, /номер/) && has1(b, /Телефону на сайті немає ніде/)), num);
		const tel = {};
		for (const [s, re] of [["Телефон: 063 111 22", /номер неповний: 063 111 22/], ["Дзвоніть 09-00 - 18-00: 063 111 22 33", null], ["+380 63 111 22 33", null], ["063 000 00 00", /номер-зразок/]]) tel[s] = [await probe(`D.site.business = {}; contact.blocks[0].values.body.pt = ${JSON.stringify(s)};`), re];
		const html = await probe(`D.site.business = {}; contact.blocks = [{ _type: "marketing_code", _key: "c", values: { html: '<a href="tel:+380631112233">Подзвонити</a>' } }];`);
		ok("готово до запуску: справжні телефони в тексті й у коді видно", Object.values(tel).every(([l, re]) => none(l, /Телефону на сайті немає/) && (re ? has1(l, re) : none(l, /номер/))) && none(html, /Телефону на сайті немає/), [tel, html]);

		const law = {};
		for (const [k, blocks] of Object.entries({ block: `[text("Доставка", "Новою поштою."), text("Обмін і повернення", "Протягом 14 днів.")]`, faq: `[{ _type: "marketing_faq", _key: "f", values: { headline: "Питання", items: [{ question: "Які умови повернення?", answer: "Протягом 14 днів." }] } }]`, none: `[text("Доставка", "Новою поштою.")]` })) law[k] = await probe(`home.blocks = ${blocks};`);
		ok("готово до запуску: умови повернення окремим блоком чи запитанням — є", none(law.block, /повернен/i) && none(law.faq, /повернен/i) && has1(law.none, /^warn: .*повернен/i), law);

		const kept = await probe(`const ad = D.admin; ad.launchOk = READY.LC.launchCheck().filter((x) => /одним фото/.test(x.msg)).map((x) => x.key); window.KEYS = ad.launchOk; p.gallery = [p2.image, p.image]; p2.title = "Бампер передній";`), keys = await t.run("KEYS");
		await t.run(`(delete READY.D.admin.launchOk, 1)`);
		const again = await probe(`p.gallery = [p2.image, p.image]; p2.title = "Бампер передній";`);
		ok("готово до запуску: «Так і треба» тримається, коли змінилася кількість чи назва товару", keys.length === 1 && none(kept, /одним фото/) && has1(again, /одним фото/), [keys, kept, again]);

		const write = {};
		for (const [k, patch] of Object.entries({ instagram: `D.site.social = { instagram: "https://www.instagram.com/kramnytsia/" };`, whatsapp: `D.menus[0].items = [{ label: "WhatsApp", url: "https://wa.me/380631112233" }];`, viber: `D.menus[0].items = [{ label: "Viber", url: "viber://chat?number=%2B380631112233" }];`, form: `contact.blocks.push({ _type: "marketing_form", _key: "f", values: { headline: "Напишіть" } });`, youtube: `D.site.social = { youtube: "https://youtube.com/@kramnytsia" };`, noApi: `D.site.orderApiUrl = ""; contact.blocks.push({ _type: "marketing_form", _key: "f", values: { headline: "Напишіть" } });` })) write[k] = !(await probe(patch)).some((x) => /Написати вам нікуди/.test(x));
		ok("готово до запуску: Instagram, WhatsApp, Viber і форма — є куди написати; YouTube й форма без API — ні", Object.entries(write).every(([k, v]) => v === !["youtube", "noApi"].includes(k)), write);

		const own = await probe(`p.description = "Підходить до:\\n- Toyota, Lexus, Nissan, Mazda, Honda\\n- Mercedes Benz A 180"; contact.blocks = [{ _type: "marketing_contact", _key: "c", values: { headline: "Контакти", options: [{ title: "Telegram", description: "Пишіть", link_label: "@kramnytsia_ua", link_url: "https://t.me/kramnytsia_ua" }] } }];`);
		const eng = await probe(`p.description = "Free shipping worldwide every order today";`);
		ok("готово до запуску: перелік марок, модель «A 180» і @нік — не чужа мова, а речення без службових слів — чужа", none(own, /не українською/) && has1(eng, /Товар «Фара» — не українською/), [own, eng]);

		const junk = {};
		for (const s of ["хочу gfgfghgfh.", "gfgfghgfh", "Сайт: gfgfghgfh.com"]) junk[s] = (await probe(`p.description = ${JSON.stringify(s)};`)).some((x) => /заглушка/.test(x));
		ok("готово до запуску: набір літер із крапкою в кінці — заглушка, адреса — ні", Object.values(junk).join() === "true,true,false", junk);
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
		const grey = await t.run(`["", "dark"].flatMap((c) => {
			document.documentElement.className = c;
			const box = document.body.appendChild(document.createElement("i")), get = (v) => (box.style.color = "var(" + v + ")", getComputedStyle(box).color);
			const lum = (s) => { const [r, g, b] = s.match(/[0-9.]+/g).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
			const a = lum(get("--text-3")), all = ["--bg", "--bg-subtle", "--bg-muted", "--bg-hover", "--bg-active"].map((v) => { const b = lum(get(v)); return [c + v, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)]; });
			box.remove();
			return all;
		})`);
		ok("дрібний сірий текст читається на кожному тлі в обох темах (контраст ≥ 4,5)", grey.length === 10 && grey.every(([, k]) => k >= 4.5), grey);
		await t.run(`(document.documentElement.className = "", 1)`);
		const wide = [];
		for (const hash of ["#/", "#/content/products", `#/content/products/${product}`, `#/content/pages/${page}`, "#/theme/colors", "#/theme/buttons", "#/theme/fonts", "#/theme/header", "#/theme/shape", "#/theme/more", "#/settings/ai", "#/settings/audit", "#/settings/storage", "#/components/tokens", "#/export", "#/launch"]) {
			await t.run(`(document.getElementById("main").innerHTML = "", location.hash = "${hash}", 1)`);
			await t.run("1", `document.getElementById("main").innerText.length > 40 && !/Завантажую/.test(document.getElementById("main").innerText)`);
			await sleep(150);
			const w = await t.run(`Math.max(document.documentElement.scrollWidth, document.getElementById("main").scrollWidth)`);
			if (w > 375) wide.push([hash, w]);
		}
		ok("телефон: жоден екран не ширший за 375 px", !wide.length, wide);
		return t;
	},
	async function публікаціяБезФото(br) {
		const src = data().products[0].image, name = src.split("/").pop();
		let broken = true;
		const t = await admin(br, { web: (q) => (broken && q.url.host === "api.github.com" && decodeURIComponent(q.url.pathname).endsWith("/contents/admin/" + src) ? { status: 500, body: '{"message":"збій"}' } : null) });
		t.G.date = "2026-12-23T11:00:00Z";
		const badge = async () => (await sleep(400), t.run(`[...document.querySelectorAll("#main .badge")].map((x) => x.textContent).find((x) => /опубліковано|публікації/.test(x))`));
		await t.run("READY.deployGitHub()");
		ok("без фото: головна каже, скількох бракує, а не «усе опубліковано»", (await badge()) === "опубліковано без фото: 1" && !t.G.files("me/shop").includes(src), await badge());
		await t.run(`(location.hash = "#/export", 1)`);
		await sleep(300);
		ok("без фото: «Експорт» називає файл", (await t.run(`document.getElementById("main").innerText`)).includes(`пройшла без фото (1), бо GitHub їх не віддав: ${src}`), name);
		const state = async (id) => (await t.run(`(location.hash = "#/content/products/${id}", 1)`), await sleep(400), t.run(`document.getElementById("pub-state")?.innerText.replace(/\\s+/g, " ")`));
		const [a, b] = [await state(product), await state(data().products[1].id)];
		ok("без фото: у товару з цим фото — не «Опублікована версія», в іншого — вона", !a.includes("Опублікована версія") && b.includes("Опублікована версія"), [a, b]);
		await t.open("index.html?again=1#/");
		await t.run("1", 'typeof READY !== "undefined" && READY.crmAuto.last && !READY.crmAuto.busy');
		ok("без фото: після перезавантаження памʼятає", (await badge()) === "опубліковано без фото: 1", await badge());
		broken = false;
		await t.run(`(window.confirm = () => true, READY.deployGitHub())`);
		ok("фото прочиталося: воно на сайті, і тоді «усе опубліковано»", (await badge()) === "усе опубліковано" && t.G.files("me/shop").includes(src), await badge());
		// хтось опублікував з іншого браузера вже з фото: наша стара позначка більше не діє
		await t.run(`(localStorage.setItem(READY.Sites.at("lost"), JSON.stringify({ at: "2026-12-23T11:00:00Z", paths: ["${src}"] })), READY.dashLoad(true))`);
		const mine = await badge();
		t.G.dates["me/shop"] = "2026-12-23T11:30:00Z";
		await t.run("READY.dashLoad(true)");
		ok("новіша публікація з іншого браузера знімає позначку", mine === "опубліковано без фото: 1" && (await badge()) === "усе опубліковано", [mine, await badge()]);
		return t;
	},
	async function чернеткиУМеню(br) {
		const t = await admin(br, { hash: `#/menus/${base.menus[0].name}`, mutate: (d) => {
			d.products[0].status = "draft"; d.products[1].active = false;
			d.pages.push({ id: "PG-D", slug: "chernetka", title: "Сторінка-чернетка", status: "draft", blocks: [] }, { id: "PG-P", slug: "hotova", title: "Готова сторінка", status: "published", blocks: [] });
		} });
		const rows = await t.run(`(READY.openMenuAdd("${base.menus[0].name}"), [...document.querySelectorAll("#overlay .check-row")].map((x) => [JSON.parse(x.querySelector("input").dataset.item).label, x.querySelector(".badge")?.textContent || ""]))`);
		const of = (label) => rows.find(([l]) => l === label)?.[1];
		ok("пункти меню: чернетку й приховане позначено, опубліковане — ні", of("Сторінка-чернетка") === "чернетка" && of("Готова сторінка") === "" && of("Товар 1") === "чернетка" && of("Товар 2") === "приховано", rows);
		const wide = [];
		for (const w of [320, 375, 768]) {
			await t.send("Emulation.setDeviceMetricsOverride", { width: w, height: 700, deviceScaleFactor: 1, mobile: w < 700 });
			await sleep(100);
			const x = await t.run(`(() => { const m = document.querySelector("#overlay .modal").getBoundingClientRect(), b = document.querySelector("#overlay .modal-body"); return [Math.round(m.left), Math.round(m.right), b.scrollWidth - b.clientWidth]; })()`);
			if (x[0] < 0 || x[1] > w || x[2] > 0) wide.push([w, x]);
		}
		ok("пункти меню: вікно вміщається на телефоні", !wide.length, wide);
		return t;
	},
	async function розміриНового(br) {
		const t = await admin(br, { hash: "#/content/products/new", mutate: clothes });
		t.G.crmStore = true;
		const put = (id, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); return 1; })(document.getElementById("${id}"))`, `document.getElementById("${id}")`);
		await put("f-title", "Сукня"); await put("f-price_uah", "900");
		const kits = await t.run(`[...document.querySelectorAll("#sizes-field .rep-foot [title]")].map((x) => x.textContent)`);
		await t.run(`(document.getElementById("f-size-add").focus(), 1)`);
		await t.type("S, m , L, s"); await t.key(...ENTER);
		const NAMES = `[...document.querySelectorAll("#sizes-field .size-row input:not([type]):first-of-type")].map((x) => x.value)`;
		const rows = await t.run(`READY.D.products.length && READY.S && [...document.querySelectorAll("#crm-panel .size-row b.name")].map((x) => x.textContent)`, `document.querySelector("#crm-panel .size-row")`);
		ok("розміри: набори поруч, Enter додає рядок «S, m, L», повтор пропущено", kits.includes("Одяг") && kits.length >= 4 && rows.join() === "S,m,L" && (await t.run(`document.activeElement.id`)) === "f-size-add", [kits, rows, await t.run(NAMES), await t.run(`document.activeElement.id`)]);
		await put("f-sku", "D-7");
		const ids = await t.run(`[...document.querySelectorAll("#crm-panel .size-row .mono-input")].map((x) => x.value || x.placeholder)`);
		ok("розміри: ID у CRM іде за артикулом товару", ids.join() === "D-7-S,D-7-m,D-7-L", ids);
		await t.run(`((el) => { el.value = "0"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelectorAll("#crm-panel .size-row")[1].querySelector("input"))`);
		await t.run(`((el) => { el.value = "990"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelectorAll("#sizes-field .size-row")[2].querySelector('input[type="number"]'))`);
		await t.key(...SAVE);
		await t.run("1", `${idle} && !READY.Store.dirtyAny && READY.D.products[0].variants?.every((v) => v.crmLinked)`);
		const p = t.saved().products[0], crm = t.G.crm.filter((r) => /^D-7/.test(r.slug)).map((r) => [r.slug, r.name, r.price_minor, r.stock]);
		ok("розміри: кожен став позицією складу зі своєю назвою, ціною й кількістю, сам товар — ні", JSON.stringify(crm) === JSON.stringify([["D-7-S", "Сукня, розмір S", 90000, 1], ["D-7-m", "Сукня, розмір m", 90000, 0], ["D-7-L", "Сукня, розмір L", 99000, 1]]) && !p.crmId, crm);
		ok("розміри: у товарі — наявність за складом, службового не лишилось", p.variants.map((v) => v.inStock).join() === "true,false,true" && p.inStock === true && p.variants.every((v) => v.crmLinked && !v.crmPending) && !p.crmPending, p);
		const html = await t.run(`(READY.D.products[0].status = "published", READY.buildSite().find(([f]) => f.startsWith("shop/" + READY.D.products[0].slug))[1])`);
		ok("розміри: на сайті — вибір, відсутній розмір не продається", html.includes("data-options") && /data-crm-id="D-7-m"[^>]* disabled/.test(html) && !/data-crm-id="D-7-S"[^>]* disabled/.test(html), html.match(/<fieldset[\s\S]*?<\/fieldset>/)?.[0]);
		return t;
	},
	async function розміриБезID(br) { // товари-приклади нового сайту й імпорт: розміри є, ID у CRM ще немає
		const t = await admin(br, { hash: `#/content/products/${product}`, crm: [row("t2", 1)], mutate: (d) => { clothes(d); Object.assign(d.products[0], { sku: "N-1", crmId: "", crmLinked: false, variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: null, sku: "", crmId: "", inStock: true })) }); delete d.products[0].crmSeen; } });
		t.G.crmStore = true;
		const PANEL = `document.getElementById("crm-panel")`, assign = `[...${PANEL}.querySelectorAll("button")].find((b) => b.textContent === "Присвоїти ID")`;
		ok("розміри без ID: панель каже, що робити", (await t.run(`${PANEL}.textContent`, `${PANEL}?.querySelector(".size-row")`)).includes("Немає ID у CRM") && (await t.run(`!${PANEL}.querySelector('[data-act="crm-reload"]')`)));
		await t.run(`(${assign}.click(), 1)`);
		const now = await t.run(`({ ids: READY.D.products[0].variants.map((v) => v.crmId), text: ${PANEL}.textContent })`, `${PANEL}.querySelectorAll('input[type="number"]').length === 4`);
		ok("розміри без ID: присвоєно, зʼявилися кількість і кнопка", now.ids.join() === "N-1-S,N-1-M" && now.text.includes("немає в CRM") && !now.text.includes("Немає ID у CRM") && (await t.run(`!!document.querySelector('[data-act="crm-save"]')`)), now);
		await t.run(`([5, 0].forEach((n, i) => { const e = ${PANEL}.querySelectorAll(".size-row")[i].querySelector("input"); e.value = n; e.dispatchEvent(new Event("input", { bubbles: true })); }), document.querySelector('[data-act="crm-save"]').click(), 1)`);
		await t.run("1", `${idle} && READY.D.products[0].variants.every((v) => v.crmLinked)`);
		ok("розміри без ID: створено на складі з цією кількістю", JSON.stringify(t.G.crm.filter((r) => /^N-1/.test(r.slug)).map((r) => [r.slug, r.stock, r.track])) === '[["N-1-S",5,1],["N-1-M",0,1]]' && (await t.run(`READY.D.products[0].variants.map((v) => v.inStock).join()`)) === "true,false", t.G.crm);
		return t;
	},
	async function розміриНаСкладі(br) {
		const sized = (d) => { clothes(d); Object.assign(d.products[0], { sku: "T-1", crmId: "", crmLinked: false, variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: null, sku: "", crmId: `T-1-${n}`, inStock: true, crmLinked: true, crmSeen: { name: `Товар 1, розмір ${n}`, price_minor: 10000 } })) }); delete d.products[0].crmSeen; };
		const S0 = row("T-1-S", 3, { name: "Товар 1, розмір S" }), M0 = row("T-1-M", 0, { name: "Товар 1, розмір M" });
		const t = await admin(br, { hash: "#/", mutate: sized, crm: [S0, M0, row("t2", 1)] });
		t.G.crmStore = true;
		await t.run(`READY.saveAll().then(() => 1)`);
		const V = `READY.D.products[0].variants.map((v) => [v.name, v.inStock, v.price])`;
		ok("склад розмірів: наявність узято зі складу під час синхронізації", JSON.stringify(await t.run(V)) === '[["S",true,null],["M",false,null]]' && (await t.run("READY.D.products[0].inStock")) === true, await t.run(V));
		await t.run(`(location.hash = "#/content/products/${product}", 1)`);
		const STOCK = `[...document.querySelectorAll("#crm-panel .size-row")].map((r) => r.querySelector("input").value)`;
		const seen = await t.run(STOCK, `document.querySelectorAll('#crm-panel .size-row input[type="number"]').length === 4`);
		ok("склад розмірів: панель показує залишок кожного", seen.join() === "3,0", seen);
		const set = (i, v) => t.run(`((el) => { el.value = "${v}"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelectorAll("#crm-panel .size-row")[${i}].querySelector("input"))`);
		const save = async () => { await t.run(`(document.querySelectorAll(".toast").forEach((x) => x.remove()), document.querySelector('[data-act="crm-save"]').click(), 1)`); await t.run("1", `${idle} && document.querySelector(".toast") && !document.querySelector('[data-act="crm-save"]').disabled`); };
		await set(1, 4); await save();
		ok("склад розмірів: кількість записано, товар і розмір стали в наявності", t.G.crm.find((r) => r.slug === "T-1-M").stock === 4 && t.G.crm.find((r) => r.slug === "T-1-S").stock === 3 && JSON.stringify(t.saved().products[0].variants.map((v) => v.inStock)) === "[true,true]", [t.G.crm, t.saved().products[0].variants]);
		t.G.crm.find((r) => r.slug === "T-1-S").stock = 1; // тим часом щось продали
		await set(0, 10); await save();
		const said = await t.run(`document.getElementById("crm-panel").textContent`);
		ok("склад розмірів: залишок змінився в CRM — не затирається, а показується", t.G.crm.find((r) => r.slug === "T-1-S").stock === 1 && said.includes("було 3, зараз 1") && (await t.run(STOCK)).join() === "1,4", [said, await t.run(STOCK)]);

		Object.assign(t.G.crm.find((r) => r.slug === "T-1-M"), { price_minor: 12000, name: "Перейменовано в CRM" });
		for (const r of t.G.crm) if (/^T-1/.test(r.slug)) r.stock = 0;
		await t.run(`(location.hash = "#/", 1)`);
		await t.run(`READY.crmAutoSync(true).then(() => 1)`, `!document.getElementById("crm-panel")`);
		await t.run("1", idle);
		const after = await t.run(`({ v: ${V}, stock: READY.D.products[0].inStock, title: READY.D.products[0].title, price: READY.D.products[0].price })`);
		ok("склад розмірів: ціну розміру з CRM узято в розмір, а не в товар; усе розпродано — немає й товару", JSON.stringify(after.v) === '[["S",false,null],["M",false,120]]' && after.stock === false && after.price === 100, after);
		ok("склад розмірів: назву товару перейменування в CRM не міняє", after.title === "Товар 1", after);

		// історія версій і копія
		await t.run(`(location.hash = "#/content/products/${product}", 1)`);
		await t.run(`(document.querySelectorAll('#sizes-field [title="Прибрати"]')[0].click(), READY.saveAll().then(() => 1))`, `document.querySelectorAll('#sizes-field .size-row').length === 2 && ${idle}`);
		const one = t.saved().products[0].variants.length;
		await t.run(`(document.querySelector('[data-act="rev-restore"]').click(), 1)`, `document.querySelector('[data-act="rev-restore"]')`);
		await t.run(`READY.saveAll().then(() => 1)`, idle); await t.run("1", idle);
		const back = await t.run(`READY.D.products[0].variants.map((v) => [v.name, v.crmId])`);
		ok("ревізія: прибраний розмір вертається зі своїм ID у CRM", one === 1 && JSON.stringify(back) === '[["S","T-1-S"],["M","T-1-M"]]', [one, back]);
		await t.run(`(location.hash = "#/content/products", 1)`);
		await t.run(`(document.querySelector('[data-act="row-menu"][data-id="${product}"]').click(), 1)`, `document.querySelector('[data-act="row-menu"][data-id="${product}"]')`);
		await t.run(`(document.querySelector('[data-act="row-op"][data-op="dup"]').click(), 1)`, `document.querySelector('[data-act="row-op"][data-op="dup"]')`);
		const copy = await t.run(`READY.D.products.find((p) => /copy/.test(p.slug)).variants`), old = await t.run(`READY.D.products.find((p) => p.id === "${product}").variants.map((v) => v.crmId)`);
		ok("копія товару: розміри ті самі, позиції складу — свої", copy.map((v) => v.name).join() === "S,M" && copy.every((v) => !v.crmLinked && !old.includes(v.crmId)), copy);
		const bad = await t.run(`(() => { const v = READY.D.products.find((p) => p.id === "${product}").variants; v[1].name = "s"; const a = READY.validateSite().filter((x) => /розмір/i.test(x.msg)).map((x) => [x.level, x.msg]); v[1].name = "M"; return a; })()`);
		ok("перевірка сайту: два однакові розміри — помилка", bad.some(([l]) => l === "error"), bad);
		return t;
	},
	async function поляНеСтиснуті(br) {
		const t = await admin(br, { mutate: (d) => { d.pages.find((p) => p.slug === "home").blocks = [{ _type: "marketing_hero", _key: "h", values: { headline: "Банер" } }]; clothes(d); d.products[0].variants = ["S", "42-44"].map((n) => ({ id: n, name: n, price: null, sku: "", crmId: "", inStock: true, crmPending: { stock: 1, minStock: 0, track: true } })); } });
		const bad = [];
		for (const w of [320, 375, 768, 1024, 1120, 1280]) {
			await t.send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: w < 700 });
			for (const hash of ["#/settings/checkout", "#/settings/ai", `#/content/pages/${page}`, `#/content/products/${product}`, "#/settings/fields", "#/theme/colors", "#/theme/buttons", "#/theme/fonts", "#/theme/header", "#/theme/shape", "#/theme/more", "#/components/tokens", "#/components/block/hero"]) {
				await t.run(`(document.getElementById("main").innerHTML = "", location.hash = "${hash}", 1)`);
				await t.run("1", `document.getElementById("main").innerText.length > 40 && !/Завантажую/.test(document.getElementById("main").innerText)`);
				await t.run(`(document.querySelector(".block:not(.open) .block-row")?.click(), 1)`);
				await sleep(120);
				const x = await t.run(`[...document.querySelectorAll("#main :is(input:not([type=checkbox], [type=color], [type=radio], [type=range]), select, textarea):not(.cx-bar *)")].filter((e) => e.checkVisibility()).map((e) => [e.placeholder || e.ariaLabel || e.value, Math.round(e.getBoundingClientRect().width)]).filter(([, n]) => n < 90)`);
				const wide = await t.run(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
				if (wide > 0) bad.push([w, hash, "ширше за екран на " + wide]);
				const btn = await t.run(`[...document.querySelectorAll("#main .way-row .btn")].filter((e) => e.getBoundingClientRect().width < 24).length`);
				if (x.length || btn) bad.push([w, hash, x.slice(0, 3), btn]);
			}
		}
		ok("поля доставки, кнопок у блоках, стилів і правил для ботів не вужчі за 90 px на жодній ширині", !bad.length, bad);
		return t;
	},
	async function зручність(br) {
		const old = "2026-12-01T10:00:00.000Z", first = base.categories.find((c) => !c.deleted).id;
		const t = await admin(br, { mutate: (d) => {
			const p = d.products[0];
			d.products = Array.from({ length: 3000 }, (_, i) => ({ ...p, id: `Z-${i}`, slug: `tovar-${i}`, title: `Товар ${i + 1}`, sku: `ZX-${i + 1}`, price: 100, compareAt: null, category: i ? null : first, crmId: "", crmLinked: false, crmSeen: undefined, updated: old, created: old }));
			Object.assign(d.products[0], { title: "Свіжа чернетка", status: "draft", published: old });
		} });
		const go = (hash, ready) => t.run(`(location.hash = "${hash}", 1)`, "true").then(() => t.run("1", ready));
		const type = (sel, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelector('${sel}'))`);

		// головна й бічна панель
		await t.run(`(READY.D.products[0].updated = new Date(Date.now() - 5 * 6e4 - 5e3).toISOString(), READY.rerender(), 1)`); // запуск адмінки ставить свою дату
		const dash = await t.run(`(() => { const a = [...document.querySelectorAll(".rows a")].find((x) => x.textContent.includes("Свіжа чернетка")); return { row: a.textContent.replace(/\\s+/g, " "), green: !!a.querySelector(".ok"), add: [...document.querySelectorAll(".page-head a")].map((x) => x.textContent.trim()), groups: [...document.querySelectorAll(".nav-group")].map((x) => x.textContent), cur: [...document.querySelectorAll('.nav [aria-current="page"]')].map((x) => x.textContent) }; })()`);
		ok("головна: чернетка без зеленої галочки, час — у хвилинах", !dash.green && /Чернетка/.test(dash.row) && /5 хвилин тому/.test(dash.row), dash);
		ok("головна: «Товар» — одразу кнопкою; «Експорт» і «Налаштування» — під «Система»", dash.add[0] === "Товар" && dash.groups.at(-1) === "Система" && !dash.groups.includes("Admin"), dash);
		ok("бічна панель: активний розділ позначено для читача екрана", dash.cur.join() === "Панель керування", dash.cur);

		// великий список
		await go("#/content/products", `document.querySelector("tr[data-row]")`);
		const big = await t.run(`(() => { const ms = Array.from({ length: 5 }, () => { const s = performance.now(); READY.rerender(); document.body.offsetHeight; return performance.now() - s; }).sort((a, b) => a - b)[2]; return { ms, rows: document.querySelectorAll("tr[data-row]").length, all: document.getElementById("pager").textContent.includes("з 3000"), cur: document.querySelector('.nav [aria-current="page"]')?.textContent }; })()`);
		console.log(`  3000 товарів: список за ${Math.round(big.ms)} мс`);
		ok("3000 товарів: у розмітці лише сторінка списку, малюється швидше за пів секунди", big.rows === 20 && big.all && big.ms < 500 && big.cur === "Товари", big);
		await type('[data-act-input="filter-rows"]', "zx2999");
		ok("3000 товарів: пошук знаходить і той, що на останній сторінці", (await t.run(`[...document.querySelectorAll("tr[data-row] .title-cell")].map((x) => x.textContent.trim()).join()`)) === "Товар 2999");
		await type('[data-act-input="filter-rows"]', "такого немає");
		const none = () => t.run(`({ none: !document.getElementById("list-none").hidden, table: !document.querySelector(".table-scroll").hidden, rows: document.querySelectorAll("tr[data-row]").length })`);
		const no = await none();
		await t.run(`(document.querySelector('[data-act="list-reset"]').click(), 1)`);
		const back = await none();
		ok("список: пошук без збігів так і каже, «Скинути» повертає все", no.none && !no.table && !no.rows && !back.none && back.table && back.rows === 20 && (await t.run(`document.querySelector('[data-act-input="filter-rows"]').value`)) === "", [no, back]);

		// форма товару
		const side = async (id) => { await go(`#/content/products/${id}`, `document.querySelector(".pub-box") && location.hash.endsWith("${id}")`); return t.run(`document.querySelector(".pub-box").textContent`); };
		const draft = await side("Z-0"), live = await side("Z-1");
		ok("товар: у чернетки немає «Дати публікації», дата створення є", !/Дата публікації/.test(draft) && /Дата публікації/.test(live) && /Створено: \d/.test(live), [draft, live]);
		const zero = async (v) => { await type("#f-price_uah", v); return t.run(`[!document.getElementById("price-zero").hidden, READY.validateSite().filter((x) => /Ціна 0/.test(x.msg)).map((x) => x.level).join()]`); };
		const free = await zero("0"), paid = await zero("5");
		ok("товар: про ціну 0 сказано під полем і в перевірці", free[0] && free[1] === "warn" && !paid[0] && !paid[1], [free, paid]);

		// вікна: блоки, фото, меню
		await go(`#/content/pages/${page}`, `document.querySelector(".block-row")`);
		const dots = await t.run(`getComputedStyle(document.querySelector('.block-row [data-act="block-menu"]')).opacity`);
		ok("блок: «⋯» видно без наведення", dots === "1", dots);
		const seen = (sel) => `[...document.querySelectorAll('#overlay ${sel}')].filter((x) => x.offsetParent).length`;
		await t.run(`(document.querySelector(".block-add, [data-act='add-block']").click(), 1)`);
		await t.run("1", `document.querySelector("#overlay .picker-item")`);
		const LOOK = `({ items: ${seen(".picker-item")}, cats: ${seen(".picker-cat")}, none: ${seen("[data-none] > span")} })`;
		const start = await t.run(LOOK); await type('[data-act-input="filter-blocks"]', "йцукен"); const empty = await t.run(LOOK);
		await type('[data-act-input="filter-blocks"]', ""); const again = await t.run(LOOK);
		ok("вибір блока: без збігів — слова, а не самі заголовки груп", start.items && start.cats && !start.none && !empty.items && !empty.cats && empty.none === 1 && JSON.stringify(again) === JSON.stringify(start), [start, empty, again]);
		await go("#/media", `document.querySelector(".media-tile")`);
		await type('[data-act-input="filter-media"]', "йцукен");
		ok("медіатека: без збігів — слова", await t.run(`!document.querySelector("#main [data-none] > span").hidden && ![...document.querySelectorAll(".media-tile")].some((x) => x.offsetParent)`));
		await go("#/menus", `document.querySelector('[data-act="new-menu"]')`);
		await t.run(`(document.querySelector('[data-act="new-menu"]').click(), 1)`);
		const at = await t.run("document.activeElement.id");
		await t.type("Покупцям"); await t.key(...ENTER);
		ok("«Створити меню»: курсор у назві, Enter створює", at === "nm-label" && await t.run(`READY.D.menus.at(-1).label === "Покупцям" && !document.getElementById("overlay") && location.hash.startsWith("#/menus/")`), at);

		// «Живий сайт»
		await go("#/settings/general", `document.querySelector('input[placeholder="https://shop.example.com"]')`);
		const LINK = `(() => { const a = document.getElementById("live-link"); return a.hidden ? "" : a.getAttribute("href"); })()`, urls = [];
		for (const u of ["https://nova.example", "", "javascript:alert(1)", "https://insha.example"]) { await type('input[placeholder="https://shop.example.com"]', u); urls.push(await t.run(LINK)); }
		ok("«Живий сайт» іде за адресою одразу, без оновлення сторінки", urls.join("|") === "https://nova.example|||https://insha.example", urls);

		// повідомлення: на місці справжні, з відкиданням JSON
		const bad = (name) => t.run(`(async () => { HTMLInputElement.prototype.click = function () { const d = new DataTransfer(); d.items.add(new File(["{"], "${name}", { type: "application/json" })); this.files = d.files; this.onchange(); }; await READY.importJSON(); await new Promise((r) => setTimeout(r, 60)); return [...document.querySelectorAll("#toasts .toast")].map((x) => [x.textContent.trim().slice(0, 12), x.matches(".err")].join()); })()`);
		await t.run(`(document.querySelectorAll(".toast").forEach((x) => x.remove()), 1)`);
		await bad("base.json");
		await t.run(`(READY.toast("Готово"), READY.toast("Готово"), 1)`);
		const said = await t.run(`({ list: [...document.querySelectorAll("#toasts .toast")].map((x) => x.matches(".err")), role: document.getElementById("toasts").getAttribute("role") })`);
		ok("повідомлення: помилка лишається поруч із новим, звичайні не множаться, читач екрана їх чує", said.list.join() === "false,true" && said.role === "status", said);

		const sums = await t.run(`[["UAH"], [undefined], ["USD"], ["EUR"], ["PLN"], ["GBP"], ["??"]].map(([c]) => READY.price(5500.5, c).replace(/\\s/g, " "))`);
		ok("ціна в адмінці: знак кожної валюти, а не гривня для всіх", sums.join("|") === "5 500,5 ₴|5 500,5 ₴|5 500,5 $|5 500,5 €|5 500,5 zł|5 500,5 £|5 500,5 ??", sums);

		// контраст у темній темі
		const ratio = await t.run(`(() => { document.documentElement.classList.add("dark"); const L = (c) => { const [r, g, b] = c.match(/[\\d.]+/g).map((x) => (x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; document.getElementById("main").insertAdjacentHTML("beforeend", '<button class="btn btn-primary">x</button><span class="badge badge-info">x</span>'); return [".btn-primary", ".toast.err", ".badge-info"].map((s) => { const c = getComputedStyle([...document.querySelectorAll(s)].at(-1)), [a, b] = [L(c.color), L(c.backgroundColor)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); }); })()`);
		ok("темна тема: написи на кольоровому тлі читаються (≥ 4,5)", ratio.every((x) => x >= 4.5), ratio);
		return t;
	},
	async function рядкиБлоків(br) {
		const words = ["Перший", "Другий", "Третій"];
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => {
			const photo = { image: d.media[0].src };
			d.pages.find((p) => p.slug === "home").blocks = [
				{ _type: "marketing_testimonials", _key: "tm", values: { headline: "Відгуки", anchor_id: "vidhuky", testimonials: words.map((author) => ({ quote: "Дякую", author, avatar: photo })) } },
				{ _type: "marketing_gallery", _key: "gl", values: { images: [{ image: photo, caption: "Фото" }] } }];
			d.menus[0].items = words.map((label, i) => ({ label, url: "/" + i, type: "custom" }));
		} });
		const B = `READY.D.pages.find((p) => p.slug === "home").blocks`;
		/** Які рядки розгорнуто: підписи видимих. */
		const open = () => t.run(`[...document.querySelectorAll(".rep-wrap")].filter((x) => !x.querySelector(".rep-sub").hidden && x.offsetParent).map((x) => x.querySelector(".row-btn .grow, .row-btn b").textContent.trim()).join()`);
		const click = (sel, i = 0) => t.run(`(document.querySelectorAll(${JSON.stringify(sel)})[${i}].click(), 1)`, `document.querySelectorAll(${JSON.stringify(sel)})[${i}]`);
		const del = '.rep-item [title="Видалити елемент"]';
		await click(".block-row"); await click(".rep-item", 1);
		const one = await open(); await click(del, 1);
		const two = [await open(), await t.run(`${B}[0].values.testimonials.map((x) => x.author).join()`)];
		await click(".rep-item", 1); await click(del, 0);
		const three = await open();
		ok("рядки: видалили розгорнутий — сусід згорнутий; видалили інший — розгорнутий лишився", one === "Другий" && two.join("|") === "|Перший,Третій" && three === "Третій", [one, two, three]);
		await click(".block .repeater .rep-foot button");
		await click('.rep-wrap:last-child [title="Вище"], .rep-wrap [title="Вище"]', 1);
		ok("рядки: новий відкрито, після «Вище» розгорнуті ті самі", (await open()) === "Елемент 1,Третій", await open());

		// фото в рядку
		const drop = '.rep-sub .btn-row [data-act="run"]';
		await click(drop);
		const kept = await t.run(`({ v: ${B}[0].values.testimonials.map((x) => x.avatar ?? null), dirty: READY.Store.dirtyAny, html: READY.buildSite().find(([p]) => p === "index.html")[1].includes("Третій") })`);
		ok("фото відгуку прибирається, рядок лишається, сайт збирається", kept.v.every((x) => x === null) && kept.dirty && kept.html && (await open()).includes("Третій"), kept);
		await t.run(`(document.querySelectorAll(".block-row")[1].click(), 1)`);
		await click(".block:nth-child(2) .rep-item"); await click(".block:nth-child(2) " + drop);
		ok("фото галереї прибирається, на місці — вибір нового", await t.run(`${B}[1].values.images[0].image === null && ${B}[1].values.images[0].caption === "Фото" && !!document.querySelector(".block:nth-child(2) .rep-sub .image-pick")`));

		// копія блоку
		await click('[data-act="block-menu"]'); await click('[data-op="dup"]');
		const copy = await t.run(`({ ids: ${B}.map((b) => b.values.anchor_id || ""), keys: new Set(${B}.map((b) => b._key)).size, warn: READY.validateSite().some((x) => /ID секції/.test(x.msg)) })`);
		ok("копія блоку: «ID секції» лишився в оригіналу", copy.ids.join() === "vidhuky,," && copy.keys === 3 && !copy.warn, copy);
		const twice = await t.run(`(${B}[1].values.anchor_id = " vidhuky", READY.validateSite().filter((x) => /«ID секції» «vidhuky» має не один блок/.test(x.msg)).length)`);
		ok("однакові «ID секції» — у зауваженнях перевірки", twice === 1, twice);

		// меню
		await t.run(`(location.hash = "#/menus/" + READY.D.menus[0].name, 1)`);
		await click(".rep-item", 1);
		const menu = [await open()]; await click(".rep-sub .btn-danger", 1); menu.push(await open(), await t.run(`READY.D.menus[0].items.map((x) => x.label).join()`));
		ok("меню: після видалення пункту сусідній не розгортається", menu.join("|") === "Другий||Перший,Третій", menu);
		return t;
	},
	async function копіяЗапису(br) {
		const t = await admin(br, { hash: "#/content/pages", mutate: (d) => Object.assign(d.pages.find((p) => p.slug === "home"), { seo: { title: "Свій", canonical: "https://example.org/a" } }) });
		await t.run(`(document.querySelector('[data-act="row-menu"][data-id="${page}"]').click(), 1)`, `document.querySelector('[data-act="row-menu"]')`);
		await t.run(`(document.querySelector('[data-act="row-op"][data-op="dup"]').click(), 1)`, `document.querySelector('[data-act="row-op"][data-op="dup"]')`);
		const [src, copy] = await t.run(`[READY.D.pages.find((p) => p.id === "${page}").seo, READY.D.pages.find((p) => p.slug === "home-copy").seo]`);
		ok("копія запису: canonical — лише в оригіналу, решта SEO та сама", src.canonical === "https://example.org/a" && !("canonical" in copy) && copy.title === "Свій", [src, copy]);
		return t;
	},
	async function наявнаВластивість(br) {
		const t = await admin(br, { hash: "#/components/style/btn" });
		const name = (i) => `document.querySelectorAll(".cx-ed .rule")[0].querySelectorAll(".decl")[${i}].querySelector("input")`;
		const put = (el, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("change", { bubbles: true })); return el.closest(".decl").querySelector(".hint")?.textContent || ""; })(${el})`, el.replace(/\.querySelector\("input"\)$/, ""));
		const css = () => t.run(`JSON.stringify(READY.C.styles.btn)`), [a, b] = [await t.run(`${name(0)}.value`, `document.querySelectorAll(".cx-ed .rule .decl")[1]`), await t.run(`${name(1)}.value`)], was = await css();
		const said = [await put(name(0), b), await put(name(0), b.toUpperCase())], same = (await css()) === was;
		ok("компоненти: назва, яка вже є, не стирає значення — про неї сказано", said.every((x) => x.includes(`«${b}» тут уже є`)) && same, [a, b, said]);
		const back = await put(name(0), a);
		await t.run(`(document.querySelector(".cx-ed .rule .tools button").click(), 1)`);
		const row = `document.querySelector('.cx-ed [placeholder="property"]')`;
		await t.run(`(${row}.value = "${b}", ${row}.closest(".decl").querySelector('[placeholder="value"]').value = "0", 1)`);
		ok("компоненти: «+ властивість» наявну теж не перезаписує", !back && (await put(row, b)).includes("тут уже є") && (await css()) === was, back);
		await put(row, "outline-offset");
		ok("компоненти: нова властивість записується", (await css()).includes('"outline-offset":"0"'));
		return t;
	},
	async function чужийЛоготип(br) {
		const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
		const t = await admin(br, { hash: "#/settings/general", mutate: (d) => { d.site.logo = d.site.logoSource = d.site.favicon = null; delete d.site.icons; }, web: ({ url }) => url.host === "ok.test" ? { type: "image/png", body: Buffer.from(PNG, "base64") } : url.host === "shut.test" ? { fail: true } : null });
		const pickUrl = async (text) => {
			await t.run(`(window.prompt = () => ${JSON.stringify(text)}, document.querySelectorAll(".toast").forEach((x) => x.remove()), document.querySelector('[data-act="media-picker"]').click(), 1)`, `document.querySelector('[data-act="media-picker"]')`);
			await t.run(`(document.querySelector('[data-act="pick-url"]').click(), 1)`);
			await sleep(400);
			return t.run(`({ logo: READY.D.site.logo, icons: !!READY.D.site.icons, open: !!document.getElementById("overlay"), said: [...document.querySelectorAll(".toast.err")].map((x) => x.textContent.trim()) })`);
		};
		const wrong = [];
		for (const x of ["лого", "javascript:alert(1)", "http://ok.test/a.png", "media/nema-takoho.png"]) wrong.push(await pickUrl(x));
		ok("«За URL»: не адреса зображення — пояснення, а поле не міняється", wrong.every((x) => x.logo === null && x.open && x.said.length === 1) && /https:\/\//.test(wrong[0].said[0]) && /немає файлу nema-takoho/.test(wrong[3].said[0]), wrong);
		const shut = await pickUrl("https://shut.test/logo.png");
		ok("логотип із сайту, що не дає його обробити: стоїть, а чому немає іконок — українською й один раз", shut.logo === "https://shut.test/logo.png" && !shut.icons && shut.said.length === 1 && /без зменшеної копії та іконок: shut\.test не дає/.test(shut.said[0]), shut);
		await pickUrl("https://ok.test/img/Лого%20нове.png?v=2");
		const icons = await t.run("READY.D.site.icons", "READY.D.site.icons");
		ok("логотип із сайту, що дозволяє: іконки створено в media/", icons.from.startsWith("https://ok.test/") && [32, 180, 192, 512].every((n) => icons[n] === `media/loho-nove-icon-${n}.png` && t.G.files("me/crm").includes("admin/" + icons[n])), icons);
		return t;
	},
	async function пошукІНазад(br) {
		const t = await admin(br, { hash: "#/content/pages", mutate: (d) => {
			d.pages.push({ id: "PRV", slug: "privacy", title: "Політика", status: "published", blocks: [], updated: "2026-12-01T00:00:00.000Z" });
			d.pages = d.pages.filter((p, i, a) => a.findLastIndex((x) => x.slug === p.slug) === i);
			d.products.push({ ...structuredClone(d.products[0]), id: "GONE", slug: "vykynutyi", title: "Викинутий", crmId: "", deleted: "2026-12-02T00:00:00.000Z" });
			d.products[1].price = null;
			d.site.reading = { dateFormat: "<img src=x onerror=window.XSS=1>yyyy" };
		} });
		const type = (sel, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelector(${JSON.stringify(sel)}))`, `document.querySelector(${JSON.stringify(sel)})`);
		const titles = () => t.run(`[...document.querySelectorAll("#list-rows .title-cell a")].map((x) => x.textContent).join()`);
		const found = [];
		for (const q of ["privacy", "/PRIV", "політ"]) { await type('[data-act-input="filter-rows"]', q); found.push(await titles()); }
		ok("сторінки: пошук знає й адресу", found.join("|") === "Політика|Політика|Політика", found);
		const html = await t.run(`({ img: document.querySelectorAll(".c-date img").length, xss: !!window.XSS, date: document.querySelector(".c-date").textContent })`);
		ok("формат дати з чужого файлу — не розмітка", !html.img && !html.xss && html.date.includes("2026"), html);

		await t.run(`(location.hash = "#/content/products", 1)`);
		const prices = await t.run(`[...document.querySelectorAll(".c-price")].map((x) => x.textContent.trim())`, `document.querySelectorAll(".c-price").length === 2`);
		ok("товар без ціни — «—», а не 0", prices[1] === "—" && /100/.test(prices[0]), prices);
		await t.run(`(document.querySelector('[data-act="list-tab"][data-tab="trash"]').click(), document.querySelector("#list-rows .title-cell a").click(), 1)`);
		await t.run(`(document.querySelector(".editor-bar a").click(), 1)`, `document.querySelector(".editor-bar")`);
		const back = await t.run(`document.querySelector(".tabs .active").dataset.tab`, `document.querySelector(".tabs .active")`), shown = await titles();
		await t.run(`(document.querySelector("#list-rows .title-cell a").click(), 1)`);
		await t.run(`(document.querySelector('.editor-bar [data-op="restore"]').click(), document.querySelector(".editor-bar a").click(), 1)`, `document.querySelector('.editor-bar [data-op="restore"]')`);
		const live = await t.run(`document.querySelector(".tabs .active").dataset.tab`, `document.querySelector(".tabs .active")`);
		ok("«назад» із запису в кошику веде в кошик, а з відновленого — в «Усі»", back === "trash" && shown === "Викинутий" && live === "all" && (await titles()).includes("Викинутий"), [back, shown, live]);
		await t.run(`(document.querySelector('[data-tab="trash"]').click(), location.hash = "#/content/pages", 1)`);
		ok("інший розділ відкривається з «Усі»", (await t.run(`document.querySelector(".tabs .active").dataset.tab`, `document.querySelector("h1")?.textContent === READY.D.collections.find((c) => c.slug === "pages").label`)) === "all");

		await t.run(`(location.hash = "#/media", 1)`);
		const q = await t.run(`document.querySelector(".media-tile").dataset.name`, `document.querySelector(".media-tile")`);
		await type('[data-act-input="filter-media"]', q);
		const M = `({ q: document.querySelector('[data-act-input="filter-media"]').value, n: [...document.querySelectorAll(".media-tile")].filter((x) => !x.hidden).length })`;
		const before = await t.run(M), after = await t.run(`(READY.rerender(), ${M})`);
		await t.run(`(document.querySelector('[data-act="media-view"][data-v="list"]').click(), 1)`);
		const list = await t.run(`[...document.querySelectorAll("#main tr[data-name]")].filter((x) => !x.hidden).length`);
		ok("медіатека: пошук переживає перемалювання й зміну вигляду", before.n >= 1 && JSON.stringify(after) === JSON.stringify(before) && list === before.n, [before, after, list]);
		await t.run(`(location.hash = "#/menus", 1)`); await t.run("1", `document.querySelector('[data-act="new-menu"]')`); await t.run(`(location.hash = "#/media", 1)`);
		ok("медіатека: після іншого розділу — знову всі", (await t.run(`document.querySelector('[data-act-input="filter-media"]').value`, `document.querySelector('[data-act-input="filter-media"]')`)) === "");
		return t;
	},
	async function вибірБезВаріантів(br) {
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: (d) => {
			d.collections.find((c) => c.slug === "products").fields.push(...["kolir", "rozmir"].map((slug) => ({ slug, label: slug, type: "select", required: false, validation: null, site: { label: slug, place: "specs", role: "" } })));
			d.products[0].kolir = "Синій";
		} });
		const got = await t.run(`["kolir", "rozmir"].map((x) => { const el = document.getElementById("f-" + x); return [el.value, el.closest(".field").textContent.includes("Варіантів ще немає")]; })`, `document.getElementById("f-rozmir")`);
		ok("вибір зі списку без варіантів: записане видно, про варіанти сказано", JSON.stringify(got) === '[["Синій",true],["",true]]', got);
		return t;
	},
	async function indexNow(br) {
		let answer = [200, { sent: 1, status: 200 }]; const asked = [];
		const t = await admin(br, { mutate: (d) => { d.site.url = "https://shop.test"; (d.site.seo ??= {}).indexNowKey = "a".repeat(32); for (let i = 0; i < 300; i++) d.products.push({ ...structuredClone(d.products[0]), id: "N" + i, slug: "n" + i, crmId: "" }); },
			web: ({ url, body }) => url.pathname === "/api/indexnow" ? (asked.push(JSON.parse(body)), answer && { status: answer[0], type: "application/json", body: JSON.stringify(answer[1]) }) : null });
		await t.run(`(location.hash = "#/settings/analytics", 1)`);
		const send = async (a) => { answer = a; await t.run(`(document.querySelectorAll(".toast").forEach((x) => x.remove()), document.querySelector('[data-act="indexnow-ping"]').click(), 1)`, `document.querySelector('[data-act="indexnow-ping"]')`); return t.run(`[document.querySelector(".toast").textContent.trim(), document.querySelector(".toast").matches(".err")]`, `document.querySelector(".toast")`); };
		const said = [await send([200, { sent: 1, status: 200 }]), await send([502, { error: "ключ не підійшов (403)" }]), await send(null)];
		/** Адреси sitemap.xml і посилання на категорії в llms.txt. */
		const map = () => t.run(`(() => { const m = new Map(READY.buildSite()); return { urls: [...m.get("sitemap.xml").matchAll(/<loc>(.*?)<.loc>/g)].map((x) => x[1]), cats: READY.D.categories.filter((c) => m.get("llms.txt").includes("/" + c.slug + "/")).length }; })()`);
		const full = await map(), same = (a, b) => [...a].sort().join() === [...b].sort().join();
		await t.run(`(READY.D.products.forEach((p) => (p.status = "draft")), 1)`);
		await send([200, { sent: 1, status: 200 }]);
		const none = await map();
		ok("IndexNow: рівно адреси sitemap.xml — і з товарами, і без них; llms.txt без товарів не веде в категорії", same(asked[0].urls, full.urls) && full.cats > 0 && same(asked.at(-1).urls, none.urls) && none.cats === 0 && none.urls.length < full.urls.length, [asked.at(-1).urls, none]);
		ok("IndexNow: ідуть усі адреси, а не перші 200", asked[0].urls.length > 300 && asked[0].site === "https://shop.test" && new Set(asked[0].urls).size === asked[0].urls.length, asked[0].urls.length);
		ok("IndexNow: успіх — лише коли його прийнято, інакше сказано чому", /прийняв/.test(said[0][0]) && !said[0][1] && /403/.test(said[1][0]) && said[1][1] && /відкритій у CRM/.test(said[2][0]) && said[2][1], said);
		return t;
	},
	async function позначкаНаТелефоні(br) {
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => {
			const bad = { cta_label: "Взяти", cta_url: "/nema", primary_cta_label: "Купити", primary_cta_url: "/nema" };
			d.pages.find((p) => p.slug === "home").blocks = d.blockTypes.map((b, i) => ({ _type: b.type, _key: "k" + i, summary: "Довгий підсумок цього блока на сторінці", values: b.fields.some((f) => f.slug === "primary_cta_url") ? { ...bad } : b.type === "marketing_pricing" ? { plans: [{ name: "Найдовша назва тарифу для перевірки", ...bad }] } : { ...bad } }));
			d.menus[0].items = [{ label: "Дуже довга назва пункту меню", url: "/nemaie-takoi-storinky-zovsim", type: "custom", classes: "button", children: [{ label: "а", url: "/tezh" }] }];
		} });
		/** Вихід за край і накладання: видимі частини рядка не перетинаються й не вилазять із нього. */
		const LOOK = `(() => { const m = document.getElementById("main"), bad = [];
			for (const row of document.querySelectorAll(".block-row, .rep-item")) { if (!row.offsetParent) continue;
				const R = row.getBoundingClientRect(), parts = [...row.querySelectorAll("b, .sum, .grow, .badge, .tag, .btn, .mono")].filter((x) => x.offsetWidth).map((x) => [x.className || x.tagName, x.getBoundingClientRect()]);
				for (const [n, r] of parts) if (r.right > R.right + 1 || r.bottom > R.bottom + 1 || r.top < R.top - 1) bad.push([row.textContent.trim().slice(0, 30), n, "за краєм"]);
				parts.forEach(([n, a], i) => parts.slice(i + 1).forEach(([k, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) bad.push([row.textContent.trim().slice(0, 30), n, k]); })); }
			return { wide: Math.max(m.scrollWidth - m.clientWidth, document.documentElement.scrollWidth - innerWidth), badges: [...document.querySelectorAll(".badge-warning")].filter((x) => x.offsetWidth).length, bad: bad.slice(0, 4) }; })()`;
		const got = {};
		for (const w of [320, 375, 1280]) {
			await t.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 761 });
			await t.run(`(location.hash = "#/content/pages/${page}", 1)`);
			await t.run(`(document.querySelectorAll(".block:not(.open)").forEach((b) => b.querySelector(".rep-wrap") && b.querySelector(".block-row").click()), 1)`, `document.querySelector(".block-row")`);
			got["сторінка " + w] = await t.run(LOOK);
			if (process.env.SHOT) writeFileSync(`${process.env.SHOT}/page-${w}.png`, Buffer.from((await t.send("Page.captureScreenshot", {})).data, "base64"));
			await t.run(`(location.hash = "#/menus/" + READY.D.menus[0].name, 1)`);
			got["меню " + w] = await t.run(LOOK, `document.querySelector(".crumbs") && document.querySelector(".rep-item")`);
			if (process.env.SHOT) writeFileSync(`${process.env.SHOT}/menu-${w}.png`, Buffer.from((await t.send("Page.captureScreenshot", {})).data, "base64"));
		}
		ok("позначка «зламане посилання»: нічого не накладається й не вилазить за екран", Object.values(got).every((x) => x.wide <= 0 && x.badges && !x.bad.length), got);
		return t;
	},
	async function кошикОднаковіАдреси(br) {
		const twin = (d, id, title, day) => ({ ...structuredClone(d.products[0]), id, title, slug: "blyznyuk", crmId: "", sku: "", deleted: `2026-12-0${day}T00:00:00Z` });
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => d.products.push(twin(d, "a1", "Близнюк А", 1), twin(d, "a2", "Близнюк Б", 2), { ...twin(d, "a3", "Інший", 3), slug: "inshyi" }) });
		await t.run(`(document.querySelector('[data-act="list-tab"][data-tab="trash"]').click(), 1)`, `document.querySelector('[data-tab="trash"]')`);
		await t.run(`(document.querySelector('[data-act-input="bulk-all"]').click(), document.querySelector('[data-act="bulk"][data-op="restore"]').click(), 1)`, `document.querySelectorAll("#list-rows tr").length === 3`);
		const r = await t.run(`({ live: READY.D.products.filter((p) => !p.deleted).map((p) => p.slug), left: READY.D.products.filter((p) => p.deleted).length, toast: document.querySelector(".toast").textContent })`);
		ok("кошик: двоє з однаковою адресою — повертається один, про другого сказано", new Set(r.live).size === r.live.length && r.live.length === 4 && r.left === 1 && /Відновлено: 2\. Пропущено 1.*blyznyuk/.test(r.toast), r);
		return t;
	},
	async function вищеНижче(br) {
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => { d.products = ["А болт", "Б гайка", "В гайка", "Г болт"].map((title, i) => ({ ...structuredClone(d.products[0]), id: "p" + i, slug: "p-" + i, title, crmId: "", sku: "", crmLinked: false })); } });
		const input = (sel, v) => t.run(`(() => { const x = document.querySelector('${sel}'); x.value = ${JSON.stringify(v)}; for (const e of ["input", "change"]) x.dispatchEvent(new Event(e, { bubbles: true })); return 1; })()`, `document.querySelector('${sel}')`);
		const menu = (id) => t.run(`(document.querySelectorAll(".toast").forEach((x) => x.remove()), document.querySelector('[data-act="row-menu"][data-id="${id}"]').click(), [...document.querySelectorAll("#dropdown [data-op]")].map((x) => x.dataset.op))`, `document.querySelector('[data-act="row-menu"][data-id="${id}"]')`);
		const go = async (id, op) => { await menu(id); await t.run(`(document.querySelector('#dropdown [data-op="${op}"]').click(), 1)`); return t.run(`[[...document.querySelectorAll("#list-rows .title-cell a")].map((x) => x.textContent).join(), READY.D.products.map((p) => p.title[0]).join(""), document.querySelector(".toast").textContent.trim()]`); };
		await input('[data-act-input="filter-rows"]', "болт");
		const up = await go("p3", "up");
		ok("«Вище» під час пошуку: рядок піднявся над видимим сусідом", up[0] === "Г болт,А болт" && up[1] === "ГАБВ" && up[2] === "Піднято вище", up);
		const top = await go("p3", "up");
		ok("«Вище» під час пошуку: перший зі знайдених лишається, і про це сказано", top[1] === "ГАБВ" && top[2] === "Це вже перший зі знайдених", top);
		const down = await go("p3", "down");
		ok("«Нижче» під час пошуку: опустився під видимого сусіда", down[0] === "А болт,Г болт" && down[1] === "АГБВ", down);
		await input('[data-act-input="filter-rows"]', "");
		await input('[data-act-input="list-sort"]', "updated");
		const ops = await menu("p1");
		ok("сортування за датою: «Вище» і «Нижче» в меню немає", !ops.includes("up") && !ops.includes("down") && ops.includes("dup"), ops);
		return t;
	},
	async function вікноНеЗникає(br) {
		const t = await admin(br, { hash: "#/content/products" });
		const heads = `[...document.querySelectorAll(".modal h3")].map((x) => x.textContent).join()`;
		await t.run(`(window.REAL = window.fetch, window.LATE = [], window.fetch = async (u, o) => { if (String(u).includes("/api/catalog")) await new Promise((r) => LATE.push(r)); return REAL(u, o); }, 1)`);
		const price = `(document.querySelector('[data-act-input="bulk-all"]:not(:checked)')?.click(), document.querySelector('[data-act="bulk-price"]').click(), document.querySelector(".modal input").value = "15", 1)`;
		const sync = async () => { await t.run(`(LATE.length = 0, document.querySelector('[data-act="crm-sync"]').click(), 1)`, `document.querySelector('[data-act="crm-sync"]')`); await t.run("1", "LATE.length"); };
		await sync();
		await t.run(`(document.querySelector('.modal [data-act="close"]').click(), 1)`);
		await t.run(price);
		await t.run(`(LATE.forEach((f) => f()), 1)`); await sleep(400);
		const kept = await t.run(`[${heads}, document.querySelector(".modal input")?.value]`);
		ok("синхронізацію закрили й відкрили «Ціна…»: вікно й вписане лишились", /^Ціна/.test(kept[0]) && kept[1] === "15", kept);
		await t.run(`(document.querySelector('.modal [data-act="close"]').click(), 1)`);
		await sync();
		await t.run(`(document.querySelector('.modal [data-act="close"]').click(), LATE.forEach((f) => f()), 1)`); await sleep(400);
		ok("синхронізацію закрили: вікно саме не вертається", (await t.run(heads)) === "");
		await sync();
		await t.run(`(LATE.forEach((f) => f()), 1)`);
		ok("синхронізацію не чіпали: план на місці", await t.run(`${heads} === "Синхронізація з CRM"`, `document.querySelector('[data-act="crm-sync-apply"]')`));
		// те саме, коли вже натиснуто «Застосувати»
		t.G.crm[0].name = "Стара назва";
		await t.run(`(document.querySelector('.modal [data-act="close"]').click(), 1)`); await sync(); await t.run(`(LATE.forEach((f) => f()), 1)`);
		await t.run(`(LATE.length = 0, document.querySelector('[data-act="crm-sync-apply"]').click(), 1)`, `document.querySelector('[data-act="crm-sync-apply"]:enabled')`);
		await t.run("1", "LATE.length");
		await t.run(`(document.querySelector('.modal [data-act="close"]').click(), 1)`);
		await t.run(price);
		await t.run(`(window.fetch = REAL, LATE.forEach((f) => f()), 1)`);
		const after = await t.run(`[${heads}, document.querySelector(".modal input")?.value, [...document.querySelectorAll(".toast")].map((x) => x.textContent).join()]`, `/Синхронізацію завершено/.test([...document.querySelectorAll(".toast")].map((x) => x.textContent).join())`);
		ok("застосування синхронізації теж не закриває іншого вікна, підсумок — повідомленням", /^Ціна/.test(after[0]) && after[1] === "15", after);
		return t;
	},
	async function безНазвиНеНаСайт(br) {
		const t = await admin(br, { hash: "#/content/pages/nt", mutate: (d) => d.pages.push({ id: "nt", slug: "bez-nazvy", title: "Без назви", status: "draft", blocks: [], updated: "2026-12-01T00:00:00Z" }) });
		const state = `[READY.D.pages.find((p) => p.id === "nt").status, document.querySelector(".toast")?.textContent.trim(), READY.validateSite().filter((x) => x.level === "error").length]`;
		await t.run(`(document.querySelector('[data-act="item-publish"]').click(), 1)`, `document.querySelector('[data-act="item-publish"]')`);
		const one = await t.run(state);
		ok("«Без назви»: чернетка є, а опублікувати не дає", one[0] === "draft" && one[1] === "Вкажіть назву" && !one[2], one);
		await t.run(`(document.querySelectorAll(".toast").forEach((x) => x.remove()), location.hash = "#/content/pages", 1)`);
		await t.run(`(document.querySelector('tr[data-id="nt"] [data-act-input="bulk-one"]').click(), document.querySelector('[data-act="bulk"][data-op="publish"]').click(), 1)`, `document.querySelector('tr[data-id="nt"]')`);
		const many = await t.run(state);
		ok("«Без назви»: масова публікація її пропускає й каже чому", many[0] === "draft" && /Пропущено 1.*Вкажіть назву/.test(many[1]), many);
		await t.run(`(READY.D.pages.find((p) => p.id === "nt").title = "Тепер є", document.querySelector('tr[data-id="nt"] [data-act-input="bulk-one"]').checked || document.querySelector('tr[data-id="nt"] [data-act-input="bulk-one"]').click(), document.querySelector('[data-act="bulk"][data-op="publish"]').click(), 1)`);
		ok("з назвою — публікується", (await t.run(state))[0] === "published");
		return t;
	},
	async function новіЗамовлення(br) {
		const asked = [], J = (x) => ({ status: 200, body: JSON.stringify(x) });
		const t = await admin(br, { web: (q) => {
			const u = new URL(q.url);
			if (u.pathname === "/api/shell") return J({ stats: { new_deals: 7 } });
			if (u.pathname !== "/api/deals") return null;
			asked.push(u.search);
			return J(u.searchParams.get("stage") === "new" ? [{ id: 12, stage: "new", title: "Давнє нове", amount: 100, created_at: "2026-12-20 10:00:00" }] : [...Array(100)].map((_, i) => ({ id: 200 - i, stage: "won", title: "Виконане", created_at: "2026-12-20 10:00:00" })));
		} });
		const card = await t.run(`[...document.querySelectorAll("#main .card")].find((x) => x.textContent.includes("Нові замовлення")).innerText.replace(/\\s+/g, " ")`, `/Давнє нове|Нових замовлень немає/.test(document.getElementById("main").textContent)`);
		ok("головна: нові замовлення видно, хоч би скільки інших було після них", card.includes("Давнє нове") && card.includes("7") && !card.includes("Нових замовлень немає"), [card, asked]);
		return t;
	},
	async function бідніНалаштування(br) {
		const t = await admin(br, { mutate: (d) => { d.site = { title: "Чужий сайт", url: "https://chuzhyi.test", crmUrl: d.site.crmUrl, orderApiUrl: d.site.orderApiUrl }; } }), bad = []; // чужий base.json: про сайт — лише назва й адреси
		await t.run(`(location.hash = "#/settings", 1)`);
		const all = await t.run(`[...document.querySelectorAll("#main .set-item")].map((a) => a.getAttribute("href"))`, `document.querySelector("#main .set-item")`);
		for (const h of all) {
			await t.run(`(document.getElementById("main").innerHTML = "", location.hash = ${JSON.stringify(h)}, 1)`);
			await t.run("1", `document.querySelector("#main h1") && !/Завантаж[ує]/.test(document.querySelector("#main h1").textContent)`).catch(() => bad.push(h));
		}
		ok("чужий base.json без site.social та іншого: кожен розділ «Налаштувань» відкривається", all.length > 10 && !bad.length, [all.length, bad]);
		await t.run(`(location.hash = "#/settings/social", 1)`);
		await t.run(`((el) => { el.value = "https://t.me/x"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelector("#main input.mono-input"))`, `/Соц/.test(document.querySelector("#main h1")?.textContent) && document.querySelector("#main input.mono-input")`);
		ok("чужий base.json без site.social: посилання вписується й зберігається", (await t.run("Object.values(READY.D.site.social).join()")) === "https://t.me/x" && (await t.run("READY.Store.dirty.base")));
		return t;
	},
	async function назваВкладки(br) {
		const t = await admin(br), got = {};
		const want = { "#/": "Панель керування", "#/settings": "Налаштування", "#/settings/seo": "SEO · Налаштування", "#/settings/crm": "CRM і замовлення · Налаштування", "#/settings/storage": "Сховище і GitHub · Налаштування", "#/sites/add": "Підключити сайт", "#/sites": "Сайти", "#/content/nope": "Сторінку не знайдено", "#/content/pages/nope": "Сторінку не знайдено", "#/settings/nope": "Сторінку не знайдено", "#/nope": "Сторінку не знайдено", "#/content/pages": "Сторінки" };
		for (const h of Object.keys(want)) { await t.run(`(location.hash = ${JSON.stringify(h)}, 1)`); await t.run("1", `!/Завантаження/.test(document.getElementById("main").textContent)`); await sleep(120); got[h] = (await t.run("document.title")).replace(/ · Тест$/, ""); }
		ok("назва вкладки браузера: у кожного підрозділу своя, неіснуюча адреса — «не знайдено»", JSON.stringify(got) === JSON.stringify(want), got);
		return t;
	},
	async function зайнятийID(br) { // новий товар з артикулом, який у CRM уже є: видалений товар чи інший сайт на тій самій CRM
		const t = await admin(br, { hash: "#/content/products/new", crm: [row("t1", 1), row("t2", 1), row("X-1", 12, { name: "Давній товар", price_minor: 50000, min_stock: 3 })] });
		t.G.crmStore = true;
		const PANEL = `document.getElementById("crm-panel")`, X = () => JSON.stringify(t.G.crm.find((r) => r.slug === "X-1")), was = X(), P = "READY.D.products[0]";
		const put = (id, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.getElementById("${id}"))`, `document.getElementById("${id}")`);
		const create = async (title, sku) => {
			await t.run(`(location.hash = "#/content/products/new", 1)`);
			await put("f-title", title); await put("f-price_uah", "300"); await put("f-sku", sku);
			await t.run(`(document.querySelectorAll(".toast").forEach((x) => x.remove()), document.querySelector('[data-act="item-create"][data-status="draft"]').click(), 1)`);
			await t.run("1", `${P}.title === "${title}" && !READY.CRM.sending.size && ${idle} && document.querySelector(".toast")`);
		};
		await create("Нова річ", "X-1");
		const said = await t.run(`[document.querySelector(".toast.err")?.textContent, document.getElementById("crm-twin")?.textContent]`, `document.getElementById("crm-twin")`);
		ok("зайнятий ID: позицію CRM не зачеплено, і сказано, чия вона", X() === was && !t.G.crmGot.some((p) => p.slug === "X-1") && said.every((x) => x?.includes("«Давній товар», 500 грн, залишок 12")), [X(), said]);
		ok("зайнятий ID: його можна змінити, товар ще не «у CRM»", await t.run(`!document.getElementById("f-crm_id").readOnly && !${P}.crmLinked && !!${P}.crmPending`));
		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		await t.run("READY.crmAutoSync(true).then(() => 1)", idle); await t.run("1", idle);
		ok("зайнятий ID: після збереження автосинхронізація теж його не чіпає", X() === was && (await t.run(`!!${P}.crmPending`)), X());

		await t.run(`(document.querySelector('[data-act="crm-link"]').click(), 1)`, `document.querySelector('[data-act="crm-link"]')`);
		await t.run("1", `${P}.crmLinked && ${idle}`);
		const linked = t.G.crm.find((r) => r.slug === "X-1"), mine = t.saved().products[0];
		ok("зайнятий ID, «Звʼязати»: назва й ціна — з адмінки, кількість і мінімум — з CRM", linked.name === "Нова річ" && linked.price_minor === 30000 && linked.stock === 12 && linked.min_stock === 3 && mine.crmLinked && !mine.crmPending && mine.inStock === true, [linked, mine]);

		await create("Друга річ", "X-1"); // X-1 тепер має інший товар адмінки — ID інший
		ok("зайнятий ID: вільний ID надсилається, як і раніше", t.G.crm.find((r) => r.name === "Друга річ")?.stock === 1 && t.G.crm.find((r) => r.slug === "X-1").name === "Нова річ", t.G.crm);

		t.G.crm.push(row("Y-1", 5, { name: "Чужа річ", price_minor: 70000 }));
		await create("Третя річ", "Y-1");
		await put("f-crm_id", "Y-2");
		await t.run(`(document.querySelector('[data-act="crm-send"]').click(), 1)`, `document.querySelector('[data-act="crm-send"]')`);
		await t.run("1", `${P}.crmLinked && ${idle}`);
		ok("зайнятий ID: вписали інший і надіслали — створено нову позицію, чужа ціла", t.G.crm.find((r) => r.slug === "Y-2")?.name === "Третя річ" && t.G.crm.find((r) => r.slug === "Y-1").name === "Чужа річ" && t.G.crm.find((r) => r.slug === "Y-1").stock === 5, t.G.crm);

		t.G.crm.push(row("Z-9", 4, { name: "Перейменований", price_minor: 80000 })); t.G.renamed = { "Z-1": "Z-9" };
		await create("Четверта річ", "Z-1");
		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		await t.run("READY.crmAutoSync(true).then(() => 1)", idle); await t.run("1", idle);
		const alias = await t.run(`[document.getElementById("crm-twin")?.textContent, !!document.querySelector('[data-act="crm-link"]')]`, `document.getElementById("crm-twin")`);
		ok("колишній ID іншого товару теж зайнято: нічого не надіслано, звʼязати не пропонує", !t.G.crmGot.some((p) => p.slug === "Z-1") && alias[0].includes("тепер його ID — Z-9") && !alias[1], [alias, t.G.crmGot.filter((p) => p.slug === "Z-1")]);

		// запис дійшов, а відповідь загубилася: у CRM рівно те, що мало піти, — це наш товар, а не чужий
		t.G.lose("POST /api/catalog");
		await create("Пʼята річ", "W-1");
		const lost = await t.run(`!${P}.crmLinked && !!${P}.crmPending`);
		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		await t.run("READY.crmAutoSync(true).then(() => 1)", idle); await t.run("1", idle);
		ok("загублена відповідь CRM: товар звʼязується сам", lost && t.G.crm.some((r) => r.slug === "W-1") && (await t.run(`${P}.crmLinked && !${P}.crmPending`)), [lost, await t.run(P)]);
		return t;
	},
	async function зайнятийIDУВікні(br) { // «Синхронізувати з CRM»: звʼязує, але кількості не затирає
		const t = await admin(br, { hash: "#/content/products", crm: [row("t1", 9, { name: "Давній", min_stock: 4 }), row("t2", 1)], mutate: (d) => { const p = d.products[0]; delete p.crmLinked; delete p.crmSeen; p.crmPending = { stock: 1, minStock: 0, track: true }; } });
		t.G.crmStore = true;
		await t.run(`(document.querySelector('[data-act="crm-sync"]').click(), 1)`, `document.querySelector('[data-act="crm-sync"]')`);
		const done = `/завершено/.test(document.querySelector("#overlay h3")?.textContent) && ${idle}`, was = JSON.stringify(t.G.crm[0]);
		const win = await t.run(`({ text: document.querySelector("#overlay .modal-body").innerText, on: document.querySelector("[data-crm-take]")?.checked })`, `document.querySelector('[data-act="crm-sync-apply"]')`);
		ok("вікно синхронізації: під своїм ID чужа річ — сказано яка, галочка знята", win.on === false && win.text.includes("ID у CRM зайнято") && win.text.includes("«Давній», 100 грн, залишок 9") && !win.text.includes("Давній → Товар 1"), win);
		t.G.crmGot.length = 0;
		await t.run(`(document.querySelector('[data-act="crm-sync-apply"]').click(), 1)`);
		const after = await t.run(`document.querySelector("#overlay .modal-body").innerText`, done);
		ok("вікно синхронізації: без галочки чужої речі не чіпає, решту надсилає", JSON.stringify(t.G.crm[0]) === was && t.G.crmGot.map((p) => p.slug).join() === "t2" && /зайнято, тож не записано: 1/.test(after) && (await t.run("!READY.D.products[0].crmLinked")), [t.G.crm[0], t.G.crmGot, after]);
		await t.run(`(READY.closeModal(), document.querySelector('[data-act="crm-sync"]').click(), 1)`);
		await t.run(`(document.querySelector("[data-crm-take]").checked = true, document.querySelector('[data-act="crm-sync-apply"]').click(), 1)`, `document.querySelector("[data-crm-take]")`);
		await t.run("1", `READY.D.products[0].crmLinked && ${idle}`);
		const r = t.G.crm.find((x) => x.slug === "t1");
		ok("вікно синхронізації: з галочкою назва йде в CRM, залишок і мінімум лишаються з CRM", r.name === "Товар 1" && r.stock === 9 && r.min_stock === 4 && (await t.run("!READY.D.products[0].crmPending")), r);
		return t;
	},
	async function мінімумРозмірів(br) { // новий розмір надсилають, поки залишки решти ще не прочитано або CRM щойно не відповіла
		const sized = (d) => { clothes(d); Object.assign(d.products[0], { sku: "T-1", crmId: "", crmLinked: false, variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: null, sku: "", crmId: `T-1-${n}`, inStock: true, crmLinked: true, crmSeen: { name: `Товар 1, розмір ${n}`, price_minor: 10000 } })) }); delete d.products[0].crmSeen; };
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: sized, crm: [row("T-1-S", 3, { name: "Товар 1, розмір S", min_stock: 2 }), row("T-1-M", 5, { name: "Товар 1, розмір M", min_stock: 4, track: 0 }), row("T-1-XL", 8, { name: "Чужий XL", min_stock: 6 }), row("t2", 1)] });
		t.G.crmStore = true;
		const PANEL = `document.getElementById("crm-panel")`, mins = () => t.G.crm.filter((r) => /^T-1/.test(r.slug)).map((r) => [r.slug, r.stock, r.min_stock, r.track].join(" ")).join();
		const add = (name) => t.run(`(document.getElementById("f-size-add").value = "${name}", document.getElementById("size-add").click(), 1)`, `document.getElementById("size-add")`);
		const save = async (n) => { await t.run(`(document.querySelector('[data-act="crm-save"]').click(), 1)`, `document.querySelector('[data-act="crm-save"]')`); return n; };
		await t.run("1", `${PANEL}?.querySelectorAll('input[type="number"]').length === 4`);
		const go = t.G.pause("GET /api/catalog");
		await add("L"); await go.reached; await save(); go();
		await t.run("1", `READY.D.products[0].variants[2].crmLinked && ${idle}`);
		ok("новий розмір, залишки ще читаються: мінімум і облік решти ті самі", mins() === "T-1-S 3 2 1,T-1-M 5 4 0,T-1-XL 8 6 1,T-1-L 1 0 1", mins());
		t.G.crmDown = true;
		await add("XS");
		await t.run("1", `${PANEL}.innerText.includes("Не вдалося прочитати")`);
		t.G.crmDown = false;
		await save();
		await t.run("1", `READY.D.products[0].variants[3].crmLinked && ${idle}`);
		ok("новий розмір після збою CRM: мінімум решти той самий", mins() === "T-1-S 3 2 1,T-1-M 5 4 0,T-1-XL 8 6 1,T-1-L 1 0 1,T-1-XS 1 0 1", mins());
		await add("XL");
		await t.run("1", `document.getElementById("crm-twin")`);
		await save();
		const said = await t.run(`document.querySelector(".toast.err").textContent`, `document.querySelector(".toast.err") && ${idle}`);
		ok("новий розмір із зайнятим ID: чужу позицію не зачеплено", mins().includes("T-1-XL 8 6 1") && t.G.crm.find((r) => r.slug === "T-1-XL").name === "Чужий XL" && said.includes("«Чужий XL»"), [mins(), said]);
		await t.run(`(document.querySelector('[data-act="crm-link"]').click(), 1)`, `document.querySelector('[data-act="crm-link"]')`);
		await t.run("1", `READY.D.products[0].variants[4].crmLinked && ${idle}`);
		ok("розмір, «Звʼязати»: кількість і мінімум — з CRM", mins().includes("T-1-XL 8 6 1") && t.G.crm.find((r) => r.slug === "T-1-XL").name === "Товар 1, розмір XL" && (await t.run(`!READY.D.products[0].variants[4].crmPending`)), t.G.crm);
		return t;
	},
	async function посиланняІПорожніРядки(br) { // viber: і tg: на сайті діють; стертий заголовок чи цитата не лишають на ньому знаків
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => { d.pages.find((p) => p.slug === "home").blocks[0].values.body.pt = "[Viber](viber://chat?number=%2B380000000000), [Telegram](tg://resolve?domain=x), [прайс](files/price.pdf), [код](javascript:alert)"; } });
		await openBlock(t);
		await t.run(`(() => { const s = getSelection(); s.selectAllChildren(${AREA}); s.collapseToEnd(); return 1; })()`);
		await t.type("!");
		ok("текст: посилання, яких редактор не знає, лишаються; код — ні", (await t.run(PT)) === "[Viber](viber://chat?number=%2B380000000000), [Telegram](tg://resolve?domain=x), [прайс](files/price.pdf), [код](#)!", await t.run(PT));
		const odd = await t.run(`["javascript:alert(1)", "JaVaScript:x", "\u0001javascript:x", "data:text/html,x", "vbscript:x"].map((u) => { const d = document.createElement("div"), a = d.appendChild(document.createElement("a")); a.setAttribute("href", u); a.textContent = "x"; return READY.rteToMd(d); })`);
		ok("текст: адресу, що запустила б код, не записано", odd.every((x) => x === "x"), odd);
		await clear(t);
		await t.type("Viber"); await t.key(...ALL);
		await t.run(`(document.querySelector('.block [data-cmd="link"]').click(), document.querySelector(".block .rt-linkbar input").value = "viber://chat?number=1", document.querySelector('.block [data-rte="ok"]').click(), 1)`);
		ok("текст: посилання на Viber можна вписати", (await t.run(PT)) === "[Viber](viber://chat?number=1)", await t.run(PT));
		for (const [cmd, mark] of [["h3", "## "], ["h4", "### "], ["quote", "> "]]) {
			await clear(t);
			await t.type("абзац"); await t.key(...ENTER);
			await t.run(`(document.querySelector('.block [data-cmd="${cmd}"]').click(), 1)`);
			await t.type("Я");
			const typed = await t.run(PT);
			await t.key("Backspace", 8);
			ok(`текст: стерли «${mark.trim()}» — на сайті нічого зайвого`, typed === `абзац\n\n${mark}Я` && (await t.run(PT)) === "абзац", [typed, await t.run(PT)]);
		}
		return t;
	},
	async function дрібніПомилки(br) { // .jfif, зразок у Google, крайні блоки, друга чужа зміна
		const t = await admin(br, { hash: `#/content/products/${product}` });
		const serp = `document.getElementById("serp").innerText`, type = (id, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.getElementById("${id}"))`, `document.getElementById("${id}")`);
		await type("f-title", "Зовсім інша назва");
		await t.run(`((el) => { el.innerHTML = "<p>Новий опис товару</p>"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.getElementById("f-description"))`);
		const seen = await t.run(serp);
		ok("зразок у Google іде за назвою й описом", seen.includes("Зовсім інша назва") && seen.includes("Новий опис товару"), seen);

		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		await t.run(`(READY.D.pages.find((p) => p.slug === "home").blocks.push({ _type: "marketing_text", _key: "b2", values: { headline: "Другий" } }), location.hash = "#/content/pages/${page}", 1)`);
		const move = async (i, op) => { await t.run(`(document.querySelectorAll('[data-act="block-menu"]')[${i}].click(), document.querySelector('[data-act="block-op"][data-op="${op}"]').click(), 1)`, `document.querySelectorAll('[data-act="block-menu"]').length === 2`); return t.run(`[READY.Store.dirtyAny, READY.D.pages.find((p) => p.slug === "home").blocks.map((b) => b._key).join()].join(" ")`); };
		const moves = [await move(0, "up"), await move(1, "down"), await move(0, "down"), await move(1, "up")];
		ok("крайній блок: «вгору» й «вниз» нічого не міняють і не просять зберегти, решта рухається", moves.join("|") === "false txt,b2|false txt,b2|true b2,txt|true txt,b2", moves);
		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);

		const up = (name, type) => t.run(`(async () => { const c = Object.assign(document.createElement("canvas"), { width: 400, height: 300 }), x = c.getContext("2d"); let s = 7; for (let i = 0; i < 400; i += 4) for (let j = 0; j < 300; j += 4) { s = (s * 16807) % 2147483647; x.fillStyle = "hsl(" + (s % 360) + " 80% " + (20 + s % 60) + "%)"; x.fillRect(i, j, 4, 4); } const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.2)), n = READY.D.media.length; await READY.uploadMedia([new File([b], "${name}", { type: "${type}" })]); return READY.D.media.length > n ? READY.D.media[0].src : document.querySelector(".toast").textContent; })()`);
		const names = [await up("foto-a.jfif", "image/jpeg"), await up("foto-b", "image/jpeg"), await up("foto-c.JPG", "image/jpeg")];
		ok("фото .jfif і без розширення завантажується як .jpg", names.join() === "media/foto-a.jpg,media/foto-b.jpg,media/foto-c.jpg", names);
		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);

		await t.run(`(window.SAID = [], new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => /поза цією вкладкою/.test(n.textContent) && SAID.push(n.textContent)))).observe(document.getElementById("toasts"), { childList: true }), 1)`);
		const look = async () => { await t.run(`(dispatchEvent(new Event("online")), 1)`); await sleep(500); return t.run("SAID.length"); };
		const count = [];
		t.outside("Чуже 1"); count.push(await look(), await look());
		await t.run(`(READY.D.site.title = "Моє", READY.Store.touch("base"), READY.saveAll().then(() => 1))`); await t.run("1", idle);
		t.outside("Чуже 2"); count.push(await look());
		ok("чужа зміна: про ту саму — раз, про нову — знову", count.join() === "1,1,2", count);
		return t;
	},
	async function ревізіяНаявністьІВікно(br) { // стара версія не повертає «В наявності» всупереч складу; відновлюється та версія, яку показує вікно
		const slug = "richt", rev = (at, o) => ({ at, data: { slug, title: "Товар 1", price: 100, currency: "UAH", active: true, inStock: true, ...o } });
		const t = await admin(br, { hash: `#/content/products/${product}`, crm: [row("t1", 0), row("t2", 1, { track: 0 })], mutate: (d) => {
			Object.assign(d.products[0], { slug, inStock: false });
			Object.assign(d.products[1], { inStock: false });
			d.revisions = { [d.products[0].id]: [rev("2026-11-02T10:00:00.000Z", { description: "друга" }), rev("2026-11-01T10:00:00.000Z", { description: "перша" })], [d.products[1].id]: [rev("2026-11-01T10:00:00.000Z", { slug: "bez-obliku", title: "Товар 2" })] };
		} });
		const site = () => /schema\.org\/(\w*Stock)/.exec(t.G.text("me/shop", t.G.files("me/shop").find((p) => p.endsWith(`/${slug}/index.html`))))?.[1];
		await t.run("1", "READY.S.crm?.row && document.querySelectorAll('#rev-panel .rev-row').length === 2");
		const diff = await t.run(`document.querySelector("#rev-panel").textContent`);
		await t.run(`(document.querySelectorAll('#rev-panel [data-act="rev-view"]')[1].click(), 1)`);
		const title = await t.run(`document.querySelector("#overlay h3").textContent`);
		await t.run(`(READY.D.products[0].description = "нинішня", READY.Store.touch("base"), READY.saveAll().then(() => 1))`); await t.run("1", idle); // нова версія стала першою, вікно досі відкрите
		await t.run(`(ASKED.length = 0, document.querySelector('#overlay [data-act="rev-restore"]').click(), 1)`);
		const got = await t.run(`[READY.D.products[0].description, ASKED[0], READY.D.products[0].inStock, document.getElementById("f-in_stock").checked]`);
		ok("ревізія у вікні: збереження тим часом не підмінило версії", title.includes("01.11.2026") && got[0] === "перша" && got[1].includes("01.11.2026"), [title, got]);
		ok("ревізія: «В наявності» лишається за складом, і серед відмінностей її немає", got[2] === false && got[3] === false && !diff.includes("наявність"), [diff, got]);
		await t.run("READY.deployGitHub().then(() => 1)"); await t.run("1", idle);
		ok("ревізія: після публікації сайт не продає того, чого на складі немає", site() === "OutOfStock", site());
		await t.run(`(location.hash = "#/content/products/" + READY.D.products[1].id, 1)`);
		await t.run(`(document.querySelector('#rev-panel [data-act="rev-restore"]').click(), 1)`, `READY.S.crm?.row?.track === 0 && document.querySelector('#rev-panel [data-act="rev-restore"]')`);
		ok("ревізія: без обліку залишку наявність — з версії", await t.run("READY.D.products[1].inStock"), await t.run("READY.D.products[1]"));
		return t;
	},
	async function абзацЗПробілів(br) { // рядок із самих пробілів — теж межа абзаців: редактор бачить те саме, що й сайт, і правка абзаців не зливає
		const t = await admin(br, { hash: `#/content/pages/${page}` }), P = "<p>а</p><p>б</p>";
		const got = await t.run(`["а\\n \\nб", "а\\n\\t\\n\\nб", "а\\r\\n  \\r\\nб", "а\\n\\nб"].map((md) => { const d = document.createElement("div"); d.innerHTML = READY.rteToHtml(md); return [d.innerHTML, READY.rteToMd(d)]; })`);
		ok("редактор: рядок із пробілів ділить абзаци, як на сайті", got.every(([html, md]) => html === P && md === "а\n\nб"), got);
		return t;
	},
	async function курсивВпритул(br) { // курсив і жирне поруч із літерою, лапкою чи одне з одним: ні в редакторі, ні на сайті зірочок не видно
		const t = await admin(br, { hash: `#/content/pages/${page}` });
		const html = ["«<em>а</em>»", "пре<em>фікс</em>", "<em>сло</em>во", "<strong>а</strong><em>б</em>", "<em>а</em><strong>б</strong>", "<strong>а</strong><em>б</em> і <strong>в</strong><em>г</em>", "<em>а</em>-б", "\"<em>а</em>\"", "<em>а</em>… б", "<strong>сло<em>во</em></strong>",
			"<strong><em>а</em> б</strong>", "<em><strong>а</strong> б</em> і <em>в <strong>г</strong></em>", "<strong><em>а</em></strong><em>б</em>", "<strong><em>а</em></strong><strong>б</strong>", "<strong>Ціна</strong>* без ПДВ", "<a href=\"/x\"><em>а</em></a>", "<a href=\"/x\">Ціна [грн]</a>", "<a href=\"/x\">а]б</a>", "[1] <a href=\"/x\">[2]</a>", "60*40*30, Ш*В*Г, ціна* і ціна**"];
		const bad = await t.run(`${JSON.stringify(html)}.map((h) => { const d = document.createElement("div"); d.innerHTML = "<p>" + h + "</p>"; const want = d.innerHTML, md = READY.rteToMd(d); d.innerHTML = READY.rteToHtml(md); const again = READY.rteToMd(d); return [want.replace(/<(\\/?)strong><(\\/?)em>/g, "<$1em><$2strong>"), d.innerHTML.replace(/<(\\/?)strong><(\\/?)em>/g, "<$1em><$2strong>"), md, again]; }).filter(([a, b, md, again]) => a !== b || md !== again || /\\u2060/.test(b))`);
		ok(`курсив упритул: ${html.length} поєднань після редактора ті самі`, !bad.length, bad);
		await openBlock(t); await clear(t);
		await t.type("Модель «"); await t.key(...ITALIC); await t.type("Nova"); await t.key(...ITALIC); await t.type("» і пре"); await t.key(...ITALIC); await t.type("фікс"); await t.key(...ITALIC); await t.type("ом");
		const md = await t.run(PT), site = await t.run(`READY.buildSite().find(([p]) => p === "index.html")[1]`);
		ok("курсив упритул: на сайті — курсив, без зірочок і невидимих знаків", site.includes("Модель «<em>Nova</em>» і пре<em>фікс</em>ом") && !site.includes("\u2060"), [md, /Модель.{0,80}/.exec(site)?.[0]]);
		const links = await t.run(`(READY.D.pages.find((p) => p.slug === "home").blocks[0].values.body.pt = "[Ціна [грн]](/nemaie)", READY.linkIssues().filter((x) => x.msg.includes("/nemaie")).map((x) => x.msg))`);
		ok("посилання з «]» у написі перевіряється, як і решта", links.length === 1 && links[0].includes("«Ціна [грн]»"), links);
		return t;
	},
	async function ціниІСтарийКаталог(br) { // ціна лише в розмірах видна в списку; товар CRM без ціни — без ціни; відповідь CRM, замовлена до запису, нового не стирає
		const size = (n, price) => ({ id: n, name: n, price, sku: "", crmId: `q-${n}`, inStock: true });
		const t = await admin(br, { hash: "#/content/products", crm: [row("t1", 1), row("z9", 3, { name: "Ремінь", price_minor: 0 })], mutate: (d) => { clothes(d); Object.assign(d.products[1], { price: null, crmId: "", variants: [size("S", 300), size("M", 350)] }); delete d.products[1].crmLinked; } });
		const cells = () => t.run(`Object.fromEntries([...document.querySelectorAll("tr[data-row]")].map((r) => [r.querySelector(".title-cell").innerText.trim(), r.querySelector(".c-price").innerText.replace(/\\s/g, " ").trim()]))`, `document.querySelector("tr[data-row]")`);
		const was = await cells();
		ok("список товарів: ціна лише в розмірах — «від» найменшої, своя — як була", was["Товар 2"] === "від 300 ₴" && was["Товар 1"] === "100 ₴", was);
		await t.run(`(document.querySelector('[data-act="crm-sync"]').click(), 1)`);
		const text = await t.run(`document.querySelector('[data-crm-import="z9"]').closest("label").innerText`, `document.querySelector('[data-crm-import="z9"]')`);
		await t.run(`(document.querySelector('[data-crm-import="z9"]').checked = true, document.querySelector('[data-act="crm-sync-apply"]').click(), 1)`);
		const p = await t.run(`READY.D.products.find((x) => x.crmId === "z9")`, `READY.D.products.some((x) => x.crmId === "z9") && ${idle}`);
		ok("товар із CRM без ціни: в адмінці теж без ціни, а не 0", text.includes("без ціни") && p.price === null && (await t.run(`READY.validateSite().filter((x) => x.msg.includes("Ремінь") && x.msg.includes("Ціна 0")).length`)) === 0, [text, p]);

		const r = await t.run(`(async () => {
			const C = READY.CRM, real = C.req, it = (slug) => ({ slug, name: slug, price_minor: 100, stock: 5, min_stock: 0, track: 1 });
			let gets = 0, go; const hold = new Promise((ok) => (go = ok));
			C.reset();
			C.req = async (m) => { if (m === "POST") return { added: ["new"], products: [it("new")] }; if (gets++) return { products: [it("old"), it("new")] }; await hold; return { products: [it("old")] }; };
			try {
				const ask = C.fetchAll();
				await C.push([{ slug: "new" }]);
				go();
				return { rows: (await ask).map((x) => x.slug), has: C.cache.has("new"), all: C.all, gets, asking: C.asking };
			} finally { C.req = real; C.reset(); }
		})()`);
		ok("каталог CRM, замовлений до запису: перечитано, щойно створений товар на місці", r.rows.join() === "old,new" && r.has && r.all && r.gets === 2 && r.asking === null, r);
		return t;
	},
	async function чужийIDБезОчікування(br) { // копія товару й розміри з набору: crmPending у них немає, а ID у CRM уже має хтось інший
		const X = row("X-1", 7, { name: "Чужа річ", price_minor: 50000, min_stock: 2 }), t = await admin(br, { hash: "#/content/products", crm: [row("t1", 1), row("t2", 1), X], mutate: (d) => { d.products[0].inStock = true; } });
		t.G.crmStore = true;
		const was = JSON.stringify(X), P = "READY.D.products[0]", put = (id, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.getElementById("${id}"))`, `document.getElementById("${id}")`);
		const press = (act, ready = "true") => t.run(`(document.querySelector('[data-act="${act}"]').click(), 1)`, `document.querySelector('[data-act="${act}"]') && ${ready}`);
		await t.run(`(document.querySelector('[data-act="row-menu"]').click(), document.querySelector('#dropdown [data-op="dup"]').click(), location.hash = "#/content/products/" + ${P}.id, 1)`, `document.querySelector('[data-act="row-menu"]')`);
		await put("f-sku", "X-1"); await press("crm-assign-id");
		const one = await t.run(`({ text: document.getElementById("crm-panel").textContent, lock: document.getElementById("f-crm_id").readOnly, save: !!document.querySelector('[data-act="crm-save"]') })`, `document.getElementById("crm-twin")`);
		ok("копія з чужим ID: панель каже, чий він, і нічого не записує", one.text.includes("«Чужа річ»") && one.text.includes("ID зайнято") && !one.lock && !one.save, one);
		await put("f-crm_id", "X-2"); await press("crm-reload");
		await press("crm-save", `document.getElementById("crm-panel").textContent.includes("ще немає в CRM")`);
		await t.run("1", `${P}.crmLinked && ${idle}`);
		ok("копія: з вільним ID створено нову позицію, чужа ціла", JSON.stringify(t.G.crm.find((r) => r.slug === "X-1")) === was && t.G.crm.some((r) => r.slug === "X-2"), t.G.crm);
		await t.run(`(${P}.crmId = "X-1", delete ${P}.crmLinked, delete ${P}.crmSeen, READY.S.crm = null, READY.rerender(), 1)`);
		await press("crm-link"); await t.run("1", `${P}.crmLinked && ${idle}`);
		const mine = t.G.crm.find((r) => r.slug === "X-1");
		ok("копія, «Звʼязати»: назва — наша, кількість і мінімум — з CRM", mine.name === "Товар 1 (копія)" && mine.stock === 7 && mine.min_stock === 2, mine);

		const s = await admin(br, { hash: `#/content/products/${product}`, crm: [row("T-1-S", 9, { name: "Чужа сукня", price_minor: 77700, min_stock: 4 }), row("t2", 1)],
			mutate: (d) => { clothes(d); const p = d.products[0]; Object.assign(p, { sku: "T-1", crmId: "", variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: null, sku: "", crmId: "", inStock: true })) }); delete p.crmLinked; delete p.crmSeen; } });
		s.G.crmStore = true;
		await s.run(`([...document.querySelectorAll("#crm-panel button")].find((b) => b.textContent === "Присвоїти ID").click(), 1)`, `document.getElementById("crm-panel")`);
		const rows = await s.run(`[...document.querySelectorAll("#crm-panel .size-row")].map((r) => [r.querySelectorAll('input[type="number"]').length, r.querySelector(".mono-input").readOnly, r.querySelector(".badge")?.textContent].join())`, `document.getElementById("crm-twin")`);
		ok("розмір із чужим ID: чужої кількості не показано, ID можна змінити", rows.join(" ") === "0,false,ID зайнято 2,false,немає в CRM", rows);
		const save = () => s.run(`(document.querySelector('[data-act="crm-save"]').click(), 1)`);
		await save(); await s.run("1", `READY.D.products[0].variants[1].crmLinked && ${idle}`);
		const X2 = () => s.G.crm.find((r) => r.slug === "T-1-S");
		ok("розмір із чужим ID: решту створено, чужу позицію не зачеплено", X2().name === "Чужа сукня" && X2().price_minor === 77700 && X2().min_stock === 4 && s.G.crm.some((r) => r.slug === "T-1-M"), s.G.crm);
		await s.run(`((el) => { el.value = "T-1-S2"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelector("#crm-panel .size-row .mono-input"))`);
		await save(); await s.run("1", `READY.D.products[0].variants[0].crmLinked && ${idle}`);
		ok("розмір із новим ID: чужої кількості не успадкував", s.G.crm.find((r) => r.slug === "T-1-S2")?.stock === 0 && X2().stock === 9, s.G.crm);
		for (const e of s.errors) ok("розмір із чужим ID: помилка на сторінці", false, e);
		await s.close();
		return t;
	},
	async function стертаКількість(br) { // кількість у панелі складу стерли: мовчки лишилася б стара
		const t = await admin(br, { hash: `#/content/products/${product}`, crm: [row("t1", 5), row("t2", 1)] });
		t.G.crmStore = true;
		const save = () => t.run(`((el) => { el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector('[data-act="crm-save"]').click(); return document.querySelector(".toast.err")?.textContent || ""; })(document.getElementById("f-crm-stock"))`, `document.querySelector('[data-act="crm-save"]')`);
		ok("стерта кількість: сказано, що її треба вписати, у CRM нічого не пішло", (await save()).includes("Впишіть кількість") && !t.G.crmGot.length && t.G.crm[0].stock === 5, t.G.crmGot);
		await t.run(`((el) => { el.checked = false; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelector("#crm-panel .switch input"))`);
		await save(); await t.run("1", `${idle} && /Збережено в CRM|уже ці значення/.test(document.getElementById("crm-panel").textContent)`);
		ok("стерта кількість без обліку: облік вимкнено, залишок цілий", t.G.crm[0].track === 0 && t.G.crm[0].stock === 5, t.G.crm[0]);
		return t;
	},
	async function цінаНульУРозмірів(br) {
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: (d) => { clothes(d); Object.assign(d.products[0], { price: 0, variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: 300, sku: "", crmId: `t1-${n}`, crmLinked: true, inStock: true })) }); } });
		const warn = () => t.run(`({ hint: ((el) => el.hidden ? "" : el.textContent)(document.getElementById("price-zero")), site: READY.validateSite().filter((x) => x.msg.includes("Ціна 0")).map((x) => x.msg).join() })`, `document.getElementById("price-zero")`);
		const all = await warn();
		ok("ціна 0, а в кожного розміру своя: зауважень немає", !all.hint && !all.site, all);
		await t.run(`((el) => { el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.querySelectorAll('#sizes-field .size-row input[type="number"]')[1])`);
		const some = await warn();
		ok("ціна 0, один розмір без ціни: названо саме його", some.hint.includes("не мають: M (") && some.site.includes("не мають: M ("), some);
		return t;
	},
	async function фотоЗЧужоїMedia(br) { // теку media/ має й чужий сайт: його фото публікація не шукає в нас
		const t = await admin(br, { mutate: (d) => { d.site.url = "https://shop.test/sub"; d.products[1].image = "media/svoie.webp"; } }), own = "media/svoie.webp";
		await t.run(`(READY.D.products[0].image = "https://cdn.test/media/catalog/a.jpg", READY.Store.touch("base"), READY.saveAll().then(() => 1))`); await t.run("1", idle);
		const r = await t.run("(ASKED.length = 0, READY.deployGitHub())"), asked = await t.run("ASKED.join()");
		ok("фото з чужого media/: публікація не питає про нього й лишається «усе опубліковано»", r.ok && !r.lost && !asked && (await t.run(`!!localStorage.getItem("admin:site:${KEY}:published")`)), [r, asked]);
		ok("своє фото: знайдено за будь-якою адресою", t.G.files("me/shop").includes(own) && (await t.run(`READY.mediaRefs([["a.html", '<img src="../media/a.png"><meta content="https://shop.test/sub/media/b.png"><a href="/sub/media/c.png"></a><i data-x="[&quot;https://cdn.test/media/no.png&quot;,&quot;media/d.png&quot;]" style="background:url(//cdn.test/media/no.png)"></i>']]).join()`)) === "media/a.png,media/b.png,media/c.png,media/d.png", [own, await t.run(`READY.mediaRefs([["a.html", '<a href="/sub/media/c.png">']])`)]);
		return t;
	},
	async function публікуєтьсяЗбережене(br) { // пишуть далі, доки «Опублікувати» зберігає й питає GitHub
		const t = await admin(br, { hash: `#/content/products/${product}` }), shop = () => t.G.files("me/shop").map((f) => t.G.text("me/shop", f)).join("\n");
		const type = (v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.getElementById("f-title"))`, `document.getElementById("f-title")`);
		const deploy = (hold, text) => (async () => { const go = t.G.pause(hold); await t.run("(window.DONE = 0, READY.deployGitHub().then((r) => { DONE = { r: r ?? null }; }), 1)"); await go.reached; await type(text); go(); return (await t.run("DONE", "DONE")).r; })();
		await type("Збережена назва");
		const a = await deploy("PATCH /repos/me/crm/git/refs/heads/main", "Збережена назва і дописане"), said = await t.run(`document.querySelector(".toast").textContent`);
		ok("дописали під час збереження: на сайті — саме збережене, і про решту сказано", a?.ok && shop().includes("Збережена назва") && !shop().includes("і дописане") && said.includes("на сайт ще не пішли") && (await t.run("READY.Store.dirtyAny")), [a, said]);
		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		const b = await deploy("GET /repos/me/crm/git/ref/heads/main", "НЕДОПИСАНЕ");
		ok("дописали, доки перевірялись дані: незбережене на сайт не пішло", b?.ok && shop().includes("Збережена назва і дописане") && !shop().includes("НЕДОПИСАНЕ"), b);
		const keep = await t.run(`[localStorage.getItem("admin:site:${KEY}:published"), Object.values(READY.Store.disk).join()]`);
		ok("опублікованою позначено ту версію даних, яка пішла", keep[0] === keep[1], keep);
		return t;
	},
	async function порожнєМісцеПублікації(br) { // «Репозиторій сайту»: стерте на іншому компʼютері, відкинуте тут; окремий репозиторій ще порожній
		let empty = false;
		const t = await admin(br, { hash: "#/settings/storage", web: (q) => empty && q.url.pathname === "/repos/me/shop/commits" ? { status: 409, body: JSON.stringify({ message: "Git Repository is empty." }) } : null });
		const put = (v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })([...document.querySelectorAll(".field")].find((f) => f.querySelector("label")?.textContent === "Репозиторій сайту").querySelector("input"))`, `document.querySelector("#main input.mono-input")`);
		const again = async (act) => { await t.run(`(window.OLD = 1, ${act}, 1)`); return t.run("({ cfg: READY.GH.cfg.siteRepo || '', list: READY.Sites.current.github.siteRepo || '', dirty: READY.Store.dirtyAny })", `typeof READY !== "undefined" && typeof OLD === "undefined" && READY.crmAuto.last && ${idle}`); };
		empty = true;
		await t.run("READY.dashLoad(true).then(() => 1)");
		ok("порожній репозиторій сайту — «ще не публікували», а не збій", (await t.run(`(location.hash = "#/", 1)`)) && (await t.run(`document.querySelector("#main .card").textContent`, `/опубліковано|не вдалося/.test(document.querySelector("#main .card")?.textContent)`)).includes("ще не опубліковано"));
		empty = false;
		await t.run(`(location.hash = "#/settings/storage", 1)`);
		await put(""); await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		const other = await again(`localStorage.setItem("admin:sites", ${JSON.stringify(JSON.stringify({ last: KEY, list: [{ name: "Тест", github: REPO }] }))}), location.reload()`);
		ok("стертий «Репозиторій сайту»: на іншому компʼютері теж порожній", !other.cfg && !other.list && !other.dirty, other);
		await put("me/pomylka");
		const back = await again("READY.Store.discard()");
		ok("«Відкинути незбережені зміни» повертає порожній «Репозиторій сайту»", !back.cfg && !back.list && !back.dirty, back);
		return t;
	},
	async function чужийIDУВікніБезID(br) { // товар без ID: те, що пропонує адмінка, у CRM — чужа річ, колишній ID іншого товару або він сам
		const t = await admin(br, { hash: "#/content/products", crm: [row("t1", 1), row("Z-9", 4, { name: "Перейменований", price_minor: 80000 }), row("Y-1", 5, { name: "Чужа річ", price_minor: 50000 }), row("W-1", 7, { name: "Свій", price_minor: 30000 })], mutate: (d) => {
			const b = d.products[1];
			for (const k of ["crmLinked", "crmSeen"]) delete b[k];
			Object.assign(b, { crmId: "", sku: "Z-1" });
			d.products.push({ ...structuredClone(b), id: "third", slug: "tretii", title: "Третій", sku: "Y-1" }, { ...structuredClone(b), id: "own", slug: "svii", title: "Свій", sku: "W-1" });
		} });
		t.G.crmStore = true; t.G.renamed = { "Z-1": "Z-9" };
		const others = () => JSON.stringify(t.G.crm.filter((r) => ["Z-9", "Y-1", "Z-1"].includes(r.slug))), was = others(), sent = () => t.G.crmGot.map((p) => p.slug).join();
		await t.run("(READY.CRM.reset(), 1)"); t.G.crmGot.length = 0;
		const fill = await t.run(`READY.crmLinkNew(READY.D.products.filter((p) => ["Z-1", "Y-1"].includes(p.sku)))`);
		ok("«Наповнення»: чужий і колишній ID названо зайнятими, у CRM нічого не пішло", fill.sent === 0 && fill.taken.sort().join() === "Товар 2,Третій" && !sent() && others() === was, [fill, sent()]);
		await t.run(`(document.querySelector('[data-act="crm-sync"]').click(), 1)`, `document.querySelector('[data-act="crm-sync"]')`);
		const win = await t.run(`({ rows: Object.fromEntries([...document.querySelectorAll("#overlay [data-crm-assign]")].map((x) => [x.dataset.crmAssign, [x.checked, x.closest("label").textContent]])), all: document.querySelector("#overlay .modal-body").textContent })`, `document.querySelector('[data-act="crm-sync-apply"]')`);
		ok("вікно синхронізації: чужу позицію названо й не позначено, свою — позначено", win.rows.third?.[0] === false && /«Чужа річ», 500 грн, залишок 5/.test(win.rows.third[1]) && win.rows.own?.[0] === true, win.rows);
		ok("вікно синхронізації: колишній ID іншого товару — серед пропущених", Object.keys(win.rows).length === 2 && /ID раніше мав інший товар.*Товар 2.*Z-1.*Перейменований/s.test(win.all), win.all.slice(0, 900));
		await t.run(`(document.querySelector('[data-act="crm-sync-apply"]').click(), 1)`); await t.run("1", `READY.D.products.find((p) => p.id === "own").crmLinked && ${idle}`);
		ok("«Застосувати» чужих позицій не чіпає, свою звʼязує", others() === was && !/Z-1|Y-1/.test(sent()) && t.G.crm.find((r) => r.slug === "W-1").price_minor === 10000, [sent(), t.G.crm]);
		return t;
	},
	async function зниклийТоваріЧужийID(br) { // товар зник із CRM, а новий ID, який йому вписали, там має інша річ
		const t = await admin(br, { hash: `#/content/products/${product}`, crm: [row("t2", 1), row("K-5", 7, { name: "Зовсім інша річ", price_minor: 99900 })] }), P = "READY.D.products[0]";
		t.G.crmStore = true;
		const id = (v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return [!!${P}.crmLinked, !!${P}.crmSeen]; })(document.getElementById("f-crm_id"))`, `document.getElementById("f-crm_id") && !document.getElementById("f-crm_id").readOnly`);
		const typed = [await id("K"), await id("t1")].join(" ");
		ok("зниклий товар: з іншим ID звʼязку немає, з колишнім — є", typed === "false,false true,true", typed);
		await id("K-5"); await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		await t.run("READY.crmAutoSync(true).then(() => 1)", idle); await t.run("1", idle);
		const now = await t.run(`[${P}.title, ${P}.price].join()`), other = t.G.crm.find((r) => r.slug === "K-5");
		ok("зниклий товар: чужої назви й ціни не бере і своїх туди не пише", now === "Товар 1,100" && t.saved().products[0].title === "Товар 1" && other.name === "Зовсім інша річ" && other.price_minor === 99900, [now, other]);
		await t.run(`(document.querySelector('[data-act="crm-reload"]').click(), 1)`, `document.querySelector('[data-act="crm-reload"]')`); // «впишіть новий ID і натисніть «Оновити»»
		const note = await t.run(`document.getElementById("crm-twin").textContent`, `document.querySelector('[data-act="crm-link"]')`);
		await t.run(`(document.querySelector('[data-act="crm-link"]').click(), 1)`); await t.run("1", `${P}.crmLinked && ${idle}`);
		ok("зниклий товар: панель каже, чий це ID, а «Звʼязати» — рішення людини", /Зовсім інша річ/.test(note) && t.G.crm.find((r) => r.slug === "K-5").name === "Товар 1" && t.G.crm.find((r) => r.slug === "K-5").stock === 7, [note, t.G.crm]);
		return t;
	},
	async function застарілийКаталог(br) { // автосинхронізація вже прочитала каталог, а в CRM тим часом записали з панелі товару
		const t = await admin(br, { hash: `#/content/products/${product}` }), P = "READY.D.products[0]"; t.G.crmStore = true;
		const press = `document.querySelector('[data-act="crm-save"]')`, set = (el, v) => `((el) => { el.value = "${v}"; el.dispatchEvent(new Event("input", { bubbles: true })); })(document.getElementById("${el}"))`;
		await t.run("1", `READY.S.crm?.row && ${press}`);
		// затримуємо саме питання до GitHub, поставлене до «Зберегти»: запит за адресою міг би виявитися чужим (перевірка при поверненні у вкладку)
		await t.run(`(() => { const S = READY.Store, real = S.status.bind(S), gate = new Promise((r) => { window.OPEN = r; }); Object.assign(window, { ASKS: 0, PRESSED: 0, DONE: 0 }); S.status = async (...a) => { if (!PRESSED) { ASKS++; await gate; } return real(...a); }; READY.crmAutoSync(true).then(() => { DONE = 1; }); return 1; })()`);
		await t.run("1", "ASKS && READY.crmAuto.busy"); await sleep(400);
		await t.run(`(PRESSED = 1, ${set("f-price_uah", 150)}, ${press}.click(), 1)`); await t.run("1", "READY.S.crm?.row?.price_minor === 15000");
		const waited = await t.run("!DONE && (OPEN(), true)"); await t.run("1", `DONE && ${idle}`); await sleep(300); await t.run("1", idle);
		ok("каталог справді встиг застаріти", waited);
		ok("ціна, яку щойно надіслали в CRM, до старої не повертається", (await t.run(`${P}.price`)) === 150 && t.saved().products.find((p) => p.id === product).price === 150 && t.G.crm[0].price_minor === 15000, [await t.run(`${P}.price`), t.G.crm[0]]);

		// синхронізація саме надсилає інший товар, а тут вписують кількість
		await t.run(`(READY.D.products[1].title = "Інша назва", READY.Store.touch("base"), 1)`);
		const post = t.G.pause("POST /api/catalog");
		await t.run("READY.saveAll().then(() => 1)"); await post.reached;
		t.G.crm[0].stock = 0; // продали останній: про це каталог, який уже прочитано, не знає
		await t.run(`(READY.CRM.stale(), ${P}.inStock = false, 1)`);
		post(); await t.run("1", idle); await sleep(200);
		ok("наявність не повертається до тієї, що була в уже прочитаному каталозі", (await t.run(`${P}.inStock`)) === false, await t.run(`${P}.inStock`));
		return t;
	},
	async function відновленеЗКошика(br) { // сайт публікували, поки товар лежав у кошику
		const hash = `#/content/products/${product}`, t = await admin(br, { hash }), slug = await t.run("READY.D.products[0].slug");
		const on = () => t.G.files("me/shop").includes(`shop/${slug}/index.html`), state = () => t.run(`document.getElementById("pub-state").textContent`, `document.getElementById("pub-state")`);
		const save = async () => { await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle); };
		await t.run("READY.deployGitHub().then(() => 1)");
		await t.run(`(document.querySelector('[data-act="item-trash"]').click(), 1)`, `document.querySelector('[data-act="item-trash"]')`);
		await t.run(`(location.hash = "${hash}", 1)`);
		ok("щойно в кошику: із сайту зникне після збереження й публікації", /Із сайту зникне, коли збережете й опублікуєте/.test(await t.run(`document.getElementById("pub-state").textContent`, `document.querySelector('.editor-bar [data-op="restore"]')`)), await state());
		await save(); await t.run("READY.deployGitHub().then(() => 1)");
		const off = !on(); // годинник тесту стоїть: пересуваємо публікацію трохи назад, щоб відновлення було пізніше
		await t.run(`(localStorage.setItem(READY.Sites.at("checked"), "2026-12-23T11:59:00.000Z"), document.querySelector('.editor-bar [data-op="restore"]').click(), 1)`, `document.querySelector('.editor-bar [data-op="restore"]')`);
		const raw = await state();
		await save(); await sleep(300);
		const kept = await state();
		ok("відновлене з кошика: ні до збереження, ні після не «Опублікована версія», бо на сайті його немає", off && !on() && /Не збережено/.test(raw) && /Збережено.*після «Опублікувати сайт»/.test(kept), [off, raw, kept]);
		await t.run("READY.deployGitHub().then(() => 1)"); await sleep(200);
		ok("опублікували — на сайті, і картка це каже", on() && /Опублікована версія/.test(await state()), await state());
		await t.run(`(location.hash = "#/content/products", 1)`);
		await t.run(`(document.querySelectorAll('[data-act-input="bulk-one"]')[0].click(), document.querySelector('[data-act="bulk"][data-op="trash"]').click(), document.querySelector('[data-act="list-tab"][data-tab="trash"]').click(), 1)`, `document.querySelector("#list-rows tr")`);
		await t.run(`(READY.D.products[0].updated = "2026-12-01T00:00:00.000Z", document.querySelector('[data-act-input="bulk-all"]').click(), document.querySelector('[data-act="bulk"][data-op="restore"]').click(), 1)`, `document.querySelectorAll("#list-rows tr").length === 1`);
		ok("відновлене гуртом — так само з новою датою", (await t.run("READY.D.products[0].updated")) === "2026-12-23T12:00:00.000Z" && !(await t.run("READY.D.products[0].deleted")));
		return t;
	},
	async function головнаПоСвіжому(br) { // зберегли, доки головна ще чекала на GitHub
		const t = await admin(br), line = () => t.run(`[...document.querySelectorAll("#main .card .row")].find((x) => x.textContent.startsWith("Сайт для")).textContent`, `!READY.dash.busy && READY.dash.at && /ублік/.test(document.querySelector("#main .card")?.textContent)`);
		await t.run("READY.deployGitHub().then(() => 1)");
		ok("головна: після публікації — «усе опубліковано»", /усе опубліковано/.test(await line()), await line());
		const go = t.G.pause("GET /repos/me/shop/commits");
		await t.run("(READY.dashLoad(true), 1)"); await go.reached; await sleep(200);
		await t.run(`(READY.D.site.tagline = "Інший слоган", READY.Store.touch("base"), READY.saveAll().then(() => 1))`);
		t.G.dates["me/crm"] = "2026-12-21T10:00:00Z"; go(); await sleep(600);
		ok("головна: зберегли, доки вона перевіряла, — «збережено після публікації»", /збережено після публікації/.test(await line()), await line());
		return t;
	},
	async function ревізіяІзЗайнятоюАдресою(br) { // адресу зі старої версії тим часом дали іншому товару
		const t = await admin(br, { hash: `#/content/products/${product}` }), P = (i) => `READY.D.products[${i}]`, old = await t.run(`${P(0)}.slug`);
		const save = async () => { await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle); };
		const back = () => t.run(`((l) => (l[l.length - 1].click(), document.querySelector(".toast").textContent.trim()))(document.querySelectorAll('#rev-panel [data-act="rev-restore"]'))`, `document.querySelector('#rev-panel [data-act="rev-restore"]')`);
		await t.run(`((el) => { el.value = "nova-adresa"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })(document.getElementById("f-slug"))`, `document.getElementById("f-slug")`);
		await t.run(`(${P(0)}.price = 777, 1)`); await save();
		const his = await t.run(`${P(1)}.slug`);
		await t.run(`(${P(1)}.slug = ${JSON.stringify(old)}, READY.Store.touch("base"), 1)`); await save(); await t.run("(READY.rerender(), 1)");
		const said = await back(), r = await t.run(`[${P(0)}.slug, ${P(1)}.slug, ${P(0)}.price]`);
		ok("ревізія: зайнятої адреси не забирає, решту повертає й каже про це", r.join() === `nova-adresa,${old},100` && /адреса лишилася нинішня.*вже використовує «Товар 2»/.test(said), [r, said]);
		await t.run(`(${P(1)}.slug = ${JSON.stringify(his)}, ${P(0)}.price = 778, READY.Store.touch("base"), 1)`); await save(); await t.run("(READY.rerender(), 1)");
		await back();
		ok("ревізія: вільну адресу повертає, як і раніше", (await t.run(`${P(0)}.slug`)) === old, await t.run(`${P(0)}.slug`));
		return t;
	},
	async function дешевийРозмір(br) { // «−50», а один розмір коштує 30
		const size = (name, price) => ({ id: name.toLowerCase(), name, price, sku: "", crmId: `q-${name.length}`, inStock: true });
		const t = await admin(br, { hash: "#/content/products", mutate: (d) => { clothes(d); d.products.forEach((p) => Object.assign(p, { crmId: "", crmLinked: false })); d.products[0].variants = [size("S<b>", 30), size("M", null)]; d.products[1].variants = [size("L", 90)]; } });
		await t.run(`(document.querySelector('[data-act-input="bulk-all"]').click(), document.querySelector('[data-act="bulk-price"]').click(), 1)`, `document.querySelector("#list-rows tr")`);
		const list = await t.run(`(() => { for (const [id, v] of [["bp-op", "sum"], ["bp-value", "-50"]]) { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } return document.getElementById("bp-list").innerText; })()`);
		const r = await t.run(`(document.getElementById("bp-ok").click(), READY.D.products.slice(0, 2).map((p) => [p.price, ...p.variants.map((v) => v.price)].join()).join(" "))`);
		ok("масова ціна: дешевий розмір мовчки не пропускає — товар лишається як є, і видно чому", r === "100,30, 50,40" && /S<b>: ціна вийшла б нульовою/.test(list), [r, list]);
		return t;
	},
	async function українськоюРозкладкою(br) { // Ctrl+K, коли на клавіші «л»; підпис згорнутого блока після видалення рядка
		const t = await admin(br, { hash: `#/content/pages/${page}`, mutate: (d) => { d.pages.find((p) => p.slug === "home").blocks.push({ _type: "marketing_faq", _key: "faq", summary: "Перше і Друге", values: { items: [{ question: "Перше" }, { question: "Друге" }] } }); } });
		await openBlock(t);
		for (const type of ["keyDown", "keyUp"]) await t.send("Input.dispatchKeyEvent", { type, key: "л", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 2 });
		ok("Ctrl+K відкриває посилання й в українській розкладці", await t.run(`document.querySelector(".block .rt-linkbar").classList.contains("open")`));
		const sum = `document.querySelectorAll(".block .sum")[1].textContent`, del = `(document.querySelectorAll(".block")[1].querySelector('[title="Видалити елемент"]').click(), ${sum})`;
		const seen = [await t.run(sum), await t.run(del), await t.run(del)];
		ok("підпис згорнутого блока — те, що в ньому зараз", seen.join("|") === "Перше і Друге|Друге|", seen);
		return t;
	},
	async function застарілеВікно(br) { // «Синхронізувати з CRM» відкрито, а ціну в CRM змінили ще раз, і автосинхронізація її вже взяла
		const t = await admin(br, { hash: "#/content/products", crm: [row("t1", 1), row("t2", 1), row("t8", 2, { name: "Лампа" }), row("t9", 4, { name: "Свічка" })] }), P = `READY.D.products.find((p) => p.crmId === "t1").price`, press = `document.querySelector('[data-act="crm-sync-apply"]')`;
		t.G.crmStore = true;
		const crm = (slug) => t.G.crm.find((r) => r.slug === slug), body = `document.querySelector("#overlay .modal-body").innerText`, done = `/завершено/.test(document.querySelector("#overlay h3")?.textContent) && ${idle}`;
		crm("t1").price_minor = 65000; await t.run("(READY.CRM.reset(), 1)");
		const open = () => t.run(`(document.querySelector('[data-act="crm-sync"]').click(), 1)`, `document.querySelector('[data-act="crm-sync"]')`);
		await open();
		await t.run(`(document.querySelector('[data-crm-import="t8"]').checked = document.querySelector('[data-crm-import="t9"]').checked = true, 1)`, press);
		crm("t1").price_minor = 70000; crm("t9").stock = 1;
		await t.run("READY.crmAutoSync(true).then(() => 1)"); await t.run("1", idle);
		const auto = await t.run(P); t.G.crmGot.length = 0;
		await t.run(`(${press}.click(), 1)`, `${press}.disabled === false`);
		const again = await t.run(`({ text: ${body}, t8: document.querySelector('[data-crm-import="t8"]').checked, t9: document.querySelector('[data-crm-import="t9"]').checked })`, `document.getElementById("crm-moved")`);
		ok("застаріле вікно: минулої ціни не повертає, а показує, як є зараз", auto === 700 && (await t.run(P)) === 700 && !t.G.crmGot.length && crm("t1").price_minor === 70000 && !/650/.test(again.text) && /дані змінилися/.test(again.text), [auto, again, t.G.crmGot]);
		ok("застаріле вікно: галочка лишається там, де запис той самий", again.t8 === true && again.t9 === false, again);
		await t.run(`(${press}.click(), 1)`, press); await t.run("1", done);
		ok("застаріле вікно: друге «Застосувати» виконує показане", (await t.run(`READY.D.products.map((p) => p.title).sort().join()`)) === "Лампа,Товар 1,Товар 2" && t.saved().products.find((p) => p.crmId === "t1").price === 700 && crm("t1").price_minor === 70000, t.saved().products.map((p) => [p.title, p.price]));
		// те саме, коли вікно закрили, щойно натиснувши
		await t.run("(READY.closeModal(), 1)"); crm("t1").price_minor = 80000; await open(); await t.run("1", press);
		crm("t1").price_minor = 90000;
		await t.run(`(${press}.click(), READY.closeModal(), 1)`);
		ok("застаріле вікно: закрите — нічого не застосовує й каже про це", /не застосовано/.test(await t.run(`document.querySelector(".toast.err").textContent`, `document.querySelector(".toast.err")`)) && (await t.run(P)) === 700 && crm("t1").price_minor === 90000, await t.run(P));
		return t;
	},
	async function зберегтиПідЧасЗапису(br) { // фоновий запис ще триває, а людина дописала й натиснула Ctrl+S або «Зберегти»
		const t = await admin(br, { hash: `#/content/products/${product}` }), PATCH = "PATCH /repos/me/crm/git/refs/heads/main", commits = () => t.G.log.filter((x) => x === PATCH).length;
		const title = (v) => t.run(`((el) => { el.focus(); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); })(document.getElementById("f-title"))`, `document.getElementById("f-title")`);
		const auto = async (slogan) => { const go = t.G.pause(PATCH); await t.run(`(READY.D.site.tagline = ${JSON.stringify(slogan)}, READY.Store.touch("base"), window.SV = READY.saveAll({ auto: true }), 1)`); await go.reached; return go; };
		const end = async () => { await t.run("SV.then(() => 1)"); await sleep(400); await t.run("1", idle); };
		let go = await auto("один");
		await title("Ctrl плюс S"); await t.key(...SAVE); go(); await end();
		ok("Ctrl+S під час фонового запису: дописане теж збережено", t.saved().products[0].title === "Ctrl плюс S" && !(await t.run("READY.Store.dirtyAny")), t.saved().products[0].title);
		go = await auto("два");
		await title("Кнопкою");
		const at = await t.run(`(() => { const r = document.getElementById("save-btn").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
		for (const type of ["mousePressed", "mouseReleased"]) await t.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
		go(); await end();
		ok("«Зберегти» мишкою під час фонового запису: дописане теж збережено", t.saved().products[0].title === "Кнопкою", t.saved().products[0].title);
		// двічі поспіль, нового немає: один коміт і «Збережено», а не «Немає незбережених змін»
		await title("Двічі"); const n = commits();
		await t.key(...SAVE); await t.key(...SAVE); await sleep(300); await t.run("1", idle); await sleep(400);
		const said = await t.run(`document.querySelector(".toast").textContent`);
		ok("двічі Ctrl+S: один коміт і одне «Збережено»", commits() - n === 1 && /Збережено/.test(said), [commits() - n, said]);
		// власний запис відхилено через чужі зміни: другого питання немає
		t.outside("Чуже"); await title("Ще"); await t.run("(ASKED.length = 0, ANSWER = false, 1)");
		await t.key(...SAVE); await t.key(...SAVE); await sleep(500); await t.run("1", idle); await sleep(400);
		ok("двічі Ctrl+S при чужих змінах: питає раз", (await t.run("ASKED.length")) === 1, await t.run("ASKED"));
		return t;
	},
	async function фотоПідЧасЗбереження(br) { // «Зберегти» звіряється з GitHub, а фото тим часом видалили
		const t = await admin(br, { hash: "#/media" });
		const m = await t.run(`(() => { const all = JSON.stringify([READY.D.pages, READY.D.products, READY.D.categories, READY.D.site, READY.D.theme]), x = READY.D.media.find((x) => x.src.startsWith("media/") && !all.includes(x.src)); return { id: x.id, src: x.src }; })()`);
		const inBase = () => t.saved().media.some((x) => x.src === m.src), file = () => t.G.files("me/crm").includes("admin/" + decodeURIComponent(m.src));
		await t.run(`(READY.D.site.tagline = "Новий слоган", READY.Store.touch("base"), 1)`);
		const go = t.G.pause("GET /repos/me/crm/git/ref/heads/main");
		await t.run("(window.SV = READY.saveAll(), 1)"); await go.reached;
		await t.run(`(document.querySelector('[data-act="media-open"][data-id="${m.id}"]').click(), document.querySelector('[data-act="media-del"]').click(), 1)`);
		go(); await t.run("SV.then(() => 1)"); await t.run("1", idle);
		ok("фото, видалене під час збереження: у GitHub лишаються і запис, і файл, видалення чекає", inBase() && file() && (await t.run("READY.Store.dirty.base && READY.Store.gone.length > 0")), [inBase(), file()]);
		await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		ok("фото, видалене під час збереження: наступне «Зберегти» стирає і запис, і файл", !inBase() && !file() && !(await t.run("READY.Store.dirtyAny")), [inBase(), file()]);
		return t;
	},
	async function задовгийID(br) { // через один ID понад 100 символів CRM відхилила б увесь запит
		const t = await admin(br, { hash: "#/content/products", crm: [row("t2", 1)], mutate: (d) => { const [a, b] = d.products; for (const k of ["crmLinked", "crmSeen"]) delete a[k]; a.crmId = "x".repeat(101); b.price = 250; } }), press = `document.querySelector('[data-act="crm-sync-apply"]')`;
		t.G.crmStore = true;
		ok("задовгий ID: автосинхронізація решту надсилає, а про нього каже", t.G.crmGot.map((p) => p.slug).join() === "t2" && /задовгий ID у CRM: 1/.test(await t.run(`[...document.querySelectorAll(".toast")].map((x) => x.textContent).join() || READY.crmAuto.noted`)), [t.G.crmGot, await t.run("READY.crmAuto.noted")]);
		t.G.crmGot.length = 0;
		await t.run(`(document.querySelector('[data-act="crm-sync"]').click(), 1)`, `document.querySelector('[data-act="crm-sync"]')`);
		const text = await t.run(`document.querySelector("#overlay .modal-body").innerText`, press);
		await t.run(`(${press}.click(), 1)`); await t.run("1", `/завершено/.test(document.querySelector("#overlay h3")?.textContent) && ${idle}`);
		ok("задовгий ID: вікно називає товар серед пропущених і не шле його", /довший за 100 символів.*Товар 1/s.test(text) && t.G.crmGot.map((p) => p.slug).join() === "t2", [text, t.G.crmGot]);
		const fill = await t.run(`READY.crmLinkNew([READY.D.products[0]])`);
		ok("задовгий ID: «Наповнення» теж його називає", fill.sent === 0 && !fill.taken.length && fill.long.join() === "Товар 1", fill);
		return t;
	},
	async function зниклийРозмір(br) { // розмір видалили в CRM або змінили йому ID
		const sized = (d) => { clothes(d); Object.assign(d.products[0], { sku: "T-1", crmId: "", crmLinked: false, variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: null, sku: "", crmId: `T-1-${n}`, inStock: true, crmLinked: true, crmSeen: { name: `Товар 1, розмір ${n}`, price_minor: 10000 } })) }); delete d.products[0].crmSeen; };
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: sized, crm: [row("T-1-S", 3, { name: "Товар 1, розмір S" }), row("K-5", 7, { name: "Зовсім інша річ", price_minor: 99900 }), row("t2", 1)] });
		t.G.crmStore = true;
		const R = (i) => `document.querySelectorAll("#crm-panel .size-row")[${i}]`, V = "READY.D.products[0].variants[1]", press = `document.querySelector('[data-act="crm-save"]')`, foreign = () => JSON.stringify(t.G.crm.find((r) => r.slug === "K-5")), was = foreign();
		const ids = await t.run(`[0, 1].map((i) => document.querySelectorAll("#crm-panel .size-row")[i].querySelector(".mono-input").readOnly).join()`, `${R(1)}?.querySelector(".badge")`);
		ok("зниклий розмір: його ID можна змінити, наявного — ні, і сказано, що робити", ids === "true,false" && /M: у CRM цієї позиції більше немає/.test(await t.run(`document.getElementById("crm-panel").innerText`)), ids);
		const type = (v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return [!!${V}.crmLinked, !!${V}.crmSeen].join(); })(${R(1)}.querySelector(".mono-input"))`, `${R(1)}?.querySelector(".mono-input:not([readonly])")`);
		const typed = [await type("K"), await type("T-1-M")].join(" ");
		ok("зниклий розмір: з іншим ID звʼязку немає, з колишнім — є", typed === "false,false true,true", typed);
		await type("K-5"); await t.run(`(${press}.click(), 1)`, press);
		const note = await t.run(`document.getElementById("crm-twin").textContent`, `document.getElementById("crm-twin")`);
		ok("зниклий розмір: чужий ID спершу перечитано, чужої речі не зачеплено", /Зовсім інша річ/.test(note) && foreign() === was, [note, foreign()]);
		await type("T-1-M2"); await t.run(`(${press}.click(), 1)`, press);
		await t.run("1", `READY.S.crm?.slug === "T-1-S,T-1-M2" && READY.S.crm.status === "ok"`);
		await t.run(`((el) => { el.value = "6"; el.dispatchEvent(new Event("input", { bubbles: true })); })(${R(1)}.querySelector('input[type="number"]'))`, `!READY.S.crm.msg && ${R(1)}?.querySelector('input[type="number"]')`);
		await t.run(`(${press}.click(), 1)`, press); await t.run("1", `${V}.crmLinked && ${idle}`);
		const made = t.G.crm.find((r) => r.slug === "T-1-M2");
		ok("зниклий розмір: з новим ID створено в CRM із вписаною кількістю", made?.stock === 6 && made.name === "Товар 1, розмір M" && t.saved().products[0].variants[1].crmId === "T-1-M2" && foreign() === was && t.G.crm.find((r) => r.slug === "T-1-S").stock === 3, [made, t.G.crm]);
		return t;
	},
	async function публікаціяВDocs(br) { // дані й сайт у різних теках однієї гілки: «Зберегти» пересуває її під час публікації
		const t = await admin(br, { hash: "#/", mutate: (d) => { d.admin = { github: { ...REPO, siteRepo: "", siteBranch: "", siteDir: "docs" } }; } });
		const go = t.G.pause("PATCH /repos/me/crm/git/refs/heads/main");
		await t.run("(window.DP = READY.deployGitHub(), 1)"); await go.reached;
		await t.run(`(READY.D.site.tagline = "Під час публікації", READY.Store.touch("base"), window.SV = READY.saveAll(), 1)`);
		const saved = await t.run("SV"); go();
		const r = await t.run("DP.then((x) => x || null)");
		ok("сайт у docs/ тієї самої гілки: «Зберегти» під час публікації її не зриває", saved && r?.ok && /<main/.test(t.G.text("me/crm", "docs/index.html") || "") && t.saved().site.tagline === "Під час публікації", [saved, r, await t.run(`[...document.querySelectorAll(".toast")].map((x) => x.textContent)`)]);
		return t;
	},
	async function однаковіФото(br) { // «1.png» кинули в друге поле, доки перше ще вантажиться
		const t = await admin(br, { hash: `#/content/products/${product}` }), PATCH = "PATCH /repos/me/crm/git/refs/heads/main";
		await t.run(`(window.png = (color, name) => new Promise((r) => { const c = Object.assign(document.createElement("canvas"), { width: 40, height: 40 }), x = c.getContext("2d"); x.fillStyle = color; x.fillRect(0, 0, 40, 40); c.toBlob((b) => r(new File([b], name, { type: "image/png" }))); }), window.GOT = {}, 1)`);
		const up = (key, color, name) => t.run(`png("${color}", "${name}").then((f) => { window.${key} = READY.uploadMedia([f], (src) => (GOT.${key} = src)); return 1; })`);
		const go = t.G.pause(PATCH);
		await up("A", "red", "1.png"); await go.reached; await up("B", "blue", "1.png"); await sleep(800); go();
		await t.run("Promise.all([A, B]).then(() => 1)");
		const two = await t.run("GOT"), bytes = (src) => t.G.text("me/crm", "admin/" + src);
		ok("два фото з однаковою назвою водночас: обидва лишилися, кожне під своєю", two.A && two.B && two.A !== two.B && bytes(two.A) && bytes(two.B) && bytes(two.A) !== bytes(two.B), two);
		// назву зайняло чуже фото: сусідній компʼютер закомітив його між перевіркою й записом
		const go2 = t.G.pause(PATCH);
		await up("C", "green", "2.png"); await go2.reached; t.G.write("me/crm", "admin/media/2.png", "чуже"); go2(); await t.run("C.then(() => 1)");
		const c = await t.run("GOT.C");
		ok("назву щойно зайняло чуже фото: наше береться під іншою, чуже ціле", c === "media/2-2.png" && t.G.text("me/crm", "admin/media/2.png") === "чуже" && !!bytes(c), [c, await t.run(`[...document.querySelectorAll(".toast")].map((x) => x.textContent)`)]);
		return t;
	},
	async function чужеПідЧасЗапису(br) { // base.json змінили деінде, коли наш запис уже йшов, а список файлів тим часом перечитав ще хтось із адмінки
		const t = await admin(br, { hash: "#/" }), go = t.G.pause("PATCH /repos/me/crm/git/refs/heads/main");
		await t.run(`(READY.D.site.tagline = "Наше", READY.Store.touch("base"), ANSWER = false, window.SV = READY.saveAll(), 1)`); await go.reached;
		t.outside("Чуже"); await t.run("READY.Store.status().then(() => 1)"); go(); await t.run("SV.then(() => 1)");
		ok("чужа зміна base.json посеред запису: спершу питання, а не мовчки поверх", (await t.run("ASKED.length")) === 1 && t.saved().site.title === "Чуже" && t.saved().site.tagline !== "Наше", [await t.run("ASKED"), t.saved().site.title]);
		return t;
	},
	async function збереглиПідЧасПублікації(br) { // коміт сайту новіший за коміт даних, хоч зібрано його з попередніх
		const t = await admin(br, { hash: `#/content/products/${product}` });
		await t.run(`((D0) => { const t0 = D0.now(), p0 = performance.now(), now = () => t0 + Math.round(performance.now() - p0); window.Date = class extends D0 { constructor(...a) { a.length ? super(...a) : super(now()); } static now() { return now(); } }; return 1; })(Date)`);
		const title = (v) => t.run(`((el) => { el.focus(); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); })(document.getElementById("f-title"))`, `document.getElementById("f-title")`);
		const look = async () => {
			await t.run(`(document.activeElement.blur(), location.hash = "#/content/products/${product}", 1)`); await sleep(400);
			const item = await t.run(`document.getElementById("pub-state").innerText`, `document.getElementById("pub-state") && !READY.pub.busy`);
			await t.run(`(location.hash = "#/", 1)`);
			return [item, await t.run(`[...document.querySelectorAll("#main .card .row")].find((x) => x.textContent.startsWith("Сайт для")).textContent`, `READY.dash.at && !READY.dash.busy && /ублік/.test(document.querySelector("#main .card")?.textContent)`)];
		};
		await title("Перша"); const go = t.G.pause("POST /repos/me/shop/git/trees");
		await t.run("(window.DP = READY.deployGitHub(), 1)"); await go.reached; await sleep(30);
		await title("Друга"); await t.run("READY.saveAll().then(() => 1)"); await t.run("1", idle);
		t.G.dates = { "me/crm": "2026-12-23T12:00:05Z", "me/shop": "2026-12-23T12:00:20Z" };
		go(); await t.run("DP.then(() => 1)");
		const said = await t.run(`document.querySelector(".toast").textContent`), site = () => t.G.files("me/shop").map((p) => t.G.text("me/shop", p)).join("");
		const [item, home] = await look();
		ok("зберегли під час публікації: на сайті попереднє, і адмінка так і каже", site().includes("Перша") && !site().includes("Друга") && /збережено після публікації/.test(home) && /^Збережено/.test(item), [home, item]);
		ok("зберегли під час публікації: повідомлення каже, що нове ще не пішло", /на сайт ще не пішли/.test(said), said);
		await t.run("READY.deployGitHub().then(() => 1)");
		const [item2, home2] = await look();
		ok("опублікували ще раз: усе опубліковано", site().includes("Друга") && /усе опубліковано/.test(home2) && /^Опублікована версія/.test(item2), [home2, item2]);
		return t;
	},
	async function вписанаКількістьРозміру(br) { // вписали кількість, але ще не «Зберегти в CRM»
		const sized = (d) => { clothes(d); Object.assign(d.products[0], { sku: "T-1", crmId: "", crmLinked: false, variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: null, sku: "", crmId: `T-1-${n}`, inStock: true, crmLinked: true, crmSeen: { name: `Товар 1, розмір ${n}`, price_minor: 10000 } })) }); delete d.products[0].crmSeen; };
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: sized, crm: [row("T-1-S", 3, { name: "Товар 1, розмір S" }), row("T-1-M", 4, { name: "Товар 1, розмір M" }), row("t2", 1)] });
		t.G.crmStore = true;
		const Q = (i) => `document.querySelectorAll("#crm-panel .size-row")[${i}]?.querySelector('input[type="number"]')`, ready = `READY.S.crm?.status === "ok" && ${Q(0)}`, stock = (id) => t.G.crm.find((r) => r.slug === id).stock;
		const type = (el, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); })(${el})`, el);
		const calm = async () => { await sleep(500); await t.run("1", `${idle} && ${ready}`); };
		await t.run("1", ready); await type(Q(0), "10"); await type(`document.getElementById("f-price_uah")`, "150");
		await t.run("READY.saveAll().then(() => 1)"); await calm();
		ok("розміри: вписана кількість лишається після «Зберегти», ціна в CRM нова", (await t.run(`${Q(0)}.value`)) === "10" && t.G.crm[0].price_minor === 15000 && stock("T-1-S") === 3, [await t.run(`${Q(0)}.value`), t.G.crm[0]]);
		await type(`document.getElementById("f-size-add")`, "L"); await t.run(`(document.getElementById("size-add").click(), 1)`); await calm();
		ok("розміри: вписана кількість лишається, коли додали розмір", (await t.run(`${Q(0)}.value`)) === "10" && (await t.run(`document.querySelectorAll("#crm-panel .size-row").length`)) === 3, await t.run(`${Q(0)}.value`));
		// тим часом S продали, а список розмірів змінили: вписане рахували від минулого залишку
		t.G.crm.find((r) => r.slug === "T-1-S").stock = 2;
		await t.run(`(document.querySelector('#sizes-field .size-row [title="Нижче"]').click(), 1)`); await calm();
		const text = await t.run(`document.getElementById("crm-panel").innerText`);
		ok("розміри: залишок у CRM змінився — вписане не діє, і про це сказано", /Залишок у CRM тим часом змінився \(S\)/.test(text) && (await t.run(`${Q(1)}.value`)) === "2", [text, await t.run(`${Q(1)}.value`)]);
		await type(Q(1), "7"); await t.run(`(document.querySelector('[data-act="crm-save"]').click(), 1)`); await t.run("1", `/Збережено в CRM|Створено/.test(READY.S.crm?.msg || "") && ${idle}`);
		ok("розміри: «Зберегти в CRM» записує вписане", stock("T-1-S") === 7 && stock("T-1-M") === 4, t.G.crm);
		return t;
	},
	async function річДвічіУВікні(br) { // товар без ID і рядок CRM, з яким він звʼяжеться
		const bare = (d) => { for (const k of ["crmLinked", "crmSeen"]) delete d.products[0][k]; Object.assign(d.products[0], { crmId: "", sku: "A-1" }); };
		const open = `document.querySelector('[data-act="crm-sync"]')`, press = `document.querySelector('[data-act="crm-sync-apply"]')`, box = (k, v) => `document.querySelector('[data-crm-${k}="${v}"]')`;
		const t = await admin(br, { hash: "#/content/products", mutate: bare, crm: [row("A-1", 5, { name: "Товар 1" }), row("t2", 1)] });
		await t.run(`(${open}.click(), 1)`, open);
		ok("вікно синхронізації: річ, з якою звʼяжеться товар без ID, не пропонують ще й додати", await t.run(`!!${box("assign", product)}?.checked && !${box("import", "A-1")}`, press));
		await t.close();
		const u = await admin(br, { hash: "#/content/products", mutate: bare, crm: [row("A-1", 5, { name: "Інша річ" }), row("t2", 1)] });
		u.G.crmStore = true; await u.run(`(${open}.click(), 1)`, open);
		await u.run(`(${box("assign", product)}.click(), ${box("import", "A-1")}.click(), ${press}.click(), 1)`, press); await u.run("1", `/завершено/.test(document.querySelector("#overlay h3")?.textContent) && ${idle}`);
		const same = await u.run(`READY.D.products.filter((p) => p.crmId === "A-1").map((p) => p.title)`);
		ok("вікно синхронізації: позначили обидва рядки про ту саму річ — товар один", same.length === 1, same);
		return u;
	},
	async function чернеткаБезНазви(br) { // ID у CRM і адресу вписали руками, а назву дали пізніше
		const t = await admin(br, { hash: "#/content/products/new" });
		const type = (id, v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); })(document.getElementById("${id}"))`, `document.getElementById("${id}")`);
		const first = () => t.run(`(({ id, title, slug, crmId }) => ({ id, title, slug, crmId }))(READY.D.products[0])`);
		const leave = async () => { await t.run(`(location.hash = "#/media", 1)`); await sleep(300); const p = await first(); await t.run(`(location.hash = "#/content/products/${p.id}", 1)`, `!document.querySelector(".editor")`); await type("f-title", "Фара ліва"); return first(); };
		await type("f-crm_id", "MY-777"); await type("f-slug", "moya-adresa");
		const own = await leave();
		ok("чернетка без назви: вписані руками ID і адреса лишаються, коли дали назву", own.title === "Фара ліва" && own.crmId === "MY-777" && own.slug === "moya-adresa", own);
		await t.run(`(location.hash = "#/content/products/new", 1)`); await type("f-price_uah", "5");
		const auto = await leave();
		ok("чернетка без назви: своїх не вписали — адреса й ID ідуть за назвою", auto.slug === "fara-liva" && auto.crmId === "fara-liva", auto);
		return t;
	},
	async function розмірБезНазви(br) { // назву розміру стерли: на сайті його вже немає
		const sized = (d) => { clothes(d); Object.assign(d.products[0], { sku: "T-1", variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n, price: null, sku: "", crmId: "", inStock: true })) }); };
		const t = await admin(br, { hash: `#/content/products/${product}`, mutate: sized }), N = `document.querySelectorAll("#sizes-field .size-row")[1].querySelector("input")`;
		const type = (v) => t.run(`((el) => { el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return document.getElementById("sizes-err").textContent; })(${N})`, N);
		const bad = await type(""), list = await t.run(`READY.validateSite().filter((x) => x.level === "error" && /рядок без назви/.test(x.msg)).length`), good = await type("L");
		ok("розмір без назви: видно під полем і в перевірці вмісту, а з назвою зауваження зникає", /є рядок без назви/.test(bad) && list === 1 && !good, [bad, list, good]);
		return t;
	},
	async function фотоПокинутоїФорми(br) { // фото ще вантажиться, а з форми нового товару пішли
		const t = await admin(br, { hash: "#/content/products/new" }), go = t.G.pause("PATCH /repos/me/crm/git/refs/heads/main"), zone = `document.querySelector('#main [data-drop="one"]')`;
		await t.run(`new Promise((r) => { const c = Object.assign(document.createElement("canvas"), { width: 40, height: 40 }); c.getContext("2d").fillRect(0, 0, 40, 40); c.toBlob((b) => { const dt = new DataTransfer(); dt.items.add(new File([b], "nova.png", { type: "image/png" })); ${zone}.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); r(1); }); })`, zone);
		await go.reached; await t.run(`(location.hash = "#/content/pages/new", 1)`); await t.run("1", `READY.S.draft?.col === "pages"`); go();
		const r = await t.run(`({ p: READY.D.products.find((p) => /nova/.test(p.image || "")), said: document.querySelector(".toast").textContent, form: READY.S.draft?.col })`, `/Фото завантажено/.test(document.querySelector(".toast")?.textContent)`);
		ok("фото з покинутої форми: товар із ним — у списку чернеткою, і це сказано; відкритої форми не зачеплено", r.p?.status === "draft" && r.p.title === "Без назви" && !r.p.isNew && /у списку «Товари», чернеткою/.test(r.said) && r.form === "pages", r);
		return t;
	},
	async function безПідключення(br) { // токен і репозиторій вписано, «Підключити GitHub» не натиснуто
		const t = await admin(br);
		await t.run(`(localStorage.clear(), localStorage.setItem("admin:home", ""), localStorage.setItem("admin:github:token", "t"), localStorage.setItem("admin:github", '{"repo":"me/new","branch":"main"}'), 1)`);
		t.G.create("me/new"); await t.open("index.html?x=1#/export");
		const said = await t.run(`READY.deployGitHub().then(() => document.querySelector(".toast").textContent)`, `typeof READY !== "undefined" && READY.Sites.key === ""`);
		ok("публікація без підключеного GitHub: сказано, що натиснути, і відкрито потрібний екран", /натисніть «Підключити GitHub»/.test(said) && (await t.run("location.hash")) === "#/settings/storage" && !t.G.log.some((x) => /me\/new/.test(x)), [said, t.G.log]);
		return t;
	},
	async function idЛишеТоварам(br) { // і меню «⋯», у якому обрали вже відкритий розділ
		const t = await admin(br, { hash: "#/content/pages/new" });
		const id = await t.run(`((el) => { el.value = "Про доставку"; el.dispatchEvent(new Event("input", { bubbles: true })); return [READY.S.draft.item.slug, READY.S.draft.item.crmId || ""]; })(document.getElementById("f-title"))`, `document.getElementById("f-title")`);
		ok("нова сторінка: адреса за назвою, а «ID у CRM» немає", id.join() === "pro-dostavku,", id);
		await t.run(`(location.hash = "#/settings", 1)`); await sleep(400); await t.run(`(document.querySelector('[data-act="user-menu"]').click(), 1)`);
		await t.run(`(document.querySelector('#dropdown a[href="#/settings"]').click(), 1)`, `document.getElementById("dropdown")`); await sleep(200);
		ok("меню «⋯»: обрали відкритий розділ — меню закрилося", !(await t.run(`!!document.getElementById("dropdown")`)) && (await t.run("location.hash")) === "#/settings");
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
