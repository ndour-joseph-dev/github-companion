'use strict';
// Ce que le panneau DÉCLARE : les scripts chargés, les ids et les attributs
// présents dans media/panel.html. Extrait de harness/webview.js.
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./load');

const MEDIA = path.join(ROOT, 'media');
/** Scripts du panneau, dans l'ordre de chargement de media/panel.html. */
const SCRIPTS = ['panel.js', 'status.js', 'repo.js', 'accounts.js'];

/** ids câblés par les scripts du panneau (getElementById('x')), sans doublon. */
function wiredIds() {
  const ids = new Set();
  for (const file of SCRIPTS) {
    const src = fs.readFileSync(path.join(MEDIA, file), 'utf8');
    // Les deux styles de guillemets : un reformatage du panneau ne doit pas vider
    // cette liste en silence (les contrôles d'ids passeraient alors à vide).
    for (const m of src.matchAll(/getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)) ids.add(m[1]);
  }
  return [...ids];
}

/** ids déclarés dans media/panel.html. */
function htmlIds() {
  const html = fs.readFileSync(path.join(MEDIA, 'panel.html'), 'utf8');
  return [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
}

/**
 * Attributs déclarés dans media/panel.html, par id : l'état de départ du DOM
 * (ex. `hidden` sur le menu du sélecteur, `aria-expanded="false"` sur le bouton).
 * Sans cela, un élément simulé démarrerait « propre » alors que le vrai panneau
 * le livre déjà masqué, et les tests d'ouverture/fermeture seraient faux.
 */
function htmlAttrs() {
  const html = fs.readFileSync(path.join(MEDIA, 'panel.html'), 'utf8');
  const out = {};
  for (const tag of html.matchAll(/<[a-z][^>]*?\sid="([^"]+)"([^>]*)>/gi)) {
    const attrs = {};
    for (const a of tag[2].matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)) {
      attrs[a[1]] = a[2] === undefined ? '' : a[2];
    }
    out[tag[1]] = attrs;
  }
  return out;
}

/** État initial du DOM lu une seule fois dans media/panel.html. */
const INITIAL_ATTRS = htmlAttrs();

module.exports = { SCRIPTS, MEDIA, wiredIds, htmlIds, htmlAttrs, INITIAL_ATTRS };
