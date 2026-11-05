// Le réseau ne lâche pas au même endroit selon le bouton : une vérification ne
// lit que des références distantes, un push interrompt un envoi. Le message doit
// dire la vérité dans les deux cas — et surtout ne pas transformer un refus de
// git en « problème de connexion », ce qui enverrait l'utilisateur au mauvais
// endroit. Ce test verrouille les messages ET le câblage qui les déclenche.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { load, requireFromRoot, vscode, ROOT } = require('../harness/load');
const a = require('../harness/assert');
const G = require('../harness/git');
const simpleGit = requireFromRoot('simple-git');

const { classifyNetworkFailure, networkMessage } = load('core/network.js');
const { handleError } = load('core/errorHandler.js');
const { gitEnv } = load('git/gitEnv.js');
const steps = load('features/pull/steps.js');

const TOKEN = 'ghp_' + 'D'.repeat(36); // remote local : l'en-tête HTTP est ignoré
const src = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// Message réel relevé sur ce poste (git localisé « fatal : impossible d'accéder
// à … », la cause curl restant en anglais). C'est cette phrase qui doit être
// reconnue : sans elle, une coupure réseau s'affiche en charabia Git.
const REEL =
  "fatal : impossible d'accéder à 'https://127.0.0.1:1/x.git/' : " +
  'Failed to connect to 127.0.0.1:1 after 0 ms: Could not connect to server';

(async () => {
  a.eq(
    classifyNetworkFailure(new Error(REEL)),
    'offline',
    'un remote injoignable est une panne de connexion'
  );
  a.eq(
    classifyNetworkFailure(new Error('Failed to connect to 127.0.0.1:4010 after 0 ms')),
    'offline',
    'un numéro de port (4010) n’est pas un refus de token'
  );

  // 1. Le fetch de vérification part de l'instance BORNÉE, jamais de `raw()` :
  // sans cela, un réseau muet garde le bouton figé plusieurs minutes.
  const origin = G.bare('paths');
  const work = G.tmpRepo('paths');
  G.write(work, 'a.txt', 'a\n');
  G.commit(work, 'base');
  G.sh(work, ['remote', 'add', 'origin', origin]);
  G.sh(work, ['push', '-u', 'origin', 'main']);
  const cloud = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-paths-cloud-'));
  G.sh(os.tmpdir(), ['clone', origin, cloud]);
  G.sh(cloud, ['config', 'user.email', 'test@example.com']);
  G.sh(cloud, ['config', 'user.name', 'Test']);
  G.sh(cloud, ['config', 'commit.gpgsign', 'false']);
  G.write(cloud, 'b.txt', 'b\n');
  G.commit(cloud, 'commit du cloud');
  G.sh(cloud, ['push', 'origin', 'main']);

  const calls = [];
  const service = {
    net: () => {
      calls.push('net');
      return simpleGit(work).env(gitEnv());
    },
    raw: () => {
      calls.push('raw');
      return simpleGit(work).env(gitEnv());
    },
    pullWithToken: async (_t, _b, strategy) => calls.push('pull:' + strategy),
  };
  vscode.__reset();
  const done = await steps.fetchAndPull(service, TOKEN, 'main');
  a.eq(calls, ['net', 'pull:undefined'], 'le fetch passe par l’instance bornée, puis le pull');
  a.eq(done.behind, 1, 'le retard est bien mesuré');
  a.eq(vscode.__state.messages.length, 0, 'avance rapide : aucun dialogue');

  // 2. Une LECTURE qui échoue n'a rien envoyé, et le dit.
  vscode.__reset();
  handleError('pull', new Error(REEL), 'fetch');
  const lecture = vscode.__state.messages.at(-1);
  a.eq(lecture.level, 'error', 'un pull hors ligne est une erreur');
  a.inc(lecture.text, 'Internet', 'le pull parle de la connexion, pas de git');
  a.inc(lecture.text, "Rien n'a été envoyé", 'une lecture n’a rien pu envoyer');
  a.ok(!lecture.text.includes('fatal'), 'le message brut de git ne remplace pas l’explication');

  // 3. Un ENVOI coupé n'affirme pas que rien n'est parti : GitHub a peut-être
  // reçu une partie, et c'est justement ce que l'utilisateur veut savoir.
  vscode.__reset();
  handleError('push', new Error('error: RPC failed; curl 28 Operation timed out'), 'push');
  const envoi = vscode.__state.messages.at(-1);
  a.inc(envoi.text, 'lent', 'la lenteur est nommée');
  a.ok(!envoi.text.includes("Rien n'a été envoyé"), 'un envoi interrompu ne promet pas le vide');
  a.inc(envoi.text, 'sur GitHub', 'il invite à vérifier ce que le cloud a reçu');

  vscode.__reset();
  handleError('push', new Error(REEL), 'push');
  a.inc(
    vscode.__state.messages.at(-1).text,
    "Rien n'est parti",
    'hors ligne : l’envoi n’a même pas commencé'
  );

  // 4. Un refus de git n'est pas une panne réseau : il garde son message propre.
  const refus = new Error('! [rejected] main -> main (non-fast-forward)');
  a.eq(
    networkMessage(refus, 'push'),
    undefined,
    'un refus du serveur n’est pas traduit en panne réseau'
  );
  vscode.__reset();
  handleError('push', refus, 'push');
  a.inc(
    vscode.__state.messages.at(-1).text,
    'le remote a des changements',
    'un refus git reste un refus git'
  );

  // 5. Câblage : les deux fetch distants sont bornés, les trois chemins disent
  // à quel moment ils ont échoué, et le plafond est bien celui annoncé.
  a.incCode(
    src('src/features/pull/steps.ts'),
    'fetchAndCompare(git.net(), token)',
    'le fetch du pull est borné'
  );
  a.incCode(
    src('src/features/checkUpdates/index.ts'),
    'fetchAndCompare(git.net(), token)',
    'la vérification distante est bornée'
  );
  a.incCode(
    src('src/features/pull/index.ts'),
    "handleError('pull', err, 'fetch')",
    'le pull se sait en lecture'
  );
  a.incCode(
    src('src/features/checkUpdates/index.ts'),
    "handleError('vérification distante', err, 'fetch')",
    'la vérification se sait en lecture'
  );
  a.incCode(
    src('src/features/push/index.ts'),
    "handleError('push', err, 'push')",
    'le push se sait en envoi'
  );
  a.incCode(
    src('src/git/gitService.ts'),
    'timeout: { block: NETWORK_TIMEOUT_MS }',
    'le plafond appliqué est la constante annoncée'
  );

  // 6. Le filet existant ne bouge pas : ces refus gardent leur message propre,
  // et aucun ne bascule dans « vérifie ta connexion Internet ».
  vscode.__reset();
  handleError('push', new Error('remote: The requested URL returned error: 401'));
  const tokenKo = vscode.__state.messages.at(-1).text;
  a.inc(tokenKo, 'token GitHub est invalide', 'un 401 parle du token');
  a.ok(!/Internet/.test(tokenKo), 'un 401 n’est pas une panne de réseau');

  vscode.__reset();
  handleError('création du dépôt', new Error('HTTP 422: name already exists'));
  a.inc(vscode.__state.messages.at(-1).text, 'existe déjà', 'un 422 parle du nom de dépôt');

  vscode.__reset();
  handleError('pull', new Error('boom'));
  a.inc(
    vscode.__state.messages.at(-1).text,
    'Échec (pull) : boom',
    'une cause inconnue reste citée'
  );

  a.done('networkPaths');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
