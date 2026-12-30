/*
 * Події для GA4, GTM і Meta Pixel (consentRuntime і shopEvents у generator.js) очима покупця: до згоди не йде нічого, після неї —
 * перегляд товару, кошик, оформлення, замовлення; суми, розміри, долари; ID товару — той самий, що у фіді; даних покупця немає.
 *
 *   node tests/events.mjs
 *
 * Сайт збирає справжня адмінка з робочої теки. У мережу нічого не йде: скрипти лічильників не вантажаться, дивимося їхню чергу.
 */
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const same = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), { є: a, треба: b });
const base = JSON.parse(work("base.json")), kind = JSON.parse(work("kinds.json")).find((k) => k.id === "clothes");
for (const c of base.collections) for (const f of kind.fields[c.slug] || []) if (!c.fields.some((x) => x.slug === f.slug)) { const { after, ...x } = f; c.fields.push(x); }
Object.assign(base.site, { title: "Перша крамниця", url: "https://shop.test", orderApiUrl: "https://api.test/api/public/order", usdRate: "40", analytics: { ga4: "G-TEST", gtm: "GTM-TEST", metaPixel: "123" } });
base.site.checkout = { npDirectory: false, delivery: [{ id: "pickup", type: "pickup", label: "Самовивіз", enabled: true }], payment: [{ id: "cash", label: "Готівка", enabled: true }] };
const day = "2026-01-02T03:04:05.000Z", row = (n, title, price, more = {}) => ({ id: "T" + n, slug: "t" + n, title, price, status: "published", updated: day, published: day, currency: "UAH", inStock: true, description: "Опис", ...more });
base.categories = [];
base.products = [
	row(1, 'Куртка "Зима" & <b>', 1500.5),
	row(2, "Комбінезон", 900, { variants: [["92", false], ["104", true]].map(([name, inStock], i) => ({ id: "v" + i, name, crmId: "S" + i, inStock, price: i ? 950 : null })) }),
	row(3, "Шапка", 10, { currency: "USD" }), row(4, "Немає", 70, { inStock: false }),
];
base.pages = base.pages.filter((p) => !["shop", "cart"].includes(p.slug));
const plain = structuredClone(base);
delete plain.site.analytics;

const br = await chrome();
try {
	const build = async (data) => {
		const t = await newTab(br, adminFiles(work, data, JSON.parse(work("components.json")), "globalThis.READY = { buildSite };"));
		await t.open("index.html");
		return new Map(await t.run(`READY.buildSite().filter(([, t]) => typeof t === "string")`));
	};
	const files = await build(base), bare = await build(plain);
	ok("без лічильників на сайті немає ні подій, ні їхньої розмітки", ![...bare].some(([f, t]) => /\.html$/.test(f) && /siteTrack|data-view-item|data-feed|shopEvents/.test(t)));

	const asked = [];
	let reply = null;
	const net = ({ url, method, body }) => {
		if (/googletagmanager|google-analytics|facebook/.test(url.hostname)) asked.push(url.hostname);
		if (!/\/order$/.test(url.pathname)) return null;
		return method === "POST" ? reply || { status: 201, body: '{"ok":true,"orderNumber":"77"}' } : { status: 204, body: "" };
	};
	const tab = () => newTab(br, (f) => files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html").replace(/^\//, "")) ?? null, { net });
	let s = await tab();
	const go = async (f) => { await s.open(f); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/${f}"`); };
	const click = (sel) => s.run(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
	/** Черги: GA4 — gtag("event", …), GTM — push({ event, ecommerce }), Pixel — fbq("track", …). */
	const seen = () => s.run(`(() => { const L = (window.dataLayer || []).map((x) => (Object.prototype.toString.call(x) === "[object Arguments]" ? [...x] : x)); return {
		ga: L.filter((x) => Array.isArray(x) && x[0] === "event").map((x) => [x[1], x[2]]), gtm: L.filter((x) => x.ecommerce).map((x) => [x.event, x.ecommerce]), nulls: L.filter((x) => x.ecommerce === null).length,
		px: (window.fbq?.queue || []).map((x) => [...x]).filter((x) => x[0] === "track").map((x) => x.slice(1)) }; })()`);
	const names = (l) => l.map((x) => x[0]).join();

	/* ---------- згода ---------- */
	await go("shop/t1/index.html");
	await click(".product-buy [data-add-to-cart]");
	let e = await seen();
	ok("до згоди: нічого не надіслано й нічого не завантажено", !e.ga.length && !e.gtm.length && !e.px.length && !asked.length, [e, asked]);
	await click('[data-consent="granted"]');
	e = await seen();
	same("після згоди йде й те, що було на цій сторінці до неї", names(e.ga), "view_item,add_to_cart");
	same("перегляд товару: ID, назва, ціна", e.ga[0]?.[1], { currency: "UAH", value: 1500.5, items: [{ item_id: "T1", item_name: 'Куртка "Зима" & <b>', price: 1500.5, quantity: 1 }] });
	ok("GTM: ті самі дані, перед кожною подією старі очищено", JSON.stringify(e.gtm) === JSON.stringify(e.ga) && e.nulls === e.gtm.length, e.gtm);
	same("Pixel: свої назви подій", names(e.px), "PageView,ViewContent,AddToCart");
	same("Pixel: товар і сума", e.px[1]?.[1], { content_type: "product", currency: "UAH", value: 1500.5, content_ids: ["T1"], contents: [{ id: "T1", quantity: 1 }] });

	/* ---------- товари ---------- */
	await go("shop/t2/index.html");
	const feed = [...files.get("feed.xml").matchAll(/<g:id>([^<]+)/g)].map((m) => m[1]);
	await click(".product-buy [data-add-to-cart]");
	await click('[data-options] input[value="104"]');
	await s.run(`(document.querySelector("[data-qty] input").value = "3", 1)`);
	await click(".product-buy [data-add-to-cart]");
	e = await seen();
	same("розмір: доки не обрано, події немає; кількість і ціна — обраного", e.ga.map(([n, d]) => [n, d.value, d.items[0].item_id, d.items[0].item_variant || "", d.items[0].quantity]), [["view_item", 950, "T2-v1", "", 1], ["add_to_cart", 2850, "T2-v1", "104", 3]]);
	ok("ID товару й розміру — ті самі, що у фіді", feed.includes("T1") && feed.includes("T2-v1"), feed);
	await go("shop/t4/index.html");
	same("товар, якого немає, теж переглядають", names((await seen()).ga), "view_item");
	await go("shop/t3/index.html");
	await click(".product-buy [data-add-to-cart]");
	same("долари — у доларах", (await seen()).ga.map(([n, d]) => [n, d.currency, d.value]), [["view_item", "USD", 10], ["add_to_cart", "USD", 10]]);

	/* ---------- кошик ---------- */
	await go("cart/index.html");
	await click('[data-cart-lines] .cart__line:nth-child(1) [data-q="1"]');
	await click('[data-cart-lines] .cart__line:nth-child(1) [data-q="-1"]');
	await click("[data-cart-lines] .cart__line:nth-child(1) .cart__remove");
	e = await seen();
	same("кошик: перегляд, більше, менше, прибрано — різницею", e.ga.map(([n, d]) => [n, d.currency, d.value]), [["view_cart", "UAH", 1500.5 + 2850 + 400], ["add_to_cart", "UAH", 1500.5], ["remove_from_cart", "UAH", 1500.5], ["remove_from_cart", "UAH", 1500.5]]);
	const send = () => s.run(`(async () => { const f = document.querySelector("[name=surname]").form, E = f.elements; E.name.value = "Іван"; E.surname.value = "Таємний"; E.phone.value = "+380000000050"; E.email.value = "ivan@secret.test"; E.consent.checked = true;
		for (const n of ["name", "surname", "phone"]) E[n].dispatchEvent(new Event("input", { bubbles: true })); f.noValidate = true; f.requestSubmit(); return 1; })()`);
	const idle = `!document.querySelector("[name=surname]").form.querySelector("[type=submit]").disabled`;
	reply = { status: 409, body: '{"error":"Ціна змінилася","price_changed":[{"index":0,"unitPriceMinor":90000}]}' };
	await send();
	await s.run("1", idle);
	e = await seen();
	same("оформлення почато — один раз; відмова сервера — не покупка, нова ціна — не зміна кошика", names(e.ga.slice(4)), "begin_checkout");
	reply = null;
	await send();
	await s.run("(globalThis.READY = 1)", `!document.querySelector("[data-cart-done]").hidden`);
	e = await seen();
	same("замовлення: номер, сума в гривнях за курсом і товари; спорожнілий кошик — не «прибрано»", e.ga.slice(5), [["purchase", { transaction_id: "77", currency: "UAH", value: 3100, items: [{ item_id: "T2-v1", item_name: "Комбінезон, розмір 104", item_variant: "104", price: 900, quantity: 3 }, { item_id: "T3", item_name: "Шапка", price: 400, quantity: 1 }] }]]);
	const buy = e.px.filter((x) => x[0] === "Purchase");
	ok("Pixel: одна покупка з номером проти повторів", buy.length === 1 && buy[0][1].value === 3100 && buy[0][2].eventID === "order-77", buy);
	ok("даних покупця в подіях немає", !/Таємний|Іван|380000000050|secret/.test(JSON.stringify(e)));

	/* ---------- збій лічильника й відмова ---------- */
	await go("shop/t1/index.html");
	await s.run(`(window.gtag = () => { throw new Error("лічильник зламано"); }, 1)`);
	await click(".product-buy [data-add-to-cart]");
	same("лічильник зламано — кошик працює", await s.run(`JSON.parse(localStorage["site-cart"]).map((x) => x.id + "×" + x.qty).join()`), "T1×1");
	s = await tab();
	asked.length = 0;
	await go("shop/t1/index.html");
	await click('[data-consent="denied"]');
	await click(".product-buy [data-add-to-cart]");
	await click('[data-consent="open"]');
	await click('[data-consent="granted"]');
	same("відмова: подій не памʼятаємо навіть після пізнішої згоди", (await seen()).ga, []);
	await click(".product-buy [data-add-to-cart]");
	same("а нові після згоди йдуть", names((await seen()).ga), "add_to_cart");
} finally { await br.close(); }
const bad = out.filter((x) => !x).length;
console.log(bad ? `\nНе пройшло: ${bad} з ${out.length}` : `\nУсе гаразд: ${out.length}`);
process.exit(bad ? 1 : 0);
