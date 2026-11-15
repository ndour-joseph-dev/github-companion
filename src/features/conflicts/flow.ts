import * as vscode from 'vscode';
import { GitService } from '../../git/gitService';
import { ConflictReport, readConflicts } from './detect';
import { offerFinish } from './finalize';
import { ResolutionOp } from './result';
import { markResolved, openConflicts } from './steps';
import { guideMessage, remainingMessage } from './texts';

/** Guide affiché quand des conflits restent : ouvrir, ou marquer résolu. */
export async function offerResolution(
  context: vscode.ExtensionContext,
  git: GitService,
  root: string,
  report: ConflictReport
): Promise<void> {
  const op: ResolutionOp = report.op === 'rebase' ? 'rebase' : 'merge';
  const choice = await vscode.window.showWarningMessage(
    guideMessage(report.files, op),
    { modal: true },
    'Ouvrir les fichiers',
    'Marquer résolu…'
  );
  if (choice === 'Ouvrir les fichiers') {
    const count = await openConflicts(root, report.files);
    vscode.window.showInformationMessage(
      `${count} fichier(s) ouvert(s). Supprime les marqueurs, enregistre, puis relance ` +
        'la commande pour marquer le fichier résolu.'
    );
    return;
  }
  if (choice === 'Marquer résolu…') await pickAndMark(context, git, root, report.files, op);
}

/** Choix du fichier à marquer ; `git add` seulement si le contenu est propre. */
async function pickAndMark(
  context: vscode.ExtensionContext,
  git: GitService,
  root: string,
  files: string[],
  op: ResolutionOp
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
  await offerFinish(context, git, op);
}
