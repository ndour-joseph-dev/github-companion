// Barre de comptes : liste déroulante maison + ajouter / retirer, et état du
// compte actif. Un <select> natif s'ouvre dans une fenêtre système que le
// webview ne sait pas positionner : ici le menu est un vrai nœud du DOM.
// Dépend de post() (panel.js) et de esc()/row() (status.js), chargés avant.

let accountList = [];
let menuOpen = false;
let menuIndex = -1;

/** Surligne la n-ième option (navigation clavier), sans la sélectionner. */
function highlight(i) {
  const options = accountOptions();
  if (options.length === 0) {
    menuIndex = -1;
    return;
  }
  menuIndex = (i + options.length) % options.length;
  options.forEach(function (el, n) {
    el.classList.toggle('active', n === menuIndex);
  });
  accountSelect().setAttribute('aria-activedescendant', options[menuIndex].id);
}

function openMenu() {
  const toggle = accountSelect();
  if (toggle.disabled || accountList.length === 0) return;
  menuOpen = true;
  accountMenu().hidden = false;
  toggle.setAttribute('aria-expanded', 'true');
  const at = accountList.findIndex(function (a) {
    return a.active;
  });
  highlight(at < 0 ? 0 : at);
}

function closeMenu() {
  if (!menuOpen) return;
  menuOpen = false;
  accountMenu().hidden = true;
  const toggle = accountSelect();
  toggle.setAttribute('aria-expanded', 'false');
  toggle.removeAttribute('aria-activedescendant');
  accountOptions().forEach(function (el) {
    el.classList.remove('active');
  });
  menuIndex = -1;
}

/** Un second clic sur le bouton referme le menu sans changer de compte. */
function toggleMenu() {
  if (menuOpen) closeMenu();
  else openMenu();
}

/** Envoie le choix à l'extension : elle seule décide si le compte change. */
function switchTo(id) {
  closeMenu();
  if (id) post('account', { action: 'switch', id });
}

/** Affiche les comptes — le token n'est jamais transmis au webview. */
// Clic ailleurs dans le panneau : les menus ouverts se referment (comme un vrai
// sélecteur). Un clic dans un menu ou sur son bouton est laissé à leurs
// gestionnaires : le fermer ici annulerait le choix du compte avant qu'il ne
// soit transmis.
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!t) return;
  if (menuOpen && !accountMenu().contains(t) && !accountSelect().contains(t)) closeMenu();
});

document.getElementById('btn-add-account').onclick = () => post('account', { action: 'add' });
document.getElementById('btn-del-account').onclick = () => {
  const active = activeAccount();
  if (active) post('account', { action: 'remove', id: active.id });
};
// Rafraîchir : la liste des dépôts est une photo de GitHub, conservée par
// l'extension. Elle ne peut pas savoir seule qu'un dépôt a été créé, renommé ou
// supprimé depuis : ce bouton repose la question et l'extension repousse l'état.
document.getElementById('btn-refresh').onclick = () => post('refresh');
