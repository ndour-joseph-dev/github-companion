import * as vscode from 'vscode';
import { fetchAndCompare } from '../../git/remoteCheck';
import type { GitService } from '../../git/gitService';

/** Comment réconcilier deux historiques divergents (git refuse de choisir). */
type PullStrategy = 'merge' | 'rebase';

/** Ce que la récupération a réellement fait, pour le journal et le message. */
interface PullOutcome {
  behind: number;
  upstream: boolean;
  strategy?: PullStrategy;
}

/**
 * Un simple retard se rattrape en avance rapide : aucun choix à faire. C'est la
 * présence de commits locaux EN PLUS du retard qui rend les branches
 * divergentes — état où `git pull` échoue tant que la stratégie n'est pas dite.
 */
function planPull(behind: number, ahead: number): 'up-to-date' | 'fast-forward' | 'diverged' {
  if (behind <= 0) return 'up-to-date';
  return ahead > 0 ? 'diverged' : 'fast-forward';
}

/**
 * Demande comment réconcilier, sans jamais décider à la place de l'utilisateur :
 * fusionner laisse un commit de fusion, rebaser réécrit les identifiants locaux.
 * Fermer le dialogue annule (VS Code renvoie `undefined`).
 */
async function chooseDivergenceStrategy(
  behind: number,
  ahead: number
): Promise<PullStrategy | undefined> {
  const choice = await vscode.window.showWarningMessage(
    `Divergence : ${behind} commit(s) à récupérer depuis le cloud, ` +
      `${ahead} commit(s) local(aux) à conserver. Git ne peut pas réconcilier seul.`,
    { modal: true },
    // VS Code ajoute lui-même le bouton de fermeture du dialogue.
    'Rebaser mes commits',
    'Fusionner'
  );
  if (choice === 'Rebaser mes commits') return 'rebase';
  if (choice === 'Fusionner') return 'merge';
  return undefined;
}

/** Fin de phrase disant ce qui vient de se passer (vide en avance rapide). */
export function describeStrategy(strategy: PullStrategy | undefined): string {
  if (strategy === 'rebase') return ' — tes commits locaux rejoués par-dessus';
  if (strategy === 'merge') return ' — fusion avec tes commits locaux';
  return '';
}

/**
 * Récupère les commits distants. Devant des branches divergentes, demande
 * d'abord comment réconcilier : tant que la stratégie n'est pas dite, git
 * refuse. Rend `undefined` si l'utilisateur ferme le dialogue — le dépôt est
 * alors intact, rien n'a été lancé.
 */
export async function fetchAndPull(
  git: GitService,
  token: string,
  branch: string
): Promise<PullOutcome | undefined> {
  const result = await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: 'Synchronisation avec le cloud…',
      cancellable: false,
    },
    async (progress) => {
      progress.report({ message: 'Récupération des références distantes…' });
      // `net()` borne cette lecture : un réseau muet rend la main au lieu de
      // laisser le bouton figé. Le transfert qui suit garde son instance
      // normale — une grosse récupération est lente à juste titre.
      return fetchAndCompare(git.net(), token);
    }
  );

  let strategy: PullStrategy | undefined;
  if (result.upstream && planPull(result.behind, result.ahead) === 'diverged') {
    strategy = await chooseDivergenceStrategy(result.behind, result.ahead);
    if (!strategy) {
      vscode.window.showInformationMessage(
        "Rien n'a été modifié : récupération annulée (branches divergentes)."
      );
      return undefined;
    }
  }

  if (result.upstream && result.behind > 0) {
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Récupération de ${result.behind} commit(s)…`,
        cancellable: false,
      },
      async () => {
        await git.pullWithToken(token, branch, strategy);
      }
    );
  }
  return { behind: result.behind, upstream: !!result.upstream, strategy };
}
