# Journal des versions

Toutes les évolutions notables de **GitHub Companion**. Le format suit
[Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et les versions
respectent le [versionnage sémantique](https://semver.org/lang/fr/).

## [Non publié]

### Modifié

- **Les paquets ne traînent plus à la racine** : ils portent deux noms séparés
  d'une lettre — `github-companion` pour Open VSX, `github-compagnon` pour
  Microsoft — et rien, à l'œil, ne disait lequel appartenait à quel registre.
  Chacun rejoint `versions-vsix/<plateforme>/derniere/`, la version précédente
  passant dans `anciennes/` ; le script termine sur les versions des deux
  registres côte à côte, où un écart se voit.
- **Titre de la fiche Microsoft** : les deux registres n'y affichaient pas le même
  titre sans raison visible. Le `displayName` y est global, contrairement au
  `name` qui est namespacé par publisher. Le paquet qui part vers Microsoft
  s'intitule donc **GitHub Companion for VS Code**, le titre Open VSX restant en
  préfixe pour qu'une recherche mène au même endroit des deux côtés. Les deux
  écarts sont déclarés côte à côte en tête de `scripts/package-platform.sh`.
- **Le script de packaging dit où déposer le `.vsix`** : chaque registre a son
  URL d'envoi, et l'upload depuis l'interface ne demande aucun jeton. Les scripts
  en ligne de commande restent là pour un envoi automatisé.
- **La procédure de publication sort du README** : noms des deux fiches,
  construction des paquets et envoi demandent des jetons personnels et un
  publisher — rien d'utile à qui installe l'extension. Le README ne garde qu'un
  renvoi vers `docs/PUBLICATION.md`, qui reprend la procédure complète.
- `.gitignore` : une seule règle `*.vsix` remplace la paire redondante — écrite
  sans `/`, elle couvre déjà la racine comme `versions-vsix/`.
- `.vscodeignore` : `**/*.vsix` au lieu de `*.vsix` (qui ne voyait que la racine)
  et `docs/**` : ni les paquets déjà construits ni le guide interne n'entrent
  dans l'extension installée.

### Ajouté

- `test/t/publication.js` : le guide existe, le README y renvoie, le
  `.vscodeignore` ne le livre jamais. Les vérifications correspondantes quittent
  `test/t/publish.js` (138 → 123 lignes).

## [0.0.16] - 2026-11-15

Le push ne part plus sur une croyance, la résolution des conflits couvre aussi
le rebase, et le paquet sait viser les deux registres.

### Modifié

- **Nouvelle icône** : l'extension et sa vue ont leur propre visuel, et l'icône
  de la barre d'activité suit le thème (clair/sombre) comme les icônes natives
  au lieu de rester blanche.
- **Le push interroge le cloud avant d'envoyer** (`git fetch` puis `git push`) :
  le nombre de commits distants ne vient plus d'un verdict mémorisé (≤ 10 min) ni
  de la référence `origin/*` du dernier `fetch`. Si le cloud a avancé, le push
  **ne part pas** : un dialogue propose « Récupérer d'abord », qui enchaîne sur la
  récupération (et sur son choix Fusionner / Rebaser en cas de divergence). Le
  `fetch` ne déplace que les références distantes : aucun fichier local n'est
  touché, donc cette vérification ne peut pas créer de conflit — seulement le
  rendre visible avant qu'il n'arrive.
- **Après « Récupérer d'abord », le push attend un nouveau clic** : la
  récupération ne pousse rien, et son message parle de « mise à jour
  réussie ». Une phrase le dit explicitement (« ton push n'est pas encore
  parti »), pour qu'on ne croie pas le travail arrivé sur GitHub. Elle
  n'apparaît pas si la récupération a été annulée — le rappel serait faux.
- Le bouton Push affiche sous lui les deux commandes réellement exécutées
  (`git fetch`, `git push`) et leur raison.
- **Sync auto inchangé** : `verify: false` — un commit ne déclenche pas d'aller
  réseau supplémentaire, et le README le dit.
- **La classification réseau ne sert plus seulement au push** : **Vérifier les
  mises à jour** et **Mettre à jour** affichent le même message (connexion,
  lenteur, token) et interrogent le cloud via `GitService.net()`, donc avec le
  plafond de 60 s. Un réseau muet ne fige plus le bouton plusieurs minutes sur
  ces deux boutons non plus.

### Ajouté

- `src/core/network.ts` : un échec distant est **classé** (connexion, lenteur,
  token) avant d'être raconté, pour que le message dise quoi corriger. Le
  message cité est nettoyé (`redact`) avant affichage : une URL de remote
  porteuse d'identifiants ne peut pas afficher le token à l'écran.
- Plafond de 60 s sur la seule vérification préalable (`GitService.net()`) : un
  réseau muet rend la main au lieu de figer le bouton. Le transfert lui-même
  n'est pas borné, un push volumineux étant lent à juste titre.
- **Le message distingue la lecture de l'envoi** : un `fetch` n'a rien pu
  envoyer et l'affirme ; un push interrompu en cours de transfert reconnaît que
  GitHub a peut-être reçu une partie, et invite à vérifier avant de réessayer
  plutôt que de promettre que rien n'est parti.
- La classification reconnaît les messages **réellement produits par git** —
  remote injoignable (`Failed to connect … Could not connect to server`), même
  quand git est localisé — et ne lit plus un numéro de port (`:4010`) comme un
  code HTTP 401. Un refus du serveur (_non-fast-forward_) n'est jamais traduit
  en panne de connexion.
- Tests `test/t/network.js` (classification des échecs) et
  `test/t/pushFresh.js` (dépôt neuf, rien à pousser, cloud en avance, local en
  avance), `test/t/networkPaths.js` (message affiché selon le bouton, fetch
  borné, câblage des trois chemins).
- **Résoudre les conflits de fusion** (`githubCompanion.resolveConflicts`) : quand
  `git merge` s'arrête, la commande liste les fichiers non fusionnés, explique
  les trois lignes insérées par git (`<<<<<<<`, `=======`, `>>>>>>>`) et propose
  de les ouvrir, de marquer un fichier résolu (`git add`) ou de terminer la
  fusion. Le fichier est refusé tant qu'un marqueur subsiste — avec ses numéros
  de ligne — et un contenu impossible à vérifier (binaire, illisible, trop gros)
  demande une confirmation explicite avant d'être indexé. La fin de fusion
  réutilise le message préparé par git (`--no-edit`), refuse de commiter s'il
  reste un conflit, et vérifie que `MERGE_HEAD` a bien disparu. Un push tenté
  pendant la fusion est refusé avec un bouton vers cette résolution.
- `test/t/conflicts.js` et `test/t/conflictsUi.js` : conflit créé par un vrai
  `git merge` dans un dépôt temporaire, puis résolution et commit de fusion
  vérifiés (deux parents, arbre propre).
- **La résolution guidée couvre aussi le rebase** : un rebase interrompu est
  reconnu (`rebase-merge`, `rebase-apply`) et le guide **inverse** l'explication
  des marqueurs — la partie haute est la branche d'arrivée, la basse le commit
  rejoué. Après résolution, **Continuer le rebase** rejoue le commit et
  s'arrête sur le suivant s'il conflit aussi : un message dédié le dit, ce n'est
  pas une erreur. Le message du commit est conservé et le résultat prévient que
  l'historique a changé, donc qu'un push déjà publié sera refusé. Le commit est
  créé par `git commit --no-edit` avant `rebase --continue` : simple-git
  interdit de configurer un éditeur, et la continuation n'a ainsi plus rien à
  éditer.
- `test/t/rebase.js` et `test/t/rebaseUi.js` : rebase créé par un vrai
  `git rebase`, sens des marqueurs, cas « commit suivant en conflit », message
  conservé, bouton proposé par le refus de push, journal.
- **Un seul script construit les deux paquets** (`bash scripts/package-platform.sh`,
  ou `npm run package:platform`) : sans argument il demande le registre, sinon
  `--ovsx` / `--marketplace`. Le nom technique exigé par le Marketplace
  Microsoft (`github-compagnon`, `github-companion` y étant déjà pris) n'est
  écrit que dans une copie jetable du projet : le `package.json` du dépôt garde
  son nom d'origine, et un packaging interrompu ne laisse rien à nettoyer.
- `test/t/packagePlatform.js` : le script, l'absence de namespace figé, les deux
  noms valides, et — si `vsce` est installé — un paquet Marketplace réellement
  construit dont le manifeste embarqué porte bien `github-compagnon`.

### Corrigé

- `.liibe/` (état local d'un outil de développement) partait dans le `.vsix`
  livré aux utilisateurs : il est maintenant exclu du dépôt **et** du paquet.
- Un push lancé alors que le cloud avait avancé était refusé par git **après**
  l'envoi tenté, avec un message technique (_non-fast-forward_). L'écart est
  désormais constaté **avant**, et l'issue proposée ne demande plus de lire un
  message d'erreur.

## [0.0.15] - 2026-10-16

Première version **publiable** : les termes sont explicites, l'auteur est
identifiable, et l'extension peut être installée depuis un `.vsix` ou publiée.

### Ajouté

- **Licence MIT** (`LICENSE`) : l'extension est **gratuite, sans
  contrepartie** — usage personnel, usage commercial, modification,
  redistribution, intégration dans un autre produit (y compris vendu) et
  revente de copies. La **seule** obligation est de **conserver la notice de
  copyright et la licence** dans les copies ou parties substantielles du
  logiciel : le nom de l'auteur ne peut donc pas être retiré ni remplacé, et ce
  travail ne peut pas être présenté comme celui d'un autre. Fournie « en
  l'état », sans garantie d'aucune sorte.
- `package.json` déclare `"license": "MIT"` et l'auteur du projet : la fiche de
  l'extension et le fichier `LICENSE` ne peuvent plus diverger.
- `README.md` : section **Licence** (ce qui est autorisé, et la seule
  obligation à respecter).
- Ouverture à **Open VSX** (VSCodium, Gitpod, Theia — les IDE sans accès au
  Marketplace Microsoft) : le même paquet est destiné aux deux registres, par
  l'interface du registre (bouton **Publish Extension**, rien à installer) ou
  par `npm run publish:ovsx` pour enchaîner les versions. Le jeton n'existe que
  dans l'environnement, jamais dans le dépôt.
- `README.md` : ce que fait — et ne fait **pas** — le **push** est désormais
  écrit noir sur blanc. Aucun `fetch` n'est lancé avant l'envoi : le nombre de
  commits distants vient du dernier **Vérifier les mises à jour** (même dépôt,
  même commit, moins de 10 minutes), à défaut de la référence `origin/*` du
  dernier `fetch`. Si le cloud a avancé entre-temps, le refus _non-fast-forward_
  du serveur protège — rien n'est écrasé — et l'avertissement de retard ne peut
  pas se déclencher en **Sync auto**, ce qui est maintenant dit.

### Interne

- Nouvelle suite `test/t/license.js` : licence absente, licence qui ne serait
  plus la MIT, clause d'attribution supprimée ou restriction « non commerciale »
  ajoutée, titulaire différent de l'auteur déclaré, licence retirée du paquet
  par `.vscodeignore` — chacun de ces cas fait échouer la suite.
- `test/t/remoteCache.js` verrouille les affirmations du README sur le push :
  les retirer (ou réintroduire un `fetch` implicite non documenté) fait échouer
  la suite.
- Nouvelle suite `test/t/publish.js` : publisher qui n'est pas un namespace
  valide, version mal formée, icône absente ou qui n'est pas un PNG, dossier
  d'exécution retiré du paquet, jeton figé dans le script de publication,
  namespace recopié au lieu d'être lu dans le manifeste, publication par
  l'interface retirée de la documentation — chacun de ces cas fait échouer la
  suite.

### Corrigé

- **Mettre à jour bloqué sur des branches divergentes** : le pull était lancé dès
  qu'il y avait des commits distants, sans regarder les commits locaux non
  poussés. Git répondait alors `fatal : Besoin de spécifier comment réconcilier
  des branches divergentes` et rien ne se passait — alors que le cas est banal
  (une modification faite directement sur GitHub). Un dialogue propose désormais
  **Rebaser mes commits** ou **Fusionner** ; fermer le dialogue ne touche à rien,
  et le choix est transmis à git explicitement (`--rebase` / `--no-rebase`), donc
  un `pull.rebase` réglé sur le poste ne peut pas le contredire.

## [0.0.14] - 2026-10-15

Un dépôt GitHub supprimé **puis remplacé** ne laisse plus ses traces : l'état
distant est rattaché à un dépôt et à un commit précis, le push se vérifie sur le
cloud, et le compte actif ne se confond plus avec le propriétaire affiché.

### Corrigé

- **Commits distants et « À récupérer » d'un ancien dépôt encore affichés** : le
  verdict de « Vérifier les mises à jour » était gardé **sans limite et sans
  rattachement** — un dossier relié à un dépôt neuf (l'ancien ayant été supprimé
  sur GitHub) continuait d'afficher les commits distants d'un dépôt qui n'existe
  plus. Le verdict porte désormais le **dépôt** (issu de l'URL du remote) et le
  **commit local** qu'il décrit, et il n'est plus repris passé **10 minutes** :
  autre dépôt, commit arrivé depuis, ou verdict trop vieux → l'information
  disparaît au lieu d'être affirmée.
- **« Rien à pousser : ton dépôt est déjà synchronisé » alors que le dépôt distant
  était vide** : la décision reposait sur `status.ahead`, c'est-à-dire sur
  `origin/<branche>` **déjà rapatriée** — la référence de l'ancien dépôt. Après
  suppression du dépôt GitHub et liaison à un dépôt neuf (`git remote` remplacé),
  l'extension refusait donc de pousser un dossier plein. Elle demande maintenant
  au cloud le **SHA réel de la branche** : « rien à pousser » n'est annoncé que
  si le cloud porte **exactement** le commit local. Sans preuve (branche absente,
  réseau injoignable), le push est tenté : git répond « Everything up-to-date »
  s'il n'y a réellement rien à envoyer.
- **« Dernier commit / Message » ambigu** : ces deux lignes décrivent le **dossier
  ouvert** et étaient affichées comme si elles valaient pour le dépôt cloud. Elles
  sont annoncées « Dernier commit **(local)** » dès qu'un remote existe (le
  distant a ses propres lignes), et un dépôt sans commit écrit « Aucun commit en
  local » au lieu de laisser la ligne muette. Elles restent **relues à chaque
  affichage** : après un commit, c'est bien le nouveau message qui apparaît.
- **Compte actif confondu avec le propriétaire du dépôt** : « dépôt de « X »,
  compte actif : Y » se lisait comme une seule identité. Le login du compte actif
  est maintenant mis en **badge rouge**, et le libellé « (compte actif différent) »
  accompagne le propriétaire. Le nom affiché reste celui du **propriétaire déduit
  de l'URL du remote** : aucune valeur figée, ni dans le panneau ni dans les
  dialogues.
- **Avertissement de changement de compte** : la provenance du nom est explicitée
  (« propriétaire d'après l'URL du remote ») et un 404 est annoncé « accès refusé,
  **ou** dépôt supprimé » — GitHub répond la même chose dans les deux cas.
- **Deux boutons « Annuler » dans les dialogues** : tout dialogue modal reçoit
  **déjà** son bouton de fermeture de VS Code (« Annuler »/« Cancel », traduit) —
  le garde-fou de changement de compte en déclarait un en plus, et l'écran
  montrait donc « Annuler », « Changer quand même », « Annuler », « Utiliser… ».
  L'item en trop est retiré **partout** : bascule de compte, confirmation avant
  push, « Pousser quand même » malgré des commits distants non récupérés, commit
  qui publierait des identifiants, et pull avec des modifications locales. Seuls
  les choix réels restent affichés ; fermer le dialogue (ou Échap) est traité
  comme un **refus** — compte actif inchangé, aucune action lancée.

### Modifié

- **Zone d'état aérée, une information par conteneur** : chaque ligne (Actif,
  Profil, Repos, Branche, Remote, Dépôt, Rôle, Correspondance, Dernier commit,
  Message, Modifiés…) est rendue dans **son propre `<div>`**, qui porte désormais
  son espacement vertical (4 px en haut, 4 px en bas — le pas d'espacement du
  panneau). La liste des commits distants suit le même rythme dans son bloc. Les
  lignes ne se collent plus, et la lisibilité ne dépend plus du `gap` du
  conteneur : un élément ajouté demain hérite du même espacement.

### Interne

- Nouveau module `features/checkUpdates/store.ts` (mémoire du verdict distant,
  sans `vscode`, donc testable) + `head` mémorisé avec le résultat distant.
- Nouvelles suites `remoteCache` (péremption, rattachement au dépôt, au commit,
  preuve de push), `accountMessages` (messages du garde-fou de compte, et
  **aucun login de compte en dur** dans `src/` et `media/`), `statusLayout`
  (chaque information de la zone d'état est dans son `<div>`, jamais de texte nu,
  pour les états complets, dépôt vide, chargement et erreurs) et `modalButtons`
  (aucun dialogue modal du code publié ne déclare d'item « Annuler » — VS Code
  l'ajoute lui-même, le redéclarer l'affichait deux fois ; et fermer un dialogue
  annule bien la bascule de compte comme le push).

## [0.0.13] - 2026-10-15

Un dépôt supprimé sur GitHub n'est plus affiché à vie : la liste des dépôts est
une **photo datée**, et le panneau propose de la reprendre à la demande.

### Ajouté

- **Bouton « Rafraîchir »** dans le panneau (et commande de palette
  `GitHub Companion: Rafraîchir les dépôts du compte`) : réinterroge GitHub tout
  de suite et repousse l'état des comptes. Le verdict d'accès au dépôt du dossier
  ouvert est oublié au passage, pour que le rôle affiché soit recalculé.

### Corrigé

- **Dépôts supprimés sur GitHub qui restaient affichés** : la liste enregistrée
  avec un compte était considérée comme définitive. Trois dépôts supprimés
  apparaissaient encore après fermeture puis réouverture de l'éditeur, et le
  bouton « Vérifier les mises à jour » (`git fetch`) n'y changeait rien — il ne
  parle pas à GitHub. La liste porte désormais sa **date de prise de vue**
  (`reposUpdatedAt`) et est réinterrogée dès qu'elle a plus de **5 minutes**
  (jamais deux fois de suite pour un même compte : le panneau peut être
  reconstruit ou réaffiché sans que GitHub le sache).
- **Une panne de GitHub ne peut plus effacer une liste connue** : si le listage
  échoue (réseau, token sans portée « repo »), la photo précédente et le total
  exact sont conservés, et l'échec est expliqué au lieu de passer pour « à jour ».
- **Dépôt supprimé ≠ accès refusé** : GitHub répond 404 dans les deux cas, le
  panneau annonce donc « refusé **ou** dépôt supprimé » au lieu d'affirmer un
  refus (et ne laisse plus croire que le dépôt existe toujours).

### Interne

- Nouvelle suite de tests `accountsRefresh` (péremption, anti-martèlement,
  rafraîchissement forcé, panne réseau, action utilisateur) ; le coffre-fort
  simulé des tests mémorise désormais réellement ses écritures.

## [0.0.12] - 2026-10-15

Première version prête à installer : le panneau ne se contente plus de l'état du
dossier ouvert, il dit aussi **quel compte** pilote le dépôt — et si ce n'est pas
le bon.

### Ajouté

- **Liste des dépôts du compte actif** : le nombre de dépôts détenus (forks
  compris) apparaît dans l'état, et le sélecteur ouvre la liste exacte en
  **lecture seule** — c'est le dossier ouvert, via son remote, qui décide du
  dépôt utilisé ; le dépôt du dossier y est signalé.
- **Dépôt cloud du dossier** : `owner/repo` avec lien cliquable, **propriétaire**
  et **rôle** du compte actif (propriétaire, administrateur d'organisation,
  collaborateur avec ou sans droit de pousser, aucun accès).
- **Correspondance dépôt ↔ compte** : l'état indique si le dépôt ouvert est bien
  celui du compte actif, ou de quel autre compte il dépend — un push ne part
  jamais vers le dépôt d'un autre compte sans que ce soit visible.
- **Dernier commit** : date, heure et message, chacun sur sa ligne.
- **Deux suites de tests** supplémentaires pour ces affichages
  (`accountsStore`, `repoCount`).

### Corrigé

- **Comptage des dépôts des gros comptes** : le nombre de dépôts est lu
  directement dans le lien `rel="last"` de l'en-tête HTTP de GitHub, au lieu
  d'être déduit d'une comparaison de numéros de page. Plus de décalage possible
  au-delà de quelques milliers de dépôts, et un test de régression couvre le cas
  pathologique d'une réponse de 40 000 chiffres.

### Interne

- Le paquet installable (`.vsix`) n'embarque plus les artefacts de
  développement (rapports de couverture, données de l'indexeur local, fichiers
  de configuration du projet) : `vsce` ne lit pas le `.gitignore`, ces
  exclusions sont désormais explicites.
- Nouvelle commande `npm run package` pour reconstruire le `.vsix`.

## [0.0.11] - 2026-10-14

Socle initial, packagé pour la première fois : boutons groupés
(initialiser un dépôt, créer le dépôt GitHub, commit, push, pull, vérifier les
mises à jour), comptes GitHub multiples avec sélecteur, token conservé dans le
coffre-fort de l'OS, et les garde-fous (aucune commande destructive, une seule
opération Git à la fois, alerte avant diffusion de secrets, historique avec
annulation sûre du dernier commit).
