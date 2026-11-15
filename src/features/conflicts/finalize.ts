import * as vscode from 'vscode';
import { GitService } from '../../git/gitService';
import { localHead } from '../../git/remoteHead';
import { recordOp } from '../journal';
import { continueRebase, finishMerge } from './finish';
import { ResolutionOp, StepResult } from './result';
import {
  ASK_CONTINUE_REBASE,
  ASK_FINISH_MERGE,
  doneMessage,
  LABEL_CONTINUE,
  LABEL_FINISH,
} from './texts';

/**
 * Dernière étape, toujours après confirmation explicite : terminer la fusion
 * (un commit de fusion est créé) ou continuer le rebase (le commit rejoué
 * repart). Aucune des deux n'est lancée sans que l'utilisateur l'ait choisie.
 */
export async function offerFinish(
  context: vscode.ExtensionContext,
  git: GitService,
  op: ResolutionOp
): Promise<void> {
  const label = op === 'rebase' ? LABEL_CONTINUE : LABEL_FINISH;
  const choice = await vscode.window.showWarningMessage(
    op === 'rebase' ? ASK_CONTINUE_REBASE : ASK_FINISH_MERGE,
    { modal: true },
    label
  );
  if (choice !== label) return;

  const before = await localHead(git.raw());
  const done = op === 'rebase' ? await continueRebase(git.raw()) : await finishMerge(git.raw());
  if (!done.ok) {
    await explainFailure(done);
    return;
  }
  await recordOp(context, {
    at: Date.now(),
    op,
    ok: true,
    before,
    after: await localHead(git.raw()),
    detail: `${op === 'rebase' ? 'rebase continué' : 'fusion terminée'} · ${done.detail}`,
  });
  vscode.window.showInformationMessage(doneMessage(op, done.detail));
}

/**
 * Échec : un conflit restant est une étape normale qu'on peut reprendre ici.
 * Tout le reste est une raison à lire, sans action proposée à l'aveugle.
 */
async function explainFailure(done: Extract<StepResult, { ok: false }>): Promise<void> {
  if (done.code !== 'conflicts') {
    vscode.window.showErrorMessage(done.reason);
    return;
  }
  const again = await vscode.window.showWarningMessage(done.reason, 'Résoudre maintenant');
  if (again === 'Résoudre maintenant') {
    // Rappel de la commande plutôt qu'un import croisé : flow.ts importe ce
    // module, l'inverse ferait un cycle entre les deux.
    await vscode.commands.executeCommand('githubCompanion.resolveConflicts');
  }
}
