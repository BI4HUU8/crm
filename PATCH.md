# Патч: розбиття `GET /api/bootstrap` + LIMIT + прибирання ALTER-ів

Три зміни, усі — у двох файлах плюс одна міграція.

## 1. `worker.js` — новий `GET /api/shell` (фаза 1)

Легкий каркас: `settings` + агрегати. Два запити, фіксована вартість CPU,
не залежить від кількості рядків у базі.

```json
GET /api/shell
{
  "settings": { "stages": "...", "companies": "1", ... },
  "stats": {
    "contacts": 0, "companies": 0, "open_deals": 0, "pipeline": 0,
    "won": 0, "open_tasks": 0,
    "deals": 0, "activities": 0, "deal_items": 0, "shipments": 0
  }
}
```

`STATS_SQL` розширено чотирма `COUNT(*)` — вони йдуть на бейджі в навігації.

`GET /api/bootstrap` **залишено** як legacy (щоб закешований старий `index.html`
не отримав 500). Після виїзду нового фронтенду його можна видалити разом із
функцією `bootstrap()`.

## 2. `worker.js` — LIMIT/пагінація в generic-гілці (фаза 2)

Було:

```js
"SELECT * FROM " + resource + " ORDER BY id DESC"   // без LIMIT
```

Стало:

```js
"SELECT * FROM " + resource + " ORDER BY " + orderBy(resource) + " LIMIT ? OFFSET ?"
```

- `limit` за замовчуванням **500**, максимум **1000** (`?limit=`, `?offset=`)
- `ORDER_BY` зберігає ту саму семантику сортування, що була в `bootstrap()`:
  `companies` → `name COLLATE NOCASE`, `activities` → `done ASC, due_date ASC, id DESC`,
  решта → `id DESC`
- те саме застосовано до `GET /api/shipments` (`listShipments`)

Формат відповіді не змінився — масив, тому фронтенд сумісний.

## 3. `worker.js` — `ensureSchema` без ALTER-ів

Було: `CREATE TABLE` + 4 × `ALTER TABLE contacts ADD COLUMN`, які щоразу падали.

Стало: один ідемпотентний `CREATE TABLE IF NOT EXISTS shipments`, замемоїзований
на ізолят. Міграції колонок — у `migrations/001_contact_delivery_columns.sql`,
застосовуються один раз через `wrangler d1 execute`.

## 4. `index.html` — дві фази завантаження

```js
async function load() {
  await loadShell();          // фаза 1: /api/shell → навігація + бейджі
  state.loading = true;
  render();                   // каркас уже на екрані
  try { await loadLists(); }  // фаза 2: 6 паралельних GET
  finally { state.loading = false; }
  render();
}
```

`loadLists()` — `Promise.all` по `companies, contacts, deals, activities,
deal_items, shipments`. Кожен отримує власні ~10 мс, жоден не несе всю базу.
Поки фаза 2 у польоті, `#view` показує «Завантаження…» замість порожньої таблиці.

`load()` викликається і після мутацій — логіка не змінилася, просто тепер
це 1 легкий + 6 вузьких запитів замість одного важкого.

## Порядок викочування

1. `wrangler d1 execute <DB> --remote --file=./migrations/001_contact_delivery_columns.sql`
   (очікувано впаде на «duplicate column name» — колонки вже є)
2. `wrangler deploy`
3. Перевірити `GET /api/shell` і `GET /api/deals?limit=50`
4. Через кілька днів прибрати `bootstrap()` і маршрут `/api/bootstrap`

## Що НЕ зроблено (свідомо)

- Курсорна пагінація замість `OFFSET` — на поточних обсягах `OFFSET` достатньо.
- `SELECT` конкретних колонок замість `SELECT *` — наступний крок, коли
  з'явиться реальний профіль по кожному ендпоінту.
- Індекси на `deals.stage`, `activities.done`, `deal_items.deal_id` — якщо
  `STATS_SQL` почне помітно додавати до CPU.
