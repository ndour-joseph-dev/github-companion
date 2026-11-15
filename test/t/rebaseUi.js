const { load, requireFromRoot, vscode } = require('../harness/load');
const a = require('../harness/assert');
const G = require('../harness/git');
const simpleGit = requireFromRoot('simple-git');
const { gitEnv } = load('git/gitEnv.js');
const { readRepoState } = load('git/repoState.js');
const { readJournal } = load('features/journal/store.js');

/** Dernier message d'un niveau donné (les autres tests en laissent traîner). */
function last(level) {
  return vscode.__state.messages.filter((m) => m.level === level).at(-1);
}

(async () => {
  const { runResolveConflicts } = load('features/conflicts/index.js');
  const { preflight } = load('features/guards/preflight.js');
  const context = a.fakeContext();

  const dir = G.tmpRepo('rebase-ui');
  G.write(dir, 'a.txt', 'commune\n');
  G.commit(dir, 'init');
  const git = simpleGit(dir).env(gitEnv());

  vscode.__reset();
  vscode.__state.folders = [{ uri: { fsPath: dir } }];

  // 1. push refusé pendant un rebase, avec un bouton qui mène à la résolution
  G.rebaseConflict(dir);
  let lancée = false;
  vscode.commands.registerCommand('githubCompanion.resolveConflicts', () => {
    lancée = true;
  });
  vscode.__reply('warning', 'Résoudre les conflits');
  const pf = await preflight(dir, git, 'push');
  a.eq(pf.ok, false, 'push refusé pendant un rebase');
  a.eq(pf.state.op, 'rebase', 'l’état de rebase est remonté');
  a.eq(lancée, true, 'le bouton lance la résolution guidée');
  a.eq((await readRepoState(git)).op, 'rebase', 'le refus n’a rien modifié');

  // 2. guide : le rebase est nommé et l'inversion des marqueurs expliquée
  vscode.__reply('warning', 'Ouvrir les fichiers');
  await runResolveConflicts(context);
  a.inc(last('warning').text, 'Rebase en cours', 'le rebase est nommé');
  a.inc(last('warning').text, 'inversés', 'l’inversion est expliquée');
  a.inc(last('warning').text, 'DÉJÀ EN PLACE', 'la partie haute est identifiée');
  a.ok(vscode.__state.opened.some((u) => u.endsWith('/a.txt')), 'le fichier est ouvert');

  // 3. résolution puis « Continuer le rebase » : le commit est rejoué
  G.write(dir, 'a.txt', 'version-resolue\n');
  vscode.__state.picked = 'a.txt';
  vscode.__reply('warning', 'Marquer résolu…');
  vscode.__reply('warning', 'Continuer le rebase');
  await runResolveConflicts(context);
  a.inc(last('info').text, 'Rebase terminé', 'fin du rebase annoncée');
  a.inc(last('info').text, 'historique a changé', 'la conséquence sur le push est dite');
  a.eq((await readRepoState(git)).op, undefined, 'le rebase est réellement terminé');
  a.eq(G.status(dir), '', 'aucun fichier laissé en conflit');
  a.eq(G.sh(dir, ['log', '-1', '--format=%s']).trim(), 'version autre', 'message conservé');

  // 4. transparence : l'action est dans le journal, avec l'opération rebase
  a.inc(JSON.stringify(readJournal(context)), 'rebase', 'le rebase est journalisé');

  a.done('rebaseUi');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
