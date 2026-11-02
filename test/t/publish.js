'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('../harness/load');
const a = require('../harness/assert');

// Publier, c'est livrer le MÊME paquet à deux registres : le Marketplace de
// Microsoft (VS Code) et Open VSX (VSCodium, Gitpod, Theia). Les deux refusent
// un manifeste incomplet, et une fiche publiée ne se corrige qu'en publiant une
// version de plus : ce que les registres exigent est donc verrouillé ici, au
// lieu d'être découvert dans le journal d'un envoi raté.
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const scriptPath = path.join(ROOT, 'scripts', 'publish-ovsx.sh');
a.ok(fs.existsSync(scriptPath), 'le script de publication Open VSX existe');
const script = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf8') : '';

const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const ignore = fs.readFileSync(path.join(ROOT, '.vscodeignore'), 'utf8');
const patterns = ignore
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));

// Identité de la fiche. Le « publisher » devient le namespace du registre : des
// majuscules ou un underscore y sont refusés, et un nom divergent publierait
// deux extensions distinctes au lieu d'une seule, sous deux registres.
a.ok(
  /^[a-z][a-z0-9-]*$/.test(pkg.publisher || ''),
  `le publisher est un namespace valide (« ${pkg.publisher || 'absent'} »)`
);
a.ok(/^[a-z][a-z0-9-]*$/.test(pkg.name || ''), `le nom technique est valide (« ${pkg.name} »)`);
a.ok(
  /^\d+\.\d+\.\d+$/.test(pkg.version || ''),
  `la version est publiable (« ${pkg.version} ») — un registre refuse un numéro mal formé`
);
a.ok((pkg.displayName || '').trim().length > 1, 'la fiche porte un titre lisible');
a.ok(
  (pkg.description || '').trim().length > 10,
  'la fiche porte une description : c’est le seul texte lu dans les résultats de recherche'
);
a.ok(
  Array.isArray(pkg.categories) && pkg.categories.length > 0,
  'la fiche est classée dans au moins une catégorie'
);

// L'icône est servie par le registre sur la fiche : un chemin mort laisse une
// fiche sans visuel, et un fichier qui n'est pas une image la fait refuser. La
// signature PNG est vérifiée, pas seulement la présence du fichier.
const icon = path.join(ROOT, String(pkg.icon || ''));
a.ok(!!pkg.icon && fs.existsSync(icon), `l’icône déclarée existe (${pkg.icon || 'absente'})`);
const png = fs.existsSync(icon) ? fs.readFileSync(icon).subarray(0, 8).toString('hex') : '';
a.eq(png, '89504e470d0a1a0a', 'l’icône est un vrai fichier PNG (signature vérifiée)');

// Le paquet n'est pas construit ici (c'est le rôle de la publication), mais le
// point d'entrée doit viser le code compilé : un `main` vers `src/*.ts`
// donnerait une extension installée mais jamais exécutable.
a.ok(
  String(pkg.main || '').startsWith('./out/'),
  'le point d’entrée vise le dossier compilé (out/)'
);

// Ce dont l'extension a besoin à l'exécution ne doit pas être retiré du paquet :
// un `.vscodeignore` trop large produit une extension qui s'installe sans
// fonctionner, sans que rien ne le signale à l'installation.
for (const kept of ['out', 'media', 'resources']) {
  const excluded = patterns.some(
    (p) => !p.startsWith('!') && new RegExp(`^\\*{0,2}/?${kept}(/.*)?$`).test(p)
  );
  a.ok(
    !excluded,
    `le .vscodeignore ne retire pas ${kept}/ : l’extension en a besoin à l’exécution`
  );
}
// `**/*.md` retire toute la documentation : les deux fichiers que la fiche
// affiche doivent donc être ré-inclus explicitement, sinon ils disparaissent en
// silence de l'extension installée.
for (const doc of ['README.md', 'CHANGELOG.md']) {
  a.ok(patterns.includes(`!${doc}`), `${doc} est ré-inclus malgré l’exclusion générale des .md`);
}
a.ok(patterns.includes('scripts/**'), 'l’outillage de publication est exclu du paquet installé');

// Le jeton ne doit vivre que dans l'environnement, le temps de la commande : une
// valeur écrite dans le script ou dans la documentation finirait suivie par git,
// puis embarquée dans le `.vsix` livré à tout le monde.
for (const [label, text] of [
  ['script de publication', script],
  ['README', readme],
]) {
  a.ok(
    !/(^|\s)(export\s+)?OVSX_TOKEN=[^\s<]/.test(text),
    `aucun jeton n’est figé dans le ${label} : la variable vient de l’environnement`
  );
}
a.inc(script, 'OVSX_TOKEN', 'le script exige la variable OVSX_TOKEN');
a.inc(script, 'ovsx publish', 'le script publie avec l’outil ovsx du registre');
// Le namespace vient du manifeste, jamais d'une valeur recopiée : le jour où le
// publisher change, un nom figé aurait publié sous l'ancien namespace.
a.inc(script, 'publisher', 'le script lit le namespace dans le champ publisher du manifeste');
a.ok(!/joseph-dev/.test(script), 'le script ne fige pas le namespace en dur');
a.inc(
  script,
  "require('./package.json').name",
  'le nom publié est lu dans le manifeste, jamais recopié'
);
a.inc(
  script,
  '"$name-$version.vsix"',
  'le script envoie le fichier construit pour la version courante du manifeste'
);
// `--allow-missing-repository` désactive la vérification du dépôt source : c'est
// ce drapeau qui laisse passer une fiche sans lien détectable.
a.ok(
  !/allow-missing-repository/.test(script),
  'aucun contournement de la vérification du dépôt source (--allow-missing-repository)'
);

a.inc(
  (pkg.scripts && pkg.scripts['publish:ovsx']) || '',
  'publish-ovsx.sh',
  'un script npm lance la publication Open VSX'
);
a.inc(readme, '## Publication', 'le README documente la publication');
a.inc(readme, 'Open VSX', 'le README nomme le registre Open VSX');
// Le registre propose sa propre interface d'envoi : ne documenter que la ligne
// de commande priverait d'une publication sans rien installer.
a.inc(
  readme,
  'Publish Extension',
  'le README documente la publication depuis l’interface du registre'
);
a.inc(
  readme,
  'EclipseFdn/open-vsx.org',
  'le README indique où faire reconnaître son namespace (claim), sans quoi la fiche reste non vérifiée'
);

a.done('publish');
