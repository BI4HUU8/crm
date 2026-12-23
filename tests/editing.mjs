/*
 * Правки в адмінці не псуються й не губляться: редактор тексту, перемалювання й збереження з фону, публікація, дата «Оновлено».
 * Також: дія з фото — один коміт, пошук товарів за номерами й категорією, бічна панель на телефоні, превʼю Google у темній темі.
 *
 *   node tests/editing.mjs [частина назви тесту …]   — без назв ідуть усі; кілька запусків із різними назвами можна вести водночас
 *
 * Справжня адмінка з робочої теки в Google Chrome, GitHub і склад CRM — підробка в памʼяті (github.mjs): у мережу нічого не йде.
 * Текст набирається справжніми клавішами, бо розмітку створює сам браузер.
 */
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";
import { gitHub } from "./github.mjs";

const base = JSON.parse(work("base.json")), comp = work("components.json");
const REPO = { repo: "me/crm", branch: "main", dir: "admin", siteRepo: "me/shop", siteBranch: "main", mirror: false };
const KEY = "me/crm/admin";
const data = () => {
	const d = structuredClone(base);
	Object.assign(d.site, { title: "Тест", crmUrl: "https://admin.test", orderApiUrl: "" });
	Object.assign(d, { revisions: {}, admin: { github: REPO } });
	d.products = d.products.filter((p) => !p.deleted).slice(0, 2);
	d.products.forEach((p, i) => Object.assign(p, { title: `Товар ${i + 1}`, price: 100, currency: "UAH", crmId: `t${i + 1}`, crmLinked: true, crmSeen: { name: `Товар ${i + 1}`, price_minor: 10000 }, inStock: true, updated: "2026-12-01T00:00:00.000Z" }));
	d.products.forEach((p) => delete p.crmPending);
	const pg = d.pages.find((p) => p.slug === "home");
	pg.blocks = [{ _type: "marketing_text", _key: "txt", values: { headline: "Заголовок", body: { pt: "Старий текст" } } }];
	return d;
};
const row = (slug, stock, o = {}) => ({ slug, name: `Товар ${slug.slice(1)}`, price_minor: 10000, stock, min_stock: 0, track: 1, ...o });
const TAIL = `globalThis.READY = { D, S, Store, Sites, CRM, crmAuto, crmAutoSync, saveAll, deployGitHub, buildSite, rteToHtml, rteToMd, modal, closeModal, rerender, uploadMedia, buildSizes, deleteMedia, refreshIcons };`;

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Адмінка з товарами; crm — рядки складу. t.G — підроблений GitHub, t.asked — питання confirm (відповідь — t.answer). */
async function admin(br, { hash = "#/", crm = [row("t1", 1), row("t2", 1)] } = {}) {
	const G = gitHub(), d = data();
	G.create("me/crm", { "admin/base.json": JSON.stringify(d), "admin/components.json": comp });
	G.create("me/shop", { "index.html": "старий сайт" });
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
		const k = { key, code: key === "Enter" ? "Enter" : `Key${key.toUpperCase()}`, windowsVirtualKeyCode: code, modifiers, ...(key === "Enter" ? { text: "\r" } : {}) };
		await t.send("Input.dispatchKeyEvent", { type: "keyDown", ...k, ...(modifiers === 2 ? { commands: [{ b: "bold", i: "italic", a: "selectAll" }[key]] } : modifiers === 8 && key === "Enter" ? { commands: ["insertLineBreak"] } : {}) });
		await t.send("Input.dispatchKeyEvent", { type: "keyUp", ...k });
	};
	return t;
}
const ENTER = ["Enter", 13], SOFT = ["Enter", 13, 8], BOLD = ["b", 66, 2], ITALIC = ["i", 73, 2], ALL = ["a", 65, 2];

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
		const gone = await commits("READY.deleteMedia(READY.D.media[1].id)");
		ok("фото: видалення з копіями — один коміт", gone === 1 && !/photo-2|photo-(800|300)-2/.test(media()), [gone, media()]);
		await t.run(`(READY.D.site.favicon = "media/photo.png", delete READY.D.site.icons, 1)`);
		const icons = await commits("READY.refreshIcons()");
		ok("фото: усі іконки сайту — один коміт", icons === 1 && t.G.files("me/crm").filter((f) => /photo-icon-\d+\.png/.test(f)).length === 4, icons);
		await t.run(`(window.fetch0 = window.fetch, window.fetch = (u, o) => String(u).includes("git/blobs") ? Promise.reject(new Error("немає мережі")) : fetch0(u, o), window.FILES_IN = [FILES_IN[1]], 1)`);
		const n = await t.run("READY.D.media.length"), fail = await commits("READY.uploadMedia()");
		ok("фото: не записалося — у медіатеці порожнього запису немає", fail === 0 && (await t.run("READY.D.media.length")) === n, fail);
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
