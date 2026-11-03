// Action « Rafraîchir » : succès annoncé avec le vrai nombre de dépôts, panne
// dite comme telle (jamais « à jour » sans réponse), et cohérence vérifiée avec
// le code de production — pas seulement avec les helpers testés plus haut.
const path = require('path');
const fs = require('fs');
const { vscode, ROOT } = require('../harness/load');
const a = require('../harness/assert');
const {
  store,
  refresh,
  repoMatch,
  MIN,
  counter,
  realResolve,
  vault,
  account,
  github,
  profileWith,
  stored,
} = require('../harness/accounts');

(async () => {
  try {
    // 8. Action « Rafraîchir » : sans compte, elle le dit et n'appelle rien.
    vscode.__reset();
    github(profileWith('franck', 1));
    await refresh.runRefresh(vault());
    a.eq(counter.n, 0, 'sans compte enregistré, aucune requête n’est lancée');
    a.inc(
      vscode.__state.messages.at(-1).text,
      'Aucun compte GitHub enregistré',
      'l’absence de compte est expliquée à l’utilisateur'
    );

    // 9. Action « Rafraîchir » : succès annoncé, et le verdict d'accès au dépôt
    // du dossier ouvert est oublié (le dépôt a pu être supprimé sur GitHub).
    vscode.__reset();
    const realForget = repoMatch.forgetRepoAccess;
    let forgotten = 0;
    repoMatch.forgetRepoAccess = () => {
      forgotten++;
    };
    const ctx = vault([account('gina', 3, 5 * MIN)]);
    github(profileWith('gina', 0));
    await refresh.runRefresh(ctx);
    repoMatch.forgetRepoAccess = realForget;
    a.eq(counter.n, 1, 'l’action interroge GitHub');
    a.eq(forgotten, 1, 'le verdict d’accès au dépôt cloud est oublié à la demande');
    a.ok(
      vscode.__state.messages.some(
        (m) => m.level === 'info' && m.text.indexOf('Dépôts à jour') > -1
      ),
      'le rafraîchissement est annoncé comme réussi'
    );
    a.inc(
      vscode.__state.messages.at(-1).text,
      '0 dépôt(s)',
      'le message donne le nombre de dépôts réellement obtenu'
    );
    a.eq((await stored(ctx))[0].repos, [], 'les dépôts supprimés sont bien effacés de l’état');

    // 10. Panne totale annoncée comme telle : jamais « à jour » sans réponse.
    vscode.__reset();
    github(undefined);
    await refresh.runRefresh(vault([account('hugo', 2, 5 * MIN)]));
    const derniere = vscode.__state.messages.at(-1);
    a.eq(derniere.level, 'warning', 'une panne de GitHub est un avertissement, pas un succès');
    a.inc(
      derniere.text,
      "GitHub n'a pas répondu",
      'l’utilisateur sait que la liste affichée est la dernière connue'
    );
    a.ok(
      vscode.__state.messages.every((m) => m.level !== 'info'),
      'aucun message de succès ne ment quand GitHub n’a pas répondu'
    );

    // 11. Cohérence avec le code de production (pas seulement les helpers testés).
    const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
    a.inc(
      read('src/features/accounts/refresh.ts'),
      'reposUpdatedAt',
      'la photo enregistrée porte sa date'
    );
    a.inc(
      read('src/features/accounts/refresh.ts'),
      'REPOS_TTL_MS',
      'la péremption d’une photo est une constante explicite'
    );
    a.inc(
      read('src/features/accounts/store.ts'),
      'reposUpdatedAt',
      'la date de la photo est conservée avec le compte (elle survit à la fermeture)'
    );
    a.inc(
      read('src/features/panel/messages.ts'),
      "case 'refresh'",
      'le bouton du panneau a son message côté extension'
    );
    a.inc(
      read('media/panel.html') + read('media/panel-accounts.html'),
      'id="btn-refresh"',
      'le bouton existe dans le panneau'
    );
    a.incCode(read('media/accounts.js'), "getElementById('btn-refresh')", 'le bouton est câblé');
    a.inc(
      read('package.json'),
      'githubCompanion.refresh',
      'l’action est aussi disponible dans la palette'
    );
    a.inc(
      read('src/extension.ts'),
      "'githubCompanion.refresh'",
      'la commande de palette est enregistrée par l’extension'
    );
    // La règle d’avant (une seule résolution PAR SESSION) est bien remplacée :
    // c'est elle qui figeait la liste jusqu'à la fermeture de l'éditeur.
    a.ok(
      read('src/features/accounts/profile.ts').indexOf('new Set<string>()') === -1,
      'plus de « une seule résolution par session » : la photo est datée, pas figée'
    );

    a.done('accountsRefreshRun');
  } finally {
    store.resolveProfile = realResolve;
  }
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
