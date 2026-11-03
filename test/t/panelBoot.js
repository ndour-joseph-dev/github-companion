// Panneau web exécuté pour de vrai (harnais webview) : les scripts s'installent,
// chaque id câblé existe dans le HTML, et le message « settings » du host est
// appliqué. Les autres tests ne lisent que le texte de media/*.js — un bug
// d'exécution (variable non définie) y échappait.
const a = require('../harness/assert');
const { boot, wiredIds, htmlIds, SCRIPTS } = require('../harness/webview');
const { ACCOUNTS } = require('../harness/panel');

const fail = (r) => (r.ok ? '' : (r.error && r.error.message) || String(r.error));
const p = boot();

// 1. Chargement : les quatre scripts s'installent sans erreur.
a.ok(
  p.errors.length === 0,
  'les scripts du panneau se chargent sans erreur — ' +
    p.errors.map((e) => e.file + ' → ' + e.error.message).join(' | ')
);
a.eq(SCRIPTS.length, 4, 'les quatre scripts du panneau sont chargés');
a.ok(
  typeof p.element('btn-pull').onclick === 'function',
  'le bouton « Mettre à jour » est câblé dès le chargement'
);

// 2. Cohérence HTML ↔ scripts : aucun id câblé ne doit manquer au panneau.
const declared = new Set(htmlIds());
const missing = wiredIds().filter((id) => !declared.has(id));
a.ok(
  missing.length === 0,
  'chaque id câblé par les scripts existe dans panel.html — manquants : ' + missing.join(', ')
);

// 3. Panneau (re)chargé : repeint puis réclame l'état à l'extension.
let r = p.domReady();
a.ok(r.ok, 'un panneau chargé se repeint et demande l’état sans erreur — ' + fail(r));
a.ok(p.posted.some((m) => m.type === 'ready'), 'le panneau réclame l’état à l’extension');

// 4. Message « settings » du host : comptes + bascule auto-sync.
r = p.message({ type: 'settings', autoSync: true, accounts: ACCOUNTS });
a.ok(r.ok, 'un message « settings » du host est traité — ' + fail(r));
a.eq(p.element('auto-sync').checked, true, 'la bascule auto-sync suit les réglages reçus');
a.eq(
  p.element('account-current').textContent,
  'joseph-dev · 3 dépôt(s)',
  'le compte actif s’affiche dans le bouton du sélecteur'
);
a.eq(p.element('account-select').disabled, false, 'le sélecteur s’active dès qu’un compte existe');
a.eq(p.element('account-menu').hidden, true, 'le menu reste replié tant qu’on ne l’ouvre pas');
const options = p.element('account-menu').children;
a.eq(options.length, 2, 'une option <li> par compte est rendue dans le menu');
a.eq(options[0].dataset.id, 'a1', 'chaque option porte l’identifiant du compte');
a.eq(options[0].getAttribute('aria-selected'), 'true', 'le compte actif est coché dans la liste');
a.eq(options[1].getAttribute('aria-selected'), null, 'un compte inactif n’est pas coché');
a.inc(
  p.element('account-status').innerHTML,
  'Repos',
  'le nombre de dépôts du compte actif est affiché'
);
a.eq(p.state.accounts, ACCOUNTS, 'l’état du panneau mémorise les comptes reçus');

a.done('panelBoot');
