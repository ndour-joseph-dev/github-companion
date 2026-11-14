import * as vscode from 'vscode';
import { GitService } from '../../git/gitService';
import { localHead } from '../../git/remoteHead';
import { recordOp } from '../journal';
import { readConflicts } from './detect';
import { finishMerge, markResolved, openConflicts } from './steps';
import { guideMessage, remainingMessage } from './texts';

/** Guide affiché quand des conflits restent : ouvrir, ou marquer résolu. */
export async function offerResolution(
  context: vscode.ExtensionContext,
  git: GitService,
  root: string,
  files: string[]
): Promise<void> {
  const choice = await vscode.window.showWarningMessage(
    guideMessage(files),
    { modal: true },
    'Ouvrir les fichiers',
    'Marquer résolu…'
  );
  if (choice === 'Ouvrir les fichiers') {
    const count = await openConflicts(root, files);
    vscode.window.showInformationMessage(
      `${count} fichier(s) ouvert(s). Supprime les marqueurs, enregistre, puis relance ` +
        '« Résoudre les conflits de fusion » pour marquer le fichier résolu.'
    );
    return;
  }
  if (choice === 'Marquer résolu…') await pickAndMark(context, git, root, files);
}

/** Choix du fichier à marquer ; `git add` seulement si le contenu est propre. */
async function pickAndMark(
  context: vscode.ExtensionContext,
  git: GitService,
  root: string,
  files: string[]
): Promise<void> {
  const picked = await vscode.window.showQuickPick(files, {
    title: 'Quel fichier as-tu résolu ?',
    placeHolder: 'Il sera ajouté à l’index (git add)',
  });
  if (!picked) return;

  let result = await markResolved(git.raw(), { root, file: picked });
  if (!result.ok && result.code === 'unreadable') {
    const choice = await vscode.window.showWarningMessage(
      result.reason,
      { modal: true },
      'Marquer quand même'
    );
    if (choice !== 'Marquer quand même') return;
    result = await markResolved(git.raw(), { root, file: picked, force: true });
  }
  if (!result.ok) {
    vscode.window.showWarningMessage(result.reason);
    return;
  }

  const remaining = await readConflicts(git.raw());
  if (remaining.files.length > 0) {
    vscode.window.showInformationMessage(remainingMessage(picked, remaining.files));
    return;
  }
  await offerFinish(context, git);
}

/** Dernière étape : le commit de fusion, après confirmation explicite. */
export async function offerFinish(
  context: vscode.ExtensionContext,
  git: GitService
): Promise<void> {
  const choice = await vscode.window.showWarningMessage(
    'Tous les conflits sont résolus. Terminer la fusion ? Le commit de fusion sera créé ' +
      'avec le message que git a préparé.',
    { modal: true },
    'Terminer la fusion'
  );
  if (choice !== 'Terminer la fusion') return;

  const before = await localHead(git.raw());
  const done = await finishMerge(git.raw());
  if (!done.ok) {
    vscode.window.showErrorMessage(done.reason);
    return;
  }
  await recordOp(context, {
    at: Date.now(),
    op: 'merge',
    ok: true,
    before,
    after: await localHead(git.raw()),
    detail: `fusion terminée · ${done.detail}`,
  });
  vscode.window.showInformationMessage(
    `Fusion terminée : commit ${done.detail}. Tu peux pousser ta branche.`
  );
}
