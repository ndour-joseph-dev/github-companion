// Enchaînement réel du bouton Push quand le cloud a bougé ET le local aussi :
// la vérification arrête l'envoi AVANT qu'il parte, la récupération prend le
// relais (ici une fusion), puis le push attend un nouveau clic. Sans ce test,
// rien ne prouve que « Récupérer d'abord » ne pousse pas à la place de
// l'utilisateur — ni qu'on le lui dit, alors que le message du pull parle de
// « mise à jour réussie » et laisse croire que son travail est parti.
const os = require('os');
const path = require('path');
const fs = require('fs');
const { load, vscode } = require('../harness/load');
const a = require('../harness/assert');
const G = require('../harness/git');
const { vault, account } = require('../harness/accounts');

const push = load('features/push/index.js');

/** Un « cloud » nu et deux postes clonés, sur une base commune déjà poussée. */
function duo(name) {
  const origin = G.bare(name);
  const clone = (suffix) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `gc-${name}-${suffix}-`));
    G.sh(os.tmpdir(), ['clone', origin, dir]);
    G.sh(dir, ['config', 'user.email', 'test@example.com']);
    G.sh(dir, ['config', 'user.name', 'Test']);
    G.sh(dir, ['config', 'commit.gpgsign', 'false']);
    return dir;
  };
  const nous = clone('nous');
  const autre = clone('autre');
  G.write(nous, 'a.txt', 'base\n');
  G.commit(nous, 'base commune');
  G.sh(nous, ['push', '-u', 'origin', 'main']);
  G.sh(autre, ['pull', 'origin', 'main']);
  return { origin, nous, autre };
}

/** Contexte minimal : un compte avec token, et `dir` comme dossier ouvert. */
function open(dir) {
  vscode.__reset();
  vscode.__state.folders = [{ uri: { fsPath: dir } }];
  vscode.__state.config = { defaultBranch: 'main' };
  return vault([account('moi', 0)]);
}

const texts = (level) =>
  vscode.__state.messages.filter((m) => m.level === level).map((m) => m.text).join(' | ');
const surLeCloud = (dir, ref) => G.sh(dir, ['rev-parse', ref]).trim();

/** Un commit local d'un côté, un commit poussé de l'autre : les deux ont bougé. */
function diverge(d) {
  G.write(d.nous, 'local.txt', 'travail local\n');
  G.commit(d.nous, 'commit local');
  G.write(d.autre, 'cloud.txt', 'travail du cloud\n');
  G.commit(d.autre, 'commit du cloud');
  G.sh(d.autre, ['push', 'origin', 'main']);
  return surLeCloud(d.origin, 'main');
}

(async () => {
  // 1. Premier clic : le cloud a bougé, la récupération fusionne, rien ne part.
  const d = duo('chain');
  const cloudAvant = diverge(d);
  const ctx = open(d.nous);
  vscode.__reply('warning', "Récupérer d'abord"); // la vérification préalable
  vscode.__reply('warning', 'Fusionner'); // la réconciliation des deux historiques
  await push.runPush(ctx);

  a.inc(texts('warning'), 'commit(s) que tu n', 'le retard est annoncé avant tout envoi');
  a.eq(surLeCloud(d.origin, 'main'), cloudAvant, 'le cloud est intact : rien n’est parti');
  a.inc(G.sh(d.nous, ['log', '--format=%s']), 'commit local', 'le travail local est conservé');
  a.inc(G.sh(d.nous, ['log', '--format=%s']), 'commit du cloud', 'le commit du cloud est récupéré');
  a.ok(
    G.sh(d.nous, ['log', '--merges', '--oneline']).trim().length > 0,
    'la fusion demandée a bien eu lieu'
  );
  a.eq(G.sh(d.nous, ['status', '--porcelain']).trim(), '', 'aucun fichier laissé en plan');
  a.inc(texts('info'), "n'est pas encore parti", 'le push en attente est dit explicitement');
  a.inc(texts('info'), 'Clique de nouveau sur Push', 'et la suite est indiquée');

  // 2. Second clic : le push part vraiment, avec les deux commits réunis.
  const fusion = G.head(d.nous);
  vscode.__state.messages = [];
  vscode.__state.responses = {};
  await push.runPush(ctx);

  a.eq(surLeCloud(d.origin, 'main'), fusion, 'le second clic envoie la fusion sur le cloud');
  a.inc(G.sh(d.origin, ['log', '--format=%s', 'main']), 'commit local', 'le travail local est arrivé');

  // 3. Récupération annulée : le dépôt est intact, et on ne réclame pas un push.
  const d2 = duo('cancel');
  const cloudD2 = diverge(d2);
  const ctx2 = open(d2.nous);
  vscode.__reply('warning', "Récupérer d'abord");
  await push.runPush(ctx2); // le dialogue de divergence reste sans réponse : fermé

  a.inc(texts('info'), "Rien n'a été modifié", 'l’annulation est dite');
  a.eq(surLeCloud(d2.origin, 'main'), cloudD2, 'annulé : le cloud reste intact');
  a.eq(
    texts('info').includes("n'est pas encore parti"),
    false,
    'annulé : aucun rappel de push (il serait faux, la divergence est toujours là)'
  );

  a.done('pushAfterPull');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
