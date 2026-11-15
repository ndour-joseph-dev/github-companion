// Réécrit des champs d'un `package.json` de copie jetable, sans jamais toucher
// au manifeste versionné.
// Usage : node scripts/rewrite-manifest.js <fichier> clé=valeur…
const fs = require('node:fs');

const [file, ...pairs] = process.argv.slice(2);
if (!file) {
  console.error('Usage : node scripts/rewrite-manifest.js <package.json> clé=valeur…');
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
for (const pair of pairs) {
  const at = pair.indexOf('=');
  if (at < 1) {
    console.error(`Argument attendu « clé=valeur », reçu « ${pair} »`);
    process.exit(1);
  }
  pkg[pair.slice(0, at)] = pair.slice(at + 1);
}
fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
