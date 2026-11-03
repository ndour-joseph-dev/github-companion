// Cycle de vie de la vue côté host : rechargement du panneau, retour de
// visibilité, vue détruite, et rafraîchissement demandé — le host ne doit
// jamais écrire dans une webview morte ni garder des dépôts disparus.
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
  waitFor,
} = require('../harness/host');

(async () => {
  // Dossier git réel : c'est ce qui donne un état « status:ok » complet.
  const dir = G.tmpRepo('panelhost-flow');
  G.write(dir, 'a.txt', 'a\n');
  G.commit(dir, 'init');
  G.sh(dir, ['remote', 'add', 'origin', 'https://github.com/octo/demo.git']);
  vscode.__state.folders = [{ uri: { fsPath: dir } }];
  const repo = new GithubCompanionViewProvider(fakeContext({ secretsFail: SECRET_FAIL }));
  const view = fakeView();
  await repo.resolveWebviewView(view);

  // Un second host, avec un compte lisible : son état alimente le refresh.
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

  // 5. « ready » du webview (rechargement) : l'état repart en entier.
  const before = view.posted.length;
  await view.onMessage({ type: 'ready' });
  a.ok(view.posted.length > before, 'un « ready » du webview relance l’état complet');
  a.eq(kinds(view).slice(before)[0], 'status:ok', 'le rechargement recommence par l’état git');

  // 6. Retour de visibilité : rafraîchissement de fond (masqué : rien du tout).
  view.visible = false;
  const hidden = view.posted.length;
  await view.onVisibility();
  a.eq(view.posted.length, hidden, 'une vue masquée ne reçoit aucun message');
  view.visible = true;
  await view.onVisibility();
  a.ok(
    await waitFor(() => view.posted.length > hidden),
    'une vue réaffichée récupère son état (promesse non attendue par VS Code)'
  );

  // 7. Vue détruite : le host n'écrit plus dans une webview morte.
  view.onDispose();
  const disposed = view.posted.length;
  await repo.pushState();
  a.eq(view.posted.length, disposed, 'après destruction, le host n’envoie plus rien');

  // 8. Bouton « Rafraîchir » : des dépôts supprimés sur GitHub disparaissent de
  // l'état au lieu de rester affichés (trois dépôts fantômes qui survivaient à la
  // fermeture et à la réouverture de l'éditeur, et que « Vérifier les mises à
  // jour » — un git fetch — ne pouvait pas rafraîchir).
  store.resolveProfile = async () => ({ login: 'alice', repoCount: 0, repos: [] });
  const before8 = view2.posted.length;
  await view2.onMessage({ type: 'refresh' });
  const settings8 = view2.posted
    .slice(before8)
    .filter((m) => m.type === 'settings')
    .pop();
  a.ok(view2.posted.length > before8, 'un « refresh » du webview renvoie l’état au panneau');
  a.ok(!!settings8, 'la liste des comptes repart après un rafraîchissement demandé');
  a.eq(
    settings8.accounts[0].repos,
    [],
    'les dépôts supprimés sur GitHub disparaissent au lieu de rester affichés'
  );
  a.eq(settings8.accounts[0].repoCount, 0, 'le compteur de dépôts suit la liste rafraîchie');
  a.ok(
    vscode.__state.messages.some((m) => m.level === 'info' && m.text.indexOf('Dépôts à jour') > -1),
    'le rafraîchissement demandé est annoncé à l’utilisateur'
  );
  a.ok(
    view2.posted.every((m) => JSON.stringify(m).indexOf(FAKE_TOKEN) === -1),
    'même après un rafraîchissement, aucun message ne contient le token'
  );

  a.done('panelHostFlow');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
