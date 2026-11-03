'use strict';
// DOM minimal du panneau : ce que les scripts de media/ manipulent réellement
// (classes, attributs, enfants <li>, liens <a data-url>). Extrait de
// harness/webview.js pour rester sous le plafond de 200 lignes.

/** Liens <a class="…" data-url="…"> réellement présents dans le HTML rendu. */
function linksIn(html, selector) {
  const wanted = String(selector || '').replace(/^\./, '');
  const out = [];
  const re = /<a\s+class="([^"]*)"\s+data-url="([^"]*)"[^>]*>/g;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const classes = m[1].split(/\s+/).filter(Boolean);
    if (wanted && !classes.includes(wanted)) continue;
    const handlers = {};
    out.push({
      className: m[1],
      dataset: { url: m[2] },
      addEventListener(type, cb) {
        handlers[type] = cb;
      },
      click(ev) {
        if (handlers.click) handlers.click(ev);
      },
    });
  }
  return out;
}

/**
 * Élément DOM minimal : tout ce que les scripts du panneau manipulent.
 * `classes`/`attrs` amorcent l'élément (options <li> rendues par du HTML).
 */
function makeElement(id, classes, attrs) {
  const classSet = new Set(classes || []);
  const attributes = Object.assign({}, attrs);
  // `hidden` est un attribut booléen : sa seule présence masque l'élément (ex. le
  // menu du sélecteur de comptes, replié au chargement du panneau).
  const initiallyHidden = Object.prototype.hasOwnProperty.call(attributes, 'hidden');
  const listeners = {};
  const linkCache = new Map();
  const childCache = new Map();
  const el = {
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    hidden: initiallyHidden,
    offsetWidth: 0,
    dataset: {},
    parentElement: null,
    onclick: null,
    onchange: null,
    onkeydown: null,
    onblur: null,
    classList: {
      add: (c) => classSet.add(c),
      remove: (c) => classSet.delete(c),
      contains: (c) => classSet.has(c),
      toggle: (c, force) => {
        const on = force === undefined ? !classSet.has(c) : !!force;
        if (on) classSet.add(c);
        else classSet.delete(c);
        return on;
      },
    },
    get classes() {
      return [...classSet];
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    removeAttribute(name) {
      delete attributes[name];
    },
    get children() {
      return liChildren(el, childCache);
    },
    /** Un nœud est « dans » cet élément s'il descend de lui (clic dans le menu). */
    contains(node) {
      for (let n = node; n; n = n.parentElement) {
        if (n === el) return true;
      }
      return false;
    },
    addEventListener(type, cb) {
      (listeners[type] = listeners[type] || []).push(cb);
    },
    querySelectorAll(selector) {
      return theLinks(el, linkCache, selector);
    },
    links(selector) {
      return theLinks(el, linkCache, selector || '.status-link');
    },
  };
  return el;
}

/** Options <li …> rendues dans un conteneur (le menu du sélecteur de comptes). */
function liChildren(el, cache) {
  const key = el.id + '\u0000' + el.innerHTML;
  if (cache.has(key)) return cache.get(key);
  const out = [];
  const re = /<li\b([^>]*)>/g;
  let m;
  while ((m = re.exec(String(el.innerHTML || '')))) {
    const attrs = {};
    for (const a of m[1].matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    const child = makeElement(
      attrs.id || 'option-' + out.length,
      String(attrs.class || '')
        .split(/\s+/)
        .filter(Boolean),
      attrs
    );
    child.dataset = { id: attrs['data-id'] };
    child.parentElement = el;
    out.push(child);
  }
  cache.set(key, out);
  return out;
}

/**
 * Même HTML rendu → mêmes liens : un gestionnaire posé au moment du rendu reste
 * joignable depuis le test, comme sur un vrai nœud du DOM.
 */
function theLinks(el, cache, selector) {
  const key = selector + '\u0000' + el.innerHTML;
  if (!cache.has(key)) cache.set(key, linksIn(el.innerHTML, selector));
  return cache.get(key);
}

module.exports = { linksIn, makeElement };
