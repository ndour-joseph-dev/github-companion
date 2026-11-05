import * as vscode from 'vscode';
import { GitService } from '../../git/gitService';
import { isHeadDetached, hasNoCommitsYet, getRemoteUrl } from '../../git/gitGuards';
import { preflight } from '../guards';

/**
 * Toutes les conditions d'un push, vérifiées AVANT de demander le moindre
 * token et avant la moindre requête réseau : chaque refus dit quoi faire.
 * Rend l'URL du remote quand tout est réuni, `undefined` dès qu'un refus a
 * été expliqué à l'utilisateur.
 */
export async function ensurePushReady(
  root: string,
  git: GitService
): Promise<string | undefined> {
  if (!(await git.isRepo())) {
    vscode.window.showErrorMessage("Ce dossier n'est pas encore un repo Git.");
    return undefined;
  }
  if (await isHeadDetached(git.raw())) {
    vscode.window.showErrorMessage('HEAD détaché : reviens sur une branche avant de pousser.');
    return undefined;
  }
  if (await hasNoCommitsYet(git.raw())) {
    vscode.window.showErrorMessage('Aucun commit local. Fais d\'abord un "Commit local".');
    return undefined;
  }

  const remoteUrl = await getRemoteUrl(git.raw(), 'origin');
  if (!remoteUrl) {
    vscode.window.showErrorMessage(
      'Aucun remote "origin". Utilise "Créer un repo GitHub" d\'abord.'
    );
    return undefined;
  }

  const pf = await preflight(root, git.raw(), 'push');
  if (!pf.ok) return undefined;
  return remoteUrl;
}
