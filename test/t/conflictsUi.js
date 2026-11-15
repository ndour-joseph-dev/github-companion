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

  const dir = G.tmpRepo('conflicts-ui');
  G.write(dir, 'a.txt', 'commune\n');
  G.commit(dir, 'init');
  const git = simpleGit(dir).env(gitEnv());

  vscode.__reset();
  vscode.__state.folders = [{ uri: { fsPath: dir } }];

  // 1. dépôt sain : dit qu'il n'y a rien à faire, sans rien exécuter
  await runResolveConflicts(context);
  a.eq(last('info').text.includes('Aucun conflit à résoudre'), true, 'état sain expliqué');
  a.eq(G.status(dir), '', 'aucune modification sur un dépôt sain');

  // 2. push refusé pendant la fusion, avec un bouton qui mène à la résolution
  G.conflict(dir);
  let lancée = false;
  vscode.commands.registerCommand('githubCompanion.resolveConflicts', () => {
    lancée = true;
  });
  vscode.__reply('warning', 'Résoudre les conflits');
  const pf = await preflight(dir, git, 'push');
  a.eq(pf.ok, false, 'push refusé pendant une fusion en conflit');
  a.eq(pf.state.op, 'merge', 'l’état de fusion est remonté');
  a.eq(lancée, true, 'le bouton lance la résolution guidée');
  a.ok(last('warning').actions.includes('Résoudre les conflits'), 'bouton proposé');
  a.eq((await readRepoState(git)).op, 'merge', 'le refus n’a rien modifié');

  // 3. guide : les marqueurs sont expliqués, les fichiers ouverts
  vscode.__reply('warning', 'Ouvrir les fichiers');
  await runResolveConflicts(context);
  a.inc(last('warning').text, '<<<<<<<', 'les marqueurs sont expliqués');
  a.inc(last('warning').text, 'SUPPRIME', 'la consigne de suppression est dite');
  a.ok(vscode.__state.opened.some((u) => u.endsWith('/a.txt')), 'le fichier est ouvert');

  // 4. marquer résolu est refusé tant que le fichier garde ses marqueurs
  vscode.__state.picked = 'a.txt';
  vscode.__reply('warning', 'Marquer résolu…');
  await runResolveConflicts(context);
  a.inc(last('warning').text, 'marqueurs de conflit', 'refus expliqué');
  a.ok(G.status(dir).includes('UU a.txt'), 'git n’a pas indexé un fichier en conflit');

  // 5. fichier nettoyé : résolution, puis fin de fusion après confirmation
  G.write(dir, 'a.txt', 'version-main-et-autre\n');
  vscode.__reply('warning', 'Marquer résolu…');
  vscode.__reply('warning', 'Terminer la fusion');
  await runResolveConflicts(context);
  a.inc(last('info').text, 'Fusion terminée', 'fin de fusion annoncée');
  a.eq((await readRepoState(git)).op, undefined, 'la fusion est réellement terminée');
  a.eq(G.status(dir), '', 'aucun fichier laissé en conflit');

  // 6. transparence : l'action est dans le journal
  a.inc(JSON.stringify(readJournal(context)), 'merge', 'la fusion est journalisée');

  a.done('conflictsUi');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
