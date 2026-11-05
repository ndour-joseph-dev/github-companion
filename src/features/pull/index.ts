import * as vscode from 'vscode';
import { GitService } from '../../git/gitService';
import { getWorkspaceRoot } from '../../core/workspace';
import { getOrPromptToken } from '../accounts';
import { handleError } from '../../core/errorHandler';
import { isHeadDetached, getRemoteUrl } from '../../git/gitGuards';
import { clearLastRemoteCheck } from '../checkUpdates';
import { withGitLock } from '../../git/gitLock';
import { localHead } from '../../git/remoteHead';
import { preflight } from '../guards';
import { recordOp } from '../journal';
import { fetchAndPull, describeStrategy } from './steps';

/** Une récupération = une action utilisateur, sous verrou. Rend `true` si le
 *  dépôt a été récupéré : le push enchaîné annonce alors ce qui reste à faire. */
export function runPull(context: vscode.ExtensionContext): Promise<boolean> {
  return withGitLock(() => pullImpl(context));
}

/**
 * Toutes les conditions d'un pull, vérifiées avant de demander le moindre
 * token : chaque refus dit quoi faire.
 */
async function ensureReady(
  context: vscode.ExtensionContext,
  root: string,
  git: GitService
): Promise<{ token: string; branch: string } | undefined> {
  if (!(await git.isRepo())) {
    vscode.window.showErrorMessage("Ce dossier n'est pas un repo Git.");
    return undefined;
  }
  if (await isHeadDetached(git.raw())) {
    vscode.window.showErrorMessage('HEAD détaché : reviens sur une branche avant.');
    return undefined;
  }
  if (!(await getRemoteUrl(git.raw(), 'origin'))) {
    vscode.window.showErrorMessage('Aucun remote "origin".');
    return undefined;
  }
  if (!(await preflight(root, git.raw(), 'pull')).ok) return undefined;

  const token = await getOrPromptToken(context);
  if (!token) {
    vscode.window.showWarningMessage('Aucun token fourni, pull annulé.');
    return undefined;
  }
  const branch = vscode.workspace
    .getConfiguration('githubCompanion')
    .get<string>('defaultBranch', 'main');
  return { token, branch };
}

async function pullImpl(context: vscode.ExtensionContext): Promise<boolean> {
  const root = getWorkspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("Ouvre d'abord un dossier de projet.");
    return false;
  }

  try {
    const git = new GitService(root);
    const ready = await ensureReady(context, root, git);
    if (!ready) return false;

    const before = await localHead(git.raw());
    const done = await fetchAndPull(git, ready.token, ready.branch);
    if (!done) return false; // dialogue fermé : le dépôt n'a pas été touché
    clearLastRemoteCheck();
    await recordOp(context, {
      at: Date.now(),
      op: 'pull',
      ok: true,
      before,
      after: await localHead(git.raw()),
      detail: `${done.behind} commit(s) reçus${done.strategy ? ` · ${done.strategy}` : ''}`,
    });

    if (!done.upstream) {
      vscode.window.showWarningMessage(
        "Aucune branche distante à récupérer. Pousse au moins une fois d'abord."
      );
      return false;
    }
    if (done.behind === 0) {
      vscode.window.showInformationMessage('Déjà à jour : rien à récupérer.');
      return true;
    }
    vscode.window.showInformationMessage(
      `Mise à jour réussie : ${done.behind} commit(s) récupéré(s) depuis le cloud` +
        `${describeStrategy(done.strategy)}.`
    );
    return true;
  } catch (err: any) {
    // Phase « fetch » : un pull ne fait que recevoir. Si le réseau lâche, rien
    // n'est parti et aucune fusion n'est appliquée à moitié.
    handleError('pull', err, 'fetch');
    return false;
  }
}
