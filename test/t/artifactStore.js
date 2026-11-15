'use strict';
// Le rangement des paquets : deux fichiers construits à la racine ne différaient
// que d'une lettre, et l'upload se trompait de registre. Ce test tient la règle
// qui l'empêche — un dossier par plateforme, un seul fichier dans `derniere/`.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT } = require('../harness/load');
const a = require('../harness/assert');

const script = path.join(ROOT, 'scripts', 'store-vsix.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-store-'));
const source = path.join(tmp, 'src');
const versions = path.join(tmp, 'versions');
fs.mkdirSync(source);

/** Faux paquet : le rangement ne lit pas le zip, seulement le nom. */
function fake(name) {
  const file = path.join(source, name);
  fs.writeFileSync(file, 'vsix');
  return file;
}
function run(platform, file) {
  const env = { ...process.env, GC_VERSIONS_DIR: versions };
  delete env.GC_OUT_DIR; // sinon le module laisse le paquet sur place (tests de packaging)
  return spawnSync('node', [script, platform, file], { env, encoding: 'utf8' });
}
const inside = (...p) => path.join(versions, ...p);
const list = (p) => (fs.existsSync(p) ? fs.readdirSync(p).filter((f) => f.endsWith('.vsix')) : []);
const [DERNIERE, ANCIENNES] = ['derniere', 'anciennes'];

/** Contenu d'un sous-dossier de plateforme : c'est tout ce que ce test vérifie. */
function expect(platform, folder, names, label) {
  a.eq(list(inside(platform, folder)), names, label);
}

// 1. Premier paquet Open VSX : il attend seul, et nulle part ailleurs.
let r = run('ovsx', fake('github-companion-0.0.1.vsix'));
a.eq(r.status, 0, 'le rangement réussit');
expect('openvsx', DERNIERE, ['github-companion-0.0.1.vsix'], 'le paquet attend dans derniere/');
expect('openvsx', ANCIENNES, [], 'aucune archive au premier envoi');
a.inc(r.stdout, 'open-vsx.org', 'le rappel donne le registre Open VSX');

// 2. Recompiler la même version remplace, sans fabriquer une fausse archive.
r = run('ovsx', fake('github-companion-0.0.1.vsix'));
expect('openvsx', DERNIERE, ['github-companion-0.0.1.vsix'], 'même version : un fichier');
expect('openvsx', ANCIENNES, [], 'même version : rien à archiver');

// 3. Version suivante : la précédente quitte `derniere/` pour `anciennes/`.
r = run('ovsx', fake('github-companion-0.0.2.vsix'));
expect('openvsx', DERNIERE, ['github-companion-0.0.2.vsix'], 'la nouvelle prend la place');
expect('openvsx', ANCIENNES, ['github-companion-0.0.1.vsix'], 'l’ancienne est archivée');

// 4. Le Marketplace range de son côté : les deux paquets ne se rencontrent jamais.
r = run('marketplace', fake('github-compagnon-0.0.2.vsix'));
expect('marketplace', DERNIERE, ['github-compagnon-0.0.2.vsix'], 'Microsoft range chez lui');
expect('openvsx', DERNIERE, ['github-companion-0.0.2.vsix'], 'Open VSX n’a pas bougé');
a.inc(r.stdout, 'marketplace.visualstudio.com', 'le rappel donne le Marketplace');

// 5. Le récapitulatif montre les deux plateformes côte à côte.
a.ok(
  /openvsx 0\.0\.2/.test(r.stdout) && /marketplace 0\.0\.2/.test(r.stdout),
  'les deux registres sont affichés à la même version'
);

// 6. Le paquet a été déplacé, pas copié : plus rien à la racine du dépôt.
a.ok(!fs.existsSync(path.join(source, 'github-companion-0.0.2.vsix')), 'parti de la racine');

// 7. Une plateforme inconnue échoue au lieu de ranger au hasard.
a.ok(run('vscodium', fake('x-0.0.1.vsix')).status !== 0, 'une plateforme inconnue est refusée');

// 8. Le script de packaging range pour la plateforme qu'il vient de construire.
const pack = fs.readFileSync(path.join(ROOT, 'scripts', 'package-platform.sh'), 'utf8');
a.inc(pack, 'store-vsix.js" ovsx', 'le packaging Open VSX range son paquet');
a.inc(pack, 'store-vsix.js" marketplace', 'le packaging Microsoft range son paquet');
// L'envoi par jeton produit le même fichier : il doit finir au même endroit.
a.inc(
  fs.readFileSync(path.join(ROOT, 'scripts', 'publish-ovsx.sh'), 'utf8'),
  'store-vsix.js ovsx',
  'la publication Open VSX range elle aussi son paquet'
);

fs.rmSync(tmp, { recursive: true, force: true });
a.done('artifactStore');
