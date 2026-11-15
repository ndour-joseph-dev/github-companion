// Range le `.vsix` qui vient d'être construit dans le dossier de sa plateforme.
// À la racine, les deux paquets ne différaient que d'une lettre
// (`github-companion` / `github-compagnon`) : c'est ce qui a failli envoyer le
// mauvais fichier au mauvais registre. Ici chaque plateforme a son dossier, et un
// seul fichier attend dans `derniere/`.
//
// Usage : node scripts/store-vsix.js <ovsx|marketplace> <fichier.vsix>
// GC_VERSIONS_DIR déplace la racine du rangement (tests). GC_OUT_DIR, posé par
// les tests de packaging, laisse le paquet là où l'appelant l'a demandé.
const fs = require('node:fs');
const path = require('node:path');

const DIRS = { ovsx: 'openvsx', marketplace: 'marketplace' };
const URLS = {
  ovsx: 'https://open-vsx.org/ (Publish Extension)',
  marketplace: 'https://marketplace.visualstudio.com/manage',
};

const [platform, file] = process.argv.slice(2);
const dir = DIRS[platform];
if (!dir || !file) {
  console.error('Usage : node scripts/store-vsix.js <ovsx|marketplace> <fichier.vsix>');
  process.exit(1);
}
if (!fs.existsSync(file)) {
  console.error(`Paquet introuvable : ${file}`);
  process.exit(1);
}

// Hors du dépôt, l'appelant range lui-même : ne pas déplacer son fichier sous
// ses pieds.
if (process.env.GC_OUT_DIR) {
  console.log(`Paquet : ${file}`);
  console.log(`Envoi : dépose ce fichier sur ${URLS[platform]}`);
  process.exit(0);
}

const root = process.env.GC_VERSIONS_DIR || path.join(__dirname, '..', 'versions-vsix');
const home = path.join(root, dir);
const latest = path.join(home, 'derniere');
const archive = path.join(home, 'anciennes');
fs.mkdirSync(latest, { recursive: true });
fs.mkdirSync(archive, { recursive: true });

/** Déplace un fichier, y compris d'un disque à l'autre. */
function move(from, to) {
  try {
    fs.renameSync(from, to);
  } catch {
    fs.copyFileSync(from, to);
    fs.unlinkSync(from);
  }
}

const name = path.basename(file);
for (const old of fs.readdirSync(latest).filter((f) => f.endsWith('.vsix'))) {
  // Recompiler la même version remplace le paquet : archiver une copie de même
  // nom n'apprendrait rien et laisserait croire à une version de plus.
  if (old === name) fs.unlinkSync(path.join(latest, old));
  else move(path.join(latest, old), path.join(archive, old));
}
move(file, path.join(latest, name));

/** Version rangée dans `derniere/` d'une plateforme, lue dans le nom du paquet. */
function versionOf(platformDir) {
  const at = path.join(root, platformDir, 'derniere');
  const found = fs.existsSync(at) ? fs.readdirSync(at).find((f) => f.endsWith('.vsix')) : '';
  const m = found ? /-(\d+\.\d+\.\d+)\.vsix$/.exec(found) : null;
  return m ? m[1] : 'aucune';
}

console.log(`Paquet : ${path.join(latest, name)}`);
console.log(`Envoi : dépose ce fichier sur ${URLS[platform]}`);
// Deux registres au même numéro est la situation normale ; un écart signale la
// plateforme restée en arrière.
console.log(
  `Dernières versions — openvsx ${versionOf('openvsx')} · marketplace ${versionOf('marketplace')}`
);
