'use strict';
// Harnais « comptes » : coffre-fort simulé, faux GitHub et photo datée des
// dépôts. Extrait de test/t/accountsRefresh.js pour rester sous le plafond.
//
// L'ordre compte : store.js est chargé en premier, puis plus jamais, afin que
// core/profile/refresh partagent bien CETTE instance (dont resolveProfile est
// remplacé par un faux — aucun réseau dans ces suites).
const path = require('path');
const { load, OUT } = require('./load');

const store = load('features/accounts/store.js');
const core = load('features/accounts/core.js');
const profile = load('features/accounts/profile.js');
const refresh = load('features/accounts/refresh.js');
const repoMatch = require(path.join(OUT, 'features/accounts/repoMatch.js'));

const TOKEN = 'ghp_' + 'D'.repeat(36);
const ACCOUNTS = 'githubCompanion.accounts';
const MIN = 60 * 1000;

/** Nombre d'appels au faux GitHub depuis le dernier `github()`. */
const counter = { n: 0 };

/** Coffre-fort simulé, clé par clé, comme VS Code (lecture ET écriture). */
function vault(accounts) {
  const mem = {};
  if (accounts) mem[ACCOUNTS] = JSON.stringify(accounts);
  return {
    subscriptions: [],
    secrets: {
      get: async (k) => mem[k],
      store: async (k, v) => {
        mem[k] = v;
      },
      delete: async (k) => {
        delete mem[k];
      },
    },
    globalState: { get: () => undefined, update: async () => {} },
    workspaceState: { get: () => undefined, update: async () => {} },
  };
}

/** Compte dont la photo compte `n` dépôts, prise il y a `age` millisecondes. */
function account(id, n, age) {
  return {
    id,
    login: id,
    htmlUrl: 'https://github.com/' + id,
    repoCount: n,
    repos: Array.from({ length: n }, (_, i) => id + '/r' + i),
    reposUpdatedAt: age === undefined ? undefined : Date.now() - age,
    token: TOKEN,
  };
}

const realResolve = store.resolveProfile;
/** Faux GitHub : compte les appels et renvoie le profil demandé. */
function github(profileOf) {
  counter.n = 0;
  store.resolveProfile = async () => {
    counter.n++;
    return typeof profileOf === 'function' ? profileOf() : profileOf;
  };
}
/** Profil renvoyé par GitHub pour un compte : n dépôts, liste comprise. */
const profileWith = (id, n) => ({
  login: id,
  htmlUrl: 'https://github.com/' + id,
  repoCount: n,
  repos: Array.from({ length: n }, (_, i) => id + '/r' + i),
});
/** Comptes enregistrés dans un coffre (tels qu'ils y sont stockés). */
const stored = async (ctx) => store.readAccounts(ctx);

module.exports = {
  store,
  core,
  profile,
  refresh,
  repoMatch,
  TOKEN,
  ACCOUNTS,
  MIN,
  counter,
  realResolve,
  vault,
  account,
  github,
  profileWith,
  stored,
};
