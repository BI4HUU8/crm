/*
 * templates.js — шаблони сайту: як розставлено сторінки. Лише стилі поверх тієї самої розмітки, тож кошик, фільтри, форми, адреси, SEO
 * і дані від шаблону не залежать. Під'єднує generator.js (сам файл нічого не імпортує); вибір — поле теми templateStyle, вкладка «Шаблони».
 *
 * Новий шаблон — запис у TEMPLATES, більше нічого. { id, name, note, photos, css }; photos: "big" — фото в картках товарів ширші за малу
 * копію (300 px), тож сайт дає браузерові всі копії на вибір.
 *
 * Стилі шаблону стоять ПЕРЕД рештою теми, тому:
 *   — розкладка (сітка, порядок, розміри) — із «main» на початку: так вона сильніша за вигляд карток із теми;
 *   — вигляд (тло, рамка, відступи :root) — без «main»: своє налаштування власника (картки, відступи, ширина) перекриває шаблон.
 * Чого не можна (перевіряє tests/templates.mjs): ховати, вимикати натискання, міняти display у <li> і в того, що ховає скрипт (hidden),
 * фіксувати поверх сторінки, вантажити файли; кольори — лише змінними теми (виняток — затемнення фото під білим текстом).
 * Після зміни: node tests/templates.mjs (SHOTS=тека — зі знімками екрана).
 */
const GOODS = "main .grid--tiles:has(> li > article)", CARD = "main .grid--tiles > li > article", CATS = "main .grid--tiles:has(> li > .tile)";
/** Товар рядком; у каруселі товари лишаються картками. */
const ROW = "main .grid--tiles:not(.rail__track) > li > article";

/** Заголовки блоків ліворуч, а не по центру. */
const HEAD_START = `
.head { max-width: none; margin-inline: 0; text-align: start; }
.head .lead { margin-inline: 0; }
.head :is(.heading, .display), .featured__heading, .product-info .display, .split .heading, .hero:not(.hero--center) .hero-title { margin-inline: 0; text-align: start; }
main .tabs__list { margin-inline: 0; }`;
/** Картка блока з іконкою чи номером («Переваги», «Кроки»): не тариф, не відгук і не кольорова. */
const NOTE = ".card:where(.grid > .pad:not(.bg-dark, .bg-brand, .bg-soft, :has(> .plan-head, > .quoted)))";

/** Категорії рядками: мале фото й назва поруч. */
const CATS_ROWS = `
.tile { border-radius: var(--radius-lg); background: var(--color-surface); box-shadow: 0 0 0 1px var(--color-border); }
${CATS} { grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 12px; }
main .tile { display: flex; align-items: center; gap: 14px; height: 100%; padding: 8px; }
main .tile > .media { flex: none; width: 60px; aspect-ratio: 1; border-radius: var(--radius); }
main .tile > .title { min-width: 0; margin: 0; overflow-wrap: anywhere; }`;

/** Сторінка товару для тих, хто читає: фото менше, характеристики — таблицею. */
const PRODUCT_FACTS = `
main .product-detail .split { --split: minmax(0, 5fr) minmax(0, 7fr); --split-gap: clamp(24px, 3.4vw, 48px); }
main .product-detail .display { font-size: clamp(24px, 2.6vw, 34px); }
main .product-specs { gap: 0; }
main .product-specs > div { padding-block: 9px; border-block-end: 1px solid var(--color-border); }`;

export const TEMPLATES = [
	{ id: "", name: "Стандартний", note: "Заголовки по центру, товари по чотири в ряд, велике фото під вступом.", css: "" },

	{
		id: "magazine", name: "Журнал", photos: "big",
		note: "Вступ і фото поруч, заголовки ліворуч із лінією, перший товар у добірці — великий. Для магазину з характером і кількома колекціями.",
		css: `${HEAD_START}
.head { padding-block-end: 18px; border-block-end: 1px solid color-mix(in srgb, currentColor 22%, transparent); }
.rail--goods { --n: 3; }
${NOTE} { padding: 0; border-radius: 0; background: none; box-shadow: none; }
@media (min-width: 641px) {
  ${CATS} { grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
  main .tile > .media { aspect-ratio: 4 / 5; }
  main .tile > .title { font-family: var(--font-display); font-size: clamp(18px, 1.7vw, 24px); font-weight: var(--font-weight-display); }
  ${GOODS} { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 961px) {
  main .hero:not(.hero--center):has(> .hero-media) { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: clamp(32px, 5vw, 80px); width: min(100% - var(--gutter) * 2, var(--wide-width)); margin-inline: auto; padding-block-start: clamp(28px, 3vw, 48px); }
  main .hero:not(.hero--center):has(> .hero-media) > * { width: auto; min-width: 0; margin: 0; }
  main .hero:not(.hero--center) > .hero-media { aspect-ratio: 1; }
  main .hero:not(.hero--center):has(> .hero-media) .hero-title { font-size: clamp(38px, 4.3vw, 66px); }
  main .hero:not(.hero--center):has(> .hero-media) .hero-row { --split: minmax(0, 1fr); --align: start; }
  ${GOODS}:has(> li:nth-child(4)):not(:has(> .shop-item)) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  ${GOODS}:not(:has(> .shop-item)) > li:first-child:has(~ li:nth-child(5)) { grid-column: span 2; grid-row: span 2; }
  ${GOODS}:not(:has(> .shop-item)) > li:first-child:has(~ li:nth-child(5)) .title { font-family: var(--font-display); font-size: clamp(20px, 2vw, 28px); font-weight: var(--font-weight-display); }
  main .product-detail .split { --split: minmax(0, 7fr) minmax(0, 5fr); --split-gap: clamp(32px, 4vw, 64px); }
  main .product-detail .split > .stack:has(> .product-thumbs) { grid-template-columns: 76px minmax(0, 1fr); align-items: start; }
  main .product-detail .split > .stack > .product-main { grid-area: 1 / 2; }
  main .product-detail .split > .stack > .product-thumbs { grid-area: 1 / 1; grid-template-columns: minmax(0, 1fr); }
  main .product-detail .split > .stack:not(:has(> .product-thumbs)) > .product-main { grid-area: auto; }
}`,
	},

	{
		id: "dense", name: "Щільний каталог",
		note: "Більше товарів на екрані: до шести в ряд, дрібніші заголовки, категорії компактними рядками. Для великого асортименту.",
		css: `
:root { --section-space: clamp(32px, 3.4vw, 52px); --wide-width: 1360px; --pad: clamp(16px, 1.6vw, 22px); }${HEAD_START}
.head { margin-block-end: 18px; }
main .head .heading { font-size: clamp(22px, 2.2vw, 30px); }
main .hero { padding-block-start: clamp(20px, 2.4vw, 36px); }
main .hero-title { max-width: 26ch; font-size: clamp(28px, 3.4vw, 46px); line-height: 1.08; }
main .hero-row { margin-top: 18px; }
main .hero-media { margin-top: 24px; }${CATS_ROWS}
main .grid--tiles .title { font-size: var(--fs-sm); }
${CARD} > .media + .stack { gap: 8px; margin-top: 10px; }
.rail--goods { --n: 6; }
@media (max-width: 960px) { .rail--goods { --n: 4; } }
@media (max-width: 640px) { .rail--goods { --n: 2.4; } }
@media (min-width: 641px) {
  ${GOODS} { gap: 24px 14px; grid-template-columns: repeat(auto-fill, minmax(172px, 1fr)); }
}
@media (min-width: 961px) {
  main .hero-media { aspect-ratio: 16 / 5; }
  ${GOODS} { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  ${GOODS}:has(> li:nth-child(5)) { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
  main .grid:not(.grid--auto, .bento):has(> .card:nth-child(4)) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}${PRODUCT_FACTS}`,
	},

	{
		id: "list", name: "Список",
		note: "Товари рядками: фото, назва, ціна й кнопка поруч. Для товарів, які обирають за назвою, розміром і ціною.",
		css: `
.grid--tiles:where(:not(.rail__track)) > li > article { border-radius: var(--radius-xl); background: var(--color-surface); box-shadow: 0 0 0 1px var(--color-border); }${HEAD_START}
main .head .heading { font-size: clamp(24px, 2.6vw, 36px); }${CATS_ROWS}
${GOODS} { grid-template-columns: minmax(0, 1fr); gap: 12px; }
${ROW} { --photo: 104px; display: grid; grid-template-columns: var(--photo) minmax(0, 1fr); align-items: center; gap: 16px; height: auto; padding: 10px; }
${ROW} > .media { align-self: start; border-radius: var(--radius-lg); }
${ROW} > .media + .stack { display: grid; gap: 6px 24px; margin: 0; padding: 4px 0; }
${ROW} > .stack > :is(.btn, .card__soldout) { place-self: center start; margin: 0; }
${ROW} > .flags { inset-block-start: 14px; inset-inline-start: 14px; max-width: calc(var(--photo) - 8px); }
${ROW} > .goods__tools { inset-block: calc(var(--photo) + 6px) auto; inset-inline: calc(var(--photo) - 34px) auto; translate: 0 -100%; }
@media (hover: hover) {
  ${ROW} { min-height: 148px; }
}
@media (min-width: 641px) {
  main .grid:not(.bento):has(> .card--flush) { grid-template-columns: minmax(0, 1fr); }
  main .grid:not(.bento) > .card--flush.col { flex-direction: row; }
  main .grid:not(.bento) > .card--flush.col > .media { flex: none; width: 34%; }
  main .grid:not(.bento) > .card--flush.col > .pad { justify-content: center; }
  main .grid:not(.bento) > .card--flush.col > .pad > .foot { margin-block-start: 0; }
}
@media (min-width: 801px) {
  ${ROW} { --photo: 150px; gap: 28px; padding: 12px 28px 12px 12px; }
  ${ROW} > .media + .stack { grid-template-columns: minmax(0, 1fr) minmax(110px, auto) minmax(150px, auto); align-items: center; }
  ${ROW} > .stack > .title { grid-column: 1; font-size: var(--fs-lg); }
  ${ROW} > .stack > .card__options { grid-area: 2 / 1; }
  ${ROW} > .stack > .price { grid-area: 1 / 2; justify-content: end; }
  ${ROW} > .stack > :is(.btn, .card__soldout) { grid-area: 1 / 3; place-self: center end; }
  ${ROW} > .stack:has(> .card__options) > :is(.price, .btn, .card__soldout) { grid-row: 1 / span 2; }
  ${ROW} > .stack:has(> .card__options) > .price { align-self: center; }
}${PRODUCT_FACTS}`,
	},

	{
		id: "gallery", name: "Великі фото", photos: "big",
		note: "Вступ просто на фото, широкі сторінки, три великі товари в ряд, назви категорій на знімках. Для речей, які обирають очима.",
		css: `
:root { --wide-width: 1440px; }
.rail--goods { --n: 3; }
main .hero:has(> .hero-media) { display: grid; padding: 0; margin-block-start: 16px; }
main .hero:has(> .hero-media) > * { grid-area: 1 / 1; min-width: 0; }
main .hero > .hero-media { height: 100%; min-height: clamp(520px, 48vw, 700px); margin-block: 0; aspect-ratio: auto; }
main .hero > .hero-media::before { content: ""; position: absolute; inset: 0; z-index: 1; background: linear-gradient(#0f0e0d1a, #0f0e0d99 50%, #0f0e0de6); }
main .hero > .hero-media > .chip { z-index: 2; inset-block: 16px auto; inset-inline: auto 16px; }
main .hero:has(> .hero-media) > .wrap { --color-text: var(--color-on-night); --color-text-secondary: #ffffffd9; --color-muted: #ffffffbf; --color-surface: var(--color-night); --color-sunken: #ffffff1f; --color-border: #ffffff29; --color-border-strong: #ffffff40; --color-brand: var(--color-on-night); --color-on-brand: var(--color-night); --color-brand-strong: color-mix(in srgb, var(--color-on-night) 84%, var(--color-night)); position: relative; z-index: 1; align-self: end; padding: 88px clamp(6px, 2.4vw, 40px) clamp(28px, 4vw, 60px); color: #fff; }
main .hero:has(> .hero-media) .hero-title { font-size: clamp(36px, 5.4vw, 80px); }
main .hero:not(.hero--center):has(> .hero-media) .hero-title { margin-inline: 0; text-align: start; }
main .hero:has(> .hero-media) .hero-row { margin-top: 24px; }
${GOODS} { gap: clamp(32px, 4vw, 56px) clamp(16px, 2vw, 32px); }
${CARD} > .stack { justify-items: center; text-align: center; }
${CARD} > .stack > .price { justify-content: center; }
${CARD} > .stack > :is(.btn, .card__soldout) { place-self: center; }
main .grid--tiles .title { font-size: var(--fs-lg); }
main .grid:not(.bento) > .card--flush.col > .media { aspect-ratio: 4 / 5; }
${CATS} { gap: 16px; }
main .tile { position: relative; }
main .tile > .title { position: absolute; z-index: 1; inset-block-end: 14px; inset-inline-start: 14px; max-width: calc(100% - 28px); margin: 0; padding: 9px 16px; border-radius: var(--radius); background: var(--color-surface); color: var(--color-text); overflow-wrap: anywhere; }
@media (max-width: 640px) {
  .rail--goods { --n: 1.25; }
  ${GOODS}, ${CATS} { grid-template-columns: minmax(0, 1fr); }
}
@media (min-width: 641px) {
  ${GOODS} { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  ${CATS} { grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); }
}
@media (min-width: 961px) {
  ${GOODS} { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  main .product-detail .split { --split: minmax(0, 3fr) minmax(0, 2fr); --split-gap: clamp(32px, 4vw, 72px); }
}`,
	},
];

/** Шаблон теми t; стандартний — для вимкненої теми й для невідомого імені (дані з новішої чи чужої адмінки). */
export const templateOf = (t) => (t?.enabled !== false && TEMPLATES.find((x) => x.id === t?.templateStyle)) || TEMPLATES[0];
