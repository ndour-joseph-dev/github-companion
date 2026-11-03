// Liste des dépôts du compte actif, en LECTURE SEULE : aucune entrée n'est
// cliquable, rien n'est transmis à l'extension (il n'y a pas de « dépôt actif »
// à choisir — c'est le dossier ouvert qui décide, via son remote). Extrait de
// accounts.js pour rester sous le plafond de 200 lignes.
// Dépend de post() (panel.js), esc() (status.js) et attr() (accounts.js).

let repoMenuOpen = false;

function repoSelect() {
  return document.getElementById('repo-select');
}
function repoMenu() {
  return document.getElementById('repo-menu');
}
/** Entrées <li> de la liste des dépôts. */
function repoOptions() {
  return Array.prototype.slice.call(repoMenu().children || []);
}

/** Dépôt du dossier ouvert, tel que mémorisé par l'état (status.js). */
function currentRepoName() {
  const s = vscode.getState ? vscode.getState() : null;
  const repo = s && s.status && s.status.data ? s.status.data.repo : null;
  return repo && repo.fullName ? String(repo.fullName) : '';
}

/** Libellé du bouton : ce que l'on peut réellement consulter. */
function repoLabel(active) {
  if (!active) return 'Aucun dépôt';
  const repos = active.repos;
  if (repos && repos.length > 0) return repos.length + ' dépôt(s)';
  if (repos) return 'Aucun dépôt'; // liste reçue, mais réellement vide
  return typeof active.repoCount === 'number'
    ? active.repoCount + ' dépôt(s) — liste indisponible'
    : 'Liste des dépôts indisponible';
}

/**
 * Repeint la liste des dépôts du compte actif. `unavailable` signale une panne
 * du profil côté extension : on ne montre alors ni liste ni compteur périmés.
 */
function renderRepoList(unavailable) {
  const toggle = repoSelect();
  const active = activeAccount();
  const repos = !unavailable && active && active.repos ? active.repos : [];
  document.getElementById('repo-current').textContent = unavailable
    ? 'Liste indisponible'
    : repoLabel(active);
  toggle.disabled = repos.length === 0;
  toggle.title = repos.length
    ? 'Dépôts du compte actif — clique pour voir la liste'
    : 'Liste des dépôts indisponible (compte non résolu ou hors ligne)';
  // Le dépôt du dossier ouvert est signalé : la liste sert à vérifier la
  // correspondance avec le compte actif.
  const current = currentRepoName().toLowerCase();
  repoMenu().innerHTML = repos
    .map(function (name, i) {
      const here = current && String(name).toLowerCase() === current;
      const label = name + (here ? ' · dossier ouvert' : '');
      return (
        '<li id="repo-option-' +
        i +
        '" class="dropdown-item" role="option" title="' +
        attr(label) +
        '">' +
        esc(label) +
        '</li>'
      );
    })
    .join('');
  if (toggle.disabled && repoMenuOpen) closeRepoMenu();
}

function openRepoMenu() {
  const toggle = repoSelect();
  if (toggle.disabled || repoOptions().length === 0) return;
  repoMenuOpen = true;
  repoMenu().hidden = false;
  toggle.setAttribute('aria-expanded', 'true');
}

function closeRepoMenu() {
  if (!repoMenuOpen) return;
  repoMenuOpen = false;
  repoMenu().hidden = true;
  repoSelect().setAttribute('aria-expanded', 'false');
}

function toggleRepoMenu() {
  if (repoMenuOpen) closeRepoMenu();
  else openRepoMenu();
}

// Clic ailleurs que dans la liste ou sur son bouton : elle se referme.
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!t) return;
  if (repoMenuOpen && !repoMenu().contains(t) && !repoSelect().contains(t)) closeRepoMenu();
});

// Le bouton ouvre/ferme la liste (aucune sélection possible).
repoSelect().onclick = () => toggleRepoMenu();
repoSelect().onkeydown = (e) => {
  if (e.key === 'Escape' || e.key === 'Tab') closeRepoMenu();
  else if ((e.key === 'Enter' || e.key === ' ') && !repoMenuOpen) {
    e.preventDefault();
    openRepoMenu();
  }
};
