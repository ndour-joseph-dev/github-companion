// Garde de l'émetteur : une origine étrangère ne peut pas piloter le panneau, et
// le shell de VS Code n'est jamais pris pour un cadre étranger (shim
// « window.parent = window »). Les messages mal formés sont ignorés.
const a = require('../harness/assert');
const { ready, boot, ACCOUNTS } = require('../harness/panel');

const fail = (r) => (r.ok ? '' : (r.error && r.error.message) || String(r.error));
const p = ready();
const accounts = ACCOUNTS;
const before = p.element('status').innerHTML;

// 7. Garde de l'émetteur : une origine étrangère ne peut pas piloter le panneau.
const warnsBefore = p.warns.length;
let r = p.message(
  { type: 'status', data: { branch: 'pirate' } },
  { origin: 'https://exemple-malveillant.test' }
);
a.ok(r.ok, 'une origine étrangère est refusée sans planter — ' + fail(r));
a.eq(p.element('status').innerHTML, before, 'une origine étrangère ne change pas l’affichage');
a.ok(p.warns.length > warnsBefore, 'l’émetteur refusé est journalisé');
// Le host reste écouté, même s'il se présente sans origine.
r = p.message({ type: 'clearCommitMessage' }, { origin: '' });
a.ok(r.ok, 'le host reste écouté sans origine déclarée — ' + fail(r));

// 7b. Shim VS Code : dans le cadre interne, VS Code réassigne « window.parent =
// window » (« _vscodeApiScript », injecté en tête du panneau). Le shell n'est donc
// JAMAIS « window.parent » : juger l'émetteur sur son identité bloquait tous ses
// messages — état « Aucune réponse de l'extension », comptes jamais chargés, case
// auto-sync fausse. Le harnais reproduit ce shim, et le shell parle depuis
// l'origine de la vue, comme en production.
a.ok(
  p.ctx.window.parent === p.ctx.window,
  'le harnais reproduit le shim VS Code (window.parent = window)'
);
a.ok(
  p.ctx.window.frameElement === null,
  'le harnais reproduit le shim VS Code (frameElement = null)'
);
const warnsBeforeHost = p.warns.length;
r = p.message({ type: 'settings', autoSync: true, accounts });
a.ok(r.ok, 'le message du shell est traité malgré le shim VS Code — ' + fail(r));
a.eq(p.warns.length, warnsBeforeHost, 'le shell n’est jamais pris pour un cadre étranger');
a.eq(
  p.element('account-current').textContent,
  'joseph-dev · 3 dépôt(s)',
  'les comptes envoyés par le shell arrivent malgré le shim VS Code'
);
p.element('commit-message').value = 'wip';
r = p.message({ type: 'clearCommitMessage' }, { origin: 'vscode-file://vscode-app/panel.html' });
a.ok(r.ok, 'un shell servi en « vscode-file:// » est traité — ' + fail(r));
a.eq(
  p.element('commit-message').value,
  '',
  'le message du shell est appliqué (VS Code bureau, origine « vscode-file:// »)'
);
p.element('commit-message').value = 'wip';
r = p.message({ type: 'clearCommitMessage' }, { origin: 'https://abc123.vscode-cdn.net' });
a.ok(r.ok, 'un shell servi par le CDN web est traité — ' + fail(r));
a.eq(
  p.element('commit-message').value,
  '',
  'le message du shell est appliqué (VS Code web, origine « …vscode-cdn.net »)'
);

// 7c. L'origine du panneau lui-même suffit : c'est le cas d'une vue servie
// autrement (session de développement en http, vue reconstruite…), où le shell
// parle forcément depuis cette origine — aucune forme VS Code à reconnaître.
const dev = boot({ origin: 'http://localhost:5173' });
r = dev.domReady();
a.ok(r.ok, 'un panneau servi hors des formes VS Code se charge — ' + fail(r));
dev.element('commit-message').value = 'wip';
r = dev.message({ type: 'clearCommitMessage' });
a.ok(r.ok, 'un tel shell est écouté — ' + fail(r));
a.eq(
  dev.element('commit-message').value,
  '',
  'le message est appliqué quand l’origine du shell est celle du panneau'
);
dev.element('commit-message').value = 'wip';
r = dev.message({ type: 'clearCommitMessage' }, { origin: 'https://exemple-malveillant.test' });
a.ok(r.ok, 'une origine étrangère est ignorée sans planter — ' + fail(r));
a.eq(
  dev.element('commit-message').value,
  'wip',
  'une origine étrangère reste refusée, quelle que soit l’origine de la vue'
);

// 8. Messages mal formés : ignorés, jamais propagés au rendu.
a.ok(p.message(undefined).ok, 'un message sans données est ignoré sans exception');
a.ok(p.message('texte brut').ok, 'un message non-objet est ignoré sans exception');
a.ok(p.message({ sansType: true }).ok, 'un message sans « type » est ignoré sans exception');
a.ok(p.message({ type: 42 }).ok, 'un « type » non textuel est ignoré sans exception');
a.eq(p.element('status').innerHTML, before, 'aucun message mal formé ne touche l’affichage');

a.done('panelGuard');
