/*
 * Екран «Тема сайту»: справжня адмінка в Chrome — theme.js вантажиться лише при вході, кожна кнопка й поле екрана працюють.
 * Запуск: node tests/theme.mjs   (файли — з робочої папки; потрібен Google Chrome, шлях — CHROME)
 */
import { adminFiles, chrome, inPage, work } from "./chrome.mjs";

/** Виконується в сторінці адмінки; A — нутрощі її модуля. */
const scenario = async (A) => {
	const out = [], ok = (name, cond, more = "") => out.push([!!cond, name, cond ? "" : String(more)]);
	const { D, S } = A, T = D.theme;
	const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
	const go = (h) => { location.hash = h; A.render(); };
	const click = (s) => { const el = typeof s === "string" ? $(s) : s; if (!el) throw new Error("Немає " + s); el.click(); };
	const type = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
	const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); return !!f(); };
	const loaded = () => performance.getEntriesByType("resource").some((r) => r.name.endsWith("/theme.js"));
	const main = () => document.getElementById("main").textContent;
	const start = structuredClone(T);
	let answer = true, asked = 0;
	window.confirm = () => (asked++, answer);

	// ---------- модуль ----------
	ok("модуль: на старті не вантажиться", !A.theme() && !loaded());
	go("#/theme");
	ok("модуль: поки вантажиться — заглушка", main().includes("Завантаження"));
	ok("модуль: заголовок вкладки одразу", document.title.startsWith("Тема сайту"));
	go("#/content/pages");
	ok("модуль: завантажився після входу в розділ", await until(A.theme));
	ok("модуль: екран, на який пішли раніше, лишився", $("h1").textContent === "Сторінки", $("h1").textContent);
	go("#/theme");
	ok("екран: відкрився", $("h1")?.textContent === "Тема сайту" && $$(".color-table tbody tr").length === 11 && $$(".preset").length === 9);
	ok("екран: відкриття не міняє тему", JSON.stringify(T) === JSON.stringify(start) && !A.Store.dirty.base);

	// ---------- кольори ----------
	const hex = () => $('[data-hex="brandLight"]'), chip = () => $('input[type="color"][data-key="brandLight"]');
	type(hex(), "#12");
	ok("колір: неповний код не записується", T.brandLight === start.brandLight);
	type(hex(), "#123456");
	ok("колір: код записано, вибір кольору оновився", T.brandLight === "#123456" && chip().value === "#123456");
	ok("колір: стало незбереженим", A.Store.dirty.base);
	ok("колір: превʼю оновилося", $("#pv-Light .b").style.background === "rgb(18, 52, 86)", $("#pv-Light .b").style.background);
	ok("колір: потрапив у стилі сайту", /#123456/i.test(A.themeCSS(true)));
	type(chip(), "#654321");
	ok("колір: вибір оновлює код", T.brandLight === "#654321" && hex().value === "#654321");
	go("#/theme");
	type($('[data-hex="nightDark"]'), "#222222");
	const night = $('[data-act="color-reset"][data-key="night"]');
	ok("колір: «Скинути» й «змінено» — одразу після зміни", !night.disabled && !night.closest("tr").querySelector(".badge").hidden);
	click('[data-act="color-reset"][data-key="brand"]');
	ok("колір: скидання одного", T.brandLight === "" && T.brandDark === "" && hex().value === "#080706" && $('[data-act="color-reset"][data-key="brand"]').disabled);

	// ---------- палітра, пристрій, шапка й підвал ----------
	const colors = () => Object.fromEntries(Object.entries(T).filter(([k]) => /(Light|Dark)$/.test(k))), active = () => $$(".preset.active").map((b) => b.dataset.id).join();
	const mine = JSON.stringify(colors());
	ok("палітра: кольори, підібрані вручну, — жодна не активна", active() === "", active());
	answer = false; asked = 0; click('.preset[data-id="ocean"]');
	ok("палітра: відмова лишає свої кольори", asked === 1 && JSON.stringify(colors()) === mine);
	answer = true; click('.preset[data-id="ocean"]');
	ok("палітра: після згоди всі кольори нові", asked === 2 && active() === "ocean" && Object.values(colors()).length === 22 && Object.values(colors()).every((v) => /^#[0-9a-f]{6}$/.test(v)), JSON.stringify(colors()));
	ok("палітра: потрапила у стилі сайту", A.themeCSS(true).includes(`--color-brand: light-dark(${T.brandLight}, ${T.brandDark})`));
	const seen = new Set();
	for (const id of $$(".preset").map((b) => b.dataset.id)) {
		click(`.preset[data-id="${id}"]`);
		const low = $$(".contrast span[style*=danger]").map((x) => x.parentElement.textContent);
		ok(`палітра ${id}: активна, текст читається`, active() === id && $$(".contrast > div").length === 8 && !low.length, active() + " " + low);
		seen.add(JSON.stringify(colors()));
	}
	ok("палітри: усі різні, між готовими не перепитує", seen.size === 9 && asked === 2);
	click('.preset[data-id="default"]');
	ok("палітра стандартна: без своїх кольорів", Object.values(colors()).every((v) => !v) && !A.themeCSS(true).includes("--color-"));
	click('[data-act="device"][data-v="mobile"]');
	ok("пристрій: телефон", S.themeDevice === "mobile" && $("#pv-Light").classList.contains("pv-mobile"));
	click('[data-act="device"][data-v="desktop"]');
	ok("пристрій: комп'ютер", !$("#pv-Light").classList.contains("pv-mobile"));
	for (const [g, id] of [["header", "dark"], ["footer", "panel"]]) {
		click(`[data-act="choice"][data-group="${g}"][data-id="${id}"]`);
		ok(`${g}: обрано ${id}`, T[g + "Style"] === id && $(`[data-act="choice"][data-group="${g}"].active`).dataset.id === id);
	}

	// ---------- шрифт меню ----------
	const size = $('[aria-label="Розмір"]'), nav = () => $("#nav-sample").style;
	type(size, "16");
	ok("шрифт меню: розмір і зразок", T.fontSizeNav == 16 && nav().fontSize === "16px" && size.previousElementSibling.textContent === "Розмір: 16px", nav().fontSize);
	click(size.nextElementSibling);
	ok("шрифт меню: скидання розміру", !T.fontSizeNav);
	go("#/theme");
	ok("шрифт меню: зразок після повторного входу", nav().fontSize === "14.5px", nav().fontSize);

	// ---------- шрифти тексту й заголовків ----------
	const panel = (label) => $$("#main .panel").find((p) => p.querySelector(".font-sample") && p.querySelector("label").textContent === label);
	for (const [key, label] of [["Body", "Основний текст"], ["Display", "Великі заголовки"], ["Heading", "Малі заголовки"]]) {
		const css = () => new RegExp(`--font-${key.toLowerCase()}: ([^;]+);`).exec(A.themeCSS(true))?.[1] || "";
		const sel = () => panel(label).querySelector("select"), own = () => panel(label).querySelector("input"), sample = () => panel(label).querySelector(".font-sample").style.fontFamily;
		type(sel(), "mono");
		ok(`шрифт ${key}: вибір записано, на сайті й у зразку`, T["font" + key] === "mono" && css().includes("ui-monospace") && sample().includes("ui-monospace"), css() + " | " + sample());
		type(own(), "Inter, serif");
		ok(`шрифт ${key}: свій важливіший`, css() === "Inter, serif" && sample().includes("Inter"), css());
		type(own(), "");
		go("#/theme");
		ok(`шрифт ${key}: без свого — знову зі списку, вибір видно`, css().includes("ui-monospace") && sel().value === "mono");
		type(sel(), "");
		ok(`шрифт ${key}: за замовчуванням`, !css());
	}

	// ---------- меню «Ще» ----------
	asked = 0;
	const more = (act) => { click('[data-act="theme-more"]'); click(`#dropdown [data-act="${act}"]`); };
	type(hex(), "#123456");
	answer = false; more("theme-reset");
	ok("скинути все: відмова нічого не міняє", asked === 1 && T.brandLight === "#123456");
	answer = true; more("theme-reset");
	ok("скинути все: кольори порожні, решта лишилася", asked === 2 && !Object.keys(T).some((k) => /(Light|Dark)$/.test(k) && T[k]) && T.headerStyle === "dark");
	let file = null;
	const createURL = URL.createObjectURL;
	URL.createObjectURL = (b) => (file = b, createURL.call(URL, b));
	HTMLAnchorElement.prototype.click = function () {}; // самого файлу на диск не треба
	more("theme-export");
	URL.createObjectURL = createURL;
	ok("експорт: файл із поточною темою", file && JSON.stringify(JSON.parse(await file.text())) === JSON.stringify(T));
	const inputClick = HTMLInputElement.prototype.click;
	const pick = (text) => { HTMLInputElement.prototype.click = function () {
		if (this.type !== "file") return inputClick.call(this);
		const dt = new DataTransfer(); dt.items.add(new File([text], "theme.json", { type: "application/json" }));
		this.files = dt.files; this.dispatchEvent(new Event("change", { bubbles: true }));
	}; };
	pick('{"accentLight":"#abcdef"}'); more("theme-import");
	ok("імпорт: колір із файлу на екрані", await until(() => T.accentLight === "#abcdef" && $('[data-hex="accentLight"]').value === "#abcdef"));
	const before = JSON.stringify(T);
	pick("не json"); more("theme-import");
	ok("імпорт: чужий файл — повідомлення, тема ціла", await until(() => $$(".toast").some((t) => t.textContent.includes("Це не JSON теми"))) && JSON.stringify(T) === before);
	HTMLInputElement.prototype.click = inputClick;

	// ---------- справжні блоки ----------
	click('[data-act="theme-blocks"]');
	ok("справжні блоки: вікно з блоками", await until(() => $("#pv-frame")?.contentDocument?.querySelector(".page-blocks")?.children.length));
	click('#overlay [data-act="close"]');
	return out;
};
const TAIL = `globalThis.READY = { D, S, Store, render, themeCSS, theme: () => TH };`;

const br = await chrome();
let bad = 1;
try {
	const { value, errors } = await inPage(br, adminFiles(work, JSON.parse(work("base.json")), JSON.parse(work("components.json")), TAIL), "index.html", `(${scenario})(READY)`);
	for (const [x, name, more] of value) console.log(`${x ? "✓" : "✗"} ${name}${more ? `\n    ${more}` : ""}`);
	for (const e of errors) console.log("✗ помилка на сторінці: " + e);
	bad = value.filter(([x]) => !x).length + errors.length;
	console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${value.length}`);
} finally {
	await br.close();
}
process.exit(bad ? 1 : 0);
