// Actions du panneau : chaque bouton envoie le bon message à l'extension, et
// chaque état du host (chargement, silence, panne, diagnostic) laisse une
// explication lisible au lieu d'une zone vide.
const a = require('../harness/assert');
const { ready, ACCOUNTS } = require('../harness/panel');

const fail = (r) => (r.ok ? '' : (r.error && r.error.message) || String(r.error));
const p = ready();
const accounts = ACCOUNTS;
let r;

// 9. Câblage des actions : même bouton, même message envoyé à l'extension.
r = p.fire('btn-pull', 'onclick', {});
a.ok(r.ok && p.posted.some((m) => m.type === 'pull'), '« Mettre à jour » déclenche « pull »');
r = p.fire('btn-check', 'onclick', {});
a.ok(
  r.ok && p.posted.some((m) => m.type === 'checkUpdates'),
  '« Vérifier » déclenche « checkUpdates »'
);
// Rafraîchir : la liste des dépôts est distante, elle ne peut pas être devinée
// depuis le dossier local (trois dépôts supprimés restaient affichés).
const beforeRefresh = p.posted.length;
r = p.fire('btn-refresh', 'onclick', {});
a.ok(r.ok, 'le clic sur « Rafraîchir » ne plante pas — ' + fail(r));
a.eq(
  p.posted.slice(beforeRefresh).map((m) => m.type),
  ['refresh'],
  '« Rafraîchir » demande à l’extension de réinterroger GitHub'
);
p.element('commit-message').value = 'feat: panneau';
r = p.fire('btn-commit', 'onclick', {});
a.ok(
  r.ok && p.posted.some((m) => m.type === 'commit' && m.message === 'feat: panneau'),
  '« Commit » transmet le message saisi'
);
r = p.fire('btn-del-account', 'onclick', {});
a.ok(
  r.ok && p.posted.some((m) => m.type === 'account' && m.action === 'remove' && m.id === 'a1'),
  '« Retirer ce compte » cible le compte actif annoncé'
);
r = p.fire('btn-add-account', 'onclick', {});
a.ok(
  r.ok && p.posted.some((m) => m.type === 'account' && m.action === 'add'),
  '« Ajouter un compte » déclenche l’action « add »'
);
r = p.fire('btn-token', 'onclick', {});
a.ok(
  r.ok && p.posted.some((m) => m.type === 'account' && m.action === 'token'),
  '« Ajouter un token » déclenche l’action « token »'
);
r = p.fire('auto-sync', 'onchange', { target: { checked: false } });
a.ok(
  r.ok && p.posted.some((m) => m.type === 'setAutoSync' && m.value === false),
  'la bascule auto-sync est transmise à l’extension'
);

// 10. Vue simplement réaffichée : nouvelle demande d'état (masquée : aucune).
const readyCount = p.posted.filter((m) => m.type === 'ready').length;
p.visibility(false);
a.eq(
  p.posted.filter((m) => m.type === 'ready').length,
  readyCount + 1,
  'une vue réaffichée redemande l’état'
);
p.visibility(true);
a.eq(
  p.posted.filter((m) => m.type === 'ready').length,
  readyCount + 1,
  'une vue masquée ne réclame rien'
);

// 11. États sans données git : chargement, silence de l'extension, panne du host.
// Aucun de ces cas ne doit laisser la zone d'état vide — c'était le bug d'origine
// (le panneau envoyait « rien » et la carte restait blanche, sans explication).
r = p.message({ type: 'status', state: 'loading' });
a.ok(r.ok, 'un état « loading » du host est rendu — ' + fail(r));
a.inc(
  p.element('status').innerHTML,
  'Chargement',
  'le chargement est annoncé au lieu d’une zone vide'
);
r = p.message({ type: 'status', state: 'no-answer' });
a.inc(
  p.element('status').innerHTML,
  'Aucune réponse de l’extension',
  'le silence de l’extension devient un diagnostic lisible'
);
r = p.message({
  type: 'status',
  state: 'error',
  message: 'l’état du dépôt indisponible (git absent)',
});
a.inc(p.element('status').innerHTML, 'Erreur :', 'une panne annoncée par le host est affichée');
a.inc(p.element('status').innerHTML, 'git absent', 'le détail de la panne est conservé');
a.inc(p.element('status').innerHTML, 'danger', 'la panne est mise en évidence (ligne « danger »)');
a.ok(
  p.element('pull-badge').classList.contains('hidden') &&
    p.element('pull-ok').classList.contains('hidden'),
  'aucun indicateur de synchronisation sur un état sans données'
);

// Un état « ok » sans données ne doit pas non plus laisser la zone muette.
r = p.message({ type: 'status', state: 'ok' });
a.ok(r.ok, 'un état « ok » sans données ne plante pas — ' + fail(r));
a.inc(p.element('status').innerHTML, 'indisponible', 'un état « ok » vide est signalé');

// 11b. Diagnostic « notice » du host : la zone des comptes porte l'échec (une
// liste vide laisserait croire qu'aucun compte n'est enregistré).
r = p.message({ type: 'notice', message: 'Comptes indisponibles (réseau injoignable)' });
a.ok(r.ok, 'un diagnostic « notice » est traité — ' + fail(r));
a.inc(
  p.element('account-status').innerHTML,
  'Comptes indisponibles',
  'la panne des comptes est affichée au lieu d’une liste vide muette'
);
a.inc(p.element('account-status').innerHTML, 'danger', 'l’échec des comptes est mis en évidence');
r = p.message({ type: 'settings', autoSync: true, accounts });
a.ok(r.ok, 'un nouvel état des comptes est traité — ' + fail(r));
a.inc(
  p.element('account-status').innerHTML,
  'Actif',
  'un nouvel état remplace le diagnostic (l’affichage se répare seul)'
);

a.done('panelActions');
