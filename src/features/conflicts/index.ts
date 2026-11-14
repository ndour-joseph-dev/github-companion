import * as vscode from 'vscode';
import { redact } from '../../core/sanitize';
import { getWorkspaceRoot } from '../../core/workspace';
import { GitService } from '../../git/gitService';
import { withGitLock } from '../../git/gitLock';
import { advice, OpKind } from '../../git/repoState';
import { readConflicts } from './detect';
import { offerFinish, offerResolution } from './flow';

/** Une résolution = une action utilisateur, sous verrou Git comme les autres. */
export function runResolveConflicts(context: vscode.ExtensionContext): Promise<void> {
  return withGitLock(() => resolveImpl(context));
}

async function resolveImpl(context: vscode.ExtensionContext): Promise<void> {
  const root = getWorkspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("Ouvre d'abord un dossier de projet.");
    return;
  }
  const git = new GitService(root);
  try {
    if (!(await git.isRepo())) {
      vscode.window.showErrorMessage("Ce dossier n'est pas un repo Git.");
      return;
    }
    const report = await readConflicts(git.raw());

    if (report.op !== 'merge') {
      explainNoMerge(report.op, report.files);
      return;
    }
    if (report.files.length === 0) {
      await offerFinish(context, git);
      return;
    }
    await offerResolution(context, git, root, report.files);
  } catch (err: any) {
    vscode.window.showErrorMessage(`Résolution impossible : ${redact(err?.message ?? err)}`);
  }
}

/** Pourquoi il n'y a rien à résoudre ici, et quoi faire à la place. */
function explainNoMerge(op: OpKind | undefined, files: string[]): void {
  if (op) {
    const a = advice(op);
    vscode.window.showWarningMessage(
      `${a.label} : ${a.advice} La résolution guidée couvre les fusions pour l'instant.`
    );
    return;
  }
  if (files.length > 0) {
    vscode.window.showWarningMessage(
      `${files.length} fichier(s) non fusionné(s) sans opération en cours : ` +
        `${files.join(', ')}. Termine ou annule l’opération d’origine dans git.`
    );
    return;
  }
  vscode.window.showInformationMessage('Aucune fusion en cours : aucun conflit à résoudre.');
}
