/*
 * «Наповнення» (admin/fill.js): готовий набір за тематикою, пакет із файлів і ZIP, дописи з Instagram — разом із фото, категоріями, меню, CRM і публікацією;
 * і «Оновити всі сайти» (updateAllSites).
 *
 *   node tests/fill.mjs
 *
 * Справжня адмінка в Google Chrome, замість GitHub, CRM та Instagram — підробки в памʼяті: у мережу нічого не йде.
 */
import { deflateRawSync } from "node:zlib";
import { createRequire } from "node:module";
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";
import { gitHub } from "./github.mjs";

const sharp = createRequire(import.meta.url)("sharp");
const jpg = (background) => sharp({ create: { width: 60, height: 80, channels: 3, background } }).jpeg().toBuffer();
const PIC = { "A-1.jpg": await jpg("#a33"), "b-1.jpg": await jpg("#3a3"), "B-1-2.jpg": await jpg("#33a") };
const base = JSON.parse(work("base.json")), comp = work("components.json"), kinds = JSON.parse(work("kinds.json"));
/** Невеликий магазин одягу: одна категорія й один товар. */
function shop(title, github) {
	const d = structuredClone(base);
	Object.assign(d.site, { title, url: "https://b.test", crmUrl: "https://admin.test", orderApiUrl: "https://api.test/orders", logo: null, favicon: null });
	for (const k of Object.keys(d.site)) if (/media\//.test(JSON.stringify(d.site[k]))) d.site[k] = null; // логотип та іконки: файлів у підробці немає
	for (const [slug, list] of Object.entries(kinds[0].fields)) d.collections.find((c) => c.slug === slug).fields.push(...list.map(({ after, ...f }) => f));
	const cat = { ...d.categories[0], id: "C1", slug: "sukni", title: "Сукні", description: "", size_chart: "", image: null, status: "published", deleted: null };
	d.products = [{ id: "P1", slug: "stara", title: "Стара сукня", status: "draft", sku: "OLD-1", price: 100, currency: "UAH", category: "C1", description: "", image: null, gallery: [], active: true, inStock: true, crmId: "", updated: "2026-12-01T00:00:00Z", published: null, deleted: null }];
	d.categories = [cat]; d.media = []; d.revisions = {}; d.redirects = []; d.admin = { github };
	d.pages = d.pages.filter((p) => ["home", "footer", "cart", "product-template", "privacy"].includes(p.slug));
	d.menus = [{ name: "primary", label: "Верх", items: [{ label: "Каталог", url: "/shop", type: "custom", classes: "" }] }, { name: "footer_company", label: "Категорії", items: [] }];
	return d;
}
const GB = { repo: "me/site-b", branch: "main", dir: "", siteBranch: "main" }, GC = { repo: "me/site-c", branch: "main", dir: "", siteBranch: "main" }, BKEY = "me/site-b", CKEY = "me/site-c";
const B = shop("Магазин Б", GB), C = shop("Магазин В", GC);
const TAIL = `globalThis.READY = { D, S, Store, Sites, GH, CRM, loadFill, saveAll, deployGitHub, updateAllSites, validateSite, starterFiles, createGenerator };`;
const files = ((admin) => (f) => (f === "components.json" ? comp : admin(f)))(adminFiles(work, B, JSON.parse(comp), TAIL));
const LIST = JSON.stringify({ last: BKEY, list: [{ name: "Магазин Б", github: GB }, { name: "Магазин В", github: GC }] });

const out = [], ok = (name, x, more = "") => out.push([!!x, name, x ? "" : JSON.stringify(more)?.slice(0, 700)]);
async function tab(br, { path = `index.html?site=${BKEY}#/fill`, ig = null } = {}) {
	const G = gitHub();
	G.crmStore = true;
	G.create(BKEY, { "base.json": JSON.stringify(B), "components.json": comp }); G.create(CKEY, { "base.json": JSON.stringify(C), "components.json": comp });
	const t = await newTab(br, (f) => (f === "blank.html" ? "<!doctype html>" : files(f)), { net: async (q) => (ig && (await ig(q))) || G.net(q) });
	await t.open("blank.html");
	await t.run(`Object.entries(${JSON.stringify({ "admin:sites": LIST, "admin:github:token": "t" })}).forEach(([k, v]) => localStorage.setItem(k, v))`, 'location.pathname === "/blank.html"');
	await t.open(path);
	await t.run("(window.ASKED = [], window.confirm = (m) => (ASKED.push(m), true), 1)", `typeof READY !== "undefined" && READY.Sites.key === "${BKEY}"`);
	return Object.assign(t, { G });
}
const b64 = (b) => Buffer.from(b).toString("base64");
const fileJS = (list) => `[${list.map(([name, body, type = ""]) => `new File([Uint8Array.from(atob("${b64(body)}"), (c) => c.charCodeAt(0))], ${JSON.stringify(name)}, { type: "${type}" })`).join(",")}]`;
/** ZIP, як його робить провідник: стиснуті записи; назви — UTF-8 або кодування 866. */
function zip(list) {
	const local = [], central = [];
	let at = 0;
	for (const [name, body] of list) {
		const nb = Buffer.isBuffer(name) ? name : Buffer.from(name), z = deflateRawSync(body), h = Buffer.alloc(30), c = Buffer.alloc(46);
		h.writeUInt32LE(0x04034b50); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(body.length, 22); h.writeUInt16LE(nb.length, 26);
		c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(body.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(at, 42);
		local.push(h, nb, z); central.push(c, nb); at += 30 + nb.length + z.length;
	}
	const dir = Buffer.concat(central), e = Buffer.alloc(22);
	e.writeUInt32LE(0x06054b50); e.writeUInt16LE(list.length, 8); e.writeUInt16LE(list.length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16);
	return Buffer.concat([...local, dir, e]);
}
const CSV = Buffer.from(["sku;title;price;category;description;image;variants", "A-1;Сукня синя;500;Сукні;Гарна;A-1.jpg;S | M=550", "B-1;Шапка;200;Шапки;;;", "C-1;Без ціни;;Сукні;;;", "D-1;Шарф;90;Шапки;;nema.jpg;", "OLD-1;;150;;;;"].join("\r\n"));
const CATS = Buffer.from(["title;description;size_chart;menu", 'Шапки;Теплі шапки;"Розмір | Обхват, см\nS | 54";так'].join("\r\n"));
const text = `document.getElementById("main").innerText`;
/** Вписати в поле рядка пакета, як людина: через подію input. */
const type = (sku, label, value) => `((i) => { i.focus(); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event("input", { bubbles: true })); })(document.querySelector('tr[data-sku="${sku}"] [aria-label="${label}"]'))`;

const TESTS = [
	async function набір(br) {
		const t = await tab(br);
		await t.run(`(() => { const s = document.getElementById("fl-kind"); s.value = "clothes"; s.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`, `document.getElementById("fl-kind")`);
		const keys = await t.run(`[...document.querySelectorAll("[data-kit]")].map((x) => x.dataset.kit)`, `document.querySelector("[data-kit]")`);
		ok("набір: бракує описів, таблиці, категорій і сторінок; наявну категорію вдруге не пропонує", ["chart:C1", "desc:C1", "cat:vzuttia", "page:publichna-oferta", "page:obmin-i-povernennia", "page:yak-obraty-rozmir"].every((k) => keys.includes(k)) && !keys.includes("cat:sukni") && !keys.includes("fields"), keys);
		await t.run(`(document.querySelector('[data-kit="cat:aksesuary"]').click(), [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Додати позначене")).click(), 1)`);
		const d = await t.run(`({ c: READY.D.categories, p: READY.D.pages.map((p) => [p.slug, p.status]), dirty: READY.Store.dirtyAny, saved: READY.S.saving, bad: READY.validateSite().filter((x) => x.level === "error").map((x) => x.msg) })`);
		ok("набір: таблиця й опис — у наявній категорії, нові категорії — чернетки, зняте не додано", d.c[0].size_chart.includes("Груди") && d.c[0].description && d.c.length > 4 && d.c.slice(1).every((c) => c.status === "draft") && !d.c.some((c) => c.slug === "aksesuary"), d.c.map((c) => [c.slug, c.status]));
		const twice = await t.run(`(() => { for (const p of READY.D.pages) { if (p.slug === "publichna-oferta") Object.assign(p, { slug: "dohovir", title: "Договір публічної оферти" }); if (p.slug === "obmin-i-povernennia") Object.assign(p, { slug: "povernennya-tovaru", title: "Повернення товару" }); } location.hash = "#/"; return 1; })()`).then(() => t.run(`(location.hash = "#/fill", 1)`)).then(() => t.run(`[...document.querySelectorAll("[data-kit]")].map((x) => x.dataset.kit)`, `document.getElementById("fl-kind")`));
		ok("набір: оферту й повернення під іншою назвою вдруге не пропонує", twice.length && !twice.some((x) => /^page:/.test(x)), twice);
		ok("набір: сторінки — чернетки, помилок немає, нічого само не збереглося", d.p.some(([s, x]) => s === "obmin-i-povernennia" && x === "draft") && d.dirty && !d.bad.length && !t.G.log.length, [d.p, d.bad]);
		return t;
	},
	async function пакет(br) {
		const t = await tab(br);
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["products.csv", CSV], ["categories.csv", CATS], ...Object.entries(PIC).map(([n, b]) => [n, b, "image/jpeg"])])})).then(() => 1)`);
		const see = await t.run(text, `document.getElementById("fl-pack")`);
		ok("пакет: видно товари, нову категорію, відсутнє фото й товар без ціни", ["немає фото «nema.jpg»", "Без ціни: 1", "Виконати: 5 товарів", "оновити · OLD-1"].every((x) => see.includes(x)), see.slice(0, 1500));
		ok("пакет: до «Виконати» нічого не змінено", !(await t.run("READY.Store.dirtyAny")) && !t.G.log.length);
		await t.run(`(document.getElementById("fl-run").click(), 1)`);
		const log = await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`);
		const d = t.G.json(BKEY, "base.json"), by = (s) => d.products.find((p) => p.sku === s), hats = d.categories.find((c) => c.title === "Шапки"), own = t.G.files(BKEY);
		ok("пакет: товари створено, розміри з цінами", by("A-1")?.status === "published" && by("A-1").variants.map((v) => v.name + (v.price || "")).join() === "S,M550" && by("C-1")?.price == null && by("C-1")?.status === "published", [d.products.map((p) => [p.sku, p.status]), log]);
		ok("пакет: фото — за назвою й за артикулом, файли в репозиторії", /^media\/a-1\./.test(by("A-1").image) && /^media\/b-1\./.test(by("B-1").image) && by("B-1").gallery.length === 1 && d.media.length === 3 && d.media.every((m) => own.includes(m.src)), [by("B-1"), d.media.map((m) => m.src)]);
		ok("пакет: без фото, яке обіцяла таблиця, — чернетка; наявний товар лишився чернеткою з новою ціною", by("D-1")?.status === "draft" && by("OLD-1").price === 150 && by("OLD-1").status === "draft" && by("OLD-1").title === "Стара сукня", [by("D-1"), by("OLD-1")]);
		ok("пакет: категорія з описом, таблицею, обкладинкою з товару й пунктом меню", hats?.status === "published" && hats.description === "Теплі шапки" && hats.size_chart.includes("54") && hats.image === by("B-1").image && d.menus[1].items.map((x) => x.label).join() === "Шапки", [hats, d.menus[1]]);
		ok("пакет: у CRM пішли лише ці товари, ID збережено", by("A-1").variants.every((v) => v.crmId && v.crmLinked) && by("B-1").crmId && t.G.crm.some((r) => r.slug === by("B-1").crmId), [t.G.crm, log]);
		ok("пакет: сайт опубліковано, звіт на екрані", own.includes("shop/sukni/index.html") || own.some((f) => /shop\/suknia-synia\/index\.html$/.test(f)) && log.includes("Сайт опубліковано"), [own.filter((f) => /shop/.test(f)), log]);
		return t;
	},
	async function датаАкції(br) { // незрозуміла дата акції: зауваження видно, у наявного товару лишається його дата, новий — чернетка
		const t = await tab(br), csv = Buffer.from("sku;title;price;saleUntil\r\nOLD-1;;150;до 20 січня\r\nN-1;Новий;90;скоро\r\nN-2;Другий;90;31.01.27\r\n");
		await t.run(`(READY.D.products.find((p) => p.sku === "OLD-1").sale_until = "2027-03-03", READY.loadFill()).then((f) => f.openFiles(${fileJS([["products.csv", csv]])})).then(() => 1)`);
		const see = await t.run(text, `document.getElementById("fl-pack")`);
		ok("дата акції: незрозумілу видно до «Виконати»", see.includes("«до 20 січня» — не дата акції, лишиться нинішня") && see.includes("«скоро» — не дата акції"), see.slice(0, 900));
		await t.run(`(document.getElementById("fl-run").click(), 1)`);
		await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`);
		const got = await t.run(`READY.D.products.filter((p) => /^(OLD|N)-/.test(p.sku)).map((p) => [p.sku, p.status, p.price, p.sale_until || ""].join())`);
		ok("дата акції: наявна лишилась, новий товар без неї — чернетка, зрозумілу взято", got.join(" ") === "OLD-1,draft,150,2027-03-03 N-1,draft,90, N-2,published,90,2027-01-31", got);
		return t;
	},
	async function чужаТаблиця(br) { // категорія лише адресою, ціни лише в розмірах, назви файлів із macOS (NFD), викинутий товар із зауваженням
		const t = await tab(br);
		await t.run(`(READY.D.products.push({ ...structuredClone(READY.D.products[0]), id: "T1", slug: "vykynutyi", title: "Викинутий", sku: "TR-1", status: "published", published: "2026-12-01T00:00:00Z", deleted: "2026-12-02T00:00:00Z" }), 1)`);
		const csv = Buffer.from("sku;title;price;categorySlug;image;variants\r\nS-1;Плаття;500;vechirni;Фото й.jpg;\r\nS-2;У розмірах;;vechirni;;S=500 | M=600\r\nTR-1;Викинутий;100;;nema.jpg;\r\n"), cats = Buffer.from("title;slug;menu\r\nВечірні сукні;vechirni;так\r\n");
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["products.csv", csv], ["categories.csv", cats], ["Фото й.jpg".normalize("NFD"), PIC["A-1.jpg"], "image/jpeg"]])})).then(() => 1)`);
		const see = await t.run(text, `document.getElementById("fl-pack")`);
		ok("чужа таблиця: фото з macOS знайдено, ціни в розмірах — це ціни", !see.includes("немає фото «Фото") && !see.includes("Без ціни:"), see.slice(0, 900));
		await t.run(`(document.getElementById("fl-run").click(), 1)`);
		await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`);
		const got = await t.run(`[READY.D.categories.map((c) => [c.title, c.slug, c.status].join()), READY.D.products.filter((p) => /^(S|TR)-/.test(p.sku)).map((p) => [p.sku, p.status, READY.D.categories.find((c) => c.id === p.category)?.slug, !!p.image].join())]`);
		ok("чужа таблиця: категорія, названа адресою, одна", got[0].join(" | ") === "Сукні,sukni,published | Вечірні сукні,vechirni,published" && got[1].filter((x) => x.startsWith("S-")).join(" ") === "S-1,published,vechirni,true S-2,published,vechirni,false", got);
		ok("чужа таблиця: викинутий товар без фото повертається чернеткою, а не на сайт", got[1].some((x) => x.startsWith("TR-1,draft")), got);
		return t;
	},
	async function одрукУФото(br) {
		const t = await tab(br), live = (sku, o) => ({ id: sku, slug: sku.toLowerCase(), title: sku, status: "published", sku, price: 300, currency: "UAH", category: "C1", description: "", image: "https://x.test/a.jpg", gallery: [], active: true, inStock: true, crmId: "", updated: "2026-12-01T00:00:00Z", published: "2026-11-01T00:00:00Z", deleted: null, ...o });
		await t.run(`(READY.D.products.push(...${JSON.stringify([live("L-1"), live("L-2"), live("L-3")])}), 1)`);
		const csv = Buffer.from("sku;title;price;image;status\nL-1;;350;pomylka.jpg;\nL-2;;360;pomylka.jpg;published\nL-3;;370;;\nN-1;Новий;90;pomylka.jpg;published\n".replace(/\n/g, "\r\n"));
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["products.csv", csv]])})).then(() => 1)`);
		const see = await t.run(text, `document.getElementById("fl-pack")`);
		ok("одрук у назві фото: видно, що в наявного товару лишиться нинішнє", (see.match(/немає фото «pomylka\.jpg», лишиться нинішнє/g) || []).length === 2, see.slice(0, 900));
		await t.run(`(document.querySelector('[aria-label="Показати на сайті: L-3"]').click(), document.getElementById("fl-run").click(), 1)`);
		const log = await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`), got = await t.run(`READY.D.products.filter((p) => /^[LN]-/.test(p.sku)).map((p) => [p.sku, p.status, p.price, p.image].join())`);
		ok("одрук у назві фото не знімає товар із сайту; новий — чернетка, знятий руками — теж", got.join(" ") === "L-1,published,350,https://x.test/a.jpg L-2,published,360,https://x.test/a.jpg L-3,draft,370,https://x.test/a.jpg N-1,draft,90,", got);
		ok("у звіті — скільки знято з сайту", log.includes("знято з сайту 1") && log.includes("з нових чернеток 1"), log.slice(-600));
		return t;
	},
	async function архів(br) {
		const t = await tab(br), cp866 = Buffer.from([0xe2, 0xae, 0xa2, 0xa0, 0xe0, 0xeb]); // «товары» з Windows
		const z = zip([[Buffer.concat([cp866, Buffer.from(".csv")]), CSV], ["фото/A-1.jpg", PIC["A-1.jpg"]], ["__MACOSX/._A-1.jpg", Buffer.from("x")], ["readme.txt", Buffer.from("просто текст")]]);
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["p.zip", z]])})).then(() => 1)`);
		const p = await t.run(`({ n: READY.S.fill.pack?.rows.length, photos: READY.S.fill.pack?.photos.map((x) => [x.path, x.file.size]), checks: READY.S.fill.pack?.rows[0].checks })`);
		ok("ZIP: стиснуті таблиця й фото з теки, службове відкинуто", p.n === 5 && p.photos?.length === 1 && p.photos[0][0] === "фото/A-1.jpg" && p.photos[0][1] === PIC["A-1.jpg"].length && !p.checks.length, p);
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["bad.zip", Buffer.from("це не архів, а щось інше зовсім")]])})).then(() => 1)`);
		ok("ZIP: пошкоджений — пояснення, попередній пакет цілий", (await t.run(`document.querySelector(".toast").textContent`)).includes("це не ZIP") && (await t.run("READY.S.fill.pack.rows.length")) === 5);
		await t.run(`(READY.D.site.tagline = "x", READY.Store.touch("base"), document.getElementById("fl-run").click(), 1)`, `document.getElementById("fl-run")`);
		const said = await t.run(`[...document.querySelectorAll(".toast")].map((x) => x.textContent).join("|")`);
		ok("незбережені зміни: пакет не виконується", !(await t.run("!!READY.S.filling")) && !t.G.log.length && said.includes("незбережені зміни"), [said, t.G.log]);
		return t;
	},
	async function instagram(br) {
		const seen = [], posts = (n) => [{ id: "AAAAA" + n, url: `https://www.instagram.com/p/AAAAA${n}/`, caption: `Сукня з бантом ${n}\nРозміри: 92,98\nЦіна-${500 + n} грн`, pics: [`https://x.cdninstagram.com/${n}.jpg`, `https://x.cdninstagram.com/${n}-2.jpg`] }, { id: "BBBBB" + n, url: "", caption: "Графік роботи 10:00-19:00", pics: [] }];
		const t = await tab(br, { ig: ({ url }) => {
			if (url.pathname.startsWith("/api/messengers/instagram/media")) { seen.push(url.search); const more = url.searchParams.get("after"); return { body: JSON.stringify({ account: "shop", posts: posts(more ? 2 : 1), next: more ? "" : "c2" }) }; }
			if (url.host === "x.cdninstagram.com") return url.pathname === "/1-2.jpg" ? { fail: true } : { type: "image/jpeg", body: PIC["A-1.jpg"] };
			if (url.pathname === "/api/messengers/instagram/photo") { seen.push("photo"); return { type: "image/jpeg", body: PIC["b-1.jpg"] }; }
		} });
		await t.run(`READY.loadFill().then((f) => f.openIG()).then(() => 1)`);
		const one = await t.run(`READY.S.fill.pack.rows.map((x) => [x.r.sku, x.r.title, x.r.price, x.checks])`);
		ok("Instagram: допис став товаром, оголошення — ні", one.length === 1 && one[0][0] === "IG-AAAAA1" && one[0][2] === 501, one);
		await t.run(`(READY.S.fill.pack.rows[0].r.title = "Моя назва", READY.loadFill().then((f) => f.openIG(true)).then(() => 1))`);
		const two = await t.run(`READY.S.fill.pack.rows.map((x) => x.r.title)`);
		ok("Instagram: старіші дописи додано, виправлене лишилось", two.length === 2 && two[0] === "Моя назва" && seen.some((s) => s.includes("after=c2")), [two, seen]);
		await t.run(`(READY.S.fill.pack.rows.forEach((x) => (x.live = true)), document.getElementById("fl-run").click(), 1)`, `document.getElementById("fl-run")`);
		const log = await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`), d = t.G.json(BKEY, "base.json"), p = d.products.find((x) => x.sku === "IG-AAAAA1");
		ok("Instagram: товар із фото й галереєю; фото, яке браузер не взяв, — через CRM", p?.title === "Моя назва" && p.image && p.gallery.length === 1 && p.variants.length === 2 && seen.includes("photo"), [p, log]);
		await t.run(`(location.hash = "#/fill", READY.loadFill().then((f) => f.openIG()).then(() => 1))`);
		ok("Instagram: удруге ті самі дописи не пропонує", (await t.run("READY.S.fill.pack.rows.length")) === 0 && (await t.run("READY.S.fill.pack.notes.join()")).includes("уже на сайті товарів: 1"));
		return t;
	},
	async function правкиВТаблиці(br) {
		const t = await tab(br);
		await t.run(`(READY.D.categories.push({ ...READY.D.categories[0], id: "C2", slug: "shapky", title: "Шапки" }), READY.D.products[0].status = "published", 1)`);
		const csv = Buffer.from("sku;title;price;category;categorySlug\r\nOLD-1;Назва з файлу;150;Сукні;sukni\r\nA-1;Перший;10;Сукні;sukni\r\nA-2;Другий;5 грн;Сукні;sukni\r\nA-3;Третій;абв;Сукні;sukni\r\n");
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["products.csv", csv]])})).then(() => 1)`);
		const see = await t.run(text, `document.getElementById("fl-pack")`);
		ok("таблиця: рядок, який імпорт пропустить, видно до запуску, і в кнопці його немає", (see.match(/Рядок буде пропущено: ціна/g) || []).length === 2 && see.includes("ціна «5 грн» — не число") && see.includes("Виконати: 2 товари"), see.slice(0, 1200));
		await t.run(`(${type("A-2", "Ціна", "5")}, document.activeElement.blur(), 1)`);
		const fixed = await t.run(text, `document.getElementById("fl-run").textContent.includes("3 товари")`);
		ok("таблиця: виправлена ціна прибирає зауваження", (fixed.match(/Рядок буде пропущено/g) || []).length === 1, fixed.slice(0, 1200));
		await t.run(`(${type("OLD-1", "Назва", "Моя назва")}, ${type("OLD-1", "Категорія", "Шапки")}, ${type("A-2", "Категорія", "Шарфи")}, READY.S.fill.pack.rows.find((x) => x.r.sku === "A-1").on = false, document.getElementById("fl-run").click(), 1)`);
		const log = await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`), d = t.G.json(BKEY, "base.json"), of = (s) => { const p = d.products.find((x) => x.sku === s); return p && [p.title, p.price, d.categories.find((c) => c.id === p.category)?.title].join(); };
		ok("таблиця: вписані назва й категорія важливіші за файл, навіть із categorySlug", of("OLD-1") === "Моя назва,150,Шапки" && of("A-2") === "Другий,5,Шарфи" && !of("A-1"), [of("OLD-1"), of("A-2"), of("A-1")]);
		ok("таблиця: у звіті — номер рядка файлу, хоч частину рядків знято", log.includes("рядок 5: ціна «абв» — не число"), log);
		await t.run(`(location.hash = "#/fill", READY.loadFill().then((f) => f.openFiles(${fileJS([["products.csv", Buffer.from("sku;title;price\r\nOLD-1;Назва з файлу;160\r\n")]])})).then(() => 1))`);
		await t.run(`(document.getElementById("fl-run").click(), 1)`, `document.getElementById("fl-run")`);
		await t.run("1", `!READY.S.filling && !READY.S.fill.pack`);
		const kept = t.G.json(BKEY, "base.json").products.find((x) => x.sku === "OLD-1");
		ok("таблиця: назва, яку ніхто не правив, із файлу за артикулом не береться", kept.title === "Моя назва" && kept.price === 160, kept);
		return t;
	},
	async function фотоЗТек(br) {
		const t = await tab(br), csv = Buffer.from("sku;title;price;image\r\nA;Червона;1;red/1.jpg\r\nB;Синя;2;blue\\1.jpg\r\nOLD-1;;3;1.jpg\r\n100;Куртка;4;\r\n100-2;Шапка;5;\r\n");
		await t.run(`(Object.assign(READY.D.products[0], { status: "published", image: "https://x.test/a.jpg" }), 1)`);
		const z = zip([["pack/products.csv", csv], ["pack/red/1.jpg", PIC["A-1.jpg"]], ["pack/blue/1.jpg", PIC["b-1.jpg"]], ["pack/100.jpg", PIC["A-1.jpg"]], ["pack/100-2.jpg", PIC["b-1.jpg"]], ["pack/100-2-2.jpg", PIC["B-1-2.jpg"]], ["pack/100-3.jpg", PIC["B-1-2.jpg"]]]);
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["p.zip", z]])})).then(() => 1)`);
		const p = await t.run(`READY.S.fill.pack.rows.map((x) => ({ sku: x.r.sku, checks: x.checks, pics: [x.r.image, ...(x.r.gallery || "").split(" | ")].filter(Boolean).map((r) => READY.S.fill.pack.find(r).map((y) => y.path).join("+")) }))`), by = (s) => p.find((x) => x.sku === s);
		ok("фото: шлях від таблиці знаходить свою теку, хоч архів додав назву", by("A").pics.join() === "pack/red/1.jpg" && by("B").pics.join() === "pack/blue/1.jpg" && !by("A").checks.length && !by("B").checks.length, p);
		ok("фото: «100-2» — товар із таблиці, а не друге фото «100»", by("100").pics.join() === "pack/100.jpg,pack/100-3.jpg" && by("100-2").pics.join() === "pack/100-2.jpg,pack/100-2-2.jpg", p);
		ok("фото: однакові назви — зауваження, що лишиться нинішнє", by("OLD-1").checks.join() === "кілька фото з назвою «1.jpg», лишиться нинішнє", p);
		await t.run(`(document.getElementById("fl-run").click(), 1)`, `document.getElementById("fl-run")`);
		const log = await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`), old = t.G.json(BKEY, "base.json").products.find((x) => x.sku === "OLD-1");
		ok("фото: товар на сайті чужого фото навмання не отримує", old.image === "https://x.test/a.jpg" && old.price === 3 && old.status === "published", [old, log]);
		return t;
	},
	async function порожніКатегорії(br) {
		const t = await tab(br);
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["table.csv", Buffer.from("назва;категорія;опис;фото\r\nПлащ;Плащі;Довгий;\r\nШапка;Шапки;Тепла;nema.jpg\r\n")]])})).then(() => 1)`);
		const p = await t.run(`({ rows: READY.S.fill.pack.rows.map((x) => x.r.title), cats: READY.S.fill.pack.cats.map((c) => c.title) })`);
		ok("таблиця без ціни й артикула — товари, а не категорії", p.rows.join() === "Плащ,Шапка" && p.cats.join() === "Плащі,Шапки", p);
		const kit = (id) => t.run(`(() => { const s = document.getElementById("fl-kind"); s.value = "${id}"; s.dispatchEvent(new Event("input", { bubbles: true })); return READY.S.fill.pack.cats.find((c) => c.title === "Шапки"); })()`);
		const none = await kit(""), kids = await kit("kids"), want = kinds.find((k) => k.id === "kids").kit.categories.find((c) => c.title === "Шапки й аксесуари").description;
		ok("тематику обрано після пакета: опис із набору підставлено", !none.description && kids.description === want, [none, kids]);
		await t.run(`(READY.S.fill.pack.cats.find((c) => c.title === "Шапки").description = "Мій опис", 1)`);
		ok("тематику змінено: вписаний опис лишився", (await kit("clothes")).description === "Мій опис");
		await t.run(`(document.getElementById("fl-run").click(), 1)`);
		const log = await t.run(text, `!READY.S.filling && document.getElementById("fl-log")`), d = t.G.json(BKEY, "base.json"), c = (s) => d.categories.find((x) => x.title === s);
		ok("нова категорія без товарів на сайті — чернетка й не в меню, з товаром — на сайті", c("Шапки")?.status === "draft" && !c("Шапки").published && c("Плащі")?.status === "published" && c("Плащі").published && d.menus[1].items.map((x) => x.label).join() === "Плащі", [d.categories.map((x) => [x.title, x.status]), d.menus[1]]);
		ok("у звіті — які категорії лишились чернетками й чому", log.includes("лишились чернетками, у меню їх немає: Шапки") && log.includes("Категорії: нових 2"), log);
		return t;
	},
	async function старішіДописи(br) {
		const post = (n) => ({ id: "AAAAA" + n, url: "", caption: `Сукня з бантом ${n}\nРозміри: 92,98\nЦіна-${500 + n} грн`, pics: [`https://x.cdninstagram.com/${n}.jpg`] });
		let free = null;
		const t = await tab(br, { ig: async ({ url }) => {
			if (url.pathname.startsWith("/api/messengers/instagram/media")) {
				const more = url.searchParams.get("after");
				if (more) await new Promise((go) => (free = go));
				return { body: JSON.stringify({ account: "shop", posts: [post(more ? 2 : 1)], next: more ? "" : "c2" }) };
			}
			if (url.host === "x.cdninstagram.com") return { type: "image/jpeg", body: PIC["A-1.jpg"] };
		} });
		await t.run(`(READY.D.categories[0].title = "Інше", READY.D.categories[0].slug = "inshe", READY.loadFill().then((f) => f.openIG()).then(() => 1))`);
		ok("Instagram: мініатюри — із crossorigin", (await t.run(`document.querySelector("#fl-pack img.thumb")?.getAttribute("crossorigin")`)) === "anonymous");
		await t.run(`(Object.assign(READY.S.fill.pack.cats[0], { description: "Мій опис", inMenu: false }), READY.loadFill().then((f) => { window.MORE = f.openIG(true); }), 1)`);
		const off = await t.run(`document.getElementById("fl-run").disabled`, `READY.S.fill.loading`);
		await t.run(`READY.loadFill().then((f) => f.run()).then(() => 1)`);
		ok("Instagram: доки вантажаться дописи, пакет не виконується", off && !(await t.run("!!READY.S.filling")) && !t.G.log.length && (await t.run(`[...document.querySelectorAll(".toast")].map((x) => x.textContent).join("|")`)).includes("ще читаю дописи"), [off, t.G.log]);
		for (let i = 0; !free && i < 100; i++) await new Promise((go) => setTimeout(go, 50));
		free();
		const p = await t.run(`window.MORE.then(() => ({ rows: READY.S.fill.pack.rows.length, cats: READY.S.fill.pack.cats.map((c) => [c.title, c.description, c.inMenu].join()) }))`);
		ok("Instagram: «Старіші дописи» не стирають опис категорії й вибір «У меню»", p.rows === 2 && p.cats.join("|") === "Сукні,Мій опис,false", p);
		await t.run(`READY.loadFill().then((f) => f.openFiles(${fileJS([["products.csv", Buffer.from("sku;title;price;image\r\nA;Плащ;5;https://x.test/a.jpg\r\n")]])})).then(() => 1)`);
		ok("фото з чужого сайту: мініатюра не вимагає його дозволу", await t.run(`(() => { const i = document.querySelector("#fl-pack img.thumb"); return !!i && !i.hasAttribute("crossorigin"); })()`));
		return t;
	},
	async function видиМагазинів(br) {
		const t = await tab(br);
		for (const id of ["", ...kinds.map((k) => k.id)]) {
			const legal = JSON.parse(await t.run(`READY.starterFiles({ site: "Проба", tagline: "", now: "2026-12-23T12:00:00Z" }, READY.GH.cfg, [], "${id}").then((x) => x[0][1])`));
			ok(`новий сайт «${id || "без виду"}»: оферта й повернення — по одній чернетці`, !legal.legal && ["publichna-oferta", "obmin-i-povernennia"].every((s) => legal.pages.filter((p) => p.slug === s && p.status === "draft" && p.blocks[0].values.body.pt.length > 300).length === 1), legal.pages.map((p) => p.slug));
		}
		for (const { id } of kinds) {
			const d = JSON.parse(await t.run(`READY.starterFiles({ site: "Проба", tagline: "", now: "2026-12-23T12:00:00Z" }, READY.GH.cfg, [], "${id}").then((x) => x[0][1])`));
			const names = d.products.flatMap((p) => p.variants || []).map((v) => v.name), slugs = [...d.categories, ...d.pages].map((x) => x.slug), kit = d.categories.slice(1), chart = d.collections.find((c) => c.slug === "product_categories").fields.some((f) => f.slug === "size_chart");
			ok(`новий сайт «${id}»: категорії й сторінки набору — чернетки, адреси різні, розміри свої`, kit.length > 5 && kit.every((c) => c.status === "draft" && c.description && !!c.size_chart <= chart) && new Set(slugs).size === slugs.length && d.pages.some((p) => p.slug === "obmin-i-povernennia" && p.status === "draft") && (id !== "kids" || names.join() === "98,104,110,98,104,110") && (id !== "shoes" || names[0] === "37"), [slugs, names, kit.length]);
			const built = await t.run(`READY.starterFiles({ site: "Проба", tagline: "", now: "2026-12-23T12:00:00Z" }, READY.GH.cfg, [], "${id}").then((x) => READY.createGenerator(JSON.parse(x[0][1]), JSON.parse(x[1][1])).buildSite().map(([p]) => p))`);
			ok(`новий сайт «${id}»: збирається, чернеток набору на ньому немає`, built.includes("shop/index.html") && !built.some((p) => kit.some((c) => p.includes("/" + c.slug + "/")) || /^(obmin|publichna)/.test(p)), built);
		}
		return t;
	},
	async function оновитиВсі(br) {
		const t = await tab(br, { path: `index.html?site=${BKEY}#/sites` });
		const go = async () => { await t.run(`(document.querySelector('[data-act="sites-update"]').click(), 1)`, `document.querySelector('[data-act="sites-update"]:enabled')`); return t.run(`[...READY.S.siteUpdate].map(([k, u]) => [k, u.state, u.text])`, `READY.S.siteUpdate && !READY.S.updating`); };
		const first = await go();
		ok("усі сайти: ще не опубліковані не чіпає", first.every((x) => x[1] === "skip" && x[2].includes("ще не публікували")) && !t.G.files(CKEY).includes("index.html"), first);
		await t.run("READY.deployGitHub().then(() => 1)");
		t.G.write(BKEY, "index.html", '<main id="main" class="page-blocks">старий генератор'); // сайт зібрано колишньою версією
		const second = await go();
		ok("усі сайти: опублікований зібрано заново, інший пропущено", second[0][1] === "ok" && /оновлено файлів: [1-9]/.test(second[0][2]) && t.G.text(BKEY, "index.html").includes("Магазин Б") && second[1][1] === "skip", second);
		const third = await go();
		ok("усі сайти: удруге — без змін", third[0][1] === "ok" && third[0][2].includes("без змін"), third);
		ok("усі сайти: стан видно в списку, рамок не лишилось, відкритий сайт той самий", (await t.run(`document.querySelectorAll("[data-update]").length`)) === 2 && (await t.run(`document.querySelectorAll("iframe").length`)) === 0 && (await t.run(`JSON.parse(localStorage.getItem("admin:sites")).last`)) === BKEY);
		t.G.dates[BKEY] = "2026-12-21T10:00:00Z";
		await t.run(`(READY.D.site.tagline = "Ще думаю", READY.Store.touch("base"), READY.saveAll().then(() => 1))`);
		await t.run(`(localStorage.setItem("admin:site:${CKEY}:draft", JSON.stringify({ ts: 1, from: {}, base: READY.D })), 1)`);
		t.G.offline = false;
		const log = t.G.log.length, last = await go();
		ok("усі сайти: чернетку не чіпає", last[1][1] === "skip" && last[1][2].includes("незбережені") && !t.G.log.slice(log).some((x) => x.includes("site-c")), last);
		return t;
	},
];

const only = process.argv.slice(2), br = await chrome();
try {
	for (const test of TESTS.filter((x) => !only.length || only.includes(x.name))) try {
		const t = await test(br);
		for (const e of t.errors) ok(`${test.name}: помилка на сторінці`, false, e);
		await t.close();
	} catch (e) { ok(`${test.name}: обірвався`, false, e.message); }
	for (const [x, name, more] of out) console.log(`${x ? "✓" : "✗"} ${name}${more ? `\n    ${more}` : ""}`);
} finally { await br.close(); }
const bad = out.filter(([x]) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
