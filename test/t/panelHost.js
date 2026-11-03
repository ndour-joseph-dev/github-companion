// Ce que le host envoie au panneau : l'etat git part AVANT les comptes, les
// comptes partent sans token, et une panne (coffre, reseau) devient un
// diagnostic visible au lieu d'une liste vide muette.
const { vscode } = require('../harness/load');
const a = require('../harness/assert');
const G = require('../harness/git');
const {
  GithubCompanionViewProvider,
  store,
  FAKE_TOKEN,
  SECRET_FAIL,
  fakeView,
  fakeContext,
  kinds,
  lastStatus,
  errors,
} = require('../harness/host');

(async () => {
  // 1. Aucun dossier ouvert : l'etat git part AVANT les comptes.
  vscode.__reset();
  const provider = new GithubCompanionViewProvider(fakeContext());
  const view = fakeView();
  await provider.resolveWebviewView(view);
  a.eq(
    kinds(view),
    ['status:no-folder', 'settings'],
    'l’état git précède les comptes (l’écran n’attend pas le réseau)'
  );
  a.eq(
    lastStatus(view).state,
    'no-folder',
    'sans dossier ouvert, le panneau reçoit un état explicite'
  );
  a.eq(view.posted[1].autoSync, false, 'le réglage auto-sync accompagne l’état (défaut false)');
  a.eq(view.posted[1].accounts, [], 'aucun compte : liste vide explicite, jamais un champ absent');
  a.inc(view.webview.html, 'account-menu', 'le HTML réel du panneau est chargé dans la vue');
  a.ok(view.webview.html.indexOf('__CORE_JS__') === -1, 'les URI des scripts sont substituées');
  a.ok(view.webview.html.indexOf('__ACCOUNTS_CSS__') === -1, 'les URI des styles sont substituées');

  // 2. Comptes lisibles : transmis au panneau, sans le token (priorité n°1).
  // Le profil GitHub est simulé — aucun réseau dans cette suite. Un compte dont
  // la liste n'est pas datée (enregistré par une version antérieure) est
  // réinterrogé une fois : c'est ce que fait le host au premier affichage.
  const REPOS = ['alice/demo', 'alice/outils'];
  store.resolveProfile = async () => ({ login: 'alice', repoCount: REPOS.length, repos: REPOS });
  const withAccount = new GithubCompanionViewProvider(
    fakeContext({
      accounts: [
        { id: 'alice', login: 'alice', token: FAKE_TOKEN, repoCount: REPOS.length, repos: REPOS },
      ],
    })
  );
  const view2 = fakeView();
  await withAccount.resolveWebviewView(view2);
  a.eq(view2.posted[1].accounts.length, 1, 'le compte enregistré est transmis au panneau');
  a.eq(
    view2.posted[1].accounts[0],
    { id: 'alice', login: 'alice', active: true, repoCount: REPOS.length, repos: REPOS },
    'les comptes partent sans token ni champ interne (la liste des dépôts les accompagne)'
  );
  a.ok(
    view2.posted.every((m) => JSON.stringify(m).indexOf(FAKE_TOKEN) === -1),
    'aucun message du host ne contient le token'
  );

  // 3. Comptes en panne : l'état git part quand même, puis un diagnostic visible.
  vscode.__reset();
  const broken = new GithubCompanionViewProvider(fakeContext({ secretsFail: SECRET_FAIL }));
  const view3 = fakeView();
  await broken.resolveWebviewView(view3);
  a.eq(
    kinds(view3),
    ['status:no-folder', 'notice'],
    'une panne des comptes devient un « notice » au lieu d’une liste vide muette'
  );
  a.inc(view3.posted[1].message, 'Comptes indisponibles', 'le diagnostic nomme ce qui a échoué');
  a.inc(view3.posted[1].message, '***', 'le détail est nettoyé (le token devient « *** »)');
  a.ok(
    view3.posted[1].message.indexOf(FAKE_TOKEN) === -1,
    'le diagnostic envoyé au webview ne contient jamais le token'
  );
  a.inc(
    errors().join(' | '),
    'comptes indisponibles',
    'l’utilisateur est aussi prévenu par VS Code'
  );
  a.ok(
    errors().join(' | ').indexOf(FAKE_TOKEN) === -1,
    'la notification VS Code ne contient jamais le token'
  );

  // 4. Dossier git + compte en panne : l'étape qui échoue devient un état « error ».
  const dir = G.tmpRepo('panelhost');
  G.write(dir, 'a.txt', 'a\n');
  G.commit(dir, 'init');
  G.sh(dir, ['remote', 'add', 'origin', 'https://github.com/octo/demo.git']);
  vscode.__state.folders = [{ uri: { fsPath: dir } }];
  const repo = new GithubCompanionViewProvider(fakeContext({ secretsFail: SECRET_FAIL }));
  const view4 = fakeView();
  await repo.resolveWebviewView(view4);
  a.eq(
    kinds(view4),
    ['status:ok', 'status:error', 'notice'],
    'une étape en panne devient un état « error » visible, pas un silence'
  );
  const failure = lastStatus(view4);
  a.inc(
    failure.message,
    'le rôle du compte sur le dépôt cloud',
    'le diagnostic nomme l’étape en panne'
  );
  a.inc(failure.message, 'indisponible', 'le message dit clairement ce qui manque');
  a.ok(failure.message.indexOf(FAKE_TOKEN) === -1, 'aucun token dans l’état d’erreur');
  a.eq(
    view4.posted[0].data.branch,
    'main',
    'l’état git local est arrivé avant la panne des comptes'
  );

  a.done('panelHost');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});

