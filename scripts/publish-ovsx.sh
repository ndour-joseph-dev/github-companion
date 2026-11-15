#!/usr/bin/env bash
# Publie la version courante sur Open VSX — le registre des extensions libres,
# celui que lisent VSCodium, Gitpod, Theia et les IDE sans accès au Marketplace
# Microsoft. Le code livré est le même, mais le nom technique du manifeste, non :
# `github-companion` est déjà pris sur le Marketplace Microsoft. Ce cas est
# traité par `scripts/package-platform.sh` — lancer « 1 » (Open VSX) pour que le
# fichier attendu ici soit produit.
#
# Usage : OVSX_TOKEN=<ton-jeton> bash scripts/publish-ovsx.sh
#
# Le jeton ne vit que dans l'environnement, le temps de la commande : écrit dans
# un fichier du dépôt, il serait suivi par git puis embarqué dans les paquets.
set -euo pipefail
cd "$(dirname "$0")/.."

publisher="$(node -p "require('./package.json').publisher || ''")"
name="$(node -p "require('./package.json').name")"
version="$(node -p "require('./package.json').version")"

# Le namespace Open VSX est le « publisher » du manifeste : le lire ici plutôt
# que le recopier empêche de publier sous un nom qui divergerait du Marketplace.
if [ -z "$publisher" ]; then
  echo "package.json ne déclare aucun « publisher » : namespace Open VSX indéterminable." >&2
  exit 1
fi
if [ -z "${OVSX_TOKEN:-}" ]; then
  echo "OVSX_TOKEN manquant." >&2
  echo "Crée un jeton sur https://open-vsx.org/user-settings/tokens, puis relance :" >&2
  echo "  OVSX_TOKEN=<ton-jeton> bash scripts/publish-ovsx.sh" >&2
  exit 1
fi

echo "Publication de $name $version sous le namespace « $publisher »…"
# `vsce package` déclenche `vscode:prepublish` (compilation TypeScript) : on ne
# publie jamais un paquet construit à partir d'un `out/` périmé.
vsce package
npx --yes ovsx publish "$name-$version.vsix" -p "$OVSX_TOKEN"
# Le fichier publié rejoint les autres : rien ne traîne à la racine du dépôt.
node scripts/store-vsix.js ovsx "$name-$version.vsix"

echo "Publié : https://open-vsx.org/extension/$publisher/$name"
