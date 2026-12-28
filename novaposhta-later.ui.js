/* Пізніше.
   Інтерфейс Нової Пошти за токеном: токен і відправник у «Налаштуваннях», створення ТТН, оновлення статусів, друк.
   Зараз CRM його не завантажує; що це, як увімкнути й що спершу виправити — novaposhta-later.js.
   Класичний скрипт, як reports.ui.js: бере state, settings, api, esc, npSuggest та інші помічники з index.html, а віддає npLater. */
npLater = (() => {
  document.head.insertAdjacentHTML("beforeend", `<style>
    .np-help{margin-top:12px;border-top:1px solid var(--line);padding-top:10px}
    .np-help summary{cursor:pointer;font-weight:600;color:var(--accent-text);font-size:14px;list-style:none}
    .np-help summary::-webkit-details-marker{display:none}
    .np-help summary:before{content:"＋ ";font-weight:700}
    .np-help[open] summary:before{content:"− "}
    .np-help ol{margin:10px 0 0 18px;padding:0;font-size:14px;color:var(--muted);line-height:1.75}
    .np-help ol b{color:var(--ink)}
    .np-tabs{display:flex;gap:6px;margin-bottom:14px}
    .np-tabs button{flex:1;padding:9px 8px;border:1px solid var(--border);background:var(--panel);border-radius:9px;cursor:pointer;font-size:14px}
    .np-tabs button.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent-text);font-weight:600}
    .np-sec{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:600;margin:14px 0 8px}
  </style>`);
  $("#npSaveBtn").insertAdjacentHTML("beforebegin", '<button type="button" class="btn" id="npTrackBtn">Отримати статус</button>');
  $("#npSaveBtn").insertAdjacentHTML("afterend", '<button type="button" class="btn primary" id="npCreateBtn" style="display:none">Створити ТТН</button>');

  const readSettings = (raw) => ({
    np_token: raw.np_token_set ? "1" : "",
    np_sender: raw.np_sender || "{}",
    np_auto_stage: raw.np_auto_stage === undefined ? true : truthy(raw.np_auto_stage),
    tg_notify_np: raw.tg_notify_np === undefined ? true : truthy(raw.tg_notify_np),
    tg_notify_np_bad: truthy(raw.tg_notify_np_bad ?? raw.tg_notify_np ?? "1"), // доки не чіпали — як «доставлено»
  });

  /* Перемикачі в «Автоматизація та сповіщення» */
  const AUTOMATION = [
    ["np_auto_stage", "Автостатус за ТТН", "Статус замовлення змінюється сам: посилка в дорозі → «Відправлені», отримано → «Виконані», відмова → «Відмовлено». Статуси посилок оновлюються кожні 30 хвилин."],
    ["tg_notify_np", "Сповіщення в Telegram: доставка посилок", "Прибуло у відділення, отримано"],
    ["tg_notify_np_bad", "Сповіщення в Telegram: проблеми з посилками", "Відмова, невдала спроба доставки, припинено зберігання"],
  ];

  /* ---------- Налаштування: токен і відправник ---------- */
  function npSenderCfg() {
    try { return JSON.parse(settings.np_sender || "{}") || {}; } catch (e) { return {}; }
  }

  /* Відправник — лише відділення: з поштомата Нова Пошта приймає тільки через свій застосунок */
  const npSenderFind = (city) => async (q) => {
    const r = await npBranchFind(city)(q);
    return typeof r === "string" ? r : r.filter(w => !w.postomat);
  };

  function viewNpSender() {
    const s = npSenderCfg();
    const sel = (opts, cur) => opts.map(([v, l]) =>
      '<option value="' + v + '" ' + (v === cur ? "selected" : "") + '>' + l + '</option>').join("");
    const payer = [["Sender", "Відправник"], ["Recipient", "Отримувач"]];
    const pay = [["Cash", "Готівка"], ["NonCash", "Безготівкова"]];

    return foldOpen("np_sender", "Нова Пошта — відправник") +
      '<div class="settings">' +
        '<div class="setting" style="display:block">' +
          '<div class="hint">Звідки оформлюються накладні. Заповніть один раз — далі ТТН створюється однією кнопкою.</div>' +
          '<div class="field" style="margin-top:12px"><label for="npSenderCity">Місто відправника</label>' +
            '<input type="text" id="npSenderCity" autocomplete="off" placeholder="Почніть вводити назву…" value="' + esc(s.city_name || "") + '">' +
            '<div class="np-suggest" id="npSenderCityList"></div>' +
          '</div>' +
          '<div class="field"><label for="npSenderWarehouse">Відділення відправника</label>' +
            '<input type="text" id="npSenderWarehouse" autocomplete="off" placeholder="Номер або адреса" value="' + esc(s.warehouse_name || "") + '">' +
            '<div class="np-suggest" id="npSenderWarehouseList"></div>' +
          '</div>' +
          '<div class="row">' +
            '<div class="field"><label for="npSenderPhone">Телефон відправника</label><input type="text" id="npSenderPhone" placeholder="380501234567" value="' + esc(s.phone || "") + '"></div>' +
            '<div class="field"><label for="npSenderPayer">Платник</label><select id="npSenderPayer">' + sel(payer, s.payer_type || "Sender") + '</select></div>' +
          '</div>' +
          '<div class="row">' +
            '<div class="field"><label for="npSenderPay">Форма оплати</label><select id="npSenderPay">' + sel(pay, s.payment_method || "Cash") + '</select></div>' +
            '<div class="field"><label for="npSenderWeight">Вага за замовч., кг</label><input type="number" step="0.1" min="0.1" id="npSenderWeight" value="' + esc(s.weight || "0.5") + '"></div>' +
          '</div>' +
          '<div class="row">' +
            '<div class="field"><label for="npSenderSeats">Кількість місць</label><input type="number" min="1" id="npSenderSeats" value="' + esc(s.seats || "1") + '"></div>' +
            '<div class="field"><label for="npSenderDesc">Опис вантажу</label><input type="text" id="npSenderDesc" value="' + esc(s.description || "Товари") + '"></div>' +
          '</div>' +
          '<div class="token-row">' +
            '<button class="btn primary" id="npSenderSave">Зберегти відправника</button>' +
            '<button class="btn" id="npSenderFind">Знайти контрагента</button>' +
          '</div>' +
          '<div class="np-hint" id="npSenderMsg">' +
            (s.counterparty_ref
              ? 'Контрагента знайдено: ' + esc(s.counterparty_name || "—") + (s.contact_ref ? "" : " · контактну особу не знайдено")
              : 'Контрагента ще не знайдено — натисніть «Знайти контрагента».') +
          '</div>' +
        '</div>' +
      '</div>' +
    '</details>';
  }

  function initNpSender() {
    const s = npSenderCfg();
    const draft = {
      city_ref: s.city_ref || "", city_name: s.city_name || "",
      warehouse_ref: s.warehouse_ref || "", warehouse_name: s.warehouse_name || "",
    };

    const setBranch = (w) => { draft.warehouse_ref = w ? w.ref : ""; draft.warehouse_name = w ? w.name : ""; };
    npSuggest($("#npSenderCity"), $("#npSenderCityList"), 2, npCityFind, (c) => {
      draft.city_ref = c ? c.ref : "";
      draft.city_name = c ? c.label : "";
      setBranch(null);
      $("#npSenderWarehouse").value = "";
    }, !!draft.city_ref);
    npSuggest($("#npSenderWarehouse"), $("#npSenderWarehouseList"), 0, npSenderFind(() => draft.city_ref), setBranch, !!draft.warehouse_ref);

    $("#npSenderSave").onclick = async () => {
      const next = Object.assign({}, s, draft, {
        phone: $("#npSenderPhone").value.trim(),
        payer_type: $("#npSenderPayer").value,
        payment_method: $("#npSenderPay").value,
        weight: $("#npSenderWeight").value,
        seats: $("#npSenderSeats").value,
        description: $("#npSenderDesc").value.trim(),
      });
      if (!next.city_ref) { $("#npSenderMsg").textContent = "Оберіть місто відправника зі списку"; return; }
      if (!next.warehouse_ref) { $("#npSenderMsg").textContent = "Оберіть відділення відправника"; return; }
      try {
        await api("/settings", {method:"PUT", body: JSON.stringify({np_sender: JSON.stringify(next)})});
        settings.np_sender = JSON.stringify(next);
        $("#npSenderMsg").textContent = "Відправника збережено.";
      } catch (e) { $("#npSenderMsg").textContent = "Помилка: " + e.message; }
    };

    $("#npSenderFind").onclick = async () => {
      $("#npSenderMsg").textContent = "Шукаємо контрагента…";
      try {
        const r = await api("/np/sender", {method:"POST", body: JSON.stringify({})});
        if (!r.ok) { $("#npSenderMsg").textContent = r.error || "Не знайдено"; return; }
        settings.np_sender = JSON.stringify(r.sender);
        $("#npSenderMsg").textContent = "Контрагента знайдено: " + (r.sender.counterparty_name || "—");
      } catch (e) { $("#npSenderMsg").textContent = "Помилка: " + e.message; }
    };
  }

  function viewNovaPoshta() {
    return foldOpen("np", "Нова Пошта") +
      '<div class="settings">' +
        '<div class="setting" style="display:block">' +
          '<div class="setting-t">API-токен</div>' +
          '<div class="hint">Ключ з особистого кабінету Нової Пошти. Потрібен для створення та відстеження посилок.</div>' +
          '<div class="token-row">' +
            '<input type="password" id="npTokenInput" aria-label="API-токен Нової Пошти" placeholder="' + (settings.np_token ? "Збережено — введіть новий, щоб замінити" : "Вставте API-токен") + '" autocomplete="new-password">' +
            '<button class="btn primary" id="npTokenSave">Зберегти</button>' +
            '<button class="btn" id="npTokenCheck">Перевірити</button>' +
          '</div>' +
          '<div class="np-hint" id="npTokenMsg">' + (settings.np_token ? 'Токен збережено.' : 'Токен ще не додано.') + '</div>' +
          '<details class="np-help">' +
            '<summary>Де взяти токен?</summary>' +
            '<ol>' +
              '<li>Увійдіть у кабінет <b>my.novaposhta.ua</b>.</li>' +
              '<li>Відкрийте <b>Налаштування → Безпека</b> (розділ «API»).</li>' +
              '<li>У блоці <b>«API-ключі»</b> натисніть <b>«Створити новий ключ»</b>.</li>' +
              '<li>Скопіюйте ключ (довгий рядок із цифр і літер) і вставте його в поле вище.</li>' +
              '<li>Натисніть <b>«Зберегти»</b>, потім <b>«Перевірити»</b>.</li>' +
            '</ol>' +
            '<div class="np-hint">Пряме посилання: my.novaposhta.ua/settings/index#apikeys</div>' +
          '</details>' +
        '</div>' +
      '</div>' +
    '</details>' +
    viewNpSender();
  }

  /* ---------- Посилки: статуси й друк ---------- */
  const printUrl = (number, kind) => "/api/np/print?number=" + encodeURIComponent(number) + (kind ? "&kind=" + kind : "");
  const printLinks = (number) =>
    '<a class="btn sm" target="_blank" rel="noopener" href="' + printUrl(number) + '">Друк ТТН</a>' +
    '<a class="btn sm" target="_blank" rel="noopener" href="' + printUrl(number, "marking") + '">Маркування</a>';

  const shipmentButtons = (s) => s.carrier ? "" : '<button class="btn" data-np-refresh="' + s.id + '">Оновити статус</button>' + printLinks(s.number);

  function bind() {
    /* --- Нова Пошта: токен --- */
    const tokenSave = $("#npTokenSave");
    if (tokenSave) tokenSave.onclick = async () => {
      const v = $("#npTokenInput").value.trim();
      if (!v) { $("#npTokenMsg").textContent = settings.np_token ? "Токен уже збережено. Введіть новий, щоб замінити." : "Вставте токен."; return; }
      try {
        await api("/settings", {method:"PUT", body: JSON.stringify({np_token: v})});
        settings.np_token = "1";
        $("#npTokenInput").value = "";
        $("#npTokenInput").placeholder = "Збережено — введіть новий, щоб замінити";
        $("#npTokenMsg").textContent = "Токен збережено.";
      } catch (e) { $("#npTokenMsg").textContent = "Помилка: " + e.message; }
    };
    const tokenCheck = $("#npTokenCheck");
    if (tokenCheck) tokenCheck.onclick = async () => {
      const v = $("#npTokenInput").value.trim();
      $("#npTokenMsg").textContent = "Перевіряємо…";
      try {
        const r = await api("/np/check", {method:"POST", body: JSON.stringify({token: v})});
        $("#npTokenMsg").textContent = r.ok ? "Токен дійсний." : (r.error || "Токен недійсний.");
      } catch (e) { $("#npTokenMsg").textContent = "Помилка: " + e.message; }
    };

    if ($("#npSenderCity")) initNpSender();

    document.querySelectorAll("[data-np-refresh]").forEach(b => b.onclick = async () => {
      toast("Оновлюємо статус…");
      try { const r = await api("/shipments/" + b.dataset.npRefresh, {method:"PUT"}); await load(); toast("Статус: " + (r.status || "без змін")); }
      catch (e) { fail("Статус не оновлено")(e); }
    });
    document.querySelectorAll("[data-np-refresh-all]").forEach(b => b.onclick = async () => {
      b.disabled = true; b.textContent = "Оновлюємо…";
      try {
        const r = await api("/np/refresh", {method:"POST", body: JSON.stringify({})});
        if (r.error) throw new Error(r.error);
        await load();
        toast(r.left ? "Оновлено частину посилок, лишилося: " + r.left + ". Натисніть ще раз або зачекайте до 30 хв" : "Статуси посилок оновлено");
      } catch (e) { fail("Не вдалося оновити")(e); b.disabled = false; b.textContent = "Оновити всі"; }
    });
  }

  /* ---------- Вікно посилки: вкладка «Створити ТТН» ---------- */
  const NP_REC = { city_ref:"", city_name:"", warehouse_ref:"", warehouse_name:"", postomat:false, max_cost:0, street_ref:"", street_name:"" };
  let npRec = { ...NP_REC };

  function openModal(deal, existing) {
    const dealId = deal.id;
    const contact = state.data.contacts.find(c => c.id === deal.contact_id) || {};
    const shipments = state.data.shipments || [];
    const isRepeat = state.data.deals.filter(d => d.contact_id === deal.contact_id).length > 1;
    const prev = shipments.filter(s => s.contact_id === deal.contact_id && s.deal_id !== dealId).sort((a,b) => b.id - a.id)[0];

    const cfg = npSenderCfg();
    const senderReady = !!(cfg.city_ref && cfg.warehouse_ref && cfg.counterparty_ref && cfg.contact_ref);

    npRec = { ...NP_REC };

    // Спершу дані самого замовлення, і лише коли їх немає — контакта й попередньої посилки
    const buyer = dealBuyer(deal, contact);
    const place = placeText(buyer);
    const from = place ? { city: [buyer.city, buyer.region].filter(Boolean).join(", "), cityRef: buyer.cityRef, branch: buyer.branch, branchRef: buyer.branchRef, street: buyer.street, streetRef: buyer.streetRef }
      : { city: contact.delivery_city || (prev && prev.city), branch: contact.delivery_warehouse || (prev && prev.warehouse) };
    const recName = String(buyer.ordered ? buyer.name : contact.delivery_recipient || (prev && prev.recipient) || buyer.name || "").trim();
    const parts = recName ? recName.split(/\s+/) : [];
    const rFirst = buyer.ordered && buyer.lastName ? buyer.firstName : parts.length > 1 ? parts.slice(0, -1).join(" ") : (parts[0] || "");
    const rLast = buyer.ordered && buyer.lastName ? buyer.lastName : parts.length > 1 ? parts[parts.length - 1] : "";
    const knownPhone = buyer.ordered ? buyer.phone : contact.delivery_phone || contact.phone || (prev && prev.phone) || "";
    const codDefault = isCod(deal.payment_method || deal.notes);
    const codAmountDefault = Math.round(Number(deal.amount) || 0);

    $("#npPaneExisting").insertAdjacentHTML("beforebegin",
      (buyer.ordered ? '<div class="np-badge">Отримувач — із цього замовлення</div>'
        : isRepeat ? '<div class="np-badge">Друга покупка — дані заповнено з контакту</div>' : '') +
      '<div class="np-tabs" style="margin-top:12px">' +
        '<button type="button" data-npmode="create">Створити ТТН</button>' +
        '<button type="button" data-npmode="existing">Додати існуючу</button>' +
      '</div>' +

      '<div id="npPaneCreate">' +
        (senderReady ? '' : '<div class="np-hint" style="color:var(--accent-text)">Спочатку налаштуйте відправника: Налаштування → Нова Пошта → Відправник.</div>') +
        '<div class="np-sec">Отримувач</div>' +
        '<div class="row">' +
          '<div class="field"><label for="npFirstName">Ім&#39;я</label><input type="text" id="npFirstName" value="' + esc(rFirst) + '"></div>' +
          '<div class="field"><label for="npLastName">Прізвище</label><input type="text" id="npLastName" value="' + esc(rLast) + '"></div>' +
        '</div>' +
        '<div class="field"><label for="npRecPhone">Телефон</label><input type="text" id="npRecPhone" placeholder="380501234567" value="' + esc(knownPhone) + '"></div>' +
        '<div class="field"><label for="npRecCity">Місто отримувача</label>' +
          '<input type="text" id="npRecCity" autocomplete="off" placeholder="Почніть вводити назву…" value="' + esc(from.city || "") + '">' +
          '<div class="np-suggest" id="npRecCityList"></div>' +
        '</div>' +
        '<div class="field"><label for="npService">Спосіб доставки</label><select id="npService">' +
          '<option value="WarehouseWarehouse">На відділення / поштомат</option>' +
          '<option value="WarehouseDoors"' + (buyer.type === "np_courier" ? " selected" : "") + '>Кур&#39;єром на адресу</option></select></div>' +
        '<div id="npWhBox"><div class="field"><label for="npRecWarehouse">Відділення або поштомат</label>' +
          '<input type="text" id="npRecWarehouse" autocomplete="off" placeholder="Номер або адреса" value="' + esc(from.branch || "") + '">' +
          '<div class="np-suggest" id="npRecWarehouseList"></div></div></div>' +
        '<div id="npDoorBox" style="display:none">' +
          '<div class="field"><label for="npStreet">Вулиця</label><input type="text" id="npStreet" autocomplete="off" placeholder="Почніть вводити назву вулиці…" value="' + esc(from.street || "") + '">' +
            '<div class="np-suggest" id="npStreetList"></div></div>' +
          '<div class="row">' +
            '<div class="field"><label for="npBuilding">Будинок</label><input type="text" id="npBuilding" value="' + esc(buyer.building || "") + '"></div>' +
            '<div class="field"><label for="npFlat">Квартира</label><input type="text" id="npFlat" value="' + esc(buyer.flat || "") + '"></div>' +
          '</div>' +
        '</div>' +
        '<div class="np-sec">Вантаж</div>' +
        '<div class="row">' +
          '<div class="field"><label for="npWeight">Вага, кг</label><input type="number" step="0.1" min="0.1" id="npWeight" value="' + esc(cfg.weight || "0.5") + '"></div>' +
          '<div class="field" id="npSeatsBox"><label for="npSeats">Місць</label><input type="number" min="1" id="npSeats" value="' + esc(cfg.seats || "1") + '"></div>' +
        '</div>' +
        '<div id="npDims" style="display:none"><div class="row" style="grid-template-columns:repeat(3,1fr)">' +
          '<div class="field"><label for="npLength">Довжина, см</label><input type="number" min="1" max="60" id="npLength"></div>' +
          '<div class="field"><label for="npWidth">Ширина, см</label><input type="number" min="1" max="40" id="npWidth"></div>' +
          '<div class="field"><label for="npHeight">Висота, см</label><input type="number" min="1" max="30" id="npHeight"></div>' +
        '</div><div class="np-hint" id="npDimsHint" style="margin:0 0 12px"></div></div>' +
        '<div class="row">' +
          '<div class="field"><label for="npCost">Оціночна вартість, ₴</label><input type="number" min="1" id="npCost" value="' + esc(String(Math.round(Number(deal.amount) || 0) || 500)) + '"></div>' +
          '<div class="field"><label for="npDesc">Опис</label><input type="text" id="npDesc" value="' + esc(cfg.description || "Товари") + '"></div>' +
        '</div>' +
        '<div class="np-sec">Оплата</div>' +
        '<label class="chk" style="margin-top:0"><input type="checkbox" id="npCod"' + (codDefault ? " checked" : "") + '> Накладений платіж (отримувач платить за товар при отриманні)</label>' +
        '<div class="field" id="npCodBox" style="margin-top:8px;' + (codDefault ? "" : "display:none") + '"><label for="npCodAmount">Сума накладеного платежу, ₴</label>' +
          '<input type="number" min="1" step="1" id="npCodAmount" value="' + esc(String(codAmountDefault || "")) + '"></div>' +
      '</div>');

    const setMode = (m) => {
      $("#npPaneCreate").style.display = m === "create" ? "" : "none";
      $("#npPaneExisting").style.display = m === "existing" ? "" : "none";
      $("#npCreateBtn").style.display = m === "create" ? "" : "none";
      $("#npSaveBtn").style.display = m === "existing" ? "" : "none";
      $("#npTrackBtn").style.display = m === "existing" ? "" : "none";
      document.querySelectorAll("[data-npmode]").forEach(b => b.classList.toggle("on", b.dataset.npmode === m));
    };
    document.querySelectorAll("[data-npmode]").forEach(b => b.onclick = () => setMode(b.dataset.npmode));
    setMode(!existing && senderReady ? "create" : "existing");

    /* Поштомат: одне місце, розміри обовʼязкові, без накладеного платежу. Перевіряє ще й сервер (npCreateTtn) */
    const syncPostomat = () => {
      const on = npRec.postomat && $("#npService").value !== "WarehouseDoors";
      $("#npDims").style.display = on ? "" : "none";
      $("#npSeatsBox").style.display = on ? "none" : "";
      $("#npDimsHint").textContent = "Поштомат приймає одне місце до 60 × 40 × 30 см і 20 кг" +
        (npRec.max_cost ? ", оціночною вартістю до " + num(npRec.max_cost) + " ₴" : "") + ". Доставку оплачує відправник." +
        ($("#npCod").checked ? " Накладений платіж тут не приймають: оберіть відділення або домовтеся про передоплату й зніміть позначку." : "");
    };
    const syncService = () => {
      const doors = $("#npService").value === "WarehouseDoors";
      $("#npWhBox").style.display = doors ? "none" : "";
      $("#npDoorBox").style.display = doors ? "" : "none";
      syncPostomat();
    };
    const setBranch = (w) => {
      Object.assign(npRec, { warehouse_ref: w ? w.ref : "", warehouse_name: w ? w.name : "", postomat: !!(w && w.postomat), max_cost: w ? w.max_cost : 0 });
      syncPostomat();
    };
    const setStreet = (x) => { npRec.street_ref = x ? x.ref : ""; npRec.street_name = x ? x.name || x.label : ""; };
    const cityOf = () => npRec.city_ref;
    const city = npSuggest($("#npRecCity"), $("#npRecCityList"), 2, npCityFind, (c) => {
      npRec.city_ref = c ? c.ref : "";
      npRec.city_name = c ? c.label : "";
      // Інше місто — інші відділення й вулиці
      setBranch(null); setStreet(null);
      $("#npRecWarehouse").value = ""; $("#npStreet").value = "";
    });
    const branch = npSuggest($("#npRecWarehouse"), $("#npRecWarehouseList"), 0, npBranchFind(cityOf), setBranch);
    const street = npSuggest($("#npStreet"), $("#npStreetList"), 2, npStreetFind(cityOf), setStreet);
    $("#npService").onchange = syncService;
    $("#npCod").onchange = () => { $("#npCodBox").style.display = $("#npCod").checked ? "" : "none"; syncPostomat(); };
    syncService();
    npPrefill(from, city, branch, street);
  }

  /* Місто за збереженим текстом («Умань», «Іванівка, Березівський р-н, Одеська обл.»). Кілька однойменних — null: хай обере людина.
     Виняток — єдине місто серед сіл: «Київ» — це м. Київ */
  function npSameCity(list, text) {
    const t = text.trim().toLowerCase();
    const only = (f) => { const hit = list.filter(f); return hit.length === 1 ? hit[0] : null; };
    const is = (s) => s.toLowerCase() === t;
    return only(c => is(c.label)) || only(c => is(c.label.replace(/^\S+\s/, ""))) || only(c => is(c.name)) ||
      only(c => is(c.name) && /^м\./.test(c.label)) || (list.length === 1 ? list[0] : null);
  }

  /* Місто, відділення й вулицю підставляємо самі, лише коли збіг один. Інакше показуємо варіанти: помилка тут — посилка не туди */
  async function npPrefill(from, city, branch, street) {
    const rec = npRec;
    const stale = () => rec !== npRec || !$("#npModal").open; // вікно закрили або відкрили для іншого замовлення
    if (!from.city) return;
    try {
      let hit = from.cityRef ? { ref: from.cityRef, label: from.city } : null;
      if (!hit) {
        const list = await npCityFind(from.city);
        if (stale() || rec.city_ref) return;
        if (typeof list === "string") return city.say(list);
        hit = npSameCity(list, from.city);
        if (!hit) return city.show(list);
      }
      city.choose(hit);
      $("#npRecWarehouse").value = from.branch || "";
      $("#npStreet").value = from.street || "";
      if (from.branch || from.branchRef) {
        let list = from.branchRef ? await npQuery("warehouses", "warehouses", { ref: from.branchRef }) : [];
        if (!list.length) list = await npBranchFind(() => rec.city_ref)(from.branch);
        if (stale() || rec.warehouse_ref || rec.city_ref !== hit.ref) return;
        if (typeof list === "string") return branch.say(list);
        const w = list.length === 1 ? list[0] : list.find(x => x.name === from.branch);
        if (w) branch.choose(w);
        else if (list.length) branch.show(list);
      }
      if (from.street) {
        const list = from.streetRef ? [{ ref: from.streetRef, label: from.street }] : await npStreetFind(() => rec.city_ref)(from.street);
        if (stale() || rec.street_ref || rec.city_ref !== hit.ref || typeof list === "string") return;
        if (list.length === 1) street.choose(list[0]); else if (list.length) street.show(list);
      }
    } catch (e) { if (!stale()) city.say(e.message); }
  }

  $("#npTrackBtn").onclick = async () => {
    const number = ($("#npNumber").value || "").trim();
    if (!number) { $("#npErr").textContent = "Введіть номер посилки"; return; }
    $("#npErr").textContent = "";
    $("#npTrackBtn").disabled = true;
    try {
      const r = await api("/np/track", {method:"POST", body: JSON.stringify({numbers:[number]})});
      if (r.error) { $("#npErr").textContent = r.error; return; }
      const doc = (r.documents || [])[0];
      if (!doc) { $("#npErr").textContent = "Нічого не знайдено за цим номером"; return; }
      renderNpResult({status:doc.status, city:doc.city, warehouse:doc.warehouse, recipient:doc.recipient, updated_at:new Date().toISOString()});
      if (doc.city) $("#npCity").value = doc.city;
      if (doc.warehouse) $("#npWarehouse").value = doc.warehouse;
      if (doc.recipient) $("#npRecipient").value = doc.recipient;
    } catch (e) { $("#npErr").textContent = e.message; }
    finally { $("#npTrackBtn").disabled = false; }
  };

  $("#npCreateBtn").onclick = async () => {
    const first = $("#npFirstName").value.trim();
    const last = $("#npLastName").value.trim();
    const phone = $("#npRecPhone").value.trim();
    if (!last) { $("#npErr").textContent = "Вкажіть прізвище отримувача"; return; }
    if (!phone) { $("#npErr").textContent = "Вкажіть телефон отримувача"; return; }
    const doors = $("#npService").value === "WarehouseDoors";
    if (!npRec.city_ref) { $("#npErr").textContent = "Оберіть місто отримувача зі списку"; return; }
    if (doors) {
      if (!npRec.street_ref) { $("#npErr").textContent = "Оберіть вулицю зі списку"; return; }
      if (!$("#npBuilding").value.trim()) { $("#npErr").textContent = "Вкажіть номер будинку"; return; }
    } else if (!npRec.warehouse_ref) { $("#npErr").textContent = "Оберіть відділення отримувача зі списку"; return; }
    const cod = $("#npCod").checked;
    const postomat = !doors && npRec.postomat;
    if (postomat && npRec.max_cost && Number($("#npCost").value) > npRec.max_cost) {
      $("#npErr").textContent = "Оціночна вартість для цього поштомата — до " + num(npRec.max_cost) + " ₴"; return;
    }
    if (cod && !(Number($("#npCodAmount").value) >= 1)) { $("#npErr").textContent = "Вкажіть суму накладеного платежу"; return; }
    $("#npErr").textContent = "";
    $("#npCreateBtn").disabled = true;
    $("#npCreateBtn").textContent = "Створюємо…";
    try {
      const r = await api("/np/create", {method:"POST", body: JSON.stringify({
        deal_id: npCtx.dealId,
        contact_id: npCtx.contactId,
        first_name: first,
        last_name: last,
        phone,
        city_ref: npRec.city_ref,
        city_name: npRec.city_name,
        warehouse_ref: npRec.warehouse_ref,
        warehouse_name: npRec.warehouse_name,
        service: doors ? "WarehouseDoors" : "WarehouseWarehouse",
        postomat,
        length: $("#npLength").value,
        width: $("#npWidth").value,
        height: $("#npHeight").value,
        street_ref: npRec.street_ref,
        street_name: npRec.street_name,
        building: $("#npBuilding").value.trim(),
        flat: $("#npFlat").value.trim(),
        cod,
        cod_amount: cod ? $("#npCodAmount").value : 0,
        weight: $("#npWeight").value,
        seats: $("#npSeats").value,
        cost: $("#npCost").value,
        description: $("#npDesc").value.trim(),
      })});
      if (!r.shipment) { $("#npErr").textContent = r.error || "Не вдалося створити ТТН"; return; }
      closeNpModal();
      await load();
      openDealCard(npCtx.dealId);
      ttnToast(r.client);
    } catch (e) { $("#npErr").textContent = e.message; }
    finally { $("#npCreateBtn").disabled = false; $("#npCreateBtn").textContent = "Створити ТТН"; }
  };

  return { settings: readSettings, AUTOMATION, viewSettings: viewNovaPoshta, printLinks, shipmentButtons, bind, openModal };
})();
