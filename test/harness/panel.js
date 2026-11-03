'use strict';
// Panneau prêt à l'emploi pour les tests : scripts chargés, comptes et réglages
// reçus. Évite de recopier le même amorçage dans chaque fichier de test.
const { boot } = require('./webview');

/** Dépôts du compte actif, tels que l'extension les transmet (profil résolu). */
const REPOS = ['joseph-dev/demo', 'joseph-dev/outils', 'joseph-dev/fork-demo'];

const ACCOUNTS = [
  {
    id: 'a1',
    login: 'joseph-dev',
    active: true,
    repoCount: REPOS.length,
    repos: REPOS,
    htmlUrl: 'https://github.com/joseph-dev',
  },
  { id: 'a2', login: 'autre-compte', active: false },
];

/** Panneau chargé et « settings » reçu : l'état de départ de la plupart des tests. */
function ready(options) {
  const p = boot(options);
  p.domReady();
  p.message({ type: 'settings', autoSync: true, accounts: ACCOUNTS });
  return p;
}

module.exports = { ready, boot, REPOS, ACCOUNTS };
