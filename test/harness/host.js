'use strict';
// Harnais « host » : vue webview simulée et contexte d'extension minimal pour
// piloter GithubCompanionViewProvider hors de VS Code. Extrait de
// test/t/panelHost.js pour rester sous le plafond de 200 lignes.
const path = require('path');
const { load, vscode, ROOT, OUT } = require('./load');

const { GithubCompanionViewProvider } = load('features/panel/index.js', true);
const store = require(path.join(OUT, 'features/accounts/store.js'));

const FAKE_TOKEN = 'ghp_' + 'A'.repeat(36);
const SECRET_FAIL = `stockage des secrets indisponible (${FAKE_TOKEN})`;

/** Vue webview simulée : tout ce que le host envoie est capturé. */
function fakeView() {
  const view = {
    visible: true,
    posted: [],
    webview: {
      html: '',
      options: {},
      cspSource: 'vscode-webview://test',
      asWebviewUri: (uri) => uri,
      postMessage(msg) {
        view.posted.push(msg);
        return Promise.resolve(true);
      },
      onDidReceiveMessage(cb) {
        view.onMessage = cb;
        return { dispose() {} };
      },
    },
    onDidChangeVisibility(cb) {
      view.onVisibility = cb;
      return { dispose() {} };
    },
    onDidDispose(cb) {
      view.onDispose = cb;
      return { dispose() {} };
    },
  };
  return view;
}

/**
 * Contexte minimal. `secretsFail` simule un stockage des secrets en panne :
 * c'est par là que la liste des comptes peut échouer (disque, coffre verrouillé).
 * `accounts` amorce des comptes déjà enregistrés (avec leur token).
 */
function fakeContext(options) {
  const opts = options || {};
  // Coffre-fort clé par clé, comme VS Code : ce que l'extension écrit est
  // relu tel quel (sans quoi un rafraîchissement ne serait pas observable).
  const mem = {};
  if (opts.accounts) mem['githubCompanion.accounts'] = JSON.stringify(opts.accounts);
  return {
    subscriptions: [],
    extensionUri: { fsPath: ROOT, toString: () => 'file://' + ROOT },
    secrets: {
      get: async (k) => {
        if (opts.secretsFail) throw new Error(opts.secretsFail);
        return mem[k];
      },
      store: async (k, v) => {
        mem[k] = v;
      },
      delete: async (k) => {
        delete mem[k];
      },
    },
    globalState: {
      get: (k) => mem['g:' + k],
      update: async (k, v) => {
        mem['g:' + k] = v;
      },
    },
    workspaceState: {
      get: (k) => mem['w:' + k],
      update: async (k, v) => {
        mem['w:' + k] = v;
      },
    },
  };
}

/** Suite des messages envoyés, type (+ état) : l'ordre est significatif. */
const kinds = (view) => view.posted.map((m) => m.type + (m.state ? ':' + m.state : ''));
const lastStatus = (view) => view.posted.filter((m) => m.type === 'status').pop();
const errors = () =>
  vscode.__state.messages.filter((m) => m.level === 'error').map((m) => m.text);

/** Attend qu'une condition devienne vraie (rafraîchissement de fond du host). */
async function waitFor(cond, ms = 500) {
  const end = Date.now() + ms;
  while (Date.now() < end && !cond()) await new Promise((r) => setTimeout(r, 5));
  return cond();
}

module.exports = {
  GithubCompanionViewProvider,
  store,
  FAKE_TOKEN,
  SECRET_FAIL,
  fakeView,
  fakeContext,
  kinds,
  lastStatus,
  errors,
  waitFor,
};
