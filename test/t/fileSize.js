// Règle du projet : aucun fichier de code ne dépasse 200 lignes, 100 étant la
// cible. Un fichier trop long se relit mal et se modifie mal ; les documents
// (README.md, CHANGELOG.md, LICENSE, docs/) sont les seuls à pouvoir être longs.
//
// Ce garde-fou échoue sur tout NOUVEAU dépassement. Les fichiers déjà trop longs
// quand la règle a été posée sont listés dans DETTE : la liste ne peut que
// rétrécir, et un fichier découpé doit en sortir le jour même.
const fs = require('fs');
const path = require('path');
const { ROOT } = require('../harness/load');
const a = require('../harness/assert');

const MAX = 200;
const CIBLE = 100;
const RACINES = ['src', 'test', 'scripts', 'media'];
const EXTENSIONS = ['.ts', '.js', '.css', '.html'];
const IGNORES = ['node_modules', 'out', 'coverage', '.vscode-test', '.rigour'];

/**
 * Dette gelée à l'introduction de la règle. Vide aujourd'hui : plus aucun
 * fichier ne dépasse le plafond. Toute nouvelle entrée ici est un aveu de
 * découpage non fait — à éviter, et à retirer dès que le fichier repasse sous
 * la cible.
 */
const DETTE = [];

/** Nombre de lignes, compté comme `wc -l` (un saut de ligne final ne compte pas). */
function compter(fichier) {
  const texte = fs.readFileSync(fichier, 'utf8');
  return texte.split('\n').length - (texte.endsWith('\n') ? 1 : 0);
}

/** Tous les fichiers de code du projet, en profondeur. */
function code(dir, sortie = []) {
  for (const entree of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORES.includes(entree.name)) continue;
    const complet = path.join(dir, entree.name);
    if (entree.isDirectory()) code(complet, sortie);
    else if (EXTENSIONS.includes(path.extname(entree.name))) {
      sortie.push({ rel: path.relative(ROOT, complet), lignes: compter(complet) });
    }
  }
  return sortie;
}

const tous = RACINES.filter((r) => fs.existsSync(path.join(ROOT, r))).flatMap((r) =>
  code(path.join(ROOT, r))
);
a.ok(tous.length > 40, `le scan couvre bien le code (${tous.length} fichiers)`);

// 1. Aucun dépassement en dehors de la dette gelée.
for (const f of tous) {
  if (f.lignes <= MAX) continue;
  a.ok(DETTE.includes(f.rel), `${f.rel} : ${f.lignes} lignes (plafond ${MAX}) — à découper`);
}

// 2. La dette ne peut que rétrécir : un fichier revenu sous la cible en sort.
for (const rel of DETTE) {
  const f = tous.find((x) => x.rel === rel);
  a.ok(!f || f.lignes > CIBLE, `${rel} tient dans ${CIBLE} lignes : retire-le de DETTE`);
}

// 3. Entre la cible et le plafond : signalé, pas bloquant (le prochain découpage).
const gros = tous
  .filter((f) => f.lignes > CIBLE && f.lignes <= MAX && !DETTE.includes(f.rel))
  .map((f) => `${f.rel} (${f.lignes})`);
console.log(`  ${gros.length} fichier(s) au-dessus de ${CIBLE} lignes, sous le plafond :`);
console.log(`  ${gros.join(', ')}`);

a.done('fileSize');
