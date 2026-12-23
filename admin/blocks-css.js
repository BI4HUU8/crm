/**
 * blocks-css.js — нативний JS-рантайм для стилів із components.json (v2).
 * Без залежностей. Стилі живуть як дерево обʼєктів; кожна зміна
 * одночасно оновлює і модель (JSON), і живе CSSOM-правило на сторінці.
 *
 *   const bs = new BlockStyles(doc);                     // doc — вміст components.json
 *   bs.mount();                                          // усі стилі, або bs.mount(['hero','btn'])
 *   bs.setToken('--color-accent', '#e11d48');            // тема
 *   bs.setDecl(bs.findRule('btn', '.btn'), 'padding', '12px 20px');
 *   bs.save();                                           // localStorage
 *   bs.exportJSON();                                     // рядок для завантаження як components.json
 */

const KEY = 'blocks-css:v2';

/* ---------- серіалізація моделі → CSS-текст ---------- */
const declsToCSS = (decls) =>
  (Array.isArray(decls) ? decls : Object.entries(decls))
    .map(([k, v]) => `${k}: ${v};`).join(' ');

function nodeToCSS(n) {
  switch (n.type) {
    case 'style':     return `${n.selector} { ${declsToCSS(n.decls)} }`;
    case 'layer':     return `@layer ${n.name} { ${n.rules.map(nodeToCSS).join('\n')} }`;
    case 'media':     return `@media ${n.condition} { ${n.rules.map(nodeToCSS).join('\n')} }`;
    case 'supports':  return `@supports ${n.condition} { ${n.rules.map(nodeToCSS).join('\n')} }`;
    case 'keyframes': return `@keyframes ${n.name} { ${n.frames.map((f) => `${f.selector} { ${declsToCSS(f.decls)} }`).join(' ')} }`;
    case 'at':        return n.raw != null ? `${n.name} { ${n.raw} }` : `${n.name};`;
    case 'comment':   return '';
  }
  return '';
}
const rulesToCSS = (rules) => rules.map(nodeToCSS).filter(Boolean).join('\n');

const splitImportant = (v) => {
  const m = /\s*!important\s*$/i.exec(v);
  return m ? [v.slice(0, m.index), 'important'] : [v, ''];
};

export class BlockStyles {
  constructor(doc) {
    this.doc = doc;              // повний components.json
    this.sheets = new Map();     // styleName → CSSStyleSheet
    this.live = new WeakMap();   // вузол моделі → живе CSSRule
    this.layerSheet = null;
    this.win = window;           // вікно, у яке монтуються стилі (можна iframe)
  }

  /** Перемкнутися на інше вікно/iframe: sheets мають належати його realm. */
  attach(win) {
    this.win = win;
    this.sheets = new Map();
    this.layerSheet = null;
    return this;
  }

  static async load(url, { restore = true } = {}) {
    const doc = await (await fetch(url)).json();
    const bs = new BlockStyles(doc);
    if (restore) bs.restore();
    return bs;
  }

  /* ---------- підключення до сторінки ---------- */
  /** names: масив імен стилів; без аргументу — усі (у порядку `order`). */
  mount(names, target = this.win.document) {
    const all = Object.entries(this.doc.styles);
    const pick = names ? all.filter(([n]) => names.includes(n)) : all;
    pick.sort((a, b) => a[1].order - b[1].order);

    if (!this.layerSheet) {          // оголошення порядку шарів — першим
      this.layerSheet = new this.win.CSSStyleSheet();
      this.layerSheet.replaceSync(`@layer ${this.doc.layerOrder.join(', ')};`);
    }
    for (const [name, style] of pick) {
      if (this.sheets.has(name)) continue;
      const sheet = new this.win.CSSStyleSheet();
      this._fill(sheet, style.rules);
      this.sheets.set(name, sheet);
    }
    target.adoptedStyleSheets = [this.layerSheet, ...this.sheets.values()];
    return this;
  }

  unmount(name, target = this.win.document) {
    this.sheets.delete(name);
    target.adoptedStyleSheets = [this.layerSheet, ...this.sheets.values()];
  }

  /** Вставляє вузли в sheet і звʼязує кожен вузол моделі з його CSSRule. */
  _fill(sheet, rules) {
    while (sheet.cssRules.length) sheet.deleteRule(0);
    for (const node of rules) {
      const css = nodeToCSS(node);
      if (!css) continue;                              // коментар
      try {
        const idx = sheet.insertRule(css, sheet.cssRules.length);
        this._link(node, sheet.cssRules[idx]);
      } catch (e) {
        console.warn('CSS-правило пропущено:', css.slice(0, 120), e);
      }
    }
  }
  _link(node, rule) {
    this.live.set(node, rule);
    const kids = node.rules || node.frames;
    if (!kids) return;
    let i = 0;
    for (const k of kids) {
      if (k.type === 'comment') continue;
      this._link(k, rule.cssRules[i++]);
    }
  }

  /* ---------- пошук ---------- */
  /** Обхід усіх вузлів стилю: cb(node, parentChain) */
  walk(styleName, cb) {
    const go = (rules, chain) => {
      for (const n of rules) {
        cb(n, chain);
        if (n.rules) go(n.rules, [...chain, n]);
        if (n.frames) go(n.frames, [...chain, n]);
      }
    };
    go(this.doc.styles[styleName].rules, []);
  }
  /** Перше правило style із точним селектором (опційно всередині @media: media='…'). */
  findRule(styleName, selector, { media } = {}) {
    let hit = null;
    this.walk(styleName, (n, chain) => {
      if (hit || n.type !== 'style' || n.selector !== selector) return;
      const m = chain.find((c) => c.type === 'media');
      if (media === undefined ? !m : m && m.condition === media) hit = n;
    });
    return hit;
  }
  /** Усі правила з усіх стилів, що містять клас/селектор (для пошуку в адмінці). */
  search(text) {
    const out = [];
    for (const name of Object.keys(this.doc.styles))
      this.walk(name, (n) => { if (n.type === 'style' && n.selector.includes(text)) out.push({ style: name, node: n }); });
    return out;
  }

  /* ---------- редагування ---------- */
  /** Змінити/додати декларацію: модель + живе правило. value=null → видалити. */
  setDecl(node, prop, value) {
    if (!node || !node.decls) throw new Error('не style-вузол');
    const live = this.live.get(node);
    if (value == null || value === '') {
      if (Array.isArray(node.decls)) node.decls = node.decls.filter(([k]) => k !== prop);
      else delete node.decls[prop];
      live?.style.removeProperty(prop);
    } else {
      if (Array.isArray(node.decls)) {
        const p = node.decls.find(([k]) => k === prop);
        p ? (p[1] = value) : node.decls.push([prop, value]);
      } else node.decls[prop] = value;
      const [v, prio] = splitImportant(String(value));
      live?.style.setProperty(prop, v, prio);
    }
    this._dirty = true;
    return this;
  }
  setSelector(node, selector) {
    node.selector = selector;
    const live = this.live.get(node);
    if (live) live.selectorText = selector;
    this._dirty = true;
  }
  /** Зміна умови @media/@supports/імені keyframes — перебудова одного стилю. */
  setCondition(styleName, node, condition) {
    if (node.type === 'keyframes') node.name = condition; else node.condition = condition;
    this.rebuild(styleName);
  }
  addRule(styleName, parentNode, selector, decls = {}) {
    const node = { type: 'style', selector, decls };
    (parentNode ? parentNode.rules : this.doc.styles[styleName].rules).push(node);
    this.rebuild(styleName);
    return node;
  }
  removeRule(styleName, node) {
    const drop = (rules) => {
      const i = rules.indexOf(node);
      if (i >= 0) { rules.splice(i, 1); return true; }
      return rules.some((r) => r.rules && drop(r.rules));
    };
    drop(this.doc.styles[styleName].rules);
    this.rebuild(styleName);
  }
  /** Повна перебудова одного CSSStyleSheet із моделі. */
  rebuild(styleName) {
    const sheet = this.sheets.get(styleName);
    if (sheet) this._fill(sheet, this.doc.styles[styleName].rules);
    this._dirty = true;
  }

  /* ---------- тема (CSS-змінні з :root у стилі tokens) ---------- */
  get tokenNode() { return this.findRule('tokens', ':root'); }
  tokens() {
    const d = this.tokenNode.decls;
    return Object.fromEntries((Array.isArray(d) ? d : Object.entries(d)).filter(([k]) => k.startsWith('--')));
  }
  setToken(name, value) { return this.setDecl(this.tokenNode, name, value); }

  /* ---------- збереження в браузері ---------- */
  save() {
    localStorage.setItem(KEY, JSON.stringify(this._stylesOnly()));
    this._dirty = false;
  }
  restore() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    try { Object.assign(this.doc.styles, JSON.parse(raw)); return true; } catch { return false; }
  }
  reset() { localStorage.removeItem(KEY); }
  _stylesOnly() { return this.doc.styles; }

  /** Повний components.json як текст — для кнопки «Завантажити». */
  exportJSON() { return JSON.stringify(this.doc, null, 1); }
  /** Готовий CSS-текст (для вставки в <style> на продакшні). */
  exportCSS(names) {
    const order = this.doc.layerOrder.join(', ');
    return `@layer ${order};\n` + Object.entries(this.doc.styles)
      .filter(([n]) => !names || names.includes(n))
      .sort((a, b) => a[1].order - b[1].order)
      .map(([, s]) => rulesToCSS(s.rules)).join('\n\n');
  }
  /** Завантажити components.json у файл (без сервера). */
  download(filename = 'components.json') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([this.exportJSON()], { type: 'application/json' }));
    a.download = filename; a.click(); URL.revokeObjectURL(a.href);
  }
}
