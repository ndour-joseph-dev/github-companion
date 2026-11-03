// Fraîcheur de la liste des dépôts du compte. C'est une PHOTO de GitHub,
// conservée dans le coffre : trois dépôts supprimés sur GitHub restaient
// affichés après fermeture puis réouverture de l'éditeur, indéfiniment, et le
// bouton « Vérifier les mises à jour » (git fetch) n'y changeait rien — il ne
// parle pas à GitHub. Ces tests verrouillent la photo datée, sa péremption, le
// rafraîchissement forcé et le fait qu'une panne réseau ne peut JAMAIS effacer
// une liste déjà connue.
const a = require('../harness/assert');
const {
  store,
  refresh,
  profile,
  TOKEN,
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
    // 1. Quand une photo doit-elle être reprise ? Jamais devinée : datée.
    const now = Date.now();
    a.eq(
      refresh.needsRefresh(account('a', 3, 1 * MIN), now),
      false,
      'une photo prise il y a une minute est encore crue'
    );
    a.eq(
      refresh.needsRefresh(account('a', 3, 6 * MIN), now),
      true,
      'une photo de plus de cinq minutes est périmée'
    );
    a.eq(
      refresh.needsRefresh(account('a', 3, undefined), now),
      true,
      'une photo sans date (version antérieure) est vérifiée une fois'
    );
    a.eq(
      refresh.needsRefresh({ id: 'a', login: '', token: TOKEN }, now),
      true,
      'un compte jamais résolu est toujours à interroger'
    );

    // 2. Photo fraîche : aucun appel réseau (le panneau peut se reconstruire
    // sans que GitHub le sache).
    let ctx = vault([account('alice', 3, 1 * MIN)]);
    github(profileWith('alice', 3));
    await profile.ensureProfiles(ctx);
    a.eq(counter.n, 0, 'une photo fraîche n’entraîne aucune requête');

    // 3. LE BUG : photo périmée + dépôts supprimés sur GitHub. L'extension
    // repose la question et la liste tombe à zéro (au lieu de rester à trois).
    ctx = vault([account('alice', 3, 6 * MIN)]);
    github(profileWith('alice', 0));
    await profile.ensureProfiles(ctx);
    let saved = await stored(ctx);
    a.eq(counter.n, 1, 'une photo périmée déclenche une requête');
    a.eq(saved[0].repos, [], 'les dépôts supprimés sur GitHub disparaissent de la photo');
    a.eq(saved[0].repoCount, 0, 'le compteur de dépôts suit la nouvelle photo');
    a.ok(
      (saved[0].reposUpdatedAt || 0) > now - 1000,
      'la nouvelle photo porte sa date (elle ne sera pas réinterrogée aussitôt)'
    );

    // 4. Juste après, la photo est fraîche : plus aucun appel (anti-martèlement),
    // même sur un panneau reconstruit ou réaffiché plusieurs fois d'affilée.
    await profile.ensureProfiles(ctx);
    a.eq(counter.n, 1, 'aucune requête tant que la photo n’est pas périmée');

    // 5. Panne réseau : la liste connue est CONSERVÉE (jamais effacée, jamais
    // datée d'aujourd'hui) et le compte n'est pas réinterrogé dans la foulée.
    ctx = vault([account('bob', 3, 6 * MIN)]);
    github(undefined);
    await profile.ensureProfiles(ctx);
    a.eq(counter.n, 1, 'un compte périmé est interrogé une fois');
    await profile.ensureProfiles(ctx);
    a.eq(counter.n, 1, 'un échec n’est pas réessayé immédiatement (réseau, quota)');
    saved = await stored(ctx);
    a.eq(saved[0].repos.length, 3, 'une panne réseau ne fait pas disparaître la liste connue');
    a.eq(saved[0].repoCount, 3, 'et ne remplace pas le total exact par un total approximatif');

    // 6. Le bouton « Rafraîchir » FORCE la question, même si la photo est
    // fraîche : c'est un clic explicite, aucun anti-martèlement ne le bloque.
    ctx = vault([account('carol', 2, 1 * MIN)]);
    github(profileWith('carol', 5));
    let outcome = await refresh.refreshProfiles(ctx);
    a.eq(counter.n, 1, 'un rafraîchissement demandé interroge GitHub malgré une photo fraîche');
    a.eq(outcome.refreshed, 1, 'le compte est annoncé à jour');
    outcome = await refresh.refreshProfiles(ctx);
    a.eq(counter.n, 2, 'deux clics de suite interrogent bien deux fois (aucun blocage)');
    saved = await stored(ctx);
    a.eq(saved[0].repos.length, 5, 'la liste repart de GitHub');
    a.eq(saved[0].repoCount, 5, 'le total repart de la liste obtenue');

    // 7. Rafraîchissement ciblé : seul le compte visé est interrogé.
    ctx = vault([account('dave', 1, 5 * MIN), account('erin', 1, 5 * MIN)]);
    github(profileWith('dave', 2));
    outcome = await refresh.refreshProfiles(ctx, ['dave']);
    a.eq(counter.n, 1, 'un identifiant ciblé n’interroge que ce compte');
    a.eq(outcome.refreshed, 1, 'le compte ciblé est compté');
    saved = await stored(ctx);
    a.eq(saved.find((x) => x.id === 'dave').repos.length, 2, 'le compte visé est mis à jour');
    a.eq(saved.find((x) => x.id === 'erin').repos.length, 1, 'l’autre compte reste intact');

    a.done('accountsRefresh');
  } finally {
    store.resolveProfile = realResolve;
  }
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});

