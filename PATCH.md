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

## Сповіщення про нові замовлення

**Зараз немає жодних.** Перевірено по всьому проєкту:

| Що шукали | Результат |
|---|---|
| Email / SMTP / Resend / MailChannels | немає |
| Telegram / Slack / webhook | немає |
| Browser `Notification` API | немає |
| Поллінг (`setInterval`) на фронті | немає (єдиний `setTimeout` — дебаунс пошуку міст НП) |
| Бейдж / лічильник нових | немає |

`createOrder()` робить три INSERT'и і повертає `{ contact, deal, items }`.
Далі — тиша. Нове замовлення видно лише тоді, коли хтось відкриє CRM
і вручну перезавантажить сторінку.

### Варіанти, за зростанням складності

1. **Telegram-бот** (найдешевше, без домену й пошти) — у `createOrder()`
   після INSERT'ів `fetch` на `https://api.telegram.org/bot<token>/sendMessage`.
   Токен і `chat_id` — у `settings` (як уже зроблено для `np_token`).
   Плюс: працює навіть коли CRM закрита. Мінус: потрібен бот і чат.
2. **Email через поштовий API** (Resend / MailChannels) — той самий підхід,
   але потрібен верифікований домен.
3. **Webhook на свій endpoint** — `POST` із JSON замовлення, далі куди завгодно.
4. **Поллінг + бейдж у CRM** — `setInterval` на `/api/shell` раз на 30–60 с,
   порівняння `stats.deals` з попереднім, бейдж на вкладці «Замовлення».
   Не замінює 1–3 (працює лише при відкритій вкладці), але добре як UI-шар.

Рекомендація: **1 + 4**. Telegram дає сповіщення поза браузером, бейдж —
видимість усередині CRM. Обидва — кілька десятків рядків, без нових залежностей.

## Порядок викочування

1. `wrangler d1 execute <DB> --remote --file=./migrations/001_contact_delivery_columns.sql`
   (очікувано впаде на «duplicate column name» — колонки вже є)
2. `wrangler d1 execute <DB> --remote --file=./migrations/002_indexes.sql`
3. `wrangler deploy`
4. Перевірити `GET /api/shell` і `GET /api/deals?limit=50`
5. Через кілька днів прибрати `bootstrap()` і маршрут `/api/bootstrap`

## 5. `migrations/002_indexes.sql` — індекси

```sql
CREATE INDEX IF NOT EXISTS idx_deals_stage        ON deals(stage);
CREATE INDEX IF NOT EXISTS idx_activities_open    ON activities(done) WHERE done = 0;
CREATE INDEX IF NOT EXISTS idx_activities_due     ON activities(due_date);
CREATE INDEX IF NOT EXISTS idx_deal_items_deal_id ON deal_items(deal_id);
CREATE INDEX IF NOT EXISTS idx_shipments_deal_id  ON shipments(deal_id);
CREATE INDEX IF NOT EXISTS idx_shipments_contact_id ON shipments(contact_id);
CREATE INDEX IF NOT EXISTS idx_deals_contact_id   ON deals(contact_id);
CREATE INDEX IF NOT EXISTS idx_activities_contact_id ON activities(contact_id);
CREATE INDEX IF NOT EXISTS idx_activities_deal_id ON activities(deal_id);
```

`idx_activities_open` — частковий (`WHERE done = 0`): покриває рівно
`COUNT(*) FROM activities WHERE done = 0` і менший за повний індекс по `done`.

Чесно про очікуваний ефект: на поточних обсягах виграш мінімальний —
SQLite і так сканує ці таблиці швидко. Індекси починають важити, коли
`deals` / `activities` виростуть до десятків тисяч рядків. Ціна — кілька
мікробезпечних записів на INSERT/UPDATE, на цьому масштабі неюхтувана.

## Що НЕ зроблено (свідомо)

- Курсорна пагінація замість `OFFSET` — на поточних обсягах `OFFSET` достатньо.
- `SELECT` конкретних колонок замість `SELECT *` — наступний крок, коли
  з'явиться реальний профіль по кожному ендпоінту.
- **Сповіщення про нові замовлення — їх немає взагалі.** `POST /api/orders`
  створює contact + deal + deal_items і повертає JSON. Жодного листа,
  Telegram-повідомлення, webhook'а чи поллінгу на фронті немає.
  Деталі — у розділі «Сповіщення» нижче.
