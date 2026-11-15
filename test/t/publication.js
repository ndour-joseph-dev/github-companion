'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('../harness/load');
const a = require('../harness/assert');

// Publier demande des jetons personnels et un publisher : c'est une procédure de
// mainteneur, pas une information pour celui qui installe l'extension. Elle vit
// donc dans docs/PUBLICATION.md — absent du README affiché sur la fiche, et
// absent du paquet livré.
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const guidePath = path.join(ROOT, 'docs', 'PUBLICATION.md');
a.ok(fs.existsSync(guidePath), 'le guide de publication existe (docs/PUBLICATION.md)');
const guide = fs.existsSync(guidePath) ? fs.readFileSync(guidePath, 'utf8') : '';

a.inc(readme, '## Publication', 'le README annonce où se publie l’extension');
a.inc(readme, 'docs/PUBLICATION.md', 'le README renvoie au guide de publication');

// Ce que le guide doit couvrir : les deux registres, l'envoi depuis l'interface
// du registre (sans rien installer), et le claim de namespace, sans quoi la
// fiche reste marquée non vérifiée.
a.inc(guide, 'Open VSX', 'le guide nomme le registre Open VSX');
a.inc(guide, 'Publish Extension', 'le guide documente l’envoi depuis l’interface du registre');
a.inc(
  guide,
  'EclipseFdn/open-vsx.org',
  'le guide indique où faire reconnaître son namespace (claim), sans quoi la fiche reste non vérifiée'
);
// Un jeton se lit dans l'environnement : recopié dans le guide, il finirait dans
// un fichier suivi, puis dans le `.vsix`, donc chez tous les utilisateurs.
a.inc(guide, 'OVSX_TOKEN', 'le guide nomme la variable d’environnement du jeton');

const ignore = fs
  .readFileSync(path.join(ROOT, '.vscodeignore'), 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));
a.ok(ignore.includes('docs/**'), 'le guide interne docs/ est exclu du paquet installé');
a.ok(ignore.includes('**/*.vsix'), 'les paquets déjà construits sont exclus du paquet installé');
a.ok(!ignore.some((p) => p === '!docs/**'), 'le guide interne n’est jamais ré-inclus dans le paquet');

a.done('publication');
