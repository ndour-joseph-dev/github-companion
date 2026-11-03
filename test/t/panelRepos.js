// Liste des dépôts du compte actif : consultable (clic, clavier, fermeture) et
// jamais sélectionnable — c'est une information, pas une action.
const a = require('../harness/assert');
const { ready, ACCOUNTS } = require('../harness/panel');

const fail = (r) => (r.ok ? '' : (r.error && r.error.message) || String(r.error));
const p = ready();
const accounts = ACCOUNTS;

a.eq(
  p.element('repo-current').textContent,
  '3 dépôt(s)',
  'le nombre de dépôts du compte actif est affiché dans la carte'
);
a.eq(p.element('repo-select').disabled, false, 'la liste s’ouvre dès que les dépôts sont connus');
a.eq(p.element('repo-menu').hidden, true, 'la liste des dépôts reste repliée au chargement');
a.eq(
  p.element('repo-select').getAttribute('aria-expanded'),
  'false',
  'le bouton des dépôts démarre replié (état ARIA explicite)'
);
const repoItems = p.element('repo-menu').children;
a.eq(repoItems.length, 3, 'une entrée <li> par dépôt du compte actif');
a.inc(p.element('repo-menu').innerHTML, 'joseph-dev/outils', 'les dépôts exacts sont listés');
a.eq(repoItems[0].onclick, null, 'une entrée de dépôt n’a aucune action (lecture seule)');

const repoPosts = p.posted.length;
let r = p.fire('repo-select', 'onclick', {});
a.ok(r.ok, 'un clic sur le bouton des dépôts ouvre la liste sans erreur — ' + fail(r));
a.eq(p.element('repo-menu').hidden, false, 'la liste des dépôts s’ouvre dans le panneau');
a.eq(p.element('repo-select').getAttribute('aria-expanded'), 'true', 'le bouton se déclare déplié');
r = p.fire('repo-select', 'onclick', {});
a.ok(r.ok, 'un second clic referme la liste sans erreur — ' + fail(r));
a.eq(p.element('repo-menu').hidden, true, 'un second clic referme la liste des dépôts');
p.fire('repo-select', 'onkeydown', p.key('Enter'));
a.eq(p.element('repo-menu').hidden, false, '« Entrée » ouvre la liste (accessible au clavier)');
p.fire('repo-select', 'onkeydown', p.key('Escape'));
a.eq(p.element('repo-menu').hidden, true, '« Échap » referme la liste des dépôts');
p.fire('repo-select', 'onclick', {});
p.click({ tagName: 'SPAN' });
a.eq(p.element('repo-menu').hidden, true, 'un clic ailleurs referme la liste des dépôts');
a.eq(p.posted.length, repoPosts, 'consulter la liste des dépôts n’envoie aucun message');

// Profil résolu hors ligne (liste pas encore reçue) : le compteur reste affiché,
// mais la liste est annoncée indisponible au lieu de sembler vide.
r = p.message({
  type: 'settings',
  autoSync: true,
  accounts: [{ id: 'a1', login: 'joseph-dev', active: true, repoCount: 3 }],
});
a.ok(r.ok, 'un compte sans liste de dépôts est traité — ' + fail(r));
a.eq(
  p.element('repo-current').textContent,
  '3 dépôt(s) — liste indisponible',
  'sans liste reçue, le compteur est affiché mais la liste est dite indisponible'
);
a.eq(p.element('repo-select').disabled, true, 'la liste reste fermée tant qu’elle est inconnue');
r = p.message({ type: 'settings', autoSync: true, accounts });
a.ok(r.ok, 'la liste des dépôts revient avec le profil complet — ' + fail(r));
a.eq(p.element('repo-current').textContent, '3 dépôt(s)', 'la liste connue remplace le message');

a.done('panelRepos');
