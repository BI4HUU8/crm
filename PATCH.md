# Патч: розбиття `GET /api/bootstrap` + сповіщення про нові замовлення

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
    "deals": 0, "activities": 0, "deal_items": 0, "shipments": 0,
    "last_deal_id": 0
  }
}
```

`last_deal_id` — `MAX(id)` у `deals`. Саме за ним фронтенд розуміє, що
прийшло нове замовлення.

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
на ізолят. Міграції колонок — у `migrations/001_contact_delivery_columns.sql`.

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

## 5. Сповіщення про нові замовлення

Реалізовано **1 + 4** з попереднього обговорення.

### 5.1 Telegram (worker)

`createOrder()` після INSERT'ів ставить `notifyTelegram()` у `ctx.waitUntil()`:

```js
if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(notifyTelegram(env, payload));
else notifyTelegram(env, payload).catch(() => {});
```

Замовлення повертається клієнту одразу, а помилка Telegram **ніколи** не ламає
створення замовлення. Для цього `fetch(request, env)` → `fetch(request, env, ctx)`,
і `ctx` протягнутий через `handleApi` у `createOrder`.

Повідомлення:

```
🛒 Нове замовлення #42
Футболка (2 items)

👤 Іван Петренко
📞 380501234567
✉️ ivan@example.com

• Футболка × 2 — 900 ₴
• Кепка × 1 — 350 ₴

💰 1 250 ₴
```

Нові ендпоінти:

| Метод | Шлях | Призначення |
|---|---|---|
| `POST` | `/api/telegram/test` | надіслати тестове повідомлення |
| `GET` | `/api/telegram/chats` | список чатів із `getUpdates` — щоб не шукати `chat_id` вручну |

Налаштування зберігаються в таблиці `settings` (`tg_token`, `tg_chat_id`) —
так само, як уже зроблено для `np_token`. Нових змінних середовища не потрібно.

### 5.2 Бейдж, оранжевий фон, звук (фронтенд)

Поллер раз на **30 с** (і одразу при поверненні на вкладку):

```js
async function pollNewOrders() {
  if (document.hidden) return;
  const d = await api("/shell");
  const before = state.newOrders;
  applyStats(d.stats, { alert: true });
  if (state.newOrders > before) { await loadLists(); render(); }
}
```

`applyStats()` порівнює `stats.last_deal_id` з попереднім значенням:

- `last_deal_id` виріс → `state.newOrders += різниця`, `body.classList.add("new-orders")`, `playDrop()`
- далі `loadLists()` підтягує свіжі списки, тож таблиця не залишається старою

**Важливо:** `alert: true` передає лише поллер. `load()` після власних мутацій
оновлює базовий `last_deal_id` мовчки — інакше замовлення, створене вами ж
у CRM, виглядало б як нове.

Візуальна частина:

- `body.new-orders { background: #fdf1e4 }` + `transition: background-color .45s`
- бейдж `.nav-badge` з кількістю на вкладці «Замовлення»
- знімається кліком по вкладці «Замовлення» (`clearNewOrders()`)

Звук «капельки» — синтез через Web Audio, **без зовнішніх файлів**:

```js
osc.type = "sine";
osc.frequency.setValueAtTime(1500, t0);
osc.frequency.exponentialRampToValueAtTime(430, t0 + 0.13);   // падіння висоти
gain.gain.exponentialRampToValueAtTime(0.28, t0 + 0.01);      // різка атака
gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);    // короткий хвіст
```

**Обмеження браузера:** автозапуск звуку заблокований до першої взаємодії
з сторінкою. `unlockAudio()` висить на першому `pointerdown` / `keydown`, тому
після будь-якого кліку звук працює. Якщо вкладку відкрито й ніхто нічого не
натискав — прийде оранжевий фон і бейдж, але без звуку. Це не обходиться.

### 5.3 Налаштування в UI

«Налаштування» → блок **Сповіщення в Telegram**: токен бота, `chat_id`,
кнопки «Зберегти», «Знайти chat_id», «Тест».

Порядок підключення:

1. `@BotFather` → `/newbot` → скопіювати токен
2. Вставити токен у CRM → «Зберегти»
3. Написати боту будь-яке повідомлення в Telegram
4. «Знайти chat_id» → «Зберегти»
5. «Тест» — має прийти повідомлення

## 6. `migrations/002_indexes.sql` — індекси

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

Чесно про очікуваний ефект: на поточних обсягах виграш мінімальний — SQLite
і так сканує ці таблиці швидко. Індекси починають важити, коли `deals` /
`activities` виростуть до десятків тисяч рядків. Ціна — кілька мікробезпечних
записів на INSERT/UPDATE.

## Порядок викочування

1. `wrangler d1 execute <DB> --remote --file=./migrations/001_contact_delivery_columns.sql`
   (очікувано впаде на «duplicate column name» — колонки вже є)
2. `wrangler d1 execute <DB> --remote --file=./migrations/002_indexes.sql`
3. `wrangler deploy`
4. Перевірити `GET /api/shell` і `GET /api/deals?limit=50`
5. Налаштування → Telegram → токен → chat_id → «Тест»
6. Через кілька днів прибрати `bootstrap()` і маршрут `/api/bootstrap`

## Що НЕ зроблено (свідомо)

- Курсорна пагінація замість `OFFSET` — на поточних обсягах `OFFSET` достатньо.
- `SELECT` конкретних колонок замість `SELECT *` — наступний крок.
- Web Push / Service Worker — працює із закритою вкладкою, але потребує
  VAPID-ключів і окремого шару. Telegram уже закриває цю потребу.
- Повторні спроби надіслати повідомлення, якщо Telegram відповів помилкою —
  зараз просто тихо логується у відповідь `waitUntil`.
