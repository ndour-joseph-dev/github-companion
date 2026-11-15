import * as path from 'path';
import * as vscode from 'vscode';
import { SimpleGit } from 'simple-git';
import { scanMarkers } from './markers';
import { StepResult } from './result';
import { markerRefusal } from './texts';

interface ResolveInput {
  root: string;
  file: string;
  /** Marquer résolu sans pouvoir vérifier le contenu (choix explicite). */
  force?: boolean;
}

/**
 * `git add` sur un fichier de conflit = « je considère ce fichier résolu ».
 * On refuse donc tant que des marqueurs subsistent : les commiter casserait
 * le code, exactement ce que l'extension doit empêcher.
 */
export async function markResolved(git: SimpleGit, input: ResolveInput): Promise<StepResult> {
  const scan = scanMarkers(input.root, input.file);
  if (scan.blocks > 0) {
    return { ok: false, code: 'markers', reason: markerRefusal(input.file, scan) };
  }
  if (scan.skipped && !input.force) {
    return {
      ok: false,
      code: 'unreadable',
      reason: `${input.file} : ${scan.skipped} — vérifie son contenu avant de le marquer résolu.`,
    };
  }
  try {
    await git.add([input.file]);
    return { ok: true, detail: input.file };
  } catch (err: any) {
    const detail = err?.message ?? err;
    return { ok: false, code: 'git', reason: `git add a échoué sur ${input.file} : ${detail}` };
  }
}

/**
 * Ouvre les fichiers en conflit dans l'éditeur (aucune modification écrite).
 */
export async function openConflicts(root: string, files: string[]): Promise<number> {
  for (const file of files) {
    await vscode.env.openExternal(vscode.Uri.file(path.join(root, file)));
  }
  return files.length;
}
