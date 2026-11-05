import * as vscode from 'vscode';
import type { StatusResult } from 'simple-git';
import { GitService } from '../../git/gitService';
import { getWorkspaceRoot } from '../../core/workspace';
import { getOrPromptToken, confirmPushAllowed } from '../accounts';
import { handleError } from '../../core/errorHandler';
import { getLastRemoteCheck, clearLastRemoteCheck } from '../checkUpdates';
import { withGitLock } from '../../git/gitLock';
import { localHead } from '../../git/remoteHead';
import { runPull } from '../pull';
import { ensurePushReady } from './prepare';
import { confirmBehindPush, nothingToPush, finishPush } from './steps';
import { verifyBeforePush, PushVerdict } from './verify';

type PushOptions = {
  /**
   * `false` pour l'enchaînement Sync auto : il ne fait pas de fetch préalable,
   * donc aucune attente réseau ne s'ajoute à un commit. Sans cette vérification,
   * l'avertissement de retard vient du dernier « Vérifier les mises à jour ».
   */
  verify?: boolean;
};

/** Un push = une action utilisateur, sous verrou (jamais deux en parallèle). */
export async function runPush(
  context: vscode.ExtensionContext,
  options: PushOptions = {}
): Promise<void> {
  const wantPull = await withGitLock(() => pushImpl(context, options.verify !== false));
  // Hors verrou : le pull reprend le même verrou, l'appeler dedans le figerait.
  if (wantPull && (await runPull(context))) {
    // La récupération ne pousse rien, et son message parle de « mise à jour
    // réussie » : sans cette phrase, on croirait que le clic Push a abouti.
    vscode.window.showInformationMessage(
      "Récupération terminée : ton push n'est pas encore parti. Clique de nouveau sur Push."
    );
  }
}

/** Rend `true` quand le cloud a avancé : le push s'arrête, la récupération suit. */
async function pushImpl(context: vscode.ExtensionContext, verify: boolean): Promise<boolean> {
  const root = getWorkspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("Ouvre d'abord un dossier de projet.");
    return false;
  }
  const defaultBranch = vscode.workspace
    .getConfiguration('githubCompanion')
    .get<string>('defaultBranch', 'main');

  try {
    const git = new GitService(root);
    const remoteUrl = await ensurePushReady(root, git);
    if (!remoteUrl) return false;

    const status = await git.raw().status();
    const branch = status.current ?? defaultBranch;
    const before = await localHead(git.raw());

    const token = await getOrPromptToken(context);
    if (!token) {
      vscode.window.showWarningMessage('Aucun token fourni, push annulé.');
      return false;
    }
    // Filet de sécurité : le compte actif doit pouvoir pousser vers ce dépôt.
    if (!(await confirmPushAllowed(context))) {
      vscode.window.showWarningMessage('Push annulé : compte ou dépôt à vérifier.');
      return false;
    }

    const verdict = await preCheck({ verify, git, token, remoteUrl, branch, before, status });
    if (verdict.action === 'pull') return true;
    if (verdict.action === 'stop') return false;

    await send(git, token, branch);
    clearLastRemoteCheck();
    await finishPush({ context, git: git.raw(), token, branch, before, ahead: verdict.ahead });
    return false;
  } catch (err: any) {
    // Phase « push » : un envoi coupé en route a pu être reçu en partie — le
    // message ne promet donc pas que rien n'est parti.
    handleError('push', err, 'push');
    return false;
  }
}

interface PreCheckInput {
  verify: boolean;
  git: GitService;
  token: string;
  remoteUrl: string;
  branch: string;
  before?: string;
  status: StatusResult;
}

/** Ce qu'il faut savoir avant d'envoyer — et rien n'est encore envoyé ici. */
async function preCheck(input: PreCheckInput): Promise<PushVerdict> {
  if (input.verify) {
    // Le cloud est interrogé MAINTENANT : une base qui a changé depuis dix
    // minutes est vue, au lieu d'être découverte par un refus de git.
    return verifyBeforePush(input.git, input.token);
  }
  // Sync auto : aucun fetch, donc l'avertissement vient du dernier verdict
  // connu, et « rien à pousser » se prouve sur le cloud avant d'envoyer.
  const remote = getLastRemoteCheck({ remoteUrl: input.remoteUrl, head: input.before });
  const behind = remote ? remote.behind : input.status.behind;
  if (!(await confirmBehindPush(behind))) return { action: 'stop' };
  const nothing = await nothingToPush(input.git.raw(), input.token, input.branch, input.before);
  if (nothing) return { action: 'stop' };
  return { action: 'push', ahead: input.status.tracking ? input.status.ahead : 0 };
}

/** Envoi avec retour visible : sans cela, on croit que le clic n'a rien fait. */
async function send(git: GitService, token: string, branch: string): Promise<void> {
  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `Envoi vers origin/${branch}…`,
      cancellable: false,
    },
    async (progress) => {
      progress.report({ message: 'Push en cours…' });
      await git.pushWithToken(token, branch);
    }
  );
}
