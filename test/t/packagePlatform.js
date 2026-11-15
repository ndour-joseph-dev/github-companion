// Le paquet n'est pas le même selon le registre : Open VSX accepte le nom du
// manifeste, le Marketplace Microsoft le refuse (`github-companion` y est déjà
// pris). Un script unique doit donc produire deux `.vsix` sans jamais salir le
// `package.json` du dépôt — et le paquet Microsoft doit réellement porter
// l'autre nom, pas seulement le fichier de sortie.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { ROOT } = require('../harness/load');
const { readEmbeddedManifest } = require('../harness/vsix');
const a = require('../harness/assert');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const scriptPath = path.join(ROOT, 'scripts', 'package-platform.sh');
a.ok(fs.existsSync(scriptPath), 'le script de packaging existe');
const script = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf8') : '';

// Deux écarts, tous deux déclarés en tête du script : le nom technique (pris sur
// Microsoft) et le titre de la fiche (« GitHub Companion » y est déjà publié par
// un autre publisher). Les dupliquer ferait publier deux identités distinctes.
const market = /MARKETPLACE_NAME="([^"]+)"/.exec(script);
a.ok(!!market, 'le nom Marketplace est déclaré une seule fois, en tête du script');
const marketName = market ? market[1] : '';
a.ok(/^[a-z][a-z0-9-]*$/.test(marketName), `le nom Marketplace est valide (« ${marketName} »)`);
a.ok(marketName !== pkg.name, 'les deux registres ne portent pas le même nom technique');

const title = /MARKETPLACE_DISPLAY_NAME="([^"]+)"/.exec(script);
a.ok(!!title, 'le titre Marketplace est déclaré une seule fois, en tête du script');
const marketTitle = title ? title[1] : '';
a.ok((pkg.displayName || '').trim().length > 1, 'le titre Open VSX est lisible');
a.ok(marketTitle !== pkg.displayName, 'les deux fiches ne portent pas le même titre');
a.inc(marketTitle, pkg.displayName, 'le titre Microsoft reprend le titre Open VSX en préfixe');

a.ok(!/joseph-dev/.test(script), 'le script ne fige pas le publisher en dur');
a.inc(script, "require('./package.json').name", 'le nom Open VSX est lu dans le manifeste');
a.inc(script, "require('./package.json').version", 'la version est lue dans le manifeste');
a.inc(script, '--ovsx', 'la plateforme Open VSX est sélectionnable');
a.inc(script, '--marketplace', 'la plateforme Marketplace est sélectionnable');
a.inc(script, '$staging/package.json', 'le nom Marketplace est réécrit dans une copie du manifeste');
a.ok(
  !/git (checkout|restore|reset)|allow-missing-repository/.test(script),
  'le manifeste versionné n’est pas modifié puis restauré, et rien n’est contourné'
);
a.inc(
  (pkg.scripts && pkg.scripts['package:platform']) || '',
  'package-platform.sh',
  'un script npm lance le packaging, sans retenir la ligne de commande'
);

// Ce qui traîne dans le dossier de travail ne doit pas être livré : `.liibe/`
// est l'état d'un outil local, sans rapport avec l'extension.
for (const file of ['.gitignore', '.vscodeignore']) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  a.ok(/^\.liibe\/\**$/m.test(text), `${file} exclut l’état local .liibe`);
}
// La procédure interne vit dans le guide, pas dans le README publié sur la fiche.
const guide = fs.readFileSync(path.join(ROOT, 'docs', 'PUBLICATION.md'), 'utf8');
a.inc(guide, 'package-platform.sh', 'le guide de publication documente le script de packaging');
a.inc(guide, marketName, 'le guide nomme le nom technique envoyé au Marketplace');
a.inc(guide, marketTitle, 'le guide nomme le titre envoyé au Marketplace');

// Construction réelle : elle seule prouve que le manifeste EMBARQUÉ porte
// l'autre nom. Sautée si `vsce` n'est pas installé — publier, lui, en a besoin.
const hasVsce = spawnSync('bash', ['-c', 'command -v vsce']).status === 0;
if (!hasVsce) {
  console.log('  vsce absent : paquet Marketplace non construit (vérification statique seule)');
} else {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-pkg-platform-'));
  try {
    execFileSync('bash', [scriptPath, '--marketplace'], {
      cwd: ROOT,
      env: { ...process.env, GC_OUT_DIR: outDir },
      stdio: 'pipe',
    });
    const vsix = path.join(outDir, `${marketName}-${pkg.version}.vsix`);
    a.ok(fs.existsSync(vsix), `le paquet Marketplace est produit (${path.basename(vsix)})`);
    a.ok(fs.existsSync(vsix) && fs.statSync(vsix).size > 10000, 'le paquet produit n’est pas vide');

    const manifest = readEmbeddedManifest(vsix);
    if (!manifest) {
      console.log('  ni bsdtar ni python3 : contenu du paquet non inspecté');
    } else {
      const embedded = JSON.parse(manifest);
      a.eq(embedded.name, marketName, 'le manifeste embarqué porte le nom du Marketplace');
      a.eq(embedded.displayName, marketTitle, `le titre de la fiche Microsoft est « ${marketTitle} »`);
      a.eq(embedded.publisher, pkg.publisher, 'le publisher, donc le namespace, ne change pas');
      const versionne = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
      a.eq(versionne.displayName, pkg.displayName, 'le manifeste versionné garde son titre');
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

a.done('packagePlatform');
