'use strict';
// Le « navigateur » du panneau : DOM factice, fenêtre, minuteurs et API VS Code,
// assemblés dans un contexte VM où les scripts de media/ sont réellement
// exécutés. Extrait de harness/webview.js pour rester sous le plafond.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeElement } = require('./dom');
const { SCRIPTS, MEDIA, INITIAL_ATTRS } = require('./panelSource');

/** Exécute les scripts du panneau ; rend tout ce qu'il faut pour le piloter. */
function sandbox(options) {
  const opts = options || {};
  const elements = new Map();
  const listeners = { window: {}, document: {} };
  const posted = [];
  const warns = [];
  const errors = [];
  const state = Object.assign({}, opts.state);

  const doc = {
    hidden: false,
    getElementById(id) {
      const key = String(id);
      if (!elements.has(key)) {
        // L'élément naît avec les attributs du HTML réel : `hidden`,
        // `aria-expanded="false"`, classes de départ… comme dans le panneau.
        const attrs = INITIAL_ATTRS[key] || {};
        elements.set(
          key,
          makeElement(
            key,
            String(attrs.class || '')
              .split(/\s+/)
              .filter(Boolean),
            attrs
          )
        );
      }
      return elements.get(key);
    },
    addEventListener(type, cb) {
      (listeners.document[type] = listeners.document[type] || []).push(cb);
    },
    querySelectorAll() {
      return [];
    },
  };
  const viewOrigin = opts.origin || 'vscode-webview://test';
  const win = {
    addEventListener(type, cb) {
      (listeners.window[type] = listeners.window[type] || []).push(cb);
    },
    // Origine de la vue : VS Code y sert le panneau ET envoie ses messages
    // (« vscode-webview://<uuid> » au bureau). Le panneau compare les deux.
    location: { origin: viewOrigin, href: viewOrigin + '/panel.html' },
  };
  // VS Code réassigne « window.parent = window » dans le cadre interne (script
  // « _vscodeApiScript » injecté en tête du panneau) : le host ne doit donc PAS être
  // simulé comme « window.parent ». C'est ce que fait le vrai panneau en
  // production, et c'est pour cela qu'un test d'identité de l'émetteur bloquait
  // tous les messages du host (état « Aucune réponse de l'extension »).
  win.parent = win;
  win.top = win;
  win.frameElement = null;
  /** La page hôte : une AUTRE fenêtre que le panneau (le shell de VS Code). */
  const hostWindow = { fenetre: 'shell' };

  const timers = [];
  let nextTimer = 0;
  const globals = {
    console: {
      log() {},
      warn(...args) {
        warns.push(args.map(String).join(' '));
      },
      error(...args) {
        warns.push(args.map(String).join(' '));
      },
    },
    window: win,
    location: win.location,
    document: doc,
    // Minuteurs simulés : le diagnostic « pas de réponse » est testé sans attendre.
    setTimeout: (fn, ms) => {
      timers.push({ id: ++nextTimer, fn, ms });
      return nextTimer;
    },
    clearTimeout: (id) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
    acquireVsCodeApi: () => ({
      postMessage: (msg) => posted.push(msg),
      getState: () => state,
      setState: (patch) => Object.assign(state, patch),
    }),
  };
  const ctx = vm.createContext(globals);
  for (const file of SCRIPTS) {
    try {
      // Chemin absolu : la couverture (V8) doit pouvoir rattacher le script au
      // fichier réel de media/ (le panneau est exécuté, pas seulement lu).
      vm.runInContext(fs.readFileSync(path.join(MEDIA, file), 'utf8'), ctx, {
        filename: path.join(MEDIA, file),
      });
    } catch (error) {
      errors.push({ file, error });
    }
  }

  function attempt(fn, ...args) {
    try {
      fn(...args);
      return { ok: true };
    } catch (error) {
      return { ok: false, error };
    }
  }
  function dispatch(pool, type, event) {
    let result = { ok: true };
    for (const cb of pool[type] || []) {
      const r = attempt(cb, event);
      if (!r.ok) result = r;
    }
    return result;
  }

  return {
    ctx,
    posted,
    warns,
    state,
    errors,
    doc,
    win,
    hostWindow,
    listeners,
    timers,
    attempt,
    dispatch,
  };
}

module.exports = { sandbox };
