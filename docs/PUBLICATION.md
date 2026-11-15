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
déjà pris sur le Marketplace Microsoft. Le paquet envoyé à Microsoft porte donc
`"name": "github-compagnon"` — même prononciation — et le `displayName` reste
**GitHub Companion** : c'est l'identifiant de la fiche qui change, pas le nom lu
dans l'interface. Le `package.json` du dépôt, lui, n'est jamais modifié.

L'identifiant complet diffère donc d'un registre à l'autre
(`joseph-dev.github-companion` sur Open VSX, `joseph-dev.github-compagnon` sur
Microsoft). Les commandes, réglages et vues internes ne dépendent pas de ce
`name` : rien ne change pour l'utilisateur.

Ce nom n'est écrit qu'à un seul endroit, `MARKETPLACE_NAME` en tête de
`scripts/package-platform.sh`. S'il devient indisponible à son tour, cette ligne
suffit, et `test/t/packagePlatform.js` revérifie le reste.

## Construire les paquets

```bash
bash scripts/package-platform.sh                # demande la plateforme (1 ou 2)
bash scripts/package-platform.sh --ovsx         # → github-companion-<version>.vsix
bash scripts/package-platform.sh --marketplace  # → github-compagnon-<version>.vsix
```

Pour Microsoft, une copie jetable du projet est assemblée et seul son `name` est
réécrit : le manifeste versionné n'est jamais modifié puis restauré, donc un
packaging interrompu ne laisse rien à réparer.

Les deux paquets partent du même `out/` recompilé : `vsce package` déclenche
`vscode:prepublish` (`tsc`), donc aucun `.vsix` ne peut contenir du code périmé.

## Envoyer

### Depuis l'interface du registre

Le plus direct pour une publication ponctuelle : se connecter sur
[open-vsx.org](https://open-vsx.org/), cliquer sur le bouton **Publish Extension**,
choisir le namespace, puis déposer le `.vsix`. Rien à installer, et le registre
refuse le paquet si le namespace sélectionné n'est pas exactement le champ
`publisher` du `package.json`.

Côté Microsoft, la même opération se fait sur
[marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage).

### En ligne de commande

```bash
# Open VSX — jeton créé sur https://open-vsx.org/user-settings/tokens
OVSX_TOKEN=<ton-jeton> bash scripts/publish-ovsx.sh

# Marketplace Microsoft — jeton (PAT) créé sur dev.azure.com
vsce publish --packagePath github-compagnon-<version>.vsix -p "$VSCE_PAT"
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
