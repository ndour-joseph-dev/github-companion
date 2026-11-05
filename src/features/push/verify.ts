import * as vscode from 'vscode';
import type { GitService } from '../../git/gitService';
import { fetchAndCompare, RemoteCheckResult } from '../../git/remoteCheck';
import { classifyNetworkFailure, describeNetworkFailure } from '../../core/network';

/** Ce qu'il y a à faire après avoir regardé le cloud, avant d'envoyer. */
export type PushVerdict =
  | { action: 'push'; ahead: number }
  | { action: 'pull' } // le cloud a avancé : on récupère d'abord
  | { action: 'stop' }; // message déjà affiché, rien d'autre à faire

/**
 * Regarde le cloud AVANT d'envoyer. Le fetch ne déplace que les références
 * distantes : aucun fichier local n'est lu ni modifié, cette vérification ne
 * peut donc pas créer de conflit — elle le rend visible avant qu'il n'arrive.
 *
 * Pas de réessai : si le réseau lâche, un message dit ce qui a échoué et
 * comment le régler. Réessayer sur un réseau absent ne ferait qu'attendre deux
 * fois pour le même résultat.
 */
export async function verifyBeforePush(git: GitService, token: string): Promise<PushVerdict> {
  let res: RemoteCheckResult;
  try {
    res = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'Vérification du cloud avant envoi…',
        cancellable: false,
      },
      async () => fetchAndCompare(git.net(), token)
    );
  } catch (err) {
    vscode.window.showErrorMessage(describeNetworkFailure(classifyNetworkFailure(err), err));
    return { action: 'stop' };
  }

  // Branche absente du cloud (dépôt neuf et vide) : rien à comparer, on pousse.
  if (!res.upstream) return { action: 'push', ahead: res.ahead };

  if (res.behind > 0) {
    const choice = await vscode.window.showWarningMessage(
      `Le cloud a ${res.behind} commit(s) que tu n'as pas encore. ` +
        "Récupère-les d'abord : pousser maintenant ferait diverger les deux dépôts.",
      { modal: true },
      // VS Code ajoute lui-même le bouton de fermeture du dialogue.
      "Récupérer d'abord"
    );
    return choice === "Récupérer d'abord" ? { action: 'pull' } : { action: 'stop' };
  }

  if (res.ahead === 0) {
    vscode.window.showInformationMessage(
      'Rien à pousser : ton dépôt est déjà synchronisé avec le cloud.'
    );
    return { action: 'stop' };
  }
  return { action: 'push', ahead: res.ahead };
}
