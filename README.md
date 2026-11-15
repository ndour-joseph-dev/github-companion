# GitHub Companion

Extension VS Code qui **groupe** les commandes Git/GitHub derrière des boutons.
Chaque action part d'un clic explicite — sauf si tu actives volontairement le
toggle **Sync auto**.

<img width="1920" height="1080" alt="Capture d’écran du 2026-10-16 15-37-40" src="https://github.com/user-attachments/assets/99080493-077d-438e-95fe-6faeedce745a" />

<img width="1920" height="1080" alt="Capture d’écran du 2026-10-16 15-37-53" src="https://github.com/user-attachments/assets/4df13e46-9c67-4810-a476-32cd8f9cec4a" />



## Ce que ça fait

- **1. Initialiser un repo local** : `git init` (branche par défaut configurable).
- **2. Créer un repo GitHub** : crée le repo distant + configure `origin`.
  Aucun commit ni push à cette étape.
- **3. Commit local** : `git add .` + `git commit -m "…"`.
  Affiche les noms des fichiers inclus. Si **Sync auto** est coché → push aussi.
- **4. Push vers le cloud** : `git fetch` **puis** `git push` — le cloud est
  interrogé juste avant d'envoyer, jamais il y a dix minutes. Si le cloud a
  avancé, le push **ne part pas** : un dialogue propose « Récupérer d'abord »,
  qui lance la mise à jour (et le choix Fusionner / Rebaser en cas de
  divergence), puis le message dit que **le push n'est pas encore parti** —
  il faut recliquer : la récupération ne pousse jamais à la place de
  l'utilisateur. Le `fetch` ne déplace que les références distantes : aucun fichier
  local n'est touché, donc cette vérification ne peut pas créer de conflit —
  elle le rend visible avant qu'il n'arrive.
  « Rien à pousser » n'est annoncé que si le cloud porte **déjà** le commit
  local : un dépôt GitHub neuf et vide reçoit donc toujours son premier push,
  même si le dossier était auparavant relié à un autre dépôt.
  Si le réseau lâche, **aucun réessai** : un message dit si c'est la connexion,
  la lenteur ou le token — et, pour un envoi interrompu en cours de route, il
  prévient que GitHub a peut-être reçu une partie, au lieu d'affirmer que rien
  n'est parti. Le refus _non-fast-forward_ du serveur reste le dernier rempart.
- **Mettre à jour** : `git pull` des commits distants — bouton placé **sous**
  **Vérifier les mises à jour** (`git fetch` seul, aucun fichier local modifié),
  en haut du panneau, sous le titre _Mises à jour_. Si le dépôt porte **aussi**
  des commits locaux non poussés, git refuserait de réconcilier tout seul : un
  dialogue propose alors **Rebaser mes commits** (historique linéaire) ou
  **Fusionner** (commit de fusion), et fermer le dialogue ne modifie rien. Le
  choix est transmis à git en clair (`--rebase` / `--no-rebase`) : il ne dépend
  pas du `pull.rebase` réglé sur le poste.
  La question posée au cloud est **bornée à 60 s** : un réseau muet rend la main
  avec un message sur la connexion, au lieu de laisser le bouton figé plusieurs
  minutes. Le transfert des commits, lui, n'est pas borné — une grosse
  récupération est lente à juste titre.
- **Résoudre les conflits** : quand `git merge` ou `git rebase` s'arrête,
  l'extension liste les fichiers non fusionnés et explique les trois lignes que
  git a insérées (`<<<<<<<`, `=======`, `>>>>>>>`) — et qu'il faut **les
  supprimer**, pas seulement choisir un camp. En rebase, les marqueurs sont
  **inversés** et le message le dit : la partie haute est la branche d'arrivée,
  la partie basse ton commit en cours de rejeu. **Ouvrir les fichiers** les
  affiche dans l'éditeur ; **Marquer résolu** fait `git add`, mais **seulement**
  si plus aucun marqueur ne subsiste : un fichier encore marqué est refusé, avec
  les numéros de ligne à corriger. Quand il ne reste plus de conflit, **Terminer
  la fusion** crée le commit avec le message que git a déjà préparé
  (`--no-edit`), ou **Continuer le rebase** rejoue le commit — et s'arrête sur
  le suivant s'il conflit aussi, un rebase pouvant demander plusieurs tours.
  Pendant une fusion ou un rebase, un push est refusé et son dialogue mène
  directement à cette résolution ; l'annulation (`--abort`) reste proposée à
  côté.

## Le panneau

Trois zones, dans l'ordre : les **comptes** (sélecteur, puis rangée d'actions sous le titre
_Gestion des comptes_), l'**état** du dépôt, puis les **actions** groupées par titre.
Aucun bouton n'est étiré : chacun se limite à la largeur de son libellé et de son icône, et
chaque rangée passe à la ligne si le panneau est étroit — rien n'est tronqué. Sous le titre
_Mises à jour_, les deux actions de synchronisation sont **empilées** : **Vérifier les mises
à jour** d'abord, **Mettre à jour** juste en dessous, chacune avec sa commande et son
explication. Le verdict de « Vérifier » (commits distants, _à récupérer_) n'est **pas
éternel** : il n'est réaffiché que tant qu'il décrit le **même dépôt** et le **même
commit local**, et il n'est jamais repris passé **10 minutes** — un dépôt changé
(supprimé puis recréé, remote renommé) ou un commit local depuis la vérification
remet le compteur à zéro au lieu d'afficher l'état d'avant.

## Comptes multiples

- Le sélecteur en haut du panneau choisit le compte utilisé pour créer / pousser / tirer.
- L'état affiche le **nombre de dépôts détenus** par le compte actif (forks compris) et un
  **sélecteur de dépôts** : la liste exacte s'ouvre dans le panneau, en **lecture seule**
  (on regarde, on ne sélectionne rien — c'est le dossier ouvert qui décide, via son remote),
  et le dépôt du dossier ouvert y est signalé.
- **La liste des dépôts est une photo datée de GitHub**, pas une certitude :
  réinterrogée automatiquement dès qu'elle a plus de **5 minutes**, jamais deux fois
  d'affilée pour un même compte. Le bouton **Rafraîchir** (à côté de _Ajouter un token_)
  force la question immédiatement : un dépôt **créé ou supprimé** sur GitHub disparaît de
  l'état au premier rafraîchissement, sans fermer ni rouvrir l'éditeur. Si GitHub ne
  répond pas, la liste connue est **conservée** et c'est **dit** — jamais de liste vide qui
  ferait croire à un compte sans dépôt.
- Le bloc d'état affiche le **dépôt cloud** du dossier (`owner/repo`, lien cliquable), le
  **propriétaire** et le **rôle** du compte actif : propriétaire, administrateur
  d'organisation, collaborateur (avec ou sans droit de pousser), ou aucun accès.
- **Une information par bloc** : chaque élément de la zone d'état (compte actif, profil,
  nombre de dépôts, branche, remote, dépôt, rôle, correspondance, dernier commit, message,
  fichiers modifiés…) est rendu dans **son propre conteneur**, espacé verticalement.
  Les lignes ne se collent plus et un élément ajouté demain hérite du même espacement.
- **Correspondance dépôt ↔ compte** : l'état dit si le dépôt ouvert est bien celui du compte
  actif (`oui` / `non — dépôt de « tel compte », compte actif : « tel compte » en badge`). Le nom du
  **compte actif** est mis en **badge rouge** dès qu'il diffère du propriétaire : deux noms
  voisins ne se lisent plus comme une seule identité, et un push ne part jamais vers le dépôt
  d'un autre compte sans qu'on l'ait vu.
- **Dernier commit (local)** : la date et l'heure (`14/10/2026 16:41`), puis le **message** sur
  sa propre ligne. Ces deux informations sont **relues du dossier à chaque affichage** (jamais
  mémorisées) ; un dossier sans commit affiche « Aucun commit en local » au lieu de laisser la
  ligne muette, et « (local) » rappelle que l'état **distant** est une autre information,
  affichée plus bas.
- **Garde-fou au changement de compte** : si le compte choisi n'est pas le propriétaire du
  dépôt ouvert (ou n'y a pas accès), l'extension prévient avant de basculer et propose le
  compte correspondant. Le message ne contient que des valeurs **lues à l'exécution** : le
  **login du compte choisi**, le dépôt du dossier, et le **propriétaire d'après l'URL du remote**
  (explicitement nommé comme tel — ce n'est jamais un compte figé dans l'extension). Un 404 est
  annoncé « accès refusé, **ou** dépôt supprimé », GitHub répondant la même chose dans les deux
  cas. Même filet de sécurité avant un push.
- **Dialogues qui ne listent que les choix réels** : le bouton **Annuler** est celui que VS Code
  ajoute lui-même à tout dialogue modal (traduit selon la langue de l'éditeur) ; le redéclarer
  affichait **deux** boutons « Annuler » côte à côte. Fermer le dialogue (ce bouton, la croix ou
  Échap) est traité comme un **refus** : le compte actif ne change pas, rien n'est poussé.

## Token GitHub

- Saisi **une seule fois** (stocké dans le coffre-fort VS Code / OS, jamais sur disque).
- Réutilisé pour tous tes projets jusqu'à expiration.
- Groupe **Gestion des comptes** en haut du panneau : **Ajouter un compte**,
  **Ajouter un token** et **Retirer ce compte** sur une même rangée (ou commande palette
  « Modifier le token du compte actif »).
- Instructions claires au premier usage + messages d'erreur actionnables
  (token invalide, repo déjà existant, non-fast-forward, etc.).

### Sécurité du token

- Jamais écrit dans `.git/config`, jamais affiché, jamais envoyé au panneau.
- Jamais visible dans la liste des processus : l'en-tête d'authentification passe par
  l'environnement (`--config-env`, git ≥ 2.31), pas par la ligne de commande.
- Les messages d'erreur et les URL de remote sont nettoyés de tout secret avant affichage.
- L'environnement transmis à Git est nettoyé : aucune variable ne peut faire exécuter un
  helper de credentials ni ouvrir une fenêtre de mot de passe (et cela évite un blocage
  connu quand VS Code / VSCodium pose `GIT_ASKPASS`).
- **Surveillance des fuites** : l'extension inspecte les endroits où un token ne doit
  jamais apparaître (`.git/config` du projet, `~/.gitconfig`, `~/.git-credentials`,
  `~/.netrc`, environnement, réglages VS Code) au démarrage, après chaque saisie de token
  et à la demande. Si ton token est exposé, une alerte rouge s'affiche avec **l'endroit
  exact** et propose de le **régénérer** (aucune valeur secrète n'est jamais affichée).
- **Avertissement d'interception** : si un identifiant devait malgré tout atteindre un
  point d'affichage, il est nettoyé **et** tu reçois un avertissement transparent ; le
  journal de sécurité indique _où_ et _quel type_ de secret, jamais la valeur.

## Garde-fous : ne jamais casser ton projet

Actifs sans aucun réglage. L'extension n'exécute **jamais** de commande destructive :
aucun `reset --hard`, `clean`, `checkout --`, `stash` ni `push --force` n'existe dans le
code (vérifié par un test automatisé).

- **Une seule opération Git à la fois** : deux commandes concurrentes ne peuvent plus
  corrompre l'index (`.git/index.lock`).
- **Verrou résiduel détecté, jamais supprimé** : si un git interrompu a laissé un
  `index.lock`, l'action est refusée avec l'explication — le verrou n'est pas effacé.
- **Opération interrompue détectée** : fusion, rebase, cherry-pick, revert ou bisect en
  cours → l'extension refuse d'agir, explique, et peut proposer l'annulation propre
  (`git merge --abort`, `git rebase --abort`…). Tes fichiers restent intacts.
- **Secrets avant commit** : si un `.env`, une clé privée, un `.npmrc` ou une ligne
  contenant un token est sur le point d'être publié, l'extension prévient et peut
  **désindexer** ces fichiers (sans jamais les supprimer du disque).
- **Récupération prudente** : `git pull` avec des modifications locales → avertissement
  avant d'agir (git refuse d'écraser : tes fichiers ne sont jamais perdus).
- **Branches divergentes** : commits locaux **et** distants en attente → git refuse de
  choisir à ta place. L'extension demande **Rebaser mes commits** ou **Fusionner**
  avant de toucher au dépôt ; fermer le dialogue le laisse tel quel.
- **Coupure réseau** : la cause est **classée avant d'être racontée** — pas de connexion,
  lenteur, token refusé — pour que le message dise quoi corriger au lieu de citer la
  sortie de git. Un `fetch` n'a rien pu envoyer et le dit ; un push interrompu en cours
  de transfert reconnaît que GitHub a peut-être reçu une partie, et invite à vérifier
  avant de réessayer. Aucun réessai automatique : insister sur un réseau absent ne fait
  qu'attendre deux fois. Un refus du serveur (_non-fast-forward_, dépôt déjà existant)
  garde son message propre — il n'est pas traduit en problème de connexion.
- **Vérification après push** : le commit local est comparé au commit réellement présent
  sur le cloud. En cas d'écart, l'extension le dit au lieu d'afficher « push réussi ».
- **Historique + annulation sûre** (`GitHub Companion: Historique des actions`) : liste
  les actions exécutées et permet d'annuler le dernier commit avec `git reset --soft`
  (aucun fichier touché, les modifications repassent en attente de commit).

## Commandes de la palette (sécurité & transparence)

| Commande                                                       | Rôle                                                                                                           |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GitHub Companion: Rafraîchir les dépôts du compte`            | Réinterroge GitHub : dépôts créés ou supprimés depuis le dernier chargement (bouton **Rafraîchir** du panneau) |
| `GitHub Companion: Auditer la sécurité du token (fuites)`      | Cherche le token dans les fichiers, l'environnement et les réglages, puis affiche le détail                    |
| `GitHub Companion: Historique des actions (annuler un commit)` | Journal de ce que l'extension a exécuté + annulation du dernier commit                                         |

## Sync auto

Toggle sous le bouton Push. Désactivé par défaut.
Quand activé : un commit local déclenche immédiatement un push. C'est le **seul
chemin sans vérification préalable** (aucun `fetch`) : l'avertissement « N
commits distants à récupérer » ne peut donc pas se déclencher en auto-sync, et
l'attente réseau ne s'ajoute pas à un commit. Ce qui reste : le refus
_non-fast-forward_ du serveur, et la vérification d'après-push.

## Installation (dev)

```bash
npm install
npm run compile
```

Puis `F5` dans VS Code (Extension Development Host).

## Tests

Suite complète, **sans réseau ni service externe** (dépôts Git temporaires et
faux module VS Code) — elle vérifie en particulier qu'aucun token ne fuite et
qu'aucune action ne peut casser un dépôt :

```bash
bash test/run-all.sh
```

Elle couvre notamment : le nettoyage des secrets, la détection de fuite
(fichiers git, environnement, réglages), l'avertissement d'interception, le
verrou anti-opérations concurrentes, la détection d'une fusion/rebase en cours,
la désindexation des fichiers sensibles, l'annulation sûre d'un commit, la
vérification d'après-push, et l'absence totale de commande destructive.

## Publication

Deux registres, un seul code :

- **Open VSX** : celui de VSCodium, Gitpod, Theia et des IDE qui n'ont pas accès
  au Marketplace Microsoft. C'est la version qu'installent la plupart des
  utilisateurs hors VS Code.
- **Marketplace Microsoft** : celui de VS Code, où le paquet est déposé à la main
  depuis la page de gestion du publisher.

### Deux noms, un seul contenu

Le nom technique doit être libre sur chaque registre, et `github-companion` est
déjà pris sur le Marketplace Microsoft. Le paquet envoyé à Microsoft porte donc
`"name": "github-compagnon"` — même prononciation — et le `displayName` reste
**GitHub Companion** : c'est l'identifiant de la fiche qui change, pas le nom lu
dans l'interface. Le `package.json` du dépôt, lui, n'est jamais modifié.

```bash
bash scripts/package-platform.sh                # demande la plateforme (1 ou 2)
bash scripts/package-platform.sh --ovsx         # → github-companion-<version>.vsix
bash scripts/package-platform.sh --marketplace  # → github-compagnon-<version>.vsix
```

Les deux paquets partent du même `out/` recompilé : `vsce package` déclenche
`vscode:prepublish` (`tsc`), donc aucun `.vsix` ne peut contenir du code périmé.

### Envoyer

Côté **interface du registre** — le plus direct pour une publication ponctuelle :
se connecter sur [open-vsx.org](https://open-vsx.org/), cliquer sur le bouton
**Publish Extension**, choisir le namespace, puis déposer le `.vsix`. Rien à
installer, et le registre refuse le paquet si le namespace sélectionné n'est pas
exactement le champ `publisher` du `package.json`.

Côté **ligne de commande** — utile pour enchaîner les versions :

```bash
# Open VSX — jeton créé sur https://open-vsx.org/user-settings/tokens
OVSX_TOKEN=<ton-jeton> bash scripts/publish-ovsx.sh

# Marketplace Microsoft — jeton (PAT) créé sur dev.azure.com
vsce publish --packagePath github-compagnon-<version>.vsix -p "$VSCE_PAT"
```

Le **namespace** Open VSX est le champ `publisher` du `package.json` : aucun nom
n'est recopié dans le script, une divergence publierait deux extensions
distinctes au lieu d'une seule sous deux registres. Il se crée une seule fois,
avant la toute première publication — depuis les réglages du compte, ou en ligne
de commande :

```bash
npx --yes ovsx create-namespace joseph-dev -p "$OVSX_TOKEN"
```

Créer le namespace ne rend pas **propriétaire** pour autant : la fiche reste
marquée non vérifiée tant que l'ownership n'a pas été réclamé publiquement, par
une issue _Claim namespace ownership_ sur
[EclipseFdn/open-vsx.org](https://github.com/EclipseFdn/open-vsx.org/issues/new/choose).

Les jetons ne sont jamais écrits dans un fichier du dépôt : ils viennent de
l'environnement (`OVSX_TOKEN`, `VSCE_PAT`). Un jeton laissé dans un fichier suivi
finirait dans le `.vsix`, donc chez tous les utilisateurs.

## Configuration

| Setting                             | Défaut    | Description                   |
| ----------------------------------- | --------- | ----------------------------- |
| `githubCompanion.defaultBranch`     | `main`    | Branche par défaut            |
| `githubCompanion.defaultVisibility` | `private` | Visibilité des nouveaux repos |
| `githubCompanion.autoSync`          | `false`   | Commit → push automatique     |

## Licence

**MIT** — 100 % gratuit, sans contrepartie :

- usage **personnel** ou **commercial**, modification, redistribution ;
- **intégration dans un autre produit** (y compris vendu) : autorisée ;
- **vente** de copies : autorisée.

Une seule obligation : **conserver la notice de copyright et la licence**
([`LICENSE`](LICENSE)) dans les copies ou parties substantielles du logiciel —
le nom de l'auteur ne peut donc pas être retiré ni remplacé, et ce travail ne
peut pas être présenté comme celui d'un autre.

Le logiciel est fourni « en l'état », sans garantie d'aucune sorte.
