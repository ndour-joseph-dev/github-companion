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
  const { continueRebase, finishMerge } = load('features/conflicts/finish.js');
  const { guideMessage } = load('features/conflicts/texts.js');

  const dir = G.tmpRepo('rebase');
  G.write(dir, 'a.txt', 'commune\n');
  G.commit(dir, 'init');
  const git = simpleGit(dir).env(gitEnv());

  // 1. dépôt sain : rien à résoudre, et un rebase ne se termine pas comme une fusion
  a.eq((await readConflicts(git)).op, undefined, 'aucune opération dans un dépôt sain');
  a.eq((await continueRebase(git)).ok, false, 'continuer un rebase inexistant est refusé');
  a.eq((await finishMerge(git)).ok, false, 'une fusion inexistante est refusée aussi');

  // 2. rebase réel : l'opération et le fichier non fusionné sont identifiés
  G.rebaseConflict(dir);
  let report = await readConflicts(git);
  a.eq(report.op, 'rebase', 'le rebase interrompu est identifié');
  a.eq(report.files, ['a.txt'], 'le fichier non fusionné est listé');

  // 3. marqueurs inversés : la partie haute est la branche d'arrivée, pas la tienne
  const content = fs.readFileSync(path.join(dir, 'a.txt'), 'utf8');
  const haut = content.indexOf('version-main');
  const bas = content.indexOf('version-autre');
  a.ok(haut !== -1 && bas > haut, 'la branche d’arrivée est au-dessus du commit rejoué');
  a.inc(guideMessage(['a.txt'], 'rebase'), 'inversés', 'le guide rebase explique l’inversion');
  a.inc(guideMessage(['a.txt'], 'merge'), 'TA version', 'le guide de fusion reste distinct');
  a.eq(scanMarkers(dir, 'a.txt').blocks, 2, 'le fichier est bien marqué par git');

  // 4. continuer sans résoudre est refusé, et ne touche à rien
  let result = await continueRebase(git);
  a.eq(result.code, 'conflicts', 'un conflit restant bloque la continuation');
  a.inc(result.reason, 'a.txt', 'le fichier restant est cité');
  a.eq((await readConflicts(git)).op, 'rebase', 'le rebase est intact après le refus');

  // 5. `git add` refuse toujours un fichier qui garde ses marqueurs
  a.eq((await markResolved(git, { root: dir, file: 'a.txt' })).code, 'markers', 'marqueurs = refus');

  // 6. résolution puis continuation : le commit est rejoué, message conservé
  G.write(dir, 'a.txt', 'version-resolue\n');
  a.eq((await markResolved(git, { root: dir, file: 'a.txt' })).ok, true, 'fichier indexé');
  result = await continueRebase(git);
  a.eq(result.ok, true, 'le rebase continue après résolution');
  a.eq((await readConflicts(git)).op, undefined, 'le rebase est terminé');
  a.eq(G.sh(dir, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(), 'autre', 'HEAD revient sur la branche');
  a.eq(G.sh(dir, ['log', '-1', '--format=%s']).trim(), 'version autre', 'message du commit gardé');
  a.eq(G.status(dir), '', 'arbre propre après le rejeu');
  a.eq((await continueRebase(git)).ok, false, 'une deuxième continuation est refusée');

  // 7. plusieurs commits : git s'arrête sur le suivant, sans rien perdre
  const d2 = G.tmpRepo('rebase-next');
  G.write(d2, 'a.txt', 'base\n');
  G.write(d2, 'b.txt', 'base\n');
  G.commit(d2, 'init');
  G.sh(d2, ['checkout', '-b', 'feat']);
  G.write(d2, 'a.txt', 'feat-a\n');
  G.commit(d2, 'feat a');
  G.write(d2, 'b.txt', 'feat-b\n');
  G.commit(d2, 'feat b');
  G.sh(d2, ['checkout', 'main']);
  G.write(d2, 'a.txt', 'main-a\n');
  G.write(d2, 'b.txt', 'main-b\n');
  G.commit(d2, 'main');
  G.sh(d2, ['checkout', 'feat']);
  try {
    G.sh(d2, ['rebase', 'main'], { GIT_EDITOR: 'true' });
  } catch {
    /* conflit attendu sur le premier commit */
  }
  const git2 = simpleGit(d2).env(gitEnv());
  G.write(d2, 'a.txt', 'resolu-a\n');
  await markResolved(git2, { root: d2, file: 'a.txt' });
  result = await continueRebase(git2);
  a.eq(result.code, 'conflicts', 'git s’arrête sur le commit suivant');
  a.inc(result.reason, 'b.txt', 'le nouveau fichier est cité');
  a.eq((await readConflicts(git2)).files, ['b.txt'], 'seul le fichier suivant reste en conflit');

  G.write(d2, 'b.txt', 'resolu-b\n');
  await markResolved(git2, { root: d2, file: 'b.txt' });
  a.eq((await continueRebase(git2)).ok, true, 'le rebase va au bout après la seconde résolution');
  const sujets = G.sh(d2, ['log', '--format=%s', 'main..feat']).trim().split('\n');
  a.eq(sujets, ['feat b', 'feat a'], 'les deux commits sont rejoués dans l’ordre');

  a.done('rebase');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
