// Comptes dans le panneau, exécutés pour de vrai : lien profil, sélecteur
// déroulant (ouverture, clavier, fermeture) et état sans compte. Tout se joue
// dans le DOM — aucun popup système — donc c'est testable ici.
const a = require('../harness/assert');
const { ready, ACCOUNTS } = require('../harness/panel');

const fail = (r) => (r.ok ? '' : (r.error && r.error.message) || String(r.error));
const p = ready();
const accounts = ACCOUNTS;
const options = p.element('account-menu').children;

// 4a. Lien profil du compte actif : un clic demande l'ouverture dans le navigateur.
const profile = p.element('account-status').querySelectorAll('.account-link')[0];
a.ok(!!profile, 'le lien vers le profil du compte actif est rendu');
let profileError;
try {
  if (profile) profile.click({ preventDefault() {} });
} catch (error) {
  profileError = error;
}
a.ok(
  !profileError,
  'le clic sur le profil ne plante pas — ' + (profileError && profileError.message)
);
a.ok(
  p.posted.some((m) => m.type === 'openExternal' && m.url === 'https://github.com/joseph-dev'),
  'le clic sur le profil demande son ouverture dans le navigateur'
);

// 4b. Sélecteur déroulant : ouverture, clavier, choix et fermetures.
const invoke = (fn, ...args) => {
  try {
    fn(...args);
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
};
/** Nombre de messages « switch » déjà envoyés (le choix d'un compte). */
const switches = () => p.posted.filter((m) => m.type === 'account' && m.action === 'switch').length;

let r = p.fire('account-select', 'onclick', {});
a.ok(r.ok, 'un clic sur le sélecteur ouvre le menu sans erreur — ' + fail(r));
a.eq(p.element('account-menu').hidden, false, 'le menu s’ouvre à l’intérieur du panneau');
a.eq(
  p.element('account-select').getAttribute('aria-expanded'),
  'true',
  'le bouton se déclare déplié'
);
a.ok(
  options[0].classList.contains('active'),
  'l’option du compte actif est surlignée à l’ouverture'
);
a.eq(
  p.element('account-select').getAttribute('aria-activedescendant'),
  options[0].id,
  'le bouton référence l’option surlignée (lecteur d’écran)'
);

r = p.fire('account-select', 'onkeydown', p.key('ArrowDown'));
a.ok(r.ok, 'la flèche bas déplace le surlignage sans planter — ' + fail(r));
a.ok(options[1].classList.contains('active'), 'la flèche bas passe à l’option suivante');
r = p.fire('account-select', 'onkeydown', p.key('ArrowDown'));
a.ok(options[0].classList.contains('active'), 'la flèche bas boucle par le haut');
r = p.fire('account-select', 'onkeydown', p.key('ArrowUp'));
a.ok(r.ok, 'la flèche haut déplace le surlignage sans planter — ' + fail(r));
a.ok(options[1].classList.contains('active'), 'la flèche haut revient à l’option précédente');
r = p.fire('account-select', 'onkeydown', p.key('End'));
a.ok(options[1].classList.contains('active'), '« Fin » va à la dernière option');
r = p.fire('account-select', 'onkeydown', p.key('Home'));
a.ok(options[0].classList.contains('active'), '« Début » revient à la première option');

const before9 = switches();
r = p.fire('account-select', 'onkeydown', p.key('Enter'));
a.ok(r.ok, '« Entrée » choisit l’option surlignée sans planter — ' + fail(r));
a.eq(switches(), before9 + 1, '« Entrée » demande le changement de compte à l’extension');
a.ok(
  p.posted.some((m) => m.type === 'account' && m.action === 'switch' && m.id === 'a1'),
  'le changement porte l’identifiant du compte surligné'
);
a.eq(p.element('account-menu').hidden, true, 'le menu se referme après le choix');

// Clic direct sur une option : même effet, sans passer par le clavier.
r = p.fire('account-select', 'onclick', {});
a.eq(p.element('account-menu').hidden, false, 'un second clic sur le bouton rouvre le menu');
const chosen = invoke(options[1].onclick);
a.ok(chosen.ok, 'le clic sur une option du menu ne plante pas — ' + fail(chosen));
a.ok(
  p.posted.some((m) => m.type === 'account' && m.action === 'switch' && m.id === 'a2'),
  'le clic sur une option transmet le compte choisi'
);

// Fermetures : clic ailleurs, Échap, et second clic sur le bouton (bascule).
p.fire('account-select', 'onclick', {});
r = p.click({ tagName: 'SPAN' });
a.ok(r.ok, 'un clic ailleurs ne plante pas — ' + fail(r));
a.eq(p.element('account-menu').hidden, true, 'un clic ailleurs referme le menu');
a.eq(
  p.element('account-select').getAttribute('aria-expanded'),
  'false',
  'le bouton se déclare replié'
);
a.eq(
  p.element('account-select').getAttribute('aria-activedescendant'),
  null,
  'le surlignage est oublié à la fermeture'
);
// Clic « dans » le menu : c'est le gestionnaire de l'option qui décide, le clic
// extérieur ne doit pas refermer le menu avant que le choix ne parte.
p.fire('account-select', 'onclick', {});
const inMenu = p.click(p.element('account-menu').children[0]);
a.ok(inMenu.ok, 'un clic dans le menu ne plante pas — ' + fail(inMenu));
a.eq(p.element('account-menu').hidden, false, 'un clic sur une option laisse le menu ouvert');
const onToggle = p.click(p.element('account-select'));
a.ok(onToggle.ok, 'un clic sur le bouton ne plante pas — ' + fail(onToggle));
a.eq(
  p.element('account-menu').hidden,
  false,
  'un clic sur le bouton ne referme pas le menu (c’est son rôle)'
);
p.fire('account-select', 'onclick', {}); // referme le menu pour la suite
p.fire('account-select', 'onclick', {});
p.fire('account-select', 'onkeydown', p.key('Escape'));
a.eq(p.element('account-menu').hidden, true, '« Échap » referme le menu');
p.fire('account-select', 'onclick', {});
p.fire('account-select', 'onclick', {});
a.eq(p.element('account-menu').hidden, true, 'un second clic sur le bouton referme le menu');
a.eq(switches(), before9 + 2, 'refermer le menu ne change pas de compte');

// Sélecteur indisponible : aucun compte, bouton désactivé, menu jamais ouvert.
r = p.message({ type: 'settings', autoSync: false, accounts: [] });
a.ok(r.ok, 'un message « settings » sans compte est traité — ' + fail(r));
a.eq(p.element('account-current').textContent, 'Aucun compte', 'l’absence de compte est annoncée');
a.eq(p.element('account-select').disabled, true, 'le sélecteur est désactivé sans compte');
a.eq(p.element('repo-current').textContent, 'Aucun dépôt', 'sans compte, aucun dépôt n’est annoncé');
a.eq(p.element('repo-select').disabled, true, 'la liste des dépôts est désactivée sans compte');
r = p.fire('repo-select', 'onclick', {});
a.ok(r.ok, 'cliquer sur la liste des dépôts désactivée ne plante pas — ' + fail(r));
a.eq(p.element('repo-menu').hidden, true, 'aucune liste de dépôts ne s’ouvre sans compte');
r = p.fire('account-select', 'onclick', {});
a.ok(r.ok, 'cliquer sur un sélecteur désactivé ne plante pas — ' + fail(r));
a.eq(p.element('account-menu').hidden, true, 'aucun menu ne s’ouvre sans compte');
r = p.fire('account-select', 'onkeydown', p.key('Enter'));
a.ok(r.ok, '« Entrée » sur un sélecteur vide ne plante pas — ' + fail(r));
a.eq(p.element('account-menu').hidden, true, 'le clavier n’ouvre pas de menu sans compte');
r = p.message({ type: 'settings', autoSync: true, accounts });
a.ok(r.ok, 'les comptes peuvent revenir après un état vide — ' + fail(r));

a.done('panelAccounts');

