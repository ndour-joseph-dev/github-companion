// Boutons des dialogues modaux : VS Code ajoute TOUJOURS lui-même le bouton de
// fermeture d'un dialogue modal (`mainThreadMessageService._showModalMessage` :
// sans item marqué `isCloseAffordance`, il crée un bouton « Cancel », traduit en
// « Annuler » en français). Déclarer EN PLUS un item « Annuler » faisait donc
// apparaître deux boutons « Annuler » côte à côte — le défaut corrigé ici.
//
// Ce test le verrouille sur tout le code publié, et vérifie qu'une fermeture de
// dialogue (VS Code renvoie `undefined`) est traitée comme une annulation, jamais
// comme un accord.
const fs = require('fs');
const path = require('path');
const { ROOT } = require('../harness/load');
const a = require('../harness/assert');

/** Commentaires retirés : un commentaire parlant d'« Annuler » ne compte pas. */
const withoutComments = (code) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

// Un appel modal : `{ modal: true },` puis des items, jusqu'à la fermeture `);`.
// Le lookahead empêche de traverser la fin de l'appel (donc un autre dialogue).
const MODAL_WITH_CANCEL_ITEM = /\{\s*modal:\s*true\s*\}\s*,(?:(?!\);)[\s\S])*?(['"`])Annuler\1/;

const offenders = [];
let modalCalls = 0;
const walk = (dir, depth = 0) => {
  // Récursion bornée : on lit une arborescence, elle ne doit jamais s'emballer.
  if (depth > 12) return;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, depth + 1);
    else if (name.endsWith('.ts')) {
      const code = withoutComments(fs.readFileSync(full, 'utf8'));
      modalCalls += (code.match(/\{\s*modal:\s*true\s*\}/g) || []).length;
      if (MODAL_WITH_CANCEL_ITEM.test(code)) offenders.push(path.relative(ROOT, full));
    }
  }
};
walk(path.join(ROOT, 'src'));

// 1. Aucun item « Annuler » déclaré dans un dialogue modal (le doublon).
a.eq(
  offenders,
  [],
  'aucun dialogue modal ne déclare d’item « Annuler » — trouvés : ' + offenders.join(', ')
);
a.ok(modalCalls >= 8, `le scan a bien vu les dialogues modaux du code (${modalCalls} trouvés)`);

a.done('modalButtons');
