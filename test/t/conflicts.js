const fs = require('fs');
const path = require('path');
const { load, requireFromRoot } = require('../harness/load');
const a = require('../harness/assert');
const G = require('../harness/git');
const simpleGit = requireFromRoot('simple-git');
const { gitEnv } = load('git/gitEnv.js');

(async () => {
  const { readConflicts } = load('features/conflicts/detect.js');
  const { scanMarkers } = load('features/conflicts/markers.js');
  const { markResolved } = load('features/conflicts/steps.js');
  const { finishMerge } = load('features/conflicts/finish.js');

  const dir = G.tmpRepo('conflicts');
  G.write(dir, 'a.txt', 'commune\n');
  G.commit(dir, 'init');
  const git = simpleGit(dir).env(gitEnv());

  // 1. dépôt sain : rien à résoudre, et terminer une fusion est refusé
  let report = await readConflicts(git);
  a.eq(report.op, undefined, 'aucune opération dans un dépôt sain');
  a.eq(report.files, [], 'aucun fichier en conflit');
  a.eq((await finishMerge(git)).ok, false, 'terminer une fusion inexistante est refusé');

  // 2. conflit réel : la fusion et le fichier non fusionné sont identifiés
  G.conflict(dir);
  report = await readConflicts(git);
  a.eq(report.op, 'merge', 'la fusion interrompue est identifiée');
  a.eq(report.files, ['a.txt'], 'le fichier non fusionné est listé');
  a.ok(G.status(dir).includes('UU a.txt'), 'git marque bien le fichier en conflit');

  // 3. analyse des marqueurs : fichier réel, titre Markdown, fins de ligne Windows
  const scan = scanMarkers(dir, 'a.txt');
  a.eq(scan.blocks, 2, 'un bloc de conflit = une ouverture et une fermeture');
  a.eq(scan.lines, [1, 3, 5], 'les trois lignes de marqueurs sont pointées');
  G.write(dir, 'titre.md', 'titre\n=======\n');
  a.eq(scanMarkers(dir, 'titre.md').blocks, 0, 'un titre Markdown n’est pas un conflit');
  fs.unlinkSync(path.join(dir, 'titre.md'));
  const crlf = 'a\r\n<<<<<<< HEAD\r\nb\r\n=======\r\nc\r\n>>>>>>> autre\r\n';
  G.write(dir, 'windows.txt', crlf);
  a.eq(scanMarkers(dir, 'windows.txt').blocks, 2, 'les fins de ligne Windows sont gérées');
  fs.unlinkSync(path.join(dir, 'windows.txt'));

  // 4. refus de marquer résolu tant que les marqueurs sont là
  let result = await markResolved(git, { root: dir, file: 'a.txt' });
  a.eq(result.ok, false, 'git add refusé sur un fichier encore marqué');
  a.eq(result.code, 'markers', 'le refus vient des marqueurs');
  a.inc(result.reason, 'ligne(s) 1', 'les lignes fautives sont citées');
  a.ok(G.status(dir).includes('UU a.txt'), 'le fichier reste en conflit après le refus');

  // 5. contenu non vérifiable : refus par défaut (aucune preuve, aucun add)
  a.ok(scanMarkers(dir, 'absent.txt').skipped, 'un fichier absent est non vérifiable');
  result = await markResolved(git, { root: dir, file: 'absent.txt' });
  a.eq(result.code, 'unreadable', 'impossible de vérifier = refus par défaut');

  // 6. résolution réelle puis fin de fusion (deux parents, arbre propre)
  G.write(dir, 'a.txt', 'version-main-et-autre\n');
  const marked = await markResolved(git, { root: dir, file: 'a.txt' });
  a.eq(marked.ok, true, 'un fichier propre est marqué résolu');
  a.eq((await readConflicts(git)).files, [], 'plus aucun conflit dans l’index');

  result = await finishMerge(git);
  a.eq(result.ok, true, 'la fusion se termine');
  a.eq((await readConflicts(git)).op, undefined, 'MERGE_HEAD a disparu');
  const parents = G.sh(dir, ['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(' ');
  a.eq(parents.length, 3, 'le commit de fusion a bien deux parents');
  a.eq(G.status(dir), '', 'arbre propre après le commit de fusion');
  a.eq((await finishMerge(git)).ok, false, 'une deuxième tentative est refusée');

  a.done('conflicts');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
