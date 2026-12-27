/*
 * Кожне поле й ручка адмінки щось роблять: alt і підпис медіа, порядок перетягуванням, пункти меню, «ID секції», міні-надменю,
 * службові сторінки, перекриті написи, приховані товари, копія товару, питання перед видаленням.
 *
 *   node tests/controls.mjs
 *
 * Справжня адмінка з робочої теки в Google Chrome (див. chrome.mjs); дані — копія admin/base.json у памʼяті, файл не змінюється.
 */
import { work, chrome, inPage, adminFiles } from "./chrome.mjs";

/** Виконується в адмінці; A — її нутрощі (див. TAIL). */
const scenario = async (A) => {
	const out = [], { D } = A;
	const ok = (name, x, more = "") => out.push([!!x, name, x ? "" : (typeof more === "string" ? more : JSON.stringify(more))?.slice(0, 400)]);
	const main = () => document.getElementById("main");
	const go = (hash) => { location.hash = hash; A.render(); };
	const $ = (s, r = main()) => r.querySelector(s), $$ = (s, r = main()) => [...r.querySelectorAll(s)];
	const type = (el, v) => { el.type === "checkbox" ? (el.checked = v) : (el.value = v); el.dispatchEvent(new Event("input", { bubbles: true })); };
	const field = (label, root = main()) => $$(".field", root).find((f) => f.querySelector("label")?.textContent.trim() === label)?.querySelector("input, select, textarea");
	const act = (name, extra = "") => document.querySelector(`[data-act="${name}"]${extra}`);
	const site = () => new Map(A.buildSite());
	const dom = (html) => new DOMParser().parseFromString(html || "", "text/html");
	let answer = true, asked = [];
	window.confirm = (m) => { asked.push(m); return answer; };
	/** Перетягнути el за ручку на місце to (нижня половина — після нього). */
	const drag = (el, to, after) => {
		const dt = new DataTransfer(), r = to.getBoundingClientRect(), y = after ? r.bottom - 1 : r.top + 1;
		const fire = (t, type, Ev = DragEvent) => t.dispatchEvent(new Ev(type, { bubbles: true, cancelable: true, clientY: y, clientX: r.left + 5, dataTransfer: dt }));
		fire(el.querySelector(".grip"), "pointerdown", PointerEvent);
		if (!el.draggable) return false;
		fire(el, "dragstart");
		if (fire(to, "dragenter")) return false; // браузер кине сюди, лише коли рядок сам це дозволив
		fire(to, "drop");
		if (el.isConnected) fire(el, "dragend");
		document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
		return true;
	};
	const page = (slug) => D.pages.find((p) => p.slug === slug && !p.deleted);
	const shown = D.products.filter((p) => !p.deleted && p.status === "published"); // чернетка власника першою в списку тестам не заважає
	const img = D.media.find((m) => m.sizes && shown.some((p) => p.image === m.src)), prod = shown.find((p) => p.image === img.src);
	const home = page("home"), keep = structuredClone(home.blocks);
	const homeDoc = () => dom(site().get("index.html")), prodDoc = (p = prod) => dom(site().get(`shop/${p.slug}/index.html`));

	// ---------- медіа ----------
	home.blocks = [{ _type: "marketing_hero", _key: "h", values: { headline: "Г", image: { image: img.src } } }, { _type: "marketing_gallery", _key: "g", values: { images: [{ image: { image: img.src } }, { image: { image: img.src }, caption: "Свій підпис" }] } }];
	go("#/media"); act("media-open", `[data-id="${img.id}"]`).click();
	const box = document.getElementById("overlay");
	type(field("Альтернативний текст", box), "Опис «фото»"); type(field("Підпис", box), "Підпис із медіатеки"); A.closeModal();
	let h = homeDoc();
	ok("медіа: alt на сайті в блоках", $$("main img", h).length === 3 && $$("main img", h).every((i) => i.alt === "Опис «фото»"), $$("main img", h).map((i) => i.alt));
	ok("медіа: підпис під фото, свій у блоці — головніший", $$("figcaption", h).map((x) => x.textContent.trim()).join("|") === "Підпис із медіатеки|Підпис із медіатеки|Свій підпис", $$("figcaption", h).map((x) => x.textContent));
	ok("медіа: alt на сторінці товару", $("[data-gallery-main]", prodDoc()).alt === "Опис «фото»");
	prod.imageAlt = "Alt товару";
	ok("медіа: «Alt-текст фото» товару головніший", $("[data-gallery-main]", prodDoc()).alt === "Alt товару" && prodDoc().querySelector('meta[property="og:image:alt"]').content === "Alt товару");
	prod.imageAlt = null; img.alt = ""; delete img.caption;
	ok("медіа: без alt — назва товару", $("[data-gallery-main]", prodDoc()).alt === prod.title);

	// ---------- галерея: розмір і форма ----------
	home.blocks = [{ _type: "marketing_gallery", _key: "g", values: { images: [{ image: { image: img.src } }] } }];
	A.S.openBlocks.add("g"); go(`#/content/pages/${home.id}`);
	const pickIn = (label) => $$(".bf").find((x) => $(".bl", x)?.textContent === label)?.querySelector("select");
	ok("галерея: розмір і форма — у списках, спершу як було", pickIn("Розмір фото")?.selectedOptions[0].textContent === "За кількістю колонок" && pickIn("Форма фото")?.options.length === 5 && pickIn("Колонок на широких екранах")?.value === "3");
	type(pickIn("Розмір фото"), "l"); type(pickIn("Форма фото"), "auto"); go("#/media"); go(`#/content/pages/${home.id}`);
	ok("галерея: обране — в даних, на сайті й у списку після повернення", home.blocks[0].values.size === "l" && pickIn("Форма фото").selectedOptions[0].textContent === "Як саме фото" && !!$("main ul.grid--sized figure.ratio-auto", homeDoc()), home.blocks[0].values);

	// ---------- порядок ----------
	home.blocks = ["а", "б", "в"].map((x) => ({ _type: "marketing_features", _key: x, values: { headline: x, features: [{ title: x + 1 }, { title: x + 2 }, { title: x + 3 }] } }));
	A.S.openBlocks.add("б"); go(`#/content/pages/${home.id}`);
	const blocks = () => home.blocks.map((b) => b._key).join(""), feats = () => home.blocks.find((b) => b._key === "б").values.features.map((f) => f.title).join();
	A.Store.dirty.base = false;
	ok("блоки: ручка перетягує вниз", drag($$(".block")[0], $$(".block")[2], true) && blocks() === "бва" && A.Store.dirty.base, blocks());
	drag($$(".block")[2], $$(".block")[0], false);
	ok("блоки: і вгору, відкритий лишився відкритим", blocks() === "абв" && $$(".block.open").map((b) => b.dataset.k).join() === "б", blocks());
	const rows = () => $$('.block[data-k="б"] .rep-wrap');
	$(".rep-item", rows()[0]).click();
	drag(rows()[0], rows()[2], true);
	ok("список у блоці: перетягнуто, розгорнутий рядок поїхав із собою", feats() === "б2,б3,б1" && rows().map((r) => $(".rep-sub", r).hidden).join() === "true,true,false" && blocks() === "абв", [feats(), rows().map((r) => $(".rep-sub", r).hidden)]);
	$('[title="Вище"]', rows()[2]).click();
	ok("список у блоці: кнопка «Вище»", feats() === "б2,б1,б3", feats());
	drag(rows()[0], $$(".block")[0], false);
	ok("список у блоці: рядок не вилітає за межі списку", feats() === "б2,б1,б3" && blocks() === "абв");
	$(".grip", $$(".block")[0]).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
	ok("ручка: після простого клацання блок не лишається рухомим", !$$(".block")[0].draggable);
	prod.gallery = ["media/a.webp", "media/b.webp", "media/c.webp"]; go(`#/content/products/${prod.id}`);
	const ph = () => $$(".repeater .rep-item");
	drag(ph()[2], ph()[0], false);
	ok("фото товару: перетягування", prod.gallery.join() === "media/c.webp,media/a.webp,media/b.webp", prod.gallery);
	$('[title="Нижче"]', ph()[0]).click();
	ok("фото товару: кнопка «Нижче»", prod.gallery.join() === "media/a.webp,media/c.webp,media/b.webp", prod.gallery);
	prod.gallery = [];

	// ---------- видалення блоку ----------
	go(`#/content/pages/${home.id}`);
	const del = (i) => { $$('[data-act="block-menu"]')[i].click(); act("block-op", '[data-op="del"]').click(); };
	asked = []; answer = false; del(0);
	ok("блок: «Скасувати» лишає його", blocks() === "абв" && asked.length === 1 && asked[0].includes("(а)"), asked);
	answer = true; del(0);
	ok("блок: після згоди видалено", blocks() === "бв");
	home.blocks.push({ _type: "marketing_text", _key: "п", values: {} }); A.render(); asked = []; del(2);
	ok("блок: порожній — без питань", blocks() === "бв" && !asked.length);

	// ---------- меню ----------
	const menu = D.menus.find((m) => m.name === "primary"), was = structuredClone(menu.items);
	menu.items = [{ label: "Своя", url: "/contact" }, { label: "Чужа", url: "https://example.com" }]; go("#/menus/primary");
	const nav = () => $$(".nav__links a", homeDoc()), item = (i) => $$(".rep-wrap")[i];
	ok("меню: адреса іншого сайту — нова вкладка, і галочка це показує", nav()[1].target === "_blank" && !nav()[0].target && $('input[type="checkbox"]', item(1)).checked && !$('input[type="checkbox"]', item(0)).checked);
	type($('input[type="checkbox"]', item(0)), true); type($('input[type="checkbox"]', item(1)), false); type(field("Атрибут title", item(0)), "Підказка");
	ok("меню: «Відкривати в новій вкладці» діє в обидва боки", nav()[0].target === "_blank" && nav()[0].rel === "noopener" && !nav()[1].target, nav().map((a) => a.outerHTML));
	ok("меню: «Атрибут title» на сайті", nav()[0].title === "Підказка");
	drag(item(0), item(1), true);
	ok("меню: перетягування", menu.items.map((x) => x.label).join() === "Чужа,Своя");
	menu.items = was;
	const cols = () => $$(".footer__heading", homeDoc()).map((x) => x.textContent), before = cols();
	go("#/menus"); act("new-menu").click(); document.getElementById("nm-label").value = "Сервіс"; act("menu-create").click();
	ok("меню: нове порожнє — без колонки", cols().join() === before.join());
	D.menus.at(-1).items.push({ label: "Гарантія", url: "/contact", title: "Т", target: "_blank" });
	const link = $$(".footer__link", homeDoc()).find((a) => a.textContent === "Гарантія");
	ok("меню: нове — колонка підвалу", cols().join() === [...before, "Сервіс"].join() && link?.title === "Т" && link.target === "_blank", cols());
	D.menus.pop();

	// ---------- ID секції ----------
	const block = (slug, t) => page(slug).blocks.find((b) => b._type === t).values;
	home.blocks = [{ _type: "shop_featured", _key: "f", values: { anchor_id: " tyzhden " } }];
	block("product-template", "shop_product_detail").anchor_id = "product"; block("cart", "shop_cart").anchor_id = "cart"; block("footer", "site_footer").anchor_id = 'fo"ot';
	h = homeDoc();
	ok("ID секції: рекомендований товар", h.querySelector("section#tyzhden .shop-featured__layout"));
	ok("ID секції: деталі товару", prodDoc().querySelector("section#product.product-detail"));
	ok("ID секції: кошик", dom(site().get("cart/index.html")).querySelector("section#cart[data-cart]"));
	ok("ID секції: підвал", h.querySelector("footer.site-footer")?.id === 'fo"ot');
	for (const [s, t] of [["product-template", "shop_product_detail"], ["cart", "shop_cart"], ["footer", "site_footer"]]) delete block(s, t).anchor_id;

	// ---------- службові сторінки ----------
	const view = () => $$(".editor-bar a").find((a) => a.textContent.includes("Перегляд наживо"))?.getAttribute("href").replace(D.site.url.replace(/\/+$/, ""), "");
	const seo = () => $$(".side h4").some((x) => x.textContent === "SEO");
	go(`#/content/pages/${page("footer").id}`);
	ok("Footer: без SEO-полів, перегляд — на головній", !seo() && view() === "/", view());
	go(`#/content/pages/${page("product-template").id}`);
	ok("Товар: без SEO-полів, перегляд — на сторінці товару", !seo() && site().has(view().slice(1) + "/index.html"), view());
	go(`#/content/pages/${page("contact").id}`);
	ok("звичайна сторінка: SEO й перегляд на місці", seo() && view() === "/contact", view());
	go(`#/content/pages/${page("demo").id}`);
	ok("чернетка: перегляду наживо немає", view() === undefined, view());
	const trash = (slug) => { go(`#/content/pages/${page(slug).id}`); asked = []; act("item-trash").click(); return asked; };
	answer = false;
	ok("кошик: головна питає", trash("home")[0]?.includes("службова сторінка") && page("home"), asked);
	ok("кошик: сторінка кошика питає", trash("cart")[0]?.includes("типовими написами") && page("cart"), asked);
	go("#/content/pages"); $$("tr[data-row]").forEach((tr) => { if ([home.id, page("cart").id].includes(tr.dataset.id)) $('[data-act-input="bulk-one"]', tr).click(); });
	asked = []; act("bulk", '[data-op="trash"]').click();
	ok("кошик: масове переміщення теж питає", asked.length === 1 && asked[0].includes("категорії й товари") && page("home") && page("cart"), asked);
	answer = true;

	// ---------- запис у кошику ----------
	const gone = page("contact"), buttons = () => $$(".editor button").map((b) => b.textContent.trim());
	gone.deleted = "2026-12-20T00:00:00.000Z"; go(`#/content/pages/${gone.id}`);
	ok("у кошику: сказано, де він, і є «Відновити»", $("#pub-state").textContent.includes("У кошику") && $(".form .notice")?.textContent.includes("Запис у кошику") && buttons().includes("Відновити"), $("#pub-state").textContent);
	ok("у кошику: ні публікації, ні «Перегляду наживо», ні ще одного кошика", view() === undefined && !act("item-publish") && !act("item-trash"), buttons());
	act("row-op", '[data-op="restore"]').click();
	ok("у кошику: «Відновити» повертає запис на місці", !gone.deleted && view() === "/contact" && !!act("item-publish") && !!act("item-trash") && !$(".form .notice"), location.hash);

	// ---------- фото лише в CSS ----------
	const css = D.theme.customCss, name = "media/lyshe-css.webp", uses = () => A.usedIn(name).replace(/<[^>]+>/g, "");
	D.media.push({ id: "css-1", src: name, filename: "lyshe-css.webp", sizes: { sm: { src: "media/lyshe-css-300.webp" } } });
	ok("фото в CSS: поки ніде", uses() === "ніде", uses());
	for (const u of ["/media/lyshe-css.webp", "media/lyshe-css-300.webp"]) { D.theme.customCss = `body{background:url("${u}")}`; ok(`фото в CSS: ${u} — «тема сайту»`, uses() === "тема сайту", uses()); }
	asked = []; answer = false; A.deleteMedia("css-1"); answer = true;
	ok("фото в CSS: видалення застерігає", asked[0]?.includes("ще використовується на сайті") && D.media.some((m) => m.id === "css-1"), asked);
	D.theme.customCss = css; const rules = Object.values(A.C.styles)[0].rules; rules.push({ type: "style", selector: ".x", decls: { background: `url(/${name})` } });
	ok("фото в CSS: стилі компонентів", uses() === "стилі компонентів", uses());
	rules.pop(); D.media.pop();

	// ---------- міні-надменю ----------
	const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); return !!f(); };
	go("#/theme"); await until(() => $$("h3").some((x) => x.textContent === "Міні-надменю"));
	const panel = () => $$(".panel").find((p) => p.querySelector("h3")?.textContent === "Міні-надменю");
	ok("надменю: вимкнене — без полів", !field("Текст", panel()));
	type($("input", panel()), true);
	for (const [l, v] of [["Текст", "Пн–Сб 9–18"], ["Телефон", "+380 50 123 45 67"], ["Пошта", "a@example.com"], ["Адреса", "Київ"], ["Посилання", "Доставка | /dostavka-i-oplata"], ["Вигляд", "night"]]) type(field(l, panel()), v);
	const bar = homeDoc().querySelector(".topbar");
	ok("надменю: усе введене на сайті", bar?.classList.contains("topbar--night") && ["Пн–Сб 9–18", "+380 50 123 45 67", "a@example.com", "Київ"].every((x) => bar.textContent.includes(x)) && bar.querySelector('a[href^="tel:"]') && $$("a", bar).some((a) => a.textContent === "Доставка"), bar?.outerHTML);

	// ---------- написи ----------
	go("#/settings/texts"); await until(() => $("[data-text]"));
	const over = () => $$("[data-over]").map((x) => x.dataset.over);
	const n = over().length, cart = block("cart", "shop_cart");
	ok("написи: перекриті позначено", n >= 18 && over().includes("orderSubmit") && over().includes("themeDark") && !over().includes("catalog"), over());
	const all = document.createElement("textarea"); all.innerHTML = [...site()].filter(([f]) => f.endsWith(".html")).map(([, t]) => t).join("").replaceAll("<", "&lt;"); // сутності → знаки
	const lies = Object.values(A.textOverrides()).flat().filter((o) => !o.where && !all.value.includes(o.text));
	ok("написи: позначка каже правду — на сайті саме той текст", !lies.length, lies.map((o) => o.text));
	delete cart.submit_label; type(field("Надіслати замовлення"), "Купую"); A.render();
	ok("написи: очищене в блоці — діє напис, позначки немає", !over().includes("orderSubmit") && over().length === n - 1 && site().get("cart/index.html").includes(">Купую</button>"));

	// ---------- товари ----------
	const row = (p) => $(`tr[data-id="${p.id}"]`);
	prod.active = false; go("#/content/products");
	ok("прихований товар: позначка «Приховано», фільтр відрізняє", row(prod).textContent.includes("Приховано") && !row(prod).textContent.includes("Опубліковано") && row(prod).dataset.status === "hidden");
	ok("прихований товар: на сайті його немає ніде", ![...site()].some(([f, t]) => f.includes(prod.slug + "/") || t.includes(`/${prod.slug}"`)), [...site()].filter(([f, t]) => t.includes(`/${prod.slug}"`)).map(([f]) => f));
	go(`#/content/products/${prod.id}`);
	ok("прихований товар: редактор каже те саме", $(".pub-box").textContent.includes("Приховано з магазину") && view() === undefined);
	type($$(".field").find((f) => f.textContent.includes("Показувати в магазині")).querySelector("input"), true);
	ok("прихований товар: увімкнено — на сайті знову буде, щойно збережуть і опублікують", !$(".pub-box").textContent.includes("Приховано") && $(".pub-box").textContent.includes("коли збережете й опублікуєте сайт") && view(), $(".pub-box").textContent);
	prod.sku = "X-1"; prod.oldSlugs = ["stara-adresa"]; go("#/content/products"); $('[data-act="row-menu"]', row(prod)).click(); act("row-op", '[data-op="dup"]').click();
	const copy = D.products[D.products.indexOf(prod) - 1];
	ok("копія товару: без артикула, ID у CRM і старих адрес", copy.title.includes("(копія)") && copy.sku === "" && copy.crmId === "" && !copy.oldSlugs && prod.sku === "X-1" && prod.oldSlugs, copy);

	// ---------- аудит ----------
	go("#/settings/audit"); A.Store.dirty.base = false; const old = $("h1");
	$$("button").find((b) => b.textContent.trim() === "Перевірити знову").click();
	ok("аудит: «Перевірити знову» перевіряє й нічого не змінює", !A.Store.dirty.base && !old.isConnected && $$(".issue").length > 5);
	home.blocks = keep;
	return out;
};
const TAIL = `globalThis.READY = { D, C, S, Store, render, buildSite, closeModal, textOverrides, usedIn, deleteMedia };`;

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
