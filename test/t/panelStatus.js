// Zone d'état du panneau : message « status » du host, badge « à récupérer »,
// coche, correspondance dépôt ↔ compte actif, dernier commit, lien GitHub.
const a = require('../harness/assert');
const { ready } = require('../harness/panel');

const fail = (r) => (r.ok ? '' : (r.error && r.error.message) || String(r.error));
const p = ready();

// 5. Message « status » du host : zone d'état, badge « à récupérer », coche.
let r = p.message({
  type: 'status',
  data: {
    branch: 'main',
    hasRemote: true,
    upstream: 'origin/main',
    checkedAt: Date.now(),
    modified: 0,
    ahead: 0,
    staged: 0,
    conflicts: 0,
    behind: 2,
    remoteUrl: 'https://github.com/joseph-dev/demo',
    repo: {
      fullName: 'joseph-dev/demo',
      owner: 'joseph-dev',
      role: 'owner',
      webUrl: 'https://github.com/joseph-dev/demo',
    },
    remoteCommits: [{ author: 'joseph-dev', when: 'hier', subject: 'fix: panneau' }],
    lastCommit: 'ajout d’une balise h4',
    lastAuthor: 'joseph-dev',
    lastCommitAt: Date.parse('2026-10-14T16:41:00Z'),
  },
});
a.ok(r.ok, 'un message « status » du host est traité — ' + fail(r));
a.inc(p.element('status').innerHTML, 'main', 'la branche courante est affichée');
a.inc(p.element('status').innerHTML, 'joseph-dev/demo', 'le dépôt cloud associé est affiché');
a.inc(p.element('status').innerHTML, 'Propriétaire', 'le rôle du compte actif est affiché');
a.inc(p.element('status').innerHTML, 'fix: panneau', 'les commits distants sont listés');
a.eq(p.element('pull-badge').textContent, '2', 'le badge affiche le nombre de commits à récupérer');
a.ok(
  !p.element('pull-badge').classList.contains('hidden'),
  'le badge est visible quand il reste des commits'
);
a.ok(
  p.element('pull-ok').classList.contains('hidden'),
  'la coche reste masquée tant qu’il reste des commits'
);
a.ok(
  p.state.status && p.state.status.data.branch === 'main',
  'l’état du panneau mémorise le dernier statut'
);
// Correspondance dépôt ↔ compte actif : le dossier ouvert appartient au compte.
const corr = /Correspondance<\/span><span class="value">([^<]*)</.exec(
  p.element('status').innerHTML
);
a.ok(
  corr && corr[1].indexOf('oui') === 0,
  'la correspondance dépôt ↔ compte actif est affichée — vu : ' + (corr && corr[1])
);
// Dernier commit : date + heure d'un côté, message de l'autre.
a.inc(p.element('status').innerHTML, 'Dernier commit', 'la date du dernier commit a son libellé');
a.ok(
  /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/.test(p.element('status').innerHTML),
  'la date ET l’heure du dernier commit sont affichées'
);
a.inc(p.element('status').innerHTML, 'Message', 'le message du dernier commit a son libellé');
a.inc(p.element('status').innerHTML, 'balise h4', 'le message du dernier commit est affiché');
a.inc(
  p.element('repo-menu').innerHTML,
  'dossier ouvert',
  'le dépôt du dossier ouvert est signalé dans la liste consultable'
);

// 5b. Lien reconstruit dans la zone d'état : un clic demande l'ouverture.
const link = p.element('status').querySelectorAll('.status-link')[0];
a.ok(!!link, 'le lien « Voir sur GitHub » est reconstruit dans la zone d’état');
let linkError;
try {
  if (link) link.click({ preventDefault() {} });
} catch (error) {
  linkError = error;
}
a.ok(!linkError, 'le clic sur le lien ne plante pas — ' + (linkError && linkError.message));
a.ok(
  p.posted.some((m) => m.type === 'openExternal' && m.url === 'https://github.com/joseph-dev/demo'),
  'le clic sur le lien demande l’ouverture dans le navigateur'
);

// 5c. Dépôt étranger au compte actif : la correspondance dit « non » (le doute
// doit être levé avant tout push vers un dépôt qui n'est pas le sien).
r = p.message({
  type: 'status',
  data: {
    branch: 'main',
    hasRemote: true,
    upstream: 'origin/main',
    checkedAt: Date.now(),
    modified: 0,
    ahead: 0,
    staged: 0,
    conflicts: 0,
    behind: 0,
    remoteUrl: 'https://github.com/octocat/demo',
    repo: {
      fullName: 'octocat/demo',
      owner: 'octocat',
      role: 'none',
      webUrl: 'https://github.com/octocat/demo',
    },
  },
});
a.ok(r.ok, 'un dépôt étranger au compte actif est affiché sans erreur — ' + fail(r));
const corr2 = /Correspondance<\/span><span class="value">([^<]*)</.exec(
  p.element('status').innerHTML
);
a.ok(
  corr2 && corr2[1].indexOf('non') === 0,
  'un dépôt qui n’est pas celui du compte est annoncé non correspondant — vu : ' +
    (corr2 && corr2[1])
);
a.inc(p.element('status').innerHTML, 'danger', 'un accès refusé est mis en évidence');
a.ok(
  p.element('repo-menu').innerHTML.indexOf('dossier ouvert') === -1,
  'plus aucun dépôt de la liste ne correspond au dossier ouvert'
);

// 6. Message « clearCommitMessage » : le champ est vidé.
p.element('commit-message').value = 'wip';
r = p.message({ type: 'clearCommitMessage' });
a.ok(r.ok, 'un message « clearCommitMessage » est traité — ' + fail(r));
a.eq(p.element('commit-message').value, '', 'le champ de message est vidé après un commit réussi');

a.done('panelStatus');
