/*
 * Екран «Тема сайту»: справжня адмінка в Chrome — theme.js вантажиться лише при вході, кожна кнопка й поле екрана працюють,
 * кнопки сайту налаштовуються, «Скасувати» повертає кожну зміну, а шапка, підвал і «Попередній перегляд» — справжні: з назвою, меню й блоками цього сайту, у нинішніх кольорах.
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
	/** Відкрити вкладку екрана: рамки закритих вкладок не малюються. */
	const tab = (id) => click(`[data-act="theme-tab"][data-id="${id}"]`);
	const loaded = () => performance.getEntriesByType("resource").some((r) => r.name.endsWith("/theme.js"));
	const main = () => document.getElementById("main").textContent;
	const start = structuredClone(T);
	let answer = true, asked = 0, question = "";
	window.confirm = (m) => (asked++, (question = m), answer);

	// ---------- модуль ----------
	ok("модуль: на старті не вантажиться", !A.theme() && !loaded());
	go("#/theme");
	ok("модуль: поки вантажиться — заглушка", main().includes("Завантаження"));
	ok("модуль: заголовок вкладки одразу", document.title.startsWith("Тема сайту"));
	go("#/content/pages");
	ok("модуль: завантажився після входу в розділ", await until(A.theme));
	ok("модуль: екран, на який пішли раніше, лишився", $("h1").textContent === "Сторінки", $("h1").textContent);
	go("#/theme");
	ok("екран: відкрився", $("h1")?.textContent === "Тема сайту" && $$("#tab-colors .color-table tbody tr").length === 11 && $$(".preset").length === 9);
	const openTabs = () => $$(".theme-tab").filter((x) => !x.hidden).map((x) => x.id).join();
	ok("вкладки: відкрита одна, перша — шаблони", openTabs() === "tab-templates" && $$(".tab.active").map((x) => x.dataset.id).join() === "templates", openTabs());
	for (const id of $$('[data-act="theme-tab"]').map((x) => x.dataset.id)) {
		tab(id);
		ok(`вкладка ${id}: відкрилась, адреса своя`, openTabs() === "tab-" + id && location.hash === "#/theme/" + id && $("#tab-" + id).textContent.trim().length > 50, openTabs() + location.hash);
	}
	go("#/content/pages"); go("#/theme/fonts");
	ok("вкладки: за адресою відкривається потрібна", openTabs() === "tab-fonts", openTabs());
	go("#/theme");
	ok("вкладки: без назви в адресі — та, що була", openTabs() === "tab-fonts", openTabs());
	tab("header");
	ok("екран: відкриття не міняє тему", JSON.stringify(T) === JSON.stringify(start) && !A.Store.dirty.base);

	// ---------- справжній сайт у рамках ----------
	const frames = (part, id) => $$(`.site-view[data-part="${part}"]${id == null ? "" : `[data-id="${id}"]`}`).map((b) => b.firstElementChild.contentDocument);
	const labels = (m) => m.items.map((i) => i.label).filter(Boolean);
	const texts = (doc, s) => [...doc.querySelectorAll(s)].map((x) => x.textContent.trim());
	const has = (all, part) => part.every((x) => all.includes(x));
	const brand = (doc) => doc.querySelector(".nav__logo img")?.alt || doc.querySelector(".nav__logo")?.textContent.trim();
	const kinds = (part, s) => new Set(frames(part).map((d) => d.querySelector(s).className)).size;
	const top = D.menus.find((m) => m.name === "primary"), columns = D.menus.filter((m) => m !== top && labels(m).length);
	ok("рамки: чотири різні шапки з назвою і меню сайту", frames("header").length === 4 && kinds("header", ".site-header") === 4 && frames("header").every((d) => brand(d) === D.site.title && has(texts(d, ".nav__links a"), labels(top))), frames("header").map((d) => [brand(d), ...texts(d, ".nav__links a")].join()).join(" | "));
	ok("рамки: три різні підвали з меню сайту", columns.length && frames("footer").length === 3 && kinds("footer", ".site-footer") === 3 && frames("footer").every((d) => columns.every((m) => has(texts(d, ".footer__links a"), labels(m)))), frames("footer").map((d) => texts(d, ".footer__links a").join()).join(" | "));
	const home = D.pages.find((p) => p.slug === "home" && !p.deleted), heads = home.blocks.map((b) => b.values?.headline).filter(Boolean);
	ok("рамки: перегляд — головна цього сайту, світла й темна", heads.length && frames("site").length === 2 && frames("site").every((d) => heads.every((h) => d.querySelector("main").textContent.includes(h)) && d.querySelector(".site-header") && d.querySelector(".site-footer")) && frames("site").map((d) => d.documentElement.className).join() === "light,dark", heads.join());
	ok("рамки: намальованого не лишилось", !$$(".pv-site, .mock").length && !$("#theme-preview").textContent.includes("Logo"));
	const onScreen = () => $$(".site-view").filter((b) => b.clientWidth), fits = () => onScreen().every((b) => { const f = b.firstElementChild.getBoundingClientRect(); return b.clientHeight > 20 && Math.abs(f.width - b.clientWidth) < 2 && f.height >= b.clientHeight - 2; });
	ok("рамки: кожна рівно на своє місце", fits(), $$(".site-view").map((b) => [b.dataset.part, b.clientWidth, b.clientHeight, b.firstElementChild.style.transform].join(" ")).join(" | "));
	ok("рамки: без скриптів, Tab у них не заходить", onScreen().length === 9 && onScreen().map((b) => b.firstElementChild).every((f) => f.getAttribute("sandbox") === "allow-same-origin" && f.tabIndex === -1 && !f.contentDocument.querySelector("script") && f.contentDocument.body.inert));

	// ---------- кольори ----------
	const hex = () => $('[data-hex="brandLight"]'), chip = () => $('input[type="color"][data-key="brandLight"]');
	type(hex(), "#12");
	ok("колір: неповний код не записується", T.brandLight === start.brandLight);
	type(hex(), "#123456");
	ok("колір: код записано, вибір кольору оновився", T.brandLight === "#123456" && chip().value === "#123456");
	ok("колір: стало незбереженим", A.Store.dirty.base);
	const done = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); const typing = T.brandLight; el.dispatchEvent(new Event("change", { bubbles: true })); return typing; };
	const forms = [["#f00", "#ff0000"], ["0a0", "#00aa00"], ["ABCDEF", "#abcdef"], ["rgb(1, 2, 3)", "#010203"], ["navy", "#000080"]].map(([v, want]) => { const was = T.brandLight, typing = done(hex(), v); return [v, typing === was, T.brandLight === want && hex().value === want && chip().value === want]; });
	ok("колір: #f00, код без ґратки, rgb() і назва стають кольором, коли код дописано", forms.every(([, a, b]) => a && b), JSON.stringify(forms));
	const wrongs = ["червоненький", "#12", "#ff000080", "transparent", "currentcolor", "inherit", "var(--x)"].map((v) => { document.querySelector(".toast")?.remove(); done(hex(), v); return [v, T.brandLight === "#000080" && hex().value === "#000080" && !!document.querySelector(".toast.err")]; });
	ok("колір: не колір — пояснення, а в полі знову попередній", wrongs.every(([, x]) => x), JSON.stringify(wrongs));
	done(hex(), "");
	const standard = hex().value; // з components.json: власник його міняє, тож сюди не зашивати
	ok("колір: порожнє поле — стандартний колір", T.brandLight === "" && /^#[0-9a-f]{6}$/.test(hex().value), hex().value);
	type(hex(), "#123456");
	const cart = (doc) => doc.defaultView.getComputedStyle(doc.querySelector(".nav__cart-count")).backgroundColor;
	ok("колір: одразу на справжньому сайті в рамках", cart(frames("site")[0]) === "rgb(18, 52, 86)" && cart(frames("header", "solid")[0]) === "rgb(18, 52, 86)", cart(frames("site")[0]));
	ok("колір: потрапив у стилі сайту", /#123456/i.test(A.themeCSS(true)));
	type(chip(), "#654321");
	ok("колір: вибір оновлює код", T.brandLight === "#654321" && hex().value === "#654321");
	go("#/theme");
	type($('[data-hex="nightDark"]'), "#222222");
	const page = () => frames("site")[0].scrollingElement, rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
	page().scrollTo({ top: 300, behavior: "instant" });
	const night = $('[data-act="color-reset"][data-key="night"]');
	ok("колір: «Скинути» й «змінено» — одразу після зміни", !night.disabled && !night.closest("tr").querySelector(".badge").hidden);
	click('[data-act="color-reset"][data-key="brand"]');
	ok("колір: скидання одного", T.brandLight === "" && T.brandDark === "" && hex().value === standard && standard !== "#123456" && $('[data-act="color-reset"][data-key="brand"]').disabled);

	/** Вибір із кількох варіантів: усі значення поля; обрати одне. */
	const options = (key) => $$(`input[name="th-${key}"]`).map((x) => x.value), choose = (key, v) => click(`input[name="th-${key}"][value="${v}"]`);
	await new Promise((r) => setTimeout(r)); // hashchange від go() ще раз малює екран
	page().scrollTo({ top: 300, behavior: "instant" });
	choose("photoRatio", "portrait");
	ok("фото товарів: вертикальні — одразу в темі сайту", T.photoRatio === "portrait" && options("photoRatio").join() === ",portrait,auto");
	const shapes = (s) => [...frames("site")[0].querySelectorAll(".grid--tiles > li > article > .media")].every((x) => x.classList.contains(s));
	ok("фото товарів: вертикальні — одразу в перегляді, і він не стрибнув на початок", await until(() => shapes("ratio-4x5")) && page().scrollTop === 300, page().scrollTop);
	choose("photoRatio", "");
	choose("radius", "none");
	ok("кути: прямі — у стилях сайту", T.radius === "none" && A.themeCSS(true).includes("--radius: 0px"));
	choose("radius", "");

	// ---------- кнопки ----------
	tab("buttons");
	const sample = (mode = 0) => frames("buttons")[mode], look = (sel, prop, doc = sample()) => doc.defaultView.getComputedStyle(doc.querySelector(sel))[prop];
	const BIG = ".btn--lg:not(.btn--soft)", SOFT = ".btn--soft.btn--lg", MID = ".btn:not(.btn--lg, .btn--sm)", LITTLE = ".btn--sm:not(.btn--soft)";
	const buttonFields = Object.fromEntries(Object.entries(T).filter(([k]) => /^btn|Btn$/.test(k)));
	ok("кнопки: зразки в обох темах, із класами й написами сайту", frames("buttons").map((d) => d.documentElement.className).join() === "light,dark" && frames("buttons").every((d) => d.querySelectorAll(".btn").length === 7 && d.body.textContent.includes("Додати в кошик")) && fits());
	ok("кнопки: у зразках працює курсор, а Tab не заходить", frames("buttons").every((d) => !d.body.inert && [...d.querySelectorAll("button")].every((x) => x.tabIndex === -1)));
	ok("кнопки: без налаштувань зайвих правил на сайті немає", !A.themeCSS(true).includes(".btn"), A.themeCSS(true));
	const soon = (f) => until(f);
	for (const [key, v, sel, prop, want] of [
		["btnShape", "square", BIG, "borderRadius", "0px"], ["btnShape", "sm", SOFT, "borderRadius", "6px"], ["btnShape", "md", LITTLE, "borderRadius", "12px"],
		["btnSize", "lg", MID, "minHeight", "56px"], ["btnSize", "lg", BIG, "minHeight", "60px"], ["btnSize", "sm", LITTLE, "minHeight", "36px"],
		["btnStyle", "outline", BIG, "backgroundColor", "rgba(0, 0, 0, 0)"], ["btnStyle", "tint", BIG, "opacity", "1"],
		["btnSecond", "plain", SOFT, "boxShadow", "none"], ["btnSecond", "outline", SOFT, "backgroundColor", "rgba(0, 0, 0, 0)"],
	]) {
		choose(key, v);
		ok(`кнопки: ${key} = ${v} — видно на зразку`, T[key] === v && await soon(() => look(sel, prop) === want), look(sel, prop));
		choose(key, "");
		ok(`кнопки: ${key} — назад до стандартного`, T[key] === "" && !A.themeCSS(true).includes(".btn"));
	}
	choose("btnStyle", "outline");
	ok("кнопки: контур — напис кольору кнопок, головної й на темній панелі", await soon(() => look(BIG, "color") === rgb(hex().value)) && look(".bg-dark .btn", "color") === "rgb(255, 255, 255)", [look(BIG, "color"), hex().value, look(".bg-dark .btn", "color")].join());
	choose("btnShadow", "glow");
	ok("кнопки: контур і тінь разом", await soon(() => /inset.*20px -6px/.test(look(BIG, "boxShadow"))), look(BIG, "boxShadow"));
	ok("кнопки: тінь другої кнопки не чіпає", look(SOFT, "boxShadow") !== look(BIG, "boxShadow"));
	choose("btnStyle", ""); choose("btnShadow", "");
	const switchOf = (label) => $$("#tab-buttons .check-row").find((x) => x.textContent.includes(label)).querySelector("input");
	await soon(() => $("#solid-note").textContent.includes("зараз"));
	const solid = $("#solid-note").textContent;
	ok("кнопки: стандартно напівпрозора — і пояснення це каже", await soon(() => look(BIG, "opacity") === "0.8") && /зараз \d+\.\d:1, з повним кольором — \d+\.\d:1/.test(solid), solid);
	click(switchOf("Повний колір"));
	ok("кнопки: повний колір", T.btnSolid === true && await soon(() => look(BIG, "opacity") === "1") && $("#solid-note").textContent !== solid, [T.btnSolid, look(BIG, "opacity"), $("#solid-note").textContent].join());
	click(switchOf("Великі літери"));
	ok("кнопки: великі літери", await soon(() => look(MID, "textTransform") === "uppercase"));
	const label = $('[aria-label="Розмір напису"]');
	type(label, "16");
	ok("кнопки: розмір напису, мала — трохи дрібніша", T.fontSizeBtn === 16 && await soon(() => look(MID, "fontSize") === "16px" && look(LITTLE, "fontSize") === "14.88px"), look(LITTLE, "fontSize"));
	type($("#tab-buttons select"), "700");
	ok("кнопки: насиченість", T.fontWeightBtn === "700" && await soon(() => look(MID, "fontWeight") === "700"));
	choose("btnHover", "lift"); click(switchOf("на всю ширину"));
	ok("кнопки: рух під курсором і ширина на телефоні — у стилях сайту", /@media \(hover: hover\) \{\s*\.btn:hover[^{]*\{ translate: 0 -2px; \}/.test(A.themeCSS(true)) && /@media \(max-width: 640px\) \{\s*\.btn--lg \{ width: 100%; \}/.test(A.themeCSS(true)), A.themeCSS(true));
	click('[data-act="device"][data-v="mobile"]');
	const wide = () => { const b = sample().querySelector(BIG); return b.getBoundingClientRect().width / b.parentElement.getBoundingClientRect().width; };
	ok("кнопки: на телефоні великі — на всю ширину", sample().defaultView.innerWidth === 390 && wide() > 0.99 && fits(), sample().defaultView.innerWidth + " " + wide());
	click('[data-act="device"][data-v="desktop"]');
	ok("кнопки: на комп'ютері — ні", wide() < 0.6, wide());
	T.enabled = false;
	ok("кнопки: вимкнена тема їх не чіпає", !A.themeCSS(true).includes(".btn"));
	T.enabled = true;
	Object.assign(T, { btnShape: "x} * {display:none", btnStyle: "constructor", btnSize: "toString", fontSizeBtn: "9} *{display:none", fontWeightBtn: "7} *{display:none" });
	ok("кнопки: чуже значення в стилі не потрапляє", !/display:none|undefined|function|NaN/.test(A.themeCSS(true)), A.themeCSS(true));
	click('[data-act="btn-reset"]');
	ok("кнопки: «Повернути стандартні» прибирає всі правила, кольори лишає", !A.themeCSS(true).includes(".btn") && T.nightDark === "#222222" && openTabs() === "tab-buttons" && !switchOf("Великі літери").checked, A.themeCSS(true));
	for (const k of Object.keys(T)) if (/^btn|Btn$/.test(k)) delete T[k];
	Object.assign(T, buttonFields);

	const noteOf = (theme) => { const was = structuredClone(T); Object.assign(T, theme); go("#/theme/buttons"); const text = $("#solid-note").textContent; for (const k of Object.keys(T)) delete T[k]; Object.assign(T, was); go("#/theme/buttons"); return text; };
	const uneven = { bgLight: "#f5f5f7", brandLight: "#006edb", onBrandLight: "#ffffff", bgDark: "#000000", brandDark: "#0073e6", onBrandDark: "#ffffff" }; // напівпрозора гірша у світлій темі, суцільна — в темній
	ok("кнопки: контраст у поясненні — гірший із двох тем", noteOf({ ...uneven, btnSolid: true }) === "Контраст тексту на кнопці — 4.6:1." && noteOf({ ...uneven, btnSolid: false }).includes("зараз 3.6:1, з повним кольором — 4.6:1"), noteOf({ ...uneven, btnSolid: true }));

	// ---------- «Скасувати» ----------
	go("#/content/pages"); await new Promise((r) => setTimeout(r)); go("#/theme/buttons"); // з екрана пішли — знімки починаються спочатку
	const undo = $('[data-act="theme-undo"]'), undoOn = () => !$('[data-act="theme-undo"]').disabled, clean = JSON.stringify(T);
	ok("скасувати: спершу нема чого", undo.disabled);
	choose("btnShape", "square");
	ok("скасувати: після зміни — є", await until(undoOn));
	await new Promise((r) => setTimeout(r, 700));
	const one = JSON.stringify(T);
	tab("colors"); type($('[data-hex="accentLight"]'), "#111111"); type($('[data-hex="accentLight"]'), "#222222");
	click('[data-act="theme-undo"]');
	ok("скасувати: зміни поспіль — один крок", JSON.stringify(T) === one && $('[data-hex="accentLight"]').value !== "#222222" && undoOn() && openTabs() === "tab-colors", JSON.stringify(T));
	click('[data-act="theme-undo"]');
	ok("скасувати: повернулось початкове, більше нема чого", JSON.stringify(T) === clean && !undoOn(), JSON.stringify(T));
	ok("скасувати: перегляд теж попередній", !A.themeCSS(true).includes(".btn"));

	// ---------- палітра, пристрій, шапка й підвал ----------
	tab("colors");
	page().scrollTo({ top: 300, behavior: "instant" });
	const colors = () => Object.fromEntries(Object.entries(T).filter(([k]) => /(Light|Dark)$/.test(k))), active = () => $$(".preset.active").map((b) => b.dataset.id).join();
	const mine = JSON.stringify(colors());
	ok("палітра: кольори, підібрані вручну, — жодна не активна", active() === "", active());
	answer = false; asked = 0; click('.preset[data-id="ocean"]');
	ok("палітра: відмова лишає свої кольори", asked === 1 && JSON.stringify(colors()) === mine);
	answer = true; click('.preset[data-id="ocean"]');
	ok("палітра: після згоди всі кольори нові", asked === 2 && active() === "ocean" && Object.values(colors()).length === 22 && Object.values(colors()).every((v) => /^#[0-9a-f]{6}$/.test(v)), JSON.stringify(colors()));
	ok("палітра: поля кольорів показують її ж", $$("[data-act-input]").length === 52 && $$("[data-act-input]").every((x) => x.value === T[x.dataset.key]));
	ok("палітра: перегляд у нових кольорах і не стрибнув на початок", cart(frames("site")[0]) === rgb(T.brandLight) && page().scrollTop === 300, cart(frames("site")[0]) + " " + page().scrollTop);
	ok("палітра: потрапила у стилі сайту", A.themeCSS(true).includes(`--color-brand: light-dark(${T.brandLight}, ${T.brandDark})`));
	const seen = new Set();
	for (const id of $$(".preset").map((b) => b.dataset.id)) {
		click(`.preset[data-id="${id}"]`);
		const low = $$(".contrast span[style*=danger]").map((x) => x.parentElement.textContent);
		ok(`палітра ${id}: активна, текст читається`, active() === id && $$(".contrast > div").length === 8 && !low.length, active() + " " + low);
		seen.add(JSON.stringify(colors()));
	}
	ok("палітри: усі різні, між готовими не перепитує", seen.size === 9 && asked === 2);
	const own = (v) => { $("#own-color").value = v; click('[data-act="palette-own"]'); return $$(".contrast span[style*=danger]").map((x) => x.parentElement.textContent).join(); };
	for (const v of ["#7a1fa2", "#0057b7", "#ffd700", "#f97316", "#00e5ff", "#808080", "#000000", "#ffffff"]) {
		const low = own(v), full = Object.values(colors());
		ok(`палітра з ${v}: усі кольори є, текст читається`, full.length === 22 && full.every((x) => /^#[0-9a-f]{6}$/.test(x)) && !low && active() === "", low + JSON.stringify(colors()));
	}
	own("#0057b7");
	ok("палітра з власного кольору: сам він — на кнопках", T.brandLight === "#0057b7" && T.onBrandLight === "#ffffff" && hex().value === "#0057b7");
	own("#ffd700");
	ok("палітра з власного кольору: надто світлий — темнішає, і про це сказано", T.brandLight !== "#ffd700" && $(".toast").textContent.includes("затемнено"), T.brandLight);
	answer = true; click('.preset[data-id="default"]'); asked = 2;
	ok("палітра стандартна: без своїх кольорів", Object.values(colors()).every((v) => !v) && !A.themeCSS(true).includes("--color-"));
	// без своїх кольорів поля показують те, чим справді малює сайт: токени компонентів, а не числа, зашиті в коді адмінки
	const { THEME_TOKENS } = await import("./generator.js");
	const field = (key) => $(`[data-hex="${key}"]`).value;
	const real = (mode, prop) => {
		const d = frames("site")[mode === "Light" ? 0 : 1], el = d.createElement("i");
		el.style.color = `var(${prop})`;
		d.body.append(el);
		const c = d.defaultView.getComputedStyle(el).color;
		el.replaceWith();
		return c;
	};
	const wrong = () => Object.entries(THEME_TOKENS).flatMap(([k, prop]) => ["Light", "Dark"].filter((m) => rgb(field(k + m)) !== real(m, prop)).map((m) => `${k + m}: ${field(k + m)} — ${real(m, prop)}`)).join("; ");
	ok("типові кольори: у полях ті, що на сайті", $$("[data-hex]").length === 26 && !wrong(), wrong());
	type($('[data-hex="textLight"]'), "#123456");
	ok("типові кольори: кнопки без свого кольору — як текст, і поле це показує", hex().value === "#123456" && !wrong(), wrong());
	click('[data-act="color-reset"][data-key="text"]');
	const token = A.bs.tokens()["--color-accent"];
	A.bs.setToken("--color-accent", "light-dark(rgb(1 2 3), hsl(120 100% 25%))");
	go("#/theme");
	ok("типові кольори: змінений у «Компонентах» токен — уже тут", field("accentLight") === "#010203" && field("accentDark") === "#008000" && !wrong(), wrong());
	A.bs.setToken("--color-accent", token);
	go("#/theme");
	click('[data-act="device"][data-v="mobile"]');
	ok("пристрій: телефон", S.themeDevice === "mobile" && $("#pv-Light").classList.contains("pv-mobile"));
	const view = () => { const d = frames("site")[0], seen = (s) => d.querySelector(s).offsetWidth > 0; return [d.defaultView.innerWidth, seen(".nav__menu-btn"), seen(".nav__links")].join(); };
	ok("пристрій: у рамках — вигляд на телефоні", view() === "390,true,false" && fits(), view());
	click('[data-act="device"][data-v="desktop"]');
	ok("пристрій: комп'ютер", !$("#pv-Light").classList.contains("pv-mobile") && view() === "1200,false,true" && fits(), view());
	tab("header");
	for (const [g, id] of [["header", "dark"], ["footer", "panel"]]) {
		click(`[data-act="choice"][data-group="${g}"][data-id="${id}"]`);
		ok(`${g}: обрано ${id}`, T[g + "Style"] === id && $$(`[data-act="choice"][data-group="${g}"].active`).map((x) => x.dataset.id).join() === id && $(`.choice[data-group="${g}"][data-id="${id}"] .row-btn`).ariaPressed === "true");
		ok(`${g}: у перегляді одразу ${id}`, frames("site").every((d) => d.querySelector(".site-" + g).classList.contains(g + "--night")));
	}

	// ---------- міні-надменю ----------
	const strip = () => $$("#main .panel").find((p) => p.querySelector("h3")?.textContent === "Міні-надменю");
	const bars = () => [...frames("header"), ...frames("site")].map((d) => d.querySelector(".topbar")?.textContent.trim() || "");
	if (T.topbarEnabled) click(strip().querySelector("input"));
	ok("надменю: вимкнене — у рамках немає", bars().length === 6 && bars().every((x) => !x), bars().join("|"));
	click(strip().querySelector("input"));
	type(strip().querySelector(".field input"), "Щодня до 20:00");
	ok("надменю: набране — над кожною шапкою", await until(() => bars().every((x) => x.includes("Щодня до 20:00"))) && fits(), bars().join("|"));
	Object.assign(T, { topbarEnabled: start.topbarEnabled, topbarText: start.topbarText });
	go("#/theme");

	// ---------- шрифт меню ----------
	tab("fonts");
	const size = $('[aria-label="Розмір"]'), nav = () => $("#nav-sample").style;
	type(size, "16");
	ok("шрифт меню: розмір і зразок", T.fontSizeNav == 16 && nav().fontSize === "16px" && size.previousElementSibling.textContent === "Розмір: 16px", nav().fontSize);
	click(size.nextElementSibling);
	ok("шрифт меню: скидання розміру", !T.fontSizeNav);
	go("#/theme");
	ok("шрифт меню: зразок після повторного входу", nav().fontSize === "14.5px", nav().fontSize);

	// ---------- шрифти тексту й заголовків ----------
	ok("шрифти: зразки без тематики магазину", texts(document, ".font-sample").join() === "Зразок тексту,Зразок заголовка,Зразок заголовка", texts(document, ".font-sample").join());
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

	const weights = (label) => panel(label).querySelectorAll("select")[1], bodyWeight = () => { const d = frames("site")[0]; return d.defaultView.getComputedStyle(d.body).fontWeight; };
	ok("насиченість основного тексту: вибір діє", !weights("Основний текст").disabled && bodyWeight() === "400", bodyWeight());
	type(weights("Основний текст"), "300");
	ok("насиченість основного тексту: у стилях сайту і в перегляді", T.fontWeightBody === "300" && /body \{\s*font-weight: 300;/.test(A.themeCSS(true)) && await until(() => bodyWeight() === "300"), bodyWeight());
	T.fontWeightBody = "300} * {display:none";
	ok("насиченість основного тексту: чуже значення в стилі не потрапляє", !A.themeCSS(true).includes("display:none"));
	T.fontWeightBody = "";
	go("#/theme");
	type(panel("Основний текст").querySelector("select"), "mono");
	type(weights("Великі заголовки"), "700");
	const sampleOf = (label) => getComputedStyle(panel(label).querySelector(".font-sample > span")), onSite = (s) => { const d = frames("site")[0]; return d.defaultView.getComputedStyle(d.querySelector(s)); };
	ok("зразки шрифтів: малі заголовки й меню без свого шрифту — як основний текст, і на сайті так само", await until(() => onSite(".nav__links").fontFamily.includes("ui-monospace")) && [sampleOf("Малі заголовки"), getComputedStyle($("#nav-sample"))].every((x) => x.fontFamily === onSite(".nav__links").fontFamily), sampleOf("Малі заголовки").fontFamily);
	ok("зразки шрифтів: великі заголовки — шрифт і насиченість сайту", ["fontFamily", "fontWeight"].every((k) => sampleOf("Великі заголовки")[k] === onSite(".heading")[k]) && sampleOf("Великі заголовки").fontWeight === "700", sampleOf("Великі заголовки").fontFamily + " | " + onSite(".heading").fontFamily);
	type(weights("Великі заголовки"), "");
	type(panel("Основний текст").querySelector("select"), "");

	// ---------- свій вебшрифт ----------
	const URL_FONT = "https://fonts.googleapis.com/css2?family=Manrope:wght@400;700&display=swap", fontURL = () => $("#font-url"), fontBad = () => A.validateSite().some((x) => x.href === "#/theme/fonts");
	for (const [name, text] of [["адреса", URL_FONT], ["увесь код Google Fonts", `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${URL_FONT.replace("&", "&amp;")}" rel="stylesheet">`], ["@import", `@import url('${URL_FONT}');`]]) {
		type(fontURL(), ""); type(fontURL(), text);
		ok(`вебшрифт: ${name} — у темі й у полі сама адреса`, T.fontStylesheetUrl === URL_FONT && fontURL().value === URL_FONT && !fontBad(), T.fontStylesheetUrl);
	}
	for (const text of ["Manrope", "<link rel=stylesheet>", "javascript:alert(1)", "fonts.googleapis.com/css2?family=Manrope"]) {
		$$(".toast").forEach((x) => x.remove());
		type(fontURL(), text);
		ok(`вебшрифт: «${text}» — пояснення, а в темі попередній`, T.fontStylesheetUrl === URL_FONT && fontURL().value === URL_FONT && $(".toast.err")?.textContent.includes("не адреса вебшрифту"), T.fontStylesheetUrl);
	}
	T.fontStylesheetUrl = '<link href="x">';
	ok("вебшрифт: чуже значення в даних — помилка в перевірці сайту", fontBad());
	type(fontURL(), "");
	ok("вебшрифт: порожнє поле — без нього", T.fontStylesheetUrl === "" && !fontBad());
	go("#/theme");

	// ---------- готові дизайни ----------
	tab("designs");
	const list = await (await fetch("designs.json")).json(), all = list.flatMap((g) => g.items.map((d) => ({ ...d, look: { ...g.base, ...d.theme } })));
	const cardsOf = () => $$('[data-act="design"]'), picked = () => cardsOf().filter((x) => x.classList.contains("active")).map((x) => x.dataset.id).join();
	const uniq = (key) => new Set(all.map((d) => d[key])).size === all.length;
	ok("дизайни: усі з файлу, назви й адреси не повторюються", all.length >= 6 && cardsOf().map((x) => x.dataset.id).join() === all.map((d) => d.id).join() && uniq("id") && uniq("name"), cardsOf().length);
	const beforeAll = structuredClone(T), content = () => JSON.stringify([D.site, D.pages, D.products, D.categories, D.menus]), contentWas = content();
	Object.assign(T, { customCss: ".x { color: red; }", photoRatio: "portrait", topbarEnabled: true, topbarText: "Наш графік", topbarPhone: "+380 44 111 22 33", btnUppercase: true, navUppercase: true, enabled: false });
	go("#/theme/designs");
	const back = (doc) => doc.defaultView.getComputedStyle(doc.body).backgroundColor;
	ok("дизайни: зразки намальовано — назва сайту й товари у своїх кольорах", fits() && frames("design").length === all.length && frames("design").every((d, i) => d.querySelector("main h2").textContent === D.site.title && d.querySelectorAll("article").length > 0 && back(d) === rgb(all[i].look.bgLight)), frames("design").map(back).join());
	asked = 0;
	const looks = new Set(), mineNow = () => JSON.stringify(["customCss", "photoRatio", "topbarEnabled", "topbarText", "topbarPhone"].map((k) => T[k])), mineWas = mineNow();
	for (const d of all) {
		click(`[data-act="design"][data-id="${d.id}"]`);
		const lost = Object.entries(d.look).filter(([k, v]) => String(T[k]) !== String(v)).map(([k]) => k), low = $$(".contrast span[style*=danger]").map((x) => x.parentElement.textContent);
		ok(`дизайн ${d.id}: одним натисканням, без питань, усі його значення придатні`, picked() === d.id && !asked && !lost.length, [picked(), asked, ...lost].join());
		ok(`дизайн ${d.id}: текст читається у світлій і темній темі`, $$(".contrast > div").length === 8 && !low.length, low.join());
		ok(`дизайн ${d.id}: шапка й фон у перегляді його`, frames("site").every((f, i) => back(f) === rgb(d.look[i ? "bgDark" : "bgLight"])) && $(`.choice[data-group="header"][data-id="${d.look.headerStyle}"]`).classList.contains("active"));
		looks.add(A.themeCSS(true));
	}
	ok("дизайни: усі різні, зміст сайту й свої налаштування не зачеплено", looks.size === all.length && content() === contentWas && mineNow() === mineWas, mineNow());
	ok("дизайни: старе не домішується, вимкнена тема вмикається", T.btnUppercase === false && T.navUppercase === false && T.enabled === true);
	click('[data-act="theme-undo"]');
	ok("дизайни: «Скасувати» повертає попередній", picked() === all.at(-2).id, picked());
	tab("colors"); type($('[data-hex="accentLight"]'), "#123456"); tab("designs");
	ok("дизайни: колір підправили — «обрано» зникло", picked() === "" && cardsOf().every((x) => x.querySelector(".badge").hidden && x.querySelector(".row-btn").ariaPressed === "false"), picked());
	T.topbarStyle = "night"; go("#/theme/designs");
	ok("дизайни: смуга над шапкою у зразку — якою її зробить дизайн", frames("design").every((d, i) => d.querySelector(".topbar").classList.contains("topbar--" + all[i].look.topbarStyle)), frames("design").map((d) => d.querySelector(".topbar").className).join());
	// вимкнена тема: сайт стандартний, тож і контраст — стандартних кольорів
	const rates = () => $$(".contrast").map((x) => x.textContent).join(), hand = structuredClone(T);
	click('[data-act="design-plain"]'); const plainRates = rates();
	Object.assign(T, { textLight: "#ffffff", bgLight: "#fefefe", brandDark: "#111111", btnStyle: "tint", enabled: false }); go("#/theme/designs");
	ok("контраст: тему вимкнено — як у стандартного вигляду, який і показано", rates() === plainRates, rates());
	T.enabled = true; go("#/theme/designs");
	ok("контраст: увімкнено — за своїми кольорами", rates() !== plainRates && $("#pv-Light .contrast").textContent.includes("1.0:1 !"), rates());
	// від шаблону залежить і розмір фото в картках, а не лише стилі
	Object.assign(T, hand, { photoRatio: "" }); go("#/theme/templates");
	const bigPhotos = (d) => d.querySelectorAll(".grid--tiles > li > article img[srcset]").length > 0, drawnAs = () => Object.fromEntries($$('.choice[data-group="template"]').map((x) => [x.dataset.id, bigPhotos(x.querySelector("iframe").contentDocument)]));
	const withPhotos = D.products.some((p) => p.image && !p.deleted && p.status === "published" && D.media.find((m) => m.src === (p.image.image || p.image))?.sizes);
	const samplesWere = JSON.stringify(drawnAs());
	ok("шаблони: у зразках із великими фото — більші копії, в решти — малі", !withPhotos || samplesWere === JSON.stringify({ "": false, magazine: true, dense: false, list: false, gallery: true }), samplesWere);
	click('.choice[data-group="template"][data-id="gallery"]');
	ok("шаблони: обрали «Великі фото» — більші копії одразу й у перегляді, зразки ті самі", (!withPhotos || bigPhotos(frames("site")[0])) && JSON.stringify(drawnAs()) === samplesWere, JSON.stringify(drawnAs()));
	click('.choice[data-group="template"][data-id=""]');
	const goods = () => frames("site")[0].querySelector(".grid--tiles > li > article"), goodsLook = () => goods().ownerDocument.defaultView.getComputedStyle(goods());
	tab("shape"); choose("cardStyle", "flat");
	ok("картки: плоскі — товар на своєму тлі, без тіні", await until(() => goodsLook().boxShadow === "none" && goodsLook().backgroundColor === rgb(T.sunkenLight)), goodsLook().boxShadow);
	choose("cardStyle", "line");
	ok("картки: тонка рамка", await until(() => goodsLook().boxShadow.endsWith("0px 0px 0px 1px")), goodsLook().boxShadow);
	choose("cardStyle", "");
	ok("картки: стандартні — зайвих правил немає", !A.themeCSS(true).includes(".card") && !A.themeCSS(true).includes("article"));
	T.cardStyle = "constructor";
	ok("картки: чуже значення в стилі не потрапляє", !A.themeCSS(true).includes("function") && !A.themeCSS(true).includes("undefined"));
	T.cardStyle = "";
	tab("designs"); click('[data-act="design-plain"]');
	ok("дизайни: стандартний вигляд — своїх правил теми немає", picked() === "" && A.themeCSS(true).trim() === T.customCss && T.headerStyle === "glass" && T.footerStyle === "columns", A.themeCSS(true));
	for (const k of Object.keys(T)) delete T[k];
	Object.assign(T, beforeAll);
	$$(".toast").forEach((x) => x.remove());
	go("#/theme/fonts");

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
	pick('{"headerStyle":"solid"}'); more("theme-import");
	ok("імпорт: «обрано» — шапка з файлу", await until(() => $('.choice[data-group="header"].active')?.dataset.id === "solid") && frames("site").every((d) => d.querySelector(".site-header").classList.contains("header--solid")));
	// файл з іншого сайту, з іншої версії або зовсім не тема
	const toasts = () => $$(".toast").map((t) => t.textContent.trim()).join(" | "), clear = () => $$(".toast").forEach((t) => t.remove());
	const give = async (x) => { clear(); asked = 0; question = ""; pick(typeof x === "string" ? x : JSON.stringify(x)); more("theme-import"); await until(() => $(".toast")); return toasts(); };
	const whole = structuredClone(T);
	for (const [name, x] of [["base.json", D], ["товар", D.products[0]], ["список", [1, 2]], ["число", 5], ["null", null], ["порожній", {}], ["одна спільна назва серед чужих", { name: "x", version: 1, scripts: {}, enabled: true }], ["лише непридатні значення", { brandLight: 5, radius: "велике" }]])
		ok(`імпорт: ${name} — не тема, нічого не змінено`, (await give(x)).includes("не файл теми") && JSON.stringify(T) === JSON.stringify(whole) && !asked, toasts());
	const mixed = await give({ brandLight: "rgb(10, 20, 30)", brandDark: "не колір", bgLight: "rgba(0,0,0,.5)", headerStyle: "космос", footerStyle: "panel", wideWidth: 99999, fontSizeBase: "16", glows: "так", fontNav: "mono", fontWeightNav: 500, fontStylesheetUrl: "javascript:alert(1)", products: [1] });
	ok("імпорт: придатне взято", T.brandLight === "#0a141e" && T.footerStyle === "panel" && T.fontSizeBase === 16 && T.fontNav === "mono" && T.fontWeightNav === "500", JSON.stringify(T));
	ok("імпорт: непридатне й чуже — ні, а повідомлення каже, що саме", ["brandDark", "bgLight", "headerStyle", "wideWidth", "glows", "fontStylesheetUrl"].every((k) => T[k] === whole[k]) && !("products" in T) && /Не взято.*\(6\): brandDark, bgLight/.test(mixed), mixed);
	const starter = await (await fetch("starter.json")).json();
	for (const [name, x] of [["цього сайту", whole], ["нового сайту", starter.theme], ["як була", whole]]) {
		const note = await give(x);
		ok(`імпорт: ціла тема (${name}) стає без зауважень`, note === "Тему імпортовано" && Object.keys(x).every((k) => /^topbar(Text|Phone|Email|Address|Links)$/.test(k) || String(T[k] ?? "") === String(x[k] ?? "")), note + JSON.stringify(T));
	}
	// тема зі старішого сайту: полів, яких тоді не було, у файлі немає — там вони були стандартними
	const older = Object.fromEntries(Object.entries(starter.theme).filter(([k]) => !["cardStyle", "btnShape", "fontPlain", "glows"].includes(k)));
	Object.assign(T, { cardStyle: "flat", btnShape: "square", fontPlain: true, glows: false, photoRatio: "portrait", templateStyle: "list", customCss: ".mine {}", topbarText: "Наш графік" });
	delete older.customCss;
	await give(older);
	ok("імпорт: ціла тема без новіших полів — вони стандартні, а не з попередньої теми", [T.cardStyle, T.btnShape, T.fontPlain, T.glows, T.photoRatio, T.templateStyle].join() === ",,false,true,,", JSON.stringify(T));
	ok("імпорт: свій CSS і контакти, яких у файлі немає, лишилися", T.customCss === ".mine {}" && T.topbarText === "Наш графік");
	Object.assign(T, { cardStyle: "flat", photoRatio: "portrait" });
	await give({ accentLight: "#abcdef", radius: "sm" });
	ok("імпорт: кілька полів — правка, решта теми ціла", T.accentLight === "#abcdef" && T.radius === "sm" && T.cardStyle === "flat" && T.photoRatio === "portrait");
	await give(whole);
	Object.assign(T, { customCss: whole.customCss, topbarText: whole.topbarText, photoRatio: whole.photoRatio ?? "", templateStyle: whole.templateStyle ?? "" });
	// контакти в міні-надменю — не вигляд: з темою іншого сайту самі не переходять
	Object.assign(T, { topbarEnabled: true, topbarPhone: "+380 44 111 22 33", topbarText: "Наш графік" });
	const alien = { headerStyle: "glass", topbarPhone: "+380 99 000 00 00", topbarAddress: "Львів", topbarText: "" };
	answer = false; let note = await give(alien);
	ok("імпорт: чужі контакти — питання, відмова лишає свої, решта теми стає", asked === 1 && question.includes("Телефон: +380 99 000 00 00") && T.topbarPhone === "+380 44 111 22 33" && !T.topbarAddress && T.topbarText === "Наш графік" && T.headerStyle === "glass" && note.includes("лишився свій"), question + note);
	answer = true; await give(alien);
	ok("імпорт: чужі контакти — на згоду стають", asked === 1 && T.topbarPhone === "+380 99 000 00 00" && T.topbarAddress === "Львів", JSON.stringify([asked, T.topbarPhone]));
	await give({ headerStyle: "solid", topbarPhone: "", topbarText: "" });
	ok("імпорт: порожні контакти файлу своїх не стирають і нічого не питають", !asked && T.topbarPhone === "+380 99 000 00 00", T.topbarPhone);
	for (const k of Object.keys(T)) delete T[k];
	Object.assign(T, whole); go("#/theme"); clear();
	HTMLInputElement.prototype.click = inputClick;

	// ---------- інший сайт: інша назва, без логотипа й головної ----------
	const was = { title: D.site.title, logo: D.site.logo };
	Object.assign(D.site, { title: "Інша назва", logo: null }); home.status = "draft"; go("#/theme/header");
	ok("рамки: без логотипа — назва словами", frames("header").every((d) => brand(d) === "Інша назва" && !d.querySelector(".nav__logo img")), frames("header").map(brand).join());
	ok("рамки: без головної — те, що сайт покаже замість неї", frames("site").every((d) => d.querySelector("main > *")), frames("site").map((d) => d.querySelector("main").innerHTML.length).join());

	// ---------- на весь екран і зразки блоків ----------
	click('[data-act="theme-zoom"]');
	const big = () => $("#pv-frame")?.contentDocument;
	ok("на весь екран: та сама головна", await until(() => big()?.querySelector(".site-header")) && brand(big()) === "Інша назва" && !!big().querySelector("main > *") && !!big().querySelector(".site-footer"));
	type($("#pv-scheme"), "dark");
	ok("на весь екран: темна тема", big().documentElement.className === "dark");
	click('#overlay [data-act="close"]');
	Object.assign(D.site, was); home.status = "published";
	click('[data-act="theme-blocks"]');
	ok("зразки блоків: вікно з блоками", await until(() => $("#pv-frame")?.contentDocument?.querySelector(".page-blocks")?.children.length));
	click('#overlay [data-act="close"]');

	// ---------- «Компоненти» вимкнено ----------
	go("#/content/pages"); go("#/components/tokens");
	ok("компоненти: у меню й на екранах посилань немає", !$$('.nav a[href^="#/components"]').length && !JSON.stringify(A.validateSite()).includes("#/components"));
	ok("компоненти: стара адреса веде до теми", await until(() => location.hash.startsWith("#/theme") && $("h1")?.textContent === "Тема сайту"), location.hash);
	return out;
};
const TAIL = `globalThis.READY = { D, S, bs, Store, render, themeCSS, validateSite, theme: () => TH };`;

const base = JSON.parse(work("base.json"));
base.theme = JSON.parse(work("starter.json")).theme; // вигляд магазину власник міняє, а тест починає зі стандартного

const br = await chrome();
let bad = 1;
try {
	const { value, errors } = await inPage(br, adminFiles(work, base, JSON.parse(work("components.json")), TAIL), "index.html", `(${scenario})(READY)`);
	for (const [x, name, more] of value) console.log(`${x ? "✓" : "✗"} ${name}${more ? `\n    ${more}` : ""}`);
	for (const e of errors) console.log("✗ помилка на сторінці: " + e);
	bad = value.filter(([x]) => !x).length + errors.length;
	console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${value.length}`);
} finally {
	await br.close();
}
process.exit(bad ? 1 : 0);
