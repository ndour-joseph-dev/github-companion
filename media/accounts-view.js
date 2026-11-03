// Rendu de la barre de comptes : sélecteur maison, état du compte actif et
// liste des options. Extrait de accounts.js pour rester sous le plafond de
// 200 lignes. Dépend de esc()/row() (status.js) et de renderRepoList()
// (repo-list.js), chargés avec lui dans le panneau.

function accountSelect() {
  return document.getElementById('account-select');
}
function accountMenu() {
  return document.getElementById('account-menu');
}

/** Compte sélectionné (celui que l'extension annonce comme actif). */
function activeAccount() {
  return (
    accountList.find(function (a) {
      return a.active;
    }) || accountList[0]
  );
}

/** Options rendues dans le menu (une <li> par compte). */
function accountOptions() {
  return Array.prototype.slice.call(accountMenu().children || []);
}

/** Libellé d'un compte : nom + nombre de dépôts quand il est connu. */
function accountLabel(a) {
  if (!a) return 'Aucun compte';
  const name = a.login || 'Compte sans nom';
  return typeof a.repoCount === 'number' ? name + ' · ' + a.repoCount + ' dépôt(s)' : name;
}

/** Échappement sûr en contexte attribut (guillemets compris). */
function attr(s) {
  return esc(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Diagnostic des comptes envoyé par l'extension (réseau, token refusé…) :
 * une liste vide serait trompeuse, l'échec s'affiche donc ici.
 */
function renderNotice(text) {
  document.getElementById('account-status').innerHTML = row(
    'Comptes',
    esc(text || 'indisponibles'),
    'danger'
  );
  // Les dépôts viennent du profil du compte : la panne les rend douteux aussi.
  renderRepoList(true);
}

/** État du compte sélectionné : nom, page GitHub, nombre de dépôts. */
function renderAccountStatus() {
  const el = document.getElementById('account-status');
  const active = activeAccount();
  if (!active) {
    el.innerHTML = '';
    return;
  }

  const lines = [row('Actif', esc(active.login || 'Compte sans nom'))];
  if (active.htmlUrl) {
    lines.push(
      row(
        'Profil',
        '<a class="status-link account-link" data-url="' +
          attr(active.htmlUrl) +
          '">Voir le profil ↗</a>'
      )
    );
  }
  if (typeof active.repoCount === 'number') {
    lines.push(row('Repos', String(active.repoCount)));
  }
  el.innerHTML = lines.join('');
  el.querySelectorAll('.account-link').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      post('openExternal', { url: a.dataset.url });
    });
  });
}


function renderAccounts(list) {
  accountList = list || [];
  closeMenu();
  const toggle = accountSelect();
  const active = activeAccount();
  document.getElementById('account-current').textContent = accountLabel(active);
  toggle.disabled = accountList.length === 0;
  toggle.title = active
    ? 'Compte GitHub actif : ' + accountLabel(active)
    : 'Aucun compte — clique sur « Ajouter un compte »';
  accountMenu().innerHTML = accountList
    .map(function (a, i) {
      const label = accountLabel(a);
      return (
        '<li id="account-option-' +
        i +
        '" class="dropdown-item" role="option" data-id="' +
        attr(a.id) +
        '"' +
        (a.active ? ' aria-selected="true"' : '') +
        ' title="' +
        attr(label) +
        '">' +
        esc(label) +
        '</li>'
      );
    })
    .join('');
  accountOptions().forEach(function (el) {
    el.onclick = () => switchTo(el.dataset.id);
  });
  renderAccountStatus();
  renderRepoList();
}

accountSelect().onclick = () => toggleMenu();
accountSelect().onkeydown = (e) => {
  const key = e.key;
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    e.preventDefault();
    if (menuOpen) highlight(menuIndex + (key === 'ArrowDown' ? 1 : -1));
    else openMenu();
  } else if (key === 'Home' || key === 'End') {
    if (!menuOpen) return;
    e.preventDefault();
    highlight(key === 'Home' ? 0 : accountOptions().length - 1);
  } else if (key === 'Enter' || key === ' ') {
    e.preventDefault();
    if (!menuOpen) {
      openMenu();
      return;
    }
    const options = accountOptions();
    if (options[menuIndex]) switchTo(options[menuIndex].dataset.id);
  } else if (key === 'Escape' || key === 'Tab') {
    closeMenu();
  }
};