// Panneau sans données puis sans réponse : l'extension muette, la vue
// reconstruite et le rendu cassé ne doivent jamais laisser la zone d'état muette.
const a = require('../harness/assert');
const { boot } = require('../harness/panel');

const fail = (r) => (r.ok ? '' : (r.error && r.error.message) || String(r.error));

// 12. Panneau neuf, extension muette : le silence devient visible après délai.
const q = boot();
let r = q.domReady();
a.ok(r.ok, 'un panneau neuf se charge sans erreur — ' + fail(r));
a.inc(
  q.element('status').innerHTML,
  'Chargement',
  'la zone d’état annonce le chargement dès l’ouverture'
);
a.eq(q.pendingTimers(), 1, 'un délai est armé en attendant l’extension');
a.eq(q.runTimers().ok, true, 'le délai de secours s’exécute sans erreur');
a.inc(
  q.element('status').innerHTML,
  'Aucune réponse de l’extension',
  'sans réponse, le panneau explique le vide au lieu de rester muet'
);

// 13. Réponse reçue : le diagnostic de silence est annulé (aucun faux positif).
const w = boot();
w.domReady();
w.message({
  type: 'status',
  state: 'ok',
  data: {
    branch: 'main',
    hasRemote: false,
    modified: 0,
    ahead: 0,
    staged: 0,
    conflicts: 0,
    behind: 0,
  },
});
a.eq(w.runTimers().ok, true, 'le délai de secours s’exécute sans erreur après une réponse');
a.ok(
  w.element('status').innerHTML.indexOf('Aucune réponse') === -1,
  'une réponse reçue annule le diagnostic de silence'
);
a.inc(w.element('status').innerHTML, 'main', 'l’état reçu reste affiché après le délai');

// 14. Vue reconstruite : le dernier état mémorisé est repeint, pas d'écran vide.
const v = boot({ state: { status: { state: 'no-folder' } } });
r = v.domReady();
a.ok(r.ok, 'une vue reconstruite se repeint sans erreur — ' + fail(r));
a.inc(v.element('status').innerHTML, 'Aucun dossier ouvert', 'le dernier état connu est repeint');
a.ok(
  v.element('status').innerHTML.indexOf('Chargement') === -1,
  'un état mémorisé évite l’affichage « Chargement »'
);

// 15. Rendu cassé : l'échec devient visible, le panneau ne reste jamais muet.
const brokenPanel = boot();
brokenPanel.domReady();
const warnedBefore = brokenPanel.warns.length;
r = brokenPanel.message({ type: 'settings', autoSync: false, accounts: 42 });
a.ok(r.ok, 'un message incohérent du host ne fait pas planter le panneau — ' + fail(r));
a.inc(
  brokenPanel.element('status').innerHTML,
  'affichage impossible',
  'un rendu impossible est signalé dans la zone d’état'
);
a.ok(
  brokenPanel.warns.length > warnedBefore,
  'l’échec de rendu est journalisé dans la console du panneau'
);
a.inc(brokenPanel.warns.join(' | '), 'non rendu', 'la trace nomme le message fautif');

a.done('panelFallback');
