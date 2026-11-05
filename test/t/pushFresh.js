// Le push regarde le cloud AVANT d'envoyer. Cas réel visé : le cloud avait reçu
// deux captures, le dossier local avait ses propres commits — le push était
// refusé par git, après coup, sans que l'extension ait rien vu venir.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { load, vscode } = require('../harness/load');
const a = require('../harness/assert');
const G = require('../harness/git');

(async () => {
  const { GitService } = load('git/gitService.js');
  const { verifyBeforePush } = load('features/push/verify.js');

  // 1. Dépôt neuf et vide côté cloud : la branche n'existe pas encore.
  const remote = G.bare('pf');
  const dir = G.tmpRepo('pf');
  G.write(dir, 'a.txt', 'a\n');
  const first = G.commit(dir, 'init');
  G.sh(dir, ['remote', 'add', 'origin', remote]);
  const git = new GitService(dir);

  vscode.__state.messages = [];
  let v = await verifyBeforePush(git, 'ghp_fake');
  a.eq(v.action, 'push', 'cloud vide : le premier push part');
  a.eq(vscode.__state.messages.length, 0, 'aucun dialogue pour un dépôt neuf');

  // 2. Le cloud porte déjà le commit local : rien à envoyer, et c'est prouvé.
  G.sh(dir, ['push', '-u', 'origin', 'main']);
  vscode.__state.messages = [];
  v = await verifyBeforePush(git, 'ghp_fake');
  a.eq(v.action, 'stop', 'rien à pousser : le push ne part pas');
  a.inc(vscode.__state.messages.at(-1).text, 'Rien à pousser', 'la raison est dite');

  // 3. Le cloud avance : c'est exactement là que le push était refusé après coup.
  const cloud = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-pf-cloud-'));
  G.sh(cloud, ['clone', remote, '.']);
  G.sh(cloud, ['config', 'user.email', 'test@example.com']);
  G.sh(cloud, ['config', 'user.name', 'Test']);
  G.write(cloud, 'cloud.txt', 'captures\n');
  const cloudHead = G.commit(cloud, 'ajout cloud');
  G.sh(cloud, ['push']);

  // 3a. Dialogue fermé : rien n'est envoyé, le cloud reste intact.
  vscode.__state.messages = [];
  v = await verifyBeforePush(git, 'ghp_fake');
  const modal = vscode.__state.messages.at(-1);
  a.eq(v.action, 'stop', 'fermer le dialogue annule le push');
  a.eq(modal.actions, ["Récupérer d'abord"], 'un seul item : récupérer d’abord');
  a.inc(modal.text, '1 commit(s)', 'le nombre de commits distants est donné');
  a.eq(
    G.sh(remote, ['rev-parse', 'refs/heads/main']).trim(),
    cloudHead,
    'aucun envoi : le cloud est inchangé'
  );
  a.eq(G.head(dir), first, 'aucun envoi : le dépôt local est inchangé');

  // 3b. « Récupérer d'abord » demande la récupération, jamais le push.
  vscode.__reply('warning', "Récupérer d'abord");
  v = await verifyBeforePush(git, 'ghp_fake');
  a.eq(v.action, 'pull', 'le cloud a avancé : on récupère avant de pousser');

  // 4. Cloud à jour, local en avance : le push part, et il sait combien envoyer.
  const remote2 = G.bare('pf2');
  const dir2 = G.tmpRepo('pf2');
  G.write(dir2, 'a.txt', 'a\n');
  G.commit(dir2, 'init');
  G.sh(dir2, ['remote', 'add', 'origin', remote2]);
  G.sh(dir2, ['push', '-u', 'origin', 'main']);
  G.write(dir2, 'b.txt', 'b\n');
  G.commit(dir2, 'local');

  vscode.__state.messages = [];
  v = await verifyBeforePush(new GitService(dir2), 'ghp_fake');
  a.eq(v.action, 'push', 'cloud à jour, local en avance : le push part');
  a.eq(v.ahead, 1, 'un seul commit local à envoyer');
  a.eq(vscode.__state.messages.length, 0, 'aucun dialogue quand rien ne bloque');

  a.done('pushFresh');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
