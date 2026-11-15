import * as vscode from 'vscode';
import { redact } from '../../core/sanitize';
import { getWorkspaceRoot } from '../../core/workspace';
import { GitService } from '../../git/gitService';
import { withGitLock } from '../../git/gitLock';
import { advice, OpKind } from '../../git/repoState';
import { readConflicts } from './detect';
import { offerFinish } from './finalize';
import { offerResolution } from './flow';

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
    const op = report.op;

    // Fusion et rebase se terminent différemment (commit de fusion vs rejeu du
    // commit suivant) : le chemin est choisi une seule fois, ici.
    if (op === 'merge' || op === 'rebase') {
      if (report.files.length === 0) await offerFinish(context, git, op);
      else await offerResolution(context, git, root, report);
      return;
    }
    explainNothing(op, report.files);
  } catch (err: any) {
    vscode.window.showErrorMessage(`Résolution impossible : ${redact(err?.message ?? err)}`);
  }
}

/** Pourquoi il n'y a rien à résoudre ici, et quoi faire à la place. */
function explainNothing(op: OpKind | undefined, files: string[]): void {
  if (op) {
    const a = advice(op);
    vscode.window.showWarningMessage(
      `${a.label} : ${a.advice} La résolution guidée couvre les fusions et les rebases.`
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
  vscode.window.showInformationMessage(
    'Aucun conflit à résoudre : aucune fusion ni rebase en cours.'
  );
}
