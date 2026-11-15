# Publication

Ce guide ne concerne que le mainteneur : noms de fiche, jetons et envoi du
paquet. Le README, lui, s'adresse à ceux qui installent l'extension — il n'a
pas à exposer une procédure qui demande des identifiants personnels.

## Deux registres, un seul code

- **Open VSX** — celui de VSCodium, Gitpod, Theia et des IDE sans accès au
  Marketplace Microsoft. C'est là que la plupart des utilisateurs hors VS Code
  installent l'extension.
- **Marketplace Microsoft** — celui de VS Code. Le paquet y est déposé depuis la
  page de gestion du publisher, ou par `vsce publish`.

## Deux noms, un seul contenu

Le nom technique doit être libre sur chaque registre, et `github-companion` est
déjà pris sur le Marketplace Microsoft : le paquet envoyé à Microsoft porte donc
`"name": "github-compagnon"` — même prononciation.

Le titre lu dans l'interface est lui aussi réservé : contrairement au `name`, qui
est namespacé par publisher, le `displayName` est global sur Microsoft, et
**GitHub Companion** y est déjà publié par un autre publisher. La fiche Microsoft
s'intitule donc **GitHub Companion for VS Code** : le titre Open VSX reste en
préfixe, donc une recherche « GitHub Companion » mène au même endroit sur les
deux registres. Le `package.json` du dépôt, lui, n'est jamais modifié.

L'identifiant complet diffère donc d'un registre à l'autre
(`joseph-dev.github-companion` sur Open VSX, `joseph-dev.github-compagnon` sur
Microsoft). Les commandes, réglages et vues internes ne dépendent ni de ce
`name` ni de ce titre : rien ne change pour l'utilisateur.

Ces deux valeurs ne sont écrites qu'à un seul endroit, `MARKETPLACE_NAME` et
`MARKETPLACE_DISPLAY_NAME` en tête de `scripts/package-platform.sh`. Si l'une
devient indisponible à son tour, cette ligne suffit, et
`test/t/packagePlatform.js` revérifie le reste.

Une disponibilité se vérifie avant l'envoi, pas après le refus : l'API publique
de la galerie liste les titres déjà publiés — requête `extensionquery` sur
`https://marketplace.visualstudio.com/_apis/public/gallery`, critère
`filterType: 10`, puis comparaison exacte des `displayName`.

## Construire les paquets

```bash
bash scripts/package-platform.sh                # demande la plateforme (1 ou 2)
bash scripts/package-platform.sh --ovsx         # → versions-vsix/openvsx/derniere/
bash scripts/package-platform.sh --marketplace  # → versions-vsix/marketplace/derniere/
```

Pour Microsoft, une copie jetable du projet est assemblée et seuls son `name` et
son `displayName` sont réécrits : le manifeste versionné n'est jamais modifié
puis restauré, donc un packaging interrompu ne laisse rien à réparer.

### Où se range le paquet

Les deux paquets portent deux noms séparés d'une lettre — `github-companion`
pour Open VSX, `github-compagnon` pour Microsoft — et laissés côte à côte à la
racine, seul le `displayName` interne disait lequel appartenait à quel registre.
Le script les range donc lui-même, en archivant la version précédente :

```
versions-vsix/
  openvsx/derniere/github-companion-<version>.vsix     ← à déposer sur Open VSX
  openvsx/anciennes/github-companion-<précédente>.vsix
  marketplace/derniere/github-compagnon-<version>.vsix ← à déposer sur Microsoft
  marketplace/anciennes/…
```

`derniere/` ne contient jamais qu'un fichier : celui du registre dont le dossier
porte le nom. Le script termine sur les deux versions côte à côte — deux numéros
identiques signifient que les deux fiches sont à jour, un écart montre celle
restée en arrière :

```
Dernières versions — openvsx 0.0.16 · marketplace 0.0.16
```

Les deux paquets partent du même `out/` recompilé : `vsce package` déclenche
`vscode:prepublish` (`tsc`), donc aucun `.vsix` ne peut contenir du code périmé.

## Envoyer

L'envoi se fait depuis l'interface du registre, sans jeton : on se connecte, on
dépose le `.vsix` construit pour ce registre, la fiche se met à jour. C'est le
geste courant après une fonctionnalité qui passe les tests. Les scripts en ligne
de commande restent disponibles pour un envoi automatisé ; ils ne sont pas
nécessaires.

### Open VSX

[open-vsx.org](https://open-vsx.org/) → **Publish Extension**, choisir le
namespace, déposer `versions-vsix/openvsx/derniere/github-companion-<version>.vsix`.
Le registre refuse le paquet si le namespace sélectionné n'est pas exactement le
champ `publisher` du `package.json`.

### Marketplace Microsoft

[marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage)
→ le publisher, puis **New extension** au premier envoi et **Update** ensuite,
et déposer `versions-vsix/marketplace/derniere/github-compagnon-<version>.vsix`.

Le mauvais fichier ne produit pas d'erreur nette : Open VSX lirait un autre
`name` et créerait une seconde extension au lieu de mettre la fiche à jour.
C'est pourquoi le dossier, et non le nom du fichier, dit à quel registre il
appartient.

### En ligne de commande

```bash
# Open VSX — jeton créé sur https://open-vsx.org/user-settings/tokens
OVSX_TOKEN=<ton-jeton> bash scripts/publish-ovsx.sh

# Marketplace Microsoft — jeton (PAT) créé sur dev.azure.com
vsce publish -p "$VSCE_PAT" \
  --packagePath versions-vsix/marketplace/derniere/github-compagnon-<version>.vsix
```

## Namespace et vérification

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

Côté Microsoft, le publisher doit exister avant le premier envoi et porter
exactement le champ `publisher` du manifeste : un publisher absent ou différent
fait refuser l'upload, quel que soit le nom de l'extension.

## Jetons

Les jetons ne sont jamais écrits dans un fichier du dépôt : ils viennent de
l'environnement (`OVSX_TOKEN`, `VSCE_PAT`). Un jeton laissé dans un fichier suivi
finirait dans le `.vsix`, donc chez tous les utilisateurs.

## Ce que le paquet ne contient jamais

`.vscodeignore` retire `scripts/**`, `test/**`, `src/**`, `docs/**` et tout
`**/*.vsix` : ce guide et les paquets déjà construits restent dans le dépôt,
jamais dans l'extension installée. `test/t/publish.js` le vérifie.
