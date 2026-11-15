#!/usr/bin/env bash
# Construit le `.vsix` pour un registre précis : seul point d'entrée, pour ne
# pas dépendre du souvenir de qui publie.
#
# Deux noms, un seul produit. Open VSX accepte le `name` du manifeste ; le
# Marketplace Microsoft le refuse (« github-companion » y est déjà pris). Le
# même code y part donc sous « github-compagnon », `displayName` inchangé :
# c'est l'identifiant de la fiche qui diffère, pas le nom lu par l'utilisateur.
#
# Usage : bash scripts/package-platform.sh [--ovsx | --marketplace]
#         sans argument, la plateforme est demandée.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

# Seul écart entre les deux paquets. Il vit ici plutôt que dans package.json :
# `vsce` lit ce manifeste tel quel pour Open VSX, et une clé inventée y
# déclencherait un avertissement à chaque publication.
MARKETPLACE_NAME="github-compagnon"

name="$(node -p "require('./package.json').name")"
version="$(node -p "require('./package.json').version")"
# Les tests construisent hors du dépôt plutôt que d'écraser un paquet fabriqué
# à la main.
outdir="${GC_OUT_DIR:-$ROOT}"

usage() {
  echo "Usage : bash scripts/package-platform.sh [--ovsx | --marketplace]" >&2
}

# Le menu part sur stderr : stdout ne transporte que le choix, que l'appelant
# capture avec `$(pick)`.
pick() {
  local answer
  {
    echo "Pour quel registre construire le paquet ?"
    echo "  1) Open VSX — VSCodium, Gitpod, Theia (nom « $name »)"
    echo "  2) VS Code Marketplace — Microsoft (nom « $MARKETPLACE_NAME »)"
  } >&2
  read -rp "Choix [1/2] : " answer || return 1
  case "$answer" in
    1 | ovsx) echo "--ovsx" ;;
    2 | marketplace) echo "--marketplace" ;;
    *) return 1 ;;
  esac
}

platform="${1:-}"
[ -n "$platform" ] || platform="$(pick)" || {
  usage
  exit 1
}
case "$platform" in
  --ovsx | --marketplace) ;;
  *) usage && exit 1 ;;
esac

[ -n "$(command -v vsce)" ] || { echo "vsce manquant : npm i -g @vscode/vsce" >&2; exit 1; }

# `vsce package` déclenche `vscode:prepublish` (tsc) : le paquet ne peut donc pas
# partir d'un `out/` périmé, et une erreur TypeScript arrête tout ici.
if [ "$platform" = "--ovsx" ]; then
  out="$outdir/$name-$version.vsix"
  echo "Compilation pour Open VSX (nom technique « $name »)…"
  vsce package --out "$out"
  echo "Paquet : $out"
  echo "Envoi : OVSX_TOKEN=<jeton> bash scripts/publish-ovsx.sh"
  exit 0
fi

# Marketplace : le nom doit différer DANS le paquet envoyé. On assemble une copie
# jetable du projet et on n'y réécrit que ce champ — le manifeste versionné n'est
# jamais touché, donc un packaging interrompu laisse le dépôt intact.
staging="$(mktemp -d "${TMPDIR:-/tmp}/gc-marketplace-XXXXXX")"
cleanup() {
  # Bornée au dossier que ce script vient de créer : `mktemp` ne renvoie jamais
  # un chemin vide, et le motif refuse tout autre dossier.
  case "$staging" in */gc-marketplace-??????) rm -rf -- "$staging" ;; esac
}
trap cleanup EXIT

# `src/` et `tsconfig.json` servent à la recompilation dans la copie ; `out/` et
# `node_modules/` forment le contenu livré ; `.vscodeignore` décide du reste.
cp -a package.json tsconfig.json .vscodeignore README.md CHANGELOG.md LICENSE "$staging/"
cp -a src out media resources node_modules "$staging/"
node -e '
  const fs = require("fs");
  const [file, name] = process.argv.slice(1);
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  pkg.name = name;
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
' "$staging/package.json" "$MARKETPLACE_NAME"

out="$outdir/$MARKETPLACE_NAME-$version.vsix"
echo "Compilation pour VS Code Marketplace (nom technique « $MARKETPLACE_NAME »)…"
( cd "$staging" && vsce package --out "$out" )
echo "Paquet : $out"
echo "Envoi : dépose ce fichier sur https://marketplace.visualstudio.com/manage"
