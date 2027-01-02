/*
 * theme.js — екран адмінки «Тема сайту», вкладки: шаблони (розкладка сторінок, templates.js), готові дизайни, кольори й палітри, кнопки, шрифти, шапка й підвал, форма, додатково. Поруч — перегляд:
 * справжні шапка, головна й підвал сайту в рамках (розмітку дає generator.js, рамку малює renderFrame з index.html).
 * Підвантажується з index.html (loadTheme) при першому вході в «Тему сайту»; стилі теми для сайту збирає generator.js.
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadTheme.
 */
import { FONT_STACKS, SITE_CSS, THEME_TOKENS, esc, has } from "./generator.js";
import { TEMPLATES, templateOf } from "./templates.js";

export default function initTheme(ctx) {
	const {
		designs, D, S, Store, ic, bind, pick, sw, toast, rerender, dropdown, closeDropdown, downloadFile, pickFiles, openBlocksPreview,
		C, bs, renderFrame, frameFont, openPreview, themeCSS, themeDecls, siteHeader, siteFooter, homeBody, renderBlocks, shopProducts, resetTheme, siteText,
	} = ctx;

	/** Вкладки екрана: [назва в адресі #/theme/…, підпис]. */
	const TABS = [["templates", "Шаблони"], ["designs", "Дизайни"], ["colors", "Кольори"], ["buttons", "Кнопки"], ["fonts", "Шрифти"], ["header", "Шапка й підвал"], ["shape", "Форма"], ["more", "Додатково"]];

	const COLORS = [
		["bg", "Фон сторінки"],
		["surface", "Фон карток і меню"],
		["sunken", "Фон панелей та іконок"],
		["text", "Основний текст"],
		["textSecondary", "Другорядний текст (вступи, меню)"],
		["muted", "Приглушений текст (підписи, дати)"],
		["brand", "Колір кнопок і посилань"],
		["onBrand", "Текст на кнопках"],
		["accent", "Акцент (дрібні деталі)"],
		["night", "Темні панелі (цифри, заклик до дії)"],
		["onNight", "Текст на темних панелях"],
	];
	/* Варіанти полів — для екрана й для перевірки файлу теми (THEME_FIELDS): [значення, назва, опис] */
	const HEADERS = [["glass", "Скляна плаваюча капсула (стандарт)", "Напівпрозора, прилипає зверху з відступом"], ["solid", "Суцільна смуга на всю ширину", "Біла смуга від краю до краю, з тінню"], ["minimal", "Мінімальний, напівпрозорий з розмиттям", "Смуга на всю ширину, фон 50% прозорості з розмиттям, прилипає зверху"], ["dark", "Темна капсула", "Капсула кольору темних панелей"]];
	const FOOTERS = [["columns", "Колонки з великим логотипом (стандарт)", "Логотип, колонки меню і великий напис внизу"], ["simple", "Простий, в один рядок по центру", "Усе по центру, без заголовків колонок і великого напису"], ["panel", "Темна панель", "Заокруглена темна панель з відступом від країв"]];
	const BAR_STYLES = [["sunken", "Світла смуга"], ["plain", "Прозора"], ["night", "Темна"], ["brand", "Колір кнопок"]];
	const LAYOUTS = TEMPLATES.map((x) => [x.id, x.name, x.note]);
	const RADII = [["", "Стандартні"], ["none", "Прямі кути"], ["sm", "Малі"], ["lg", "Великі"]];
	const PHOTOS = [["", "Квадратні"], ["portrait", "Вертикальні, 4:5"], ["auto", "Як саме фото"]];
	const SPACES = [["", "Стандартно"], ["compact", "Компактно"], ["spacious", "Просторо"]];
	const CARDS = [["", "Рамка й тінь"], ["soft", "Мʼяка тінь"], ["flat", "Плоскі, без тіні"], ["line", "Тонка рамка"]]; // стилі — CARD_STYLES у generator.js
	/* Кнопки: стилі для цих значень — buttonCSS у generator.js */
	const BUTTONS = {
		btnStyle: [["", "Заливка"], ["outline", "Контур"], ["tint", "Світлий тон"]],
		btnSecond: [["", "Біла з тінню"], ["outline", "Контур"], ["sunken", "Сіра"], ["plain", "Лише текст"]],
		btnShape: [["", "Капсула"], ["md", "Заокруглена"], ["sm", "Трохи заокруглена"], ["square", "Прямокутна"]],
		btnSize: [["sm", "Компактна"], ["", "Звичайна"], ["lg", "Велика"]],
		btnShadow: [["", "Без тіні"], ["soft", "Легка"], ["glow", "Кольорова"]],
		btnHover: [["", "Лише колір"], ["lift", "Підіймається"], ["grow", "Збільшується"]],
	};
	const BUTTON_FLAGS = ["btnSolid", "btnUppercase", "btnWide"];
	/** Стандартні кнопки: усі їхні поля порожні. Кольори сюди не входять — вони спільні з рештою сайту. */
	const plainButtons = () => ({ ...Object.fromEntries(Object.keys(BUTTONS).map((k) => [k, ""])), ...Object.fromEntries(BUTTON_FLAGS.map((k) => [k, false])), fontWeightBtn: "", fontSizeBtn: 0 });
	const WEIGHTS = [["", "За замовчуванням"], ["300", "300 — тонкий"], ["400", "400 — звичайний"], ["500", "500 — середній"], ["600", "600 — напівжирний"], ["700", "700 — жирний"]];
	const RANGES = { fontSizeBase: [17, 14, 20, 1], fontSizeNav: [14.5, 12, 18, 0.5], fontSizeBtn: [12.75, 11, 20, 0.25], wideWidth: [1200, 960, 1600, 20] }; // типово, від, до, крок
	/** Піксель, на якому браузер показує, що за колір вийшов. */
	const px = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
	/** Непрозорий колір у будь-якому записі CSS → #rrggbb; "" — не колір або прозорий. */
	function toHex(color) {
		const seen = ["#000", "#fff"].map((start) => { // незрозумілий запис fillStyle пропускає — тоді лишається те, з чого почали
			px.clearRect(0, 0, 1, 1);
			px.fillStyle = start;
			px.fillStyle = color;
			px.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = px.getImageData(0, 0, 1, 1).data;
			return a === 255 ? "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("") : "";
		});
		return seen[0] === seen[1] ? seen[0] : "";
	}
	/** Кольори, якими малює сайт: токени компонентів, поверх них decls (themeDecls). { bgLight: "#ffffff", bgDark: "#0c0b0a", … }.
	 * Рахує браузер: у токені може бути будь-який запис кольору й посилання на інший токен. */
	function siteColors(decls = {}) {
		const out = {}, el = document.body.appendChild(document.createElement("i"));
		for (const [k, v] of Object.entries({ ...bs.tokens(), ...decls })) el.style.setProperty(k, v);
		for (const mode of ["Light", "Dark"]) {
			el.style.colorScheme = mode.toLowerCase();
			for (const [k] of COLORS) {
				el.style.color = `var(${THEME_TOKENS[k]})`;
				px.clearRect(0, 0, 1, 1);
				px.fillStyle = getComputedStyle(el).color;
				px.fillRect(0, 0, 1, 1);
				out[k + mode] = "#" + [...px.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => x.toString(16).padStart(2, "0")).join("");
			}
		}
		el.remove();
		return out;
	}
	let shown = {}; // нинішні кольори сайту: поля без свого кольору показують їх
	/** Готові палітри: [id, назва, відтінок і насиченість сірих, відтінок і насиченість кнопок (0 — чорно-білі), відтінок акценту]. */
	const PRESETS = [
		["default", "Стандартна"],
		["ocean", "Океан", 240, 0.012, 250, 0.15, 65],
		["forest", "Ліс", 150, 0.012, 155, 0.11, 85],
		["plum", "Слива", 320, 0.012, 320, 0.14, 70],
		["terracotta", "Теракота", 50, 0.012, 38, 0.14, 90],
		["graphite", "Графіт", 260, 0.004, 260, 0, 250],
		["sand", "Пісок", 80, 0.018, 60, 0.09, 30],
		["mint", "М'ята", 175, 0.01, 180, 0.1, 25],
		["berry", "Ягода", 10, 0.01, 5, 0.17, 75],
	];
	/** oklch → #rrggbb (тема зберігає hex); колір, якого екран не покаже, — найближчий менш насичений. */
	function oklchHex(l, c, h) {
		const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180);
		const [L, M, N] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3);
		const rgb = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * N, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * N, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * N];
		if (c > 0.001 && rgb.some((x) => x < -0.0005 || x > 1.0005)) return oklchHex(l, c - 0.002, h);
		return "#" + rgb.map((x) => Math.min(1, Math.max(0, x))).map((x) => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, "0")).join("");
	}
	/** #rrggbb → [світлість, насиченість, відтінок] oklch. */
	function hexOklch(hex) {
		const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
		const [L, M, N] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
		const x = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * N, y = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * N;
		return [0.2104542553 * L + 0.793617785 * M - 0.0040720468 * N, Math.hypot(x, y), (Math.atan2(y, x) * 180 / Math.PI + 360) % 360];
	}
	/** Уся палітра з одного кольору: він — на кнопках і посиланнях, решта підібрана під нього. Надто світлий для світлого фону темнішає рівно настільки, щоб кнопку було видно. */
	function ownPalette(hex) {
		const [l, c, h] = hexOklch(hex), grey = c < 0.02;
		const out = presetColors(["own", "", h, grey ? 0.004 : 0.012, h, grey ? 0 : Math.min(c, 0.17), (h + 180) % 360]);
		let light = hex;
		for (let x = l; contrast(light, out.bgLight) < 3 && x > 0.2; x -= 0.01) light = oklchHex(x, c, h);
		return { ...out, brandLight: light, onBrandLight: contrast("#ffffff", light) >= 4.5 ? "#ffffff" : "#111111" };
	}
	/** Кольори палітри: { bgLight: "#…", bgDark: "#…", … }; «Стандартна» — усі порожні, тобто токени компонентів. */
	function presetColors([id, , hue, tint, bh, bc, ah]) {
		if (id === "default") return Object.fromEntries(COLORS.flatMap(([k]) => [[k + "Light", ""], [k + "Dark", ""]]));
		const grey = (l, k = 1) => oklchHex(l, tint * k, hue);
		const pairs = {
			bg: [grey(0.97), grey(0.15)], surface: ["#ffffff", grey(0.19)], sunken: [grey(0.95), grey(0.215)],
			text: [grey(0.17), grey(0.985, 0.3)], textSecondary: [grey(0.37, 1.4), grey(0.84)], muted: [grey(0.51, 1.4), grey(0.7, 1.4)],
			brand: bc ? [oklchHex(0.48, bc, bh), oklchHex(0.8, bc * 0.7, bh)] : [grey(0.2, 1.4), grey(0.97)], onBrand: ["#ffffff", grey(0.19)],
			accent: [oklchHex(0.56, 0.16, ah), oklchHex(0.8, 0.14, ah)], night: [grey(0.21, 2), grey(0.24, 2)], onNight: ["#ffffff", "#ffffff"],
		};
		return Object.fromEntries(Object.entries(pairs).flatMap(([k, [l, d]]) => [[k + "Light", l], [k + "Dark", d]]));
	}
	const PALETTES = PRESETS.map((p) => ({ id: p[0], name: p[1], colors: presetColors(p) }));
	/** Палітра, чиї кольори зараз у темі; undefined — кольори підібрано вручну. */
	const currentPalette = () => PALETTES.find((p) => Object.entries(p.colors).every(([k, v]) => (D.theme[k] || "") === v));
	/** Кольори змінилися (el — поле, де їх міняють): показати їх на екрані й у рамках. Без перемальовування — воно закрило б вибір кольору й прокрутило перегляд на початок. */
	function syncColors(el) {
		Store.touch("base");
		shown = siteColors(themeDecls());
		for (const [k] of COLORS) {
			const changed = !!(D.theme[k + "Light"] || D.theme[k + "Dark"]);
			for (const btn of document.querySelectorAll(`[data-act="color-reset"][data-key="${k}"]`)) { // колір кнопок — на двох вкладках
				btn.disabled = !changed;
				btn.closest("tr").querySelector(".badge").hidden = !changed;
			}
			for (const mode of ["Light", "Dark"]) for (const x of document.querySelectorAll(`[data-act-input][data-key="${k + mode}"]`)) if (x !== el) x.value = themeVal(k, mode);
		}
		const cur = currentPalette()?.id;
		document.querySelectorAll(".preset").forEach((b) => b.classList.toggle("active", b.dataset.id === cur));
		draw();
	}
	const themeVal = (key, mode) => D.theme[key + mode] || shown[key + mode];
	/** Тема, яка діє: вимкнена — це стандартні кольори й кнопки, хай що вписано в полях. Кольори, якими сайт справді малює, — у shown. */
	const active = () => (D.theme.enabled === false ? {} : D.theme);
	function lum(hex) {
		const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
		if (!m) return 0;
		const [r, g, b] = [0, 2, 4].map((i) => {
			const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
			return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}
	const contrast = (a, b) => {
		const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
		return (x + 0.05) / (y + 0.05);
	};
	/** Колір a, накладений на b з непрозорістю k. */
	const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, "0")).join("");
	/** Текст головної кнопки і те, на чому його читають: у «Контуру» — фон сторінки, у «Світлого тону» — тон кольору на ньому. */
	function buttonColors(mode) {
		const [brand, on, bg] = ["brand", "onBrand", "bg"].map((k) => shown[k + mode]), { btnStyle } = active();
		return btnStyle === "outline" ? [brand, bg] : btnStyle === "tint" ? [brand, mix(brand, bg, 0.14)] : [on, brand];
	}
	/** Стандартна кнопка без наведення прозора на 20%, тож текст на ній блідіший, ніж каже контраст самих кольорів. Числа — гірші з двох тем, світлої й темної. */
	function solidNote() {
		const { btnStyle, btnSolid } = active();
		if (btnStyle === "outline" || btnStyle === "tint") return "У «Контуру» й «Світлого тону» колір і так повний.";
		const worst = (opacity) => Math.min(...["Light", "Dark"].map((mode) => contrast(...buttonColors(mode).map((x) => mix(x, shown["bg" + mode], opacity))))).toFixed(1) + ":1";
		return btnSolid ? `Контраст тексту на кнопці — ${worst(1)}.` : `Стандартно кнопка трохи прозора й стає яскравою лише під курсором. Контраст тексту на ній зараз ${worst(0.8)}, з повним кольором — ${worst(1)}; добре — від 4.5:1.`;
	}
	function contrastRows(mode) {
		const c = (k) => shown[k + mode];
		const rows = [["Текст на фоні", c("text"), c("bg")], ["Другорядний текст", c("textSecondary"), c("bg")], ["Текст на кнопці", ...buttonColors(mode)], ["Текст на темній панелі", c("onNight"), c("night")]];
		return rows.map(([l, f, b]) => { const r = contrast(f, b); return `<div><span>${l}</span><span class="${r >= 4.5 ? "ok" : ""}" style="${r < 4.5 ? "color:var(--danger)" : ""}">${r.toFixed(1)}:1 ${r >= 4.5 ? "✓" : "!"}</span></div>`; }).join("");
	}
	function previewSite(mode) {
		return `<div class="pv ${mobile() ? "pv-mobile" : ""}" id="pv-${mode}">
			<div class="pv-head">${mode === "Light" ? "Світла тема" : "Темна тема"} · ${mobile() ? "телефон" : "комп'ютер"}</div>
			${frameBox("site", { scheme: mode.toLowerCase(), height: mobile() ? 380 : 250 })}
			<div class="contrast">${contrastRows(mode)}</div>
		</div>`;
	}

	/* ---------- справжній сайт у рамках ----------
	 * Кожна рамка — справжня розмітка сайту з його стилями й нинішньою темою. Скриптів у ній немає, натиснути в ній нічого не можна;
	 * головну можна прокрутити. Кольори й шрифти міняються одразу, без перемальовування рамки. */
	const mobile = () => S.themeDevice === "mobile";
	const screenWidth = () => (mobile() ? 390 : 1200), screenName = () => (mobile() ? "телефон (390 px)" : "комп'ютер");
	/** Місце під рамку: part — "template" (шаблон id), "design" (готовий дизайн id), "header", "footer", "buttons" (зразки кнопок) чи "site" (уся головна), id — варіант шапки чи підвалу, height — висота на екрані (без неї — за вмістом). */
	const frameBox = (part, { id = "", scheme = "light", height = "" } = {}) => `<div class="site-view" data-part="${part}" data-id="${id}" data-scheme="${scheme}" data-height="${height}"><iframe sandbox="allow-same-origin" tabindex="-1" title="${{ template: "Зразок шаблону", design: "Зразок дизайну", header: "Шапка сайту", footer: "Підвал сайту", buttons: "Зразки кнопок", site: "Головна сторінка сайту" }[part]}" ${part === "site" ? "" : 'aria-hidden="true" inert scrolling="no"'}></iframe></div>`;
	/** Тема рамки: нинішня, а в зразка — з його шаблоном чи готовим дизайном. */
	const themeOf = (part, id) => (part === "template" ? { ...D.theme, templateStyle: id } : part === "design" ? { ...D.theme, ...designOf(id).look } : D.theme);
	/** Розмітка, якою вона була б із темою t: генератор бере тему з D (форма й розмір фото товарів, шапка, смуга над нею). make — без await, тож підміни ніхто не побачить. */
	function withTheme(t, make) {
		const own = D.theme;
		D.theme = t;
		try { return make(); } finally { D.theme = own; }
	}
	/** Блоки рамок: home — уся головна, sample — зразок для дизайнів, layout — для шаблонів. Складаються раз на відкриття екрана й ще раз, коли змінилося те,
	 * від чого залежить їхня розмітка: форма фото товарів або їхній розмір у шаблоні. Решта теми — лише стилі. */
	const built = new Map(), MAKE = { home: () => homeBody({ prefix: "", scripts: new Set(), hasCart: shopProducts().length > 0 }), sample: designSample, layout: templateSample };
	function blocks(name) {
		const key = [name, active().photoRatio, templateOf(D.theme).photos].join();
		if (!built.has(key)) built.set(key, MAKE[name]());
		return built.get(key);
	}
	const partHTML = (part, id = "") => withTheme(themeOf(part, id), () => {
		const ctx = { prefix: "", scripts: new Set(), hasCart: shopProducts().length > 0, [part + "Style"]: id };
		if (part === "footer") return siteFooter(ctx);
		if (part === "buttons") return buttonSamples();
		const main = `<main id="main" class="page-blocks">${blocks({ design: "sample", template: "layout" }[part] || "home")}</main>`;
		return part === "template" ? main : siteHeader(ctx) + main + (part === "site" ? siteFooter(ctx) : "");
	});
	/** Зразок для готових дизайнів — усе, що дизайн міняє, на одному екрані: назва й слоган сайту, дві кнопки, його товари. Товарів немає — початок головної. */
	function designSample() {
		if (!shopProducts().length) return [...Object.assign(document.createElement("template"), { innerHTML: blocks("home") }).content.children].slice(0, 3).map((x) => x.outerHTML).join("");
		const goods = renderBlocks([{ _type: "shop_products", values: { limit: 4 } }], { prefix: "", scripts: new Set(), hasCart: true });
		return `<section class="sec"><div class="wrap"><div class="head" style="margin-bottom:0"><h2 class="heading d2">${esc(D.site.title)}</h2>${has(D.site.tagline) ? `<p class="lead" style="margin-top:14px">${esc(D.site.tagline)}</p>` : ""}<div class="row row--center" style="margin-top:22px"><span class="btn">${esc(siteText("addToCart"))}</span><span class="btn btn--soft">${esc(siteText("details"))}</span></div></div></div></section>${goods}`;
	}
	/** Зразок для шаблонів — те, що шаблон переставляє: вступ, категорії й товари сайту. Немає товарів — головна як є. */
	function templateSample() {
		if (!shopProducts().length) return blocks("home");
		const box = Object.assign(document.createElement("template"), { innerHTML: blocks("home") }).content, hero = box.querySelector(".hero")?.outerHTML || "";
		return hero + renderBlocks([{ _type: "shop_products", values: { headline: siteText("catalog"), limit: 6 } }, { _type: "shop_categories", values: {} }], { prefix: "", scripts: new Set(), hasCart: true });
	}
	/** Зразки кнопок: справжні класи й написи сайту; навести курсор можна, Tab сюди не заходить. */
	function buttonSamples() {
		const b = (key, cls = "") => `<button type="button" tabindex="-1" class="btn ${cls}">${esc(siteText(key))}</button>`;
		const row = (...x) => `<div class="row" style="align-items:center">${x.join("")}</div>`;
		return `<main style="display:grid;gap:18px;padding:22px 24px">${row(b("orderSubmit", "btn--lg"), b("details", "btn--soft btn--lg"))}${row(b("addToCart"), b("chooseOption", "btn--sm"), b("cookieDecline", "btn--soft btn--sm"))}<div class="panel bg-dark" style="padding:18px 20px">${row(b("addToCart"), b("route", "btn--sm"))}</div></main>`;
	}
	const drawFrame = (f, html, scheme, css = "", theme = true) => renderFrame(f, html, Object.keys(C.styles), { scheme, bare: true, css: SITE_CSS + css, theme });
	function paint(box) {
		const f = box.firstElementChild, { part, id, scheme } = box.dataset, html = partHTML(part, id), theme = themeOf(part, id);
		let top = 0;
		if (f._html === html) {
			f._themeSheet.replaceSync(themeCSS(false, theme));
			frameFont(f.contentDocument, theme);
		}
		else {
			const head = (x = "") => x.slice(0, x.indexOf('<main id="main"')); // шапка та сама — змінилися фото чи підвал: перегляд лишається на своєму місці
			if (head(f._html) === head(html)) top = f.contentDocument.scrollingElement?.scrollTop || 0;
			drawFrame(f, html, scheme, "html { scrollbar-width: none; }", theme); // смуга прокрутки забрала б ширину екрана
			f._html = html;
			f.contentDocument.body.inert = part !== "buttons"; // Tab не заходить у посилання перегляду
		}
		fit(box);
		if (top) f.contentDocument.scrollingElement.scrollTo({ top, behavior: "instant" });
	}
	/** Рамка завширшки зі справжній екран — у місце, яке для неї є. */
	function fit(box) {
		const f = box.firstElementChild, { part, height } = box.dataset, real = part === "buttons" && !mobile(); // зразки кнопок — у справжній розмір
		const width = real ? Math.max(700, box.clientWidth) : screenWidth(), k = box.clientWidth / width;
		if (!k || !f._html) return;
		Object.assign(f.style, { width: width + "px", transform: `scale(${k})` });
		const doc = f.contentDocument, tall = (sel) => doc.querySelector(sel).getBoundingClientRect();
		const h = height ? height / k : part === "buttons" ? tall("main").height : part === "header" ? tall(".site-header").bottom + 36 : Math.min(tall(".site-footer").height, mobile() ? 760 : 900);
		f.style.height = h + "px";
		box.style.height = Math.round(h * k) + "px";
	}
	let timer = 0;
	const boxes = () => [...document.querySelectorAll(".site-view")].filter((b) => b.clientWidth); // рамки закритих вкладок намалюються, коли їх відкриють
	const watch = new ResizeObserver(() => requestAnimationFrame(() => boxes().forEach(fit))); // не одразу: fit міняє висоту того самого місця
	const draw = () => {
		clearTimeout(timer);
		if (!document.getElementById("theme-preview")) return; // з екрана вже пішли
		boxes().forEach(paint);
		for (const mode of ["Light", "Dark"]) document.querySelector(`#pv-${mode} .contrast`).innerHTML = contrastRows(mode);
		document.getElementById("solid-note").textContent = solidNote();
		const design = currentDesign()?.id;
		mark(document.querySelectorAll('[data-act="design"]'), (x) => x.dataset.id === design); // колір чи кнопку підправили — це вже не той дизайн
		noteSoon();
	};
	/** Позначити «обрано» картки, для яких on(картка) — правда. */
	function mark(cards, on) {
		for (const x of cards) {
			const is = on(x);
			x.classList.toggle("active", is);
			x.querySelector(".row-btn").ariaPressed = is;
			x.querySelector(".badge").hidden = !is;
		}
	}
	// будь-яке поле екрана міняє вигляд сайту; рамки оновлюються, щойно людина на мить спиниться
	for (const ev of ["input", "change"]) document.addEventListener(ev, (e) => {
		const { actInput, late } = e.target.dataset; // кольори малює syncColors; data-late — лише коли поле дописали
		if (!document.getElementById("theme-preview") || actInput || (ev === "input" && late !== undefined)) return;
		clearTimeout(timer);
		timer = setTimeout(draw, 80);
	});

	/* ---------- «Скасувати» ----------
	 * Знімки теми до кожної зміни, доки з екрана не пішли. Зміни, зроблені поспіль (повзунок, вибір кольору), — один крок. */
	let past = [], last = "", noteTimer = 0;
	const undoSync = () => { const b = document.querySelector('[data-act="theme-undo"]'); if (b) b.disabled = !past.length && last === JSON.stringify(D.theme); };
	function note() {
		clearTimeout(noteTimer);
		const now = JSON.stringify(D.theme);
		if (last && now !== last) past = [...past.slice(-49), last];
		last = now;
		undoSync();
	}
	function noteSoon() { clearTimeout(noteTimer); noteTimer = setTimeout(note, 500); undoSync(); }
	addEventListener("hashchange", () => { if (location.hash.split("/")[1] !== "theme") { clearTimeout(noteTimer); past = []; last = ""; } });
	/** Замінити всю тему: сам обʼєкт лишається, бо на нього посилаються поля екрана й генератор. */
	function putTheme(t) {
		for (const k of Object.keys(D.theme)) delete D.theme[k];
		Object.assign(D.theme, t);
		Store.touch("base");
		rerender();
	}
	function undo() {
		note();
		if (!past.length) return;
		last = past.pop();
		putTheme(JSON.parse(last));
		toast("Останню зміну скасовано");
	}

	/** Відкрити вкладку: решта лишається на сторінці прихованою, тож перегляд не перемальовується. */
	function openTab(id) {
		S.themeTab = id;
		history.replaceState(history.state, "", "#/theme/" + id);
		for (const x of document.querySelectorAll(".theme-tab")) x.hidden = x.id !== "tab-" + id;
		for (const x of document.querySelectorAll('[data-act="theme-tab"]')) { x.classList.toggle("active", x.dataset.id === id); x.ariaPressed = x.dataset.id === id; }
		draw();
	}
	/** Екран щойно намальовано. */
	function mounted() {
		fontSamples();
		resetTheme();
		built.clear();
		draw();
		watch.disconnect();
		document.querySelectorAll(".site-view").forEach((b) => watch.observe(b));
		note();
	}
	const fontOptions = (first, cur) => `<option value="">${first}</option>` + Object.entries(FONT_STACKS).map(([k, [l]]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${l}</option>`).join("");
	/** Оновити зразки шрифтів — значеннями, які бере сайт: порожнє поле — стандартне з компонентів, у меню — як в основного тексту. */
	function fontSamples() {
		const t = D.theme, vars = { ...bs.tokens(), ...themeDecls({ ...t, enabled: true }) };
		const real = (v, depth = 5) => (depth && v?.includes("var(") ? real(v.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (m, k, other) => vars[k] ?? other ?? ""), depth - 1) : v); // шрифт заголовків посилається на шрифт тексту
		const family = (key) => real(vars["--font-" + key]) || "inherit", bodyWeight = t.fontWeightBody || "400";
		for (const el of document.querySelectorAll(".font-sample")) {
			const key = el.dataset.font.toLowerCase();
			Object.assign(el.style, { fontFamily: family(key), fontWeight: key === "body" ? bodyWeight : real(vars["--font-weight-" + key]) || "" });
		}
		const nav = document.getElementById("nav-sample");
		if (nav) Object.assign(nav.style, { fontFamily: family(vars["--font-nav"] ? "nav" : "body"), fontWeight: t.fontWeightNav || bodyWeight, fontSize: (t.fontSizeNav || 14.5) + "px", textTransform: t.navUppercase ? "uppercase" : "", letterSpacing: t.navUppercase ? "0.06em" : "" });
	}
	const weightOpts = (cur) => WEIGHTS.map(([v, l]) => `<option value="${v}" ${String(cur || "") === v ? "selected" : ""}>${l}</option>`).join("");
	function fontBlock(title, sample, key) {
		const ck = `font${key}Custom`;
		const wk = `fontWeight${key}`;
		const after = fontSamples; // шрифт основного тексту міняє й заголовки та меню без свого
		return `<div class="panel" style="padding:14px;margin-bottom:12px"><div class="font-sample" data-font="${key}">${sample}</div><div class="two-col">
			<div class="field" style="margin:0"><label>${title}</label><select class="select select-sm" ${bind(D.theme, `font${key}`, { after })}>${fontOptions("За замовчуванням", D.theme[`font${key}`])}</select></div>
			<div class="field" style="margin:0"><label>Насиченість</label><select class="select select-sm" ${bind(D.theme, wk, { after })}>${weightOpts(D.theme[wk])}</select></div></div>
			<input class="input input-sm mono-input" style="margin-top:10px" placeholder="Власний font-family, напр. 'Manrope', sans-serif" value="${esc(D.theme[ck])}" ${bind(D.theme, ck, { after })}><div class="hint">Перекриває вибір вище.</div></div>`;
	}

	/** Вміст міні-надменю; порожні поля на сайті не показуються. */
	function topbarFields(t) {
		const inp = (key, label, ph) => `<div class="field"><label>${label}</label><input class="input input-sm" value="${esc(t[key])}" placeholder="${esc(ph)}" ${bind(t, key)}></div>`;
		return `<div class="two-col" style="margin-top:14px">
			${inp("topbarText", "Текст", "Пн–Сб 9:00–18:00")}${inp("topbarPhone", "Телефон", "+380 50 123 45 67")}
			${inp("topbarEmail", "Пошта", "shop@example.com")}${inp("topbarAddress", "Адреса", "Київ, вул. Хрещатик, 1")}</div>
			<div class="field"><label>Посилання</label><textarea class="textarea" rows="3" placeholder="Доставка | /dostavka" ${bind(t, "topbarLinks")}>${esc(t.topbarLinks)}</textarea><div class="hint">По одному на рядок: назва | адреса.</div></div>
			<div class="field"><label>Вигляд</label><select class="select select-sm" style="max-width:220px" ${bind(t, "topbarStyle")}>${BAR_STYLES.map(([v, l]) => `<option value="${v}" ${(t.topbarStyle || "sunken") === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
			<div class="check-row">${sw(t.topbarSocial !== false, bind(t, "topbarSocial"))} <span>Іконки соцмереж (Налаштування → Соціальні посилання)</span></div>`;
	}

	/** Вибір з кількох варіантів, усі на видноті: [[значення, назва], …]. */
	const seg = (key, label, list, hint = "") => `<fieldset class="seg-field"><legend>${label}</legend><div class="seg">${list.map(([v, l]) => `<label><input type="radio" name="th-${key}" value="${v}" ${(D.theme[key] || "") === v ? "checked" : ""} ${bind(D.theme, key)}><span>${l}</span></label>`).join("")}</div>${hint ? `<div class="hint">${hint}</div>` : ""}</fieldset>`;
	const toggle = (key, on, label, hint, o) => `<div class="check-row">${sw(on, bind(D.theme, key, o))} <div><b style="font-weight:500">${label}</b>${hint}</div></div>`;
	const small = (text, id = "") => `<div class="hint" ${id && `id="${id}"`} style="margin:0">${text}</div>`;
	/** Таблиця кольорів keys: поля світлої й темної теми. */
	const colorTable = (keys) => `<div class="card"><table class="table color-table"><thead><tr><th>Елемент</th><th>Світла тема</th><th>Темна тема</th><th style="width:60px">Скинути</th></tr></thead><tbody>
		${COLORS.filter(([k]) => keys.includes(k)).map(([k, label]) => {
			const changed = D.theme[k + "Light"] || D.theme[k + "Dark"];
			return `<tr><td>${esc(label)} <span class="badge badge-info" style="height:18px;font-size:11px" ${changed ? "" : "hidden"}>змінено</span></td>
			${["Light", "Dark"].map((mode) => `<td><div class="color-cell"><input type="color" class="chip" value="${esc(themeVal(k, mode))}" data-act-input="color" data-key="${k}${mode}" style="padding:0" aria-label="${esc(label)}, ${mode === "Light" ? "світла" : "темна"} тема"><input class="input input-sm" value="${esc(themeVal(k, mode))}" data-act-input="hex" data-key="${k}${mode}" data-hex="${k}${mode}" aria-label="${esc(label)}, ${mode === "Light" ? "світла" : "темна"} тема, код кольору"></div></td>`).join("")}
			<td><button class="btn btn-ghost btn-sm btn-icon" data-act="color-reset" data-key="${k}" title="Повернути стандартний колір" ${changed ? "" : "disabled"}>${ic("undo", "i-sm")}</button></td></tr>`;
		}).join("")}
	</tbody></table></div>`;

	/** tab — вкладка з адреси; без неї — та, що була відкрита. */
	function viewTheme(tab) {
		if (TABS.some(([id]) => id === tab)) S.themeTab = tab;
		const t = D.theme, palette = currentPalette()?.id, design = currentDesign()?.id, standard = siteColors();
		shown = siteColors(themeDecls());
		const choices = (group, list) => list.map(([id, ti, d]) => {
			const on = id === (t[group + "Style"] || list[0][0]);
			return `<div class="choice ${on ? "active" : ""}" data-act="choice" data-group="${group}" data-id="${id}"><button type="button" class="row-btn" aria-pressed="${on}"><b>${ti} <span class="badge badge-info" ${on ? "" : "hidden"}>обрано</span></b><small>${d}</small></button>${frameBox(group, { id, height: group === "template" ? 300 : "" })}</div>`;
		}).join("");
		const range = (key, label, [def, min, max, step] = RANGES[key]) => `<div class="range-row"><span>${label}: ${t[key] ? esc(t[key]) + "px" : `за замовчуванням (${def}px)`}</span><input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${esc(t[key] || def)}" ${bind(t, key, { after: (v, el) => ((el.previousElementSibling.textContent = `${label}: ${v}px`), fontSamples()) })}><button class="btn btn-ghost btn-sm" data-act="run" ${pick(() => (t[key] = 0))}>Скинути</button></div>`;
		const VIEWS = {
			templates: () => `
				<p class="hint tab-lead">Шаблон міняє лише те, як розставлено сторінки: вступ, категорії, картки товарів і сторінку товару. Товари, тексти, адреси сторінок, кошик, замовлення й CRM працюють як працювали. Кольори, шрифти, шапка й підвал теж лишаються ваші: вони на сусідніх вкладках.</p>
				${t.enabled === false ? "" : `<div class="choice-grid template-grid">${choices("template", LAYOUTS)}</div>`}`,

			designs: () => `
				<p class="hint tab-lead">Дизайн одним натисканням міняє вигляд сайту: кольори, шрифти, кнопки, картки, шапку й підвал. Розкладку сторінок задає вкладка «Шаблони». Товари, тексти, меню, контакти, кошик і замовлення лишаються як є. Далі будь-що можна підправити на сусідніх вкладках.</p>
				${GROUPS.map((g) => `<h2 class="section-title">${esc(g.group)}</h2>${g.note ? `<p class="hint tab-lead">${esc(g.note)}</p>` : ""}
				<div class="design-grid">${g.items.map(({ id, name, note }) => {
					const on = design === id;
					return `<div class="choice ${on ? "active" : ""}" data-act="design" data-id="${esc(id)}"><button type="button" class="row-btn" aria-pressed="${on}"><b>${esc(name)} <span class="badge badge-info" ${on ? "" : "hidden"}>обрано</span></b><small>${esc(note)}</small></button>${frameBox("design", { id, height: 210 })}</div>`;
				}).join("")}</div>`).join("") || `<div class="notice" style="margin-bottom:14px"><div><b>Готові дизайни не завантажились</b>Перевірте інтернет і оновіть сторінку. Решта вкладок працює.</div></div>`}
				<button class="btn btn-sm" data-act="design-plain">${ic("undo", "i-sm")} Повернути стандартний вигляд</button>`,

			colors: () => `
				<h2 class="section-title">Готові палітри</h2>
				<div class="presets">${PALETTES.map(({ id, name, colors }) => {
					const c = (k) => colors[k + "Light"] || standard[k + "Light"];
					return `<button class="preset ${palette === id ? "active" : ""}" data-act="preset" data-id="${id}">
					<div class="sw" style="background:${c("bg")}">${["brand", "accent", "night"].map((k) => `<i style="background:${c(k)}"></i>`).join("")}</div>${name}</button>`;
				}).join("")}</div>
				<div class="panel own-palette"><div><b>Палітра з вашого кольору</b>${small("Оберіть колір бренду — решта кольорів, світлих і темних, підбереться під нього.")}</div>
					<div class="color-cell"><input type="color" class="chip" id="own-color" value="${esc(themeVal("brand", "Light"))}" style="padding:0" aria-label="Колір бренду"><button class="btn btn-sm" data-act="palette-own">Підібрати палітру</button></div></div>

				<h2 class="section-title">Кожен колір окремо</h2>
				${colorTable(COLORS.map(([k]) => k))}`,

			buttons: () => `
				<p class="hint tab-lead">Кнопки з написами вашого сайту. Наведіть на них курсор, щоб побачити, як вони відгукуються.</p>
				<div class="btn-samples pin ${mobile() ? "narrow" : ""}">${frameBox("buttons")}</div>
				<div class="btn-samples ${mobile() ? "narrow" : ""}">${frameBox("buttons", { scheme: "dark" })}</div>
				<h2 class="section-title">Вигляд</h2>
				<div class="panel">
					${seg("btnStyle", "Головна кнопка", BUTTONS.btnStyle, "«Додати в кошик», «Надіслати», перша кнопка банера.")}
					${seg("btnSecond", "Друга кнопка", BUTTONS.btnSecond, "Стоїть поруч із головною: «Детальніше», «Відхилити».")}
					${seg("btnShape", "Форма", BUTTONS.btnShape)}
					${seg("btnSize", "Розмір", BUTTONS.btnSize)}
					${seg("btnShadow", "Тінь головної кнопки", BUTTONS.btnShadow)}
					${seg("btnHover", "Під курсором", BUTTONS.btnHover)}
					${toggle("btnSolid", t.btnSolid === true, "Повний колір без наведення", small(solidNote(), "solid-note"))}
				</div>
				<h2 class="section-title">Колір</h2>
				<p class="hint tab-lead">Цим кольором також посилання в тексті й лічильник кошика. На темних панелях кнопка сама стає світлою.</p>
				${colorTable(["brand", "onBrand"])}
				<h2 class="section-title">Напис</h2>
				<div class="panel"><div class="field" style="max-width:260px"><label>Насиченість</label><select class="select select-sm" ${bind(t, "fontWeightBtn")}>${weightOpts(t.fontWeightBtn)}</select></div>
					<div style="margin-bottom:14px">${range("fontSizeBtn", "Розмір напису")}</div>
					${toggle("btnUppercase", t.btnUppercase === true, "Великі літери", small("ДОДАТИ В КОШИК замість «Додати в кошик»."))}</div>
				<h2 class="section-title">На телефоні</h2>
				<div class="panel">${toggle("btnWide", t.btnWide === true, "Великі кнопки — на всю ширину екрана", small("Кнопки банера, товару й замовлення легше натиснути великим пальцем. Щоб побачити, перемкніть перегляд на «Телефон»."))}</div>
				<button class="btn btn-sm" data-act="btn-reset">${ic("undo", "i-sm")} Повернути стандартні кнопки</button>`,

			fonts: () => `
				<p class="hint tab-lead">Шрифти зі списку вже є на пристроях відвідувачів, тож сторінки відкриваються швидше.</p>
				${fontBlock("Основний текст", '<span style="font-size:15px">Зразок тексту</span>', "Body")}
				${fontBlock("Великі заголовки", "<span>Зразок заголовка</span>", "Display")}
				${fontBlock("Малі заголовки", '<span style="font-size:17px">Зразок заголовка</span>', "Heading")}
				${range("fontSizeBase", "Розмір основного тексту")}
				${toggle("fontPlain", t.fontPlain === true, "Звичайна форма літер і цифр", small("Для Inter і схожих шрифтів: «а» з хвостиком угорі, як у книжках, а не кругла."))}

				<h2 class="section-title">Шрифт меню</h2>
				<p class="hint tab-lead">Пункти меню в шапці та в мобільному меню. Порожні поля — як основний текст.</p>
				<div class="panel"><div id="nav-sample" style="display:flex;flex-wrap:wrap;gap:4px 18px;margin-bottom:12px;font-size:14.5px"><span>Головна</span><span>Каталог</span><span>Доставка</span><span>Контакти</span></div>
					<div class="two-col"><div class="field"><label>Шрифт</label><select class="select select-sm" ${bind(t, "fontNav", { after: fontSamples })}>${fontOptions("Як основний текст", t.fontNav)}</select></div><div class="field"><label>Насиченість</label><select class="select select-sm" ${bind(t, "fontWeightNav", { after: fontSamples })}>${weightOpts(t.fontWeightNav)}</select></div></div>
					<input class="input input-sm mono-input" style="margin-bottom:4px" placeholder="Власний font-family, напр. 'Manrope', sans-serif" value="${esc(t.fontNavCustom)}" ${bind(t, "fontNavCustom", { after: fontSamples })}><div class="hint" style="margin-bottom:12px">Перекриває вибір вище.</div>
					<div style="margin-bottom:12px">${range("fontSizeNav", "Розмір")}</div>
					${toggle("navUppercase", t.navUppercase, "Великі літери", small("ПУНКТИ МЕНЮ ВЕЛИКИМИ ЛІТЕРАМИ з невеликою розрядкою."), { after: fontSamples })}</div>

				<h2 class="section-title">Свій вебшрифт</h2>
				<div class="field"><label>Посилання на вебшрифти</label><input class="input input-sm mono-input" id="font-url" placeholder="https://fonts.googleapis.com/css2?family=…&subset=cyrillic" value="${esc(t.fontStylesheetUrl)}" data-late ${bind(t, "fontStylesheetUrl", { set: (v) => { const url = fontLink(v); if (url !== undefined) t.fontStylesheetUrl = url; } })}><div class="hint">З Google Fonts або Bunny Fonts, обовʼязково з кирилицею. Можна вставити й увесь код, який вони дають. Назву шрифту впишіть вище у «Власний font-family».</div></div>`,

			header: () => `
				<p class="hint tab-lead">Це справжні шапка й підвал вашого сайту: з його назвою, логотипом, меню, поточними кольорами та шрифтами. Клацніть варіант, щоб обрати.</p>
				<div class="panel"><h3>Міні-надменю</h3><div class="check-row">${sw(t.topbarEnabled, bind(t, "topbarEnabled", { after: () => rerender() }))} <span>Показувати міні-надменю над шапкою</span></div>
					<div class="hint">Тонка смуга з графіком роботи, телефоном, поштою, адресою, посиланнями й соцмережами. Прокручується разом зі сторінкою; на телефоні лишаються текст, телефон та іконки.</div>${t.topbarEnabled ? topbarFields(t) : ""}</div>
				<h3 style="font-size:14px;margin:0 0 10px">Шапка</h3>
				<div class="choice-grid ${mobile() ? "" : "wide"}">${choices("header", HEADERS)}</div>
				<h3 style="font-size:14px;margin:18px 0 10px">Підвал</h3>
				<div class="choice-grid ${mobile() ? "" : "wide"}">${choices("footer", FOOTERS)}</div>`,

			shape: () => `
				<div class="panel" style="margin-top:18px">
					${seg("radius", "Кути карток, фото й панелей", RADII, "Форму кнопок задає вкладка «Кнопки».")}
					${seg("cardStyle", "Картки", CARDS, "Товари, переваги, відгуки й інші плитки. З будь-яким виглядом, крім першого, товари в каталозі теж стають картками.")}
					${seg("sectionSpace", "Відстань між блоками", SPACES)}
					${seg("photoRatio", "Фото товарів", PHOTOS, "У каталозі й на сторінці товару. Вертикальні — для одягу: річ видно в повний зріст. «Як саме фото» — картка підлаштовується під пропорції, нічого не обрізається.")}
					<div style="margin-bottom:16px">${range("wideWidth", "Ширина вмісту сторінки")}</div>
					${toggle("glows", t.glows !== false, "Світіння на панелях", small("Теплі відблиски на світлих і темних панелях."))}</div>`,

			more: () => `
				<div class="panel" style="margin-top:18px">${toggle("enabled", t.enabled !== false, "Застосовувати ці налаштування", small("Вимкніть, щоб тимчасово повернути стандартний вигляд, не стираючи значень. Шапка й підвал діють завжди."), { after: () => rerender() })}</div>
				<h2 class="section-title">Додатковий CSS</h2>
				<div class="field"><label>Правила, що додаються після всіх стилів сайту</label><textarea class="textarea code-area" placeholder=".heading { letter-spacing: 0; }" ${bind(t, "customCss", { after: (v, el) => (el.nextElementSibling.textContent = `Наприклад: .heading { letter-spacing: 0; } · ${v.length} символів`) })}>${esc(t.customCss)}</textarea><div class="hint">Наприклад: .heading { letter-spacing: 0; } · ${(t.customCss || "").length} символів</div></div>`,
		};
		const device = (v, icon, label) => `<button class="btn btn-sm ${S.themeDevice === v ? "" : "btn-ghost"}" data-act="device" data-v="${v}" aria-pressed="${S.themeDevice === v}">${ic(icon, "i-sm")} ${label}</button>`;
		return `<div class="page" style="max-width:1400px">
			<div class="page-head"><div><h1>Тема сайту</h1><p>Вигляд усього сайту. Зміни одразу видно в перегляді, а на сайт вони потрапляють після «Зберегти» й «Опублікувати сайт».</p></div>
				<div class="btn-row"><button class="btn" data-act="theme-undo" title="Скасувати останню зміну на цьому екрані" disabled>${ic("undo", "i-sm")} Скасувати</button><button class="btn" data-act="theme-more">Ще ${ic("chevD", "i-sm")}</button><button class="btn btn-primary" data-act="save">Зберегти</button></div></div>
			${t.enabled === false ? `<div class="notice" style="margin-bottom:16px"><div><b>Тему вимкнено</b>Сайт має стандартний вигляд; з цих налаштувань діють лише шапка й підвал. Увімкнути — на вкладці «Додатково».</div></div>` : ""}
			<div class="theme-layout">
				<div><div class="tabs theme-tabs">${TABS.map(([id, label]) => `<button class="tab ${S.themeTab === id ? "active" : ""}" data-act="theme-tab" data-id="${id}" aria-pressed="${S.themeTab === id}">${label}</button>`).join("")}</div>
					${TABS.map(([id]) => `<section class="theme-tab" id="tab-${id}" ${S.themeTab === id ? "" : "hidden"}>${VIEWS[id]()}</section>`).join("")}
				</div>
				<div class="sticky"><h2 class="section-title" style="margin-top:6px">Попередній перегляд</h2><p class="hint" style="margin:-6px 0 10px">Головна вашого сайту з цією темою. Її можна прокрутити.</p>
					<div class="btn-row" style="margin-bottom:10px;gap:2px">${device("desktop", "monitor", "Комп'ютер")}${device("mobile", "phone", "Телефон")}</div>
					<div id="theme-preview">${previewSite("Light")}${previewSite("Dark")}</div>
					<div class="btn-row"><button class="btn" style="flex:1;justify-content:center" data-act="theme-zoom">${ic("expand", "i-sm")} На весь екран</button><button class="btn" style="flex:1;justify-content:center" data-act="theme-blocks">${ic("eye", "i-sm")} На зразках блоків</button></div></div>
			</div>
		</div>`;
	}

	/* ---------- файл теми ----------
	 * Файл буває з іншого сайту, з іншої версії адмінки або зовсім не темою. Що тема може мати, каже THEME_FIELDS (нове поле теми допиши й сюди):
	 * поле → перевірка, яка дає значення для теми або undefined, коли воно не підходить. */
	const listed = (list) => (v) => (list.some(([x]) => x === String(v ?? "")) ? String(v ?? "") : undefined);
	const string = (v) => (typeof v === "string" ? v : v == null ? "" : undefined), flag = (v) => (typeof v === "boolean" ? v : undefined);
	const color = (v) => (v === "" || v == null ? "" : (typeof v === "string" && toHex(v)) || undefined);
	const size = ([, min, max]) => (v) => (!v ? 0 : ["number", "string"].includes(typeof v) && +v >= min && +v <= max ? +v : undefined);
	const link = (v) => (!has(v) ? "" : typeof v === "string" && /^https?:\/\//i.test(v.trim()) && URL.canParse(v.trim()) ? v.trim() : undefined);
	/** Вставлене в поле вебшрифту → адреса: вона сама або код Google Fonts чи Bunny Fonts (<link …>, @import), де вона всередині; undefined — адреси немає.
	 * У коді першими стоять адреси без шляху (preconnect) — це ще не шрифт. */
	const fontLink = (v) => link(!/<link\b|@import\b/i.test(v) ? v : [...v.replaceAll("&amp;", "&").matchAll(/https?:\/\/[^\s"'<>()]+/gi)].map(([url]) => url).find((url) => URL.canParse(url) && new URL(url).pathname !== "/") || "немає");
	/** Вміст міні-надменю — контакти сайту, а не вигляд: з чужим файлом сам не переходить. */
	const BAR_TEXTS = { topbarText: "Текст", topbarPhone: "Телефон", topbarEmail: "Пошта", topbarAddress: "Адреса", topbarLinks: "Посилання" };
	const THEME_FIELDS = {
		...Object.fromEntries(COLORS.flatMap(([k]) => [[k + "Light", color], [k + "Dark", color]])),
		...Object.fromEntries(["Body", "Display", "Heading", "Nav"].flatMap((k) => [[`font${k}`, listed([[""], ...Object.entries(FONT_STACKS)])], [`font${k}Custom`, string], [`fontWeight${k}`, listed(WEIGHTS)]])),
		...Object.fromEntries(Object.entries(RANGES).map(([k, r]) => [k, size(r)])),
		...Object.fromEntries(["enabled", "glows", "navUppercase", "topbarEnabled", "topbarSocial", "fontPlain", ...BUTTON_FLAGS].map((k) => [k, flag])),
		...Object.fromEntries(Object.entries(BUTTONS).map(([k, list]) => [k, listed(list)])), fontWeightBtn: listed(WEIGHTS),
		...Object.fromEntries(Object.keys(BAR_TEXTS).map((k) => [k, string])),
		headerStyle: listed(HEADERS), footerStyle: listed(FOOTERS), templateStyle: listed(LAYOUTS), topbarStyle: listed(BAR_STYLES), radius: listed(RADII), sectionSpace: listed(SPACES), photoRatio: listed(PHOTOS), cardStyle: listed(CARDS),
		fontStylesheetUrl: link, customCss: string,
	};
	/** Файл → { theme: що взяти, bad: поля, значення яких не підходять }; null — це не тема: полів теми в ньому немає або їх менше, ніж чужих. */
	function readTheme(file) {
		if (!file || typeof file !== "object" || Array.isArray(file)) return null;
		const keys = Object.keys(file), known = keys.filter((k) => Object.hasOwn(THEME_FIELDS, k)), theme = {}, bad = [];
		if (!known.length || known.length * 2 < keys.length) return null;
		for (const k of known) {
			const v = THEME_FIELDS[k](file[k]);
			if (v === undefined) bad.push(k); else theme[k] = v;
		}
		return Object.keys(theme).length ? { theme, bad } : null;
	}
	async function importTheme() {
		const [f] = await pickFiles(".json,application/json");
		if (!f) return;
		let file;
		try { file = JSON.parse(await f.text()); } catch { return toast("Це не JSON теми", true); }
		const got = readTheme(file);
		if (!got) return toast(`${f.name} — не файл теми. Тему зберігає «Ще» → «Експортувати тему» на цьому ж екрані`, true, 6000);
		const { theme, bad } = got, texts = Object.keys(BAR_TEXTS), other = texts.filter((k) => has(theme[k]) && theme[k] !== (D.theme[k] || ""));
		const take = other.length > 0 && confirm(`У файлі є вміст міні-надменю, можливо, з іншого сайту:\n\n${other.map((k) => `• ${BAR_TEXTS[k]}: ${theme[k].replace(/\s*\n\s*/g, "; ").slice(0, 120)}`).join("\n")}\n\nПоставити його й на цей сайт? «Скасувати» — лишити свій, а решту теми взяти.`);
		if (!take) for (const k of texts) delete theme[k];
		// у файлі більшість полів вигляду — це ціла тема: чого в ньому немає, там було стандартним. Кілька полів — лише правка до нинішньої
		const look = { ...plainLook(), photoRatio: "", templateStyle: "" }, absent = Object.keys(look).filter((k) => !Object.hasOwn(file, k));
		if (absent.length * 2 < Object.keys(look).length) for (const k of absent) theme[k] = look[k];
		Object.assign(D.theme, theme);
		Store.touch("base");
		rerender();
		toast(`Тему імпортовано${other.length && !take ? ", вміст міні-надменю лишився свій" : ""}${bad.length ? `. Не взято, бо значення не підходять (${bad.length}): ${bad.slice(0, 5).join(", ")}${bad.length > 5 ? "…" : ""}` : ""}`, bad.length > 0, bad.length ? 9000 : undefined);
	}

	/* ---------- готові дизайни: designs.json ----------
	 * Група: { group, note, base — спільні поля теми, items: [{ id, name, note, theme }] }; новий дизайн — запис там, коду не треба.
	 * Дизайн — усі поля вигляду одразу (не назване ним стає стандартним), тож результат не залежить від того, що було. Не чіпає KEEP:
	 * вміст міні-надменю, форму фото товарів (вона від самих фото), шаблон (розкладку обирають окремо) і «Додатковий CSS». */
	const KEEP = new Set([...Object.keys(BAR_TEXTS), "topbarEnabled", "topbarSocial", "photoRatio", "templateStyle", "customCss"]);
	const PLAIN = { glows: true, enabled: true, headerStyle: "glass", footerStyle: "columns", topbarStyle: "sunken" };
	const plainLook = () => Object.fromEntries(Object.keys(THEME_FIELDS).filter((k) => !KEEP.has(k)).map((k) => [k, PLAIN[k] ?? (k in RANGES ? 0 : ["navUppercase", "fontPlain", ...BUTTON_FLAGS].includes(k) ? false : "")]));
	const GROUPS = (Array.isArray(designs) ? designs : []).map((g) => ({ ...g, items: g.items.map((d) => ({ ...d, look: { ...plainLook(), ...readTheme({ ...g.base, ...d.theme })?.theme } })) }));
	const designOf = (id) => GROUPS.flatMap((g) => g.items).find((d) => d.id === id);
	/** Дизайн, який зараз у темі; undefined — вигляд налаштовано вручну. Поля, якого в темі ще немає, — стандартне. */
	const currentDesign = () => { const now = { ...plainLook(), ...D.theme }; return GROUPS.flatMap((g) => g.items).find((d) => Object.entries(d.look).every(([k, v]) => String(now[k] ?? "") === String(v))); };
	function setLook(look, text) {
		putTheme({ ...D.theme, ...look });
		toast(`${text} Передумали — «Скасувати» вгорі${has(D.theme.customCss) ? ". Ваш «Додатковий CSS» лишився і діє поверх" : ""}`, false, 6000);
	}

	/** Кнопки екрана: data-act; список цих дій — у switch в index.html. */
	function act(name, el) {
		switch (name) {
			case "theme-more":
				dropdown(el, [{ label: "Експортувати тему (JSON)", icon: "download", act: "theme-export" }, { label: "Імпортувати тему", icon: "upload", act: "theme-import" }, "-", { label: "Скинути кольори до стандартних", icon: "undo", danger: true, act: "theme-reset" }]);
				break;
			case "design": {
				const d = designOf(el.dataset.id);
				setLook(d.look, `Дизайн «${d.name}» застосовано.`);
				break;
			}
			case "design-plain":
				setLook(plainLook(), "Вигляд знову стандартний.");
				break;
			case "preset": {
				const p = PALETTES.find((x) => x.id === el.dataset.id);
				if (!currentPalette() && !confirm(`Кольори теми підібрано вручну. Замінити їх палітрою «${p.name}»?`)) break;
				Object.assign(D.theme, p.colors);
				syncColors();
				toast(`Палітру «${p.name}» застосовано`);
				break;
			}
			case "choice":
				D.theme[el.dataset.group + "Style"] = el.dataset.id;
				Store.touch("base");
				mark(document.querySelectorAll(`.choice[data-group="${el.dataset.group}"]`), (x) => x === el);
				draw();
				break;
			case "device":
				S.themeDevice = el.dataset.v;
				rerender();
				break;
			case "theme-tab":
				openTab(el.dataset.id);
				break;
			case "theme-undo":
				undo();
				break;
			case "btn-reset":
				putTheme({ ...D.theme, ...plainButtons() });
				toast("Кнопки знову стандартні. Передумали — «Скасувати» вгорі");
				break;
			case "palette-own": {
				const own = document.getElementById("own-color").value, colors = ownPalette(own);
				Object.assign(D.theme, colors);
				syncColors();
				toast(colors.brandLight === own ? "Палітру підібрано. Не подобається — «Скасувати» вгорі" : "Палітру підібрано. Ваш колір трохи затемнено, щоб кнопки було видно на світлому фоні", false, 6000);
				break;
			}
			case "color-reset":
				D.theme[el.dataset.key + "Light"] = D.theme[el.dataset.key + "Dark"] = "";
				syncColors();
				break;
			case "theme-export":
				closeDropdown();
				downloadFile("theme.json", JSON.stringify(D.theme, null, 1) + "\n", "application/json");
				break;
			case "theme-import":
				closeDropdown();
				importTheme();
				break;
			case "theme-reset":
				closeDropdown();
				if (!confirm("Скинути всі кольори теми до стандартних?")) break;
				for (const [k] of COLORS) D.theme[k + "Light"] = D.theme[k + "Dark"] = "";
				syncColors();
				toast("Кольори скинуто");
				break;
			case "theme-zoom":
				openPreview(`Головна сторінка з цією темою · ${screenName()}`, (f, scheme) => drawFrame(f, partHTML("site"), scheme), { mobile: mobile() });
				break;
			case "theme-blocks":
				openBlocksPreview(`Тема сайту на зразках блоків · ${screenName()}`, ["hero", "benefits", "cards", "stats", "cta"], { mobile: mobile() });
				break;
		}
	}

	/** Поле кольору: kind — "color" (вибір) або "hex" (код). Поки код пишуть, діє лише повний #rrggbb. */
	function setColor(kind, el) {
		const val = el.value.trim().toLowerCase();
		if (kind === "hex" && !/^#[0-9a-f]{6}$/.test(val)) return;
		D.theme[el.dataset.key] = val;
		syncColors(el);
	}
	/** Код дописали: #f00, f00, rgb(…) і назви стають #rrggbb, порожнє поле — стандартним кольором, а не колір — попереднім значенням. */
	document.addEventListener("change", ({ target: el }) => {
		if (el.dataset?.actInput !== "hex") return;
		const text = el.value.trim().toLowerCase(), key = el.dataset.key, mode = /Light$/.test(key) ? "Light" : "Dark", name = key.slice(0, -mode.length);
		const val = text && text !== "currentcolor" ? toHex(/^([0-9a-f]{3}|[0-9a-f]{6})$/.test(text) ? "#" + text : text) : "";
		if (text && !val) toast(`«${el.value.trim()}» — не код кольору. Приклад: #1a2b3c або #f00`, true);
		else if (val ? val !== themeVal(name, mode) : D.theme[key]) { D.theme[key] = val; syncColors(el); }
		el.value = themeVal(name, mode);
	});
	/** Адресу вебшрифту дописали: у полі лишається те, що взяла тема. */
	document.addEventListener("change", ({ target: el }) => {
		if (el.id !== "font-url") return;
		if (fontLink(el.value) === undefined) toast("Це не адреса вебшрифту. Вона починається з https:// — скопіюйте її або весь код <link> з Google Fonts", true, 6000);
		el.value = D.theme.fontStylesheetUrl || "";
	});

	return { viewTheme, mounted, act, setColor };
}
