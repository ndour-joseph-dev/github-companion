'use strict';
// Harnais « webview » : exécute pour de vrai les scripts du panneau (media/*.js)
// dans un DOM minimal, comme le fait VS Code. Les autres tests ne lisent que le
// TEXTE de ces fichiers ; ici ils tournent, ce qui attrape les bugs d'exécution
// (variable non définie, message mal formé, id absent du HTML…).
//
// Le DOM factice (./dom.js), la lecture du panneau (./panelSource.js) et le
// contexte d'exécution (./sandbox.js) sont séparés : ce fichier ne fait que
// piloter — envoyer un message, cliquer, avancer les minuteurs.
const { sandbox } = require('./sandbox');
const { linksIn } = require('./dom');
const { SCRIPTS, MEDIA, wiredIds, htmlIds, htmlAttrs } = require('./panelSource');

/**
 * Charge le panneau dans un DOM simulé.
 * Toutes les méthodes renvoient { ok, error } : une exception du panneau fait
 * échouer l'assertion au lieu d'interrompre le test.
 * `options.origin` : origine de la vue (défaut « vscode-webview://test »).
 */
function boot(options) {
  const s = sandbox(options);

  return {
    ctx: s.ctx,
    posted: s.posted,
    warns: s.warns,
    state: s.state,
    errors: s.errors,
    element: (id) => s.doc.getElementById(id),
    /**
     * Message reçu du host : { data, origin, source } surchargeables. Le host est
     * une AUTRE fenêtre que le panneau et parle depuis l'origine de la vue, comme
     * le shell de VS Code (donc jamais « window.parent », voir sandbox.js).
     */
    message: (data, extra) =>
      s.dispatch(
        s.listeners.window,
        'message',
        Object.assign({ data, origin: s.win.location.origin, source: s.hostWindow }, extra || {})
      ),
    /** Panneau (re)chargé : les scripts finissent de s'installer. */
    domReady: () => s.dispatch(s.listeners.window, 'DOMContentLoaded', {}),
    /** Vue masquée (true) ou réaffichée (false). */
    visibility: (hidden) => {
      s.doc.hidden = !!hidden;
      return s.dispatch(s.listeners.document, 'visibilitychange', {});
    },
    /** Événement clavier minimal : le panneau appelle preventDefault(). */
    key: (name) => ({ key: name, preventDefault() {} }),
    /** Clic ailleurs dans le panneau (fermeture du sélecteur, ex. menu ouvert). */
    click: (target) => s.dispatch(s.listeners.document, 'click', { target: target || {} }),
    /** Minuteurs encore programmés (diagnostic de silence de l'extension). */
    pendingTimers: () => s.timers.length,
    /** Déclenche les minuteurs simulés, dans l'ordre de programmation. */
    runTimers: () => {
      const due = s.timers.splice(0, s.timers.length);
      let result = { ok: true, count: due.length };
      for (const t of due) {
        const r = s.attempt(t.fn);
        if (!r.ok) result = { ok: false, error: r.error, count: due.length };
      }
      return result;
    },
    /** Déclenche onclick/onchange d'un élément identifié par son id. */
    fire: (id, prop, event) => {
      const fn = s.doc.getElementById(id)[prop];
      if (typeof fn !== 'function') {
        return { ok: false, error: new Error(`aucun gestionnaire ${prop} sur #${id}`) };
      }
      return s.attempt(fn, event || {});
    },
  };
}

module.exports = { boot, linksIn, wiredIds, htmlIds, htmlAttrs, SCRIPTS, MEDIA };
