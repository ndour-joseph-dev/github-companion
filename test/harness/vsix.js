// Lecture du manifeste réellement embarqué dans un `.vsix` : seul moyen de
// prouver que le paquet envoyé porte les champs réécrits, et pas ceux du dépôt.
const { execFileSync } = require('node:child_process');

const PYTHON =
  'import sys,zipfile;sys.stdout.write(zipfile.ZipFile(sys.argv[1]).read("extension/package.json").decode())';

/** Contenu de `extension/package.json` dans `vsix`, ou `''` si rien ne peut le lire. */
function readEmbeddedManifest(vsix) {
  // `bsdtar` lit un zip sans l'extraire ; `python3` sert de repli.
  for (const [cmd, args] of [
    ['bsdtar', ['-xOf', vsix, 'extension/package.json']],
    ['python3', ['-c', PYTHON, vsix]],
  ]) {
    try {
      return execFileSync(cmd, args, { encoding: 'utf8' });
    } catch {
      // outil absent, ou archive sans ce fichier : on tente le suivant
    }
  }
  return '';
}

module.exports = { readEmbeddedManifest };
