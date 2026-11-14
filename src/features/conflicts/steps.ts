import * as path from 'path';
import * as vscode from 'vscode';
import { SimpleGit } from 'simple-git';
import { detectOp } from '../../git/repoState';
import { readConflicts } from './detect';
import { scanMarkers } from './markers';
import { markerRefusal } from './texts';

/** Résultat d'une étape : la raison d'un refus est destinée à l'utilisateur. */
type StepResult =
  | { ok: true; detail?: string }
  | { ok: false; code: 'markers' | 'unreadable' | 'git'; reason: string };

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
 * Termine la fusion avec le message que git a déjà préparé (MERGE_MSG) :
 * `--no-edit` n'ouvre aucun éditeur et n'invente aucun message. Refusé tant
 * qu'un fichier reste non fusionné — le commit doit décrire une résolution
 * complète, jamais un conflit à moitié réglé.
 */
export async function finishMerge(git: SimpleGit): Promise<StepResult> {
  const { op, files } = await readConflicts(git);
  if (op !== 'merge') {
    return { ok: false, code: 'git', reason: "Aucune fusion en cours : il n'y a rien à terminer." };
  }
  if (files.length > 0) {
    return {
      ok: false,
      code: 'git',
      reason:
        `${files.length} fichier(s) encore en conflit : ${files.join(', ')}. ` +
        'Résous-les d’abord.',
    };
  }
  try {
    await git.raw(['commit', '--no-edit']);
    if (await detectOp(git)) {
      return {
        ok: false,
        code: 'git',
        reason: 'La fusion est toujours en cours après le commit : vérifie avec git status.',
      };
    }
    return { ok: true, detail: (await git.raw(['rev-parse', '--short', 'HEAD'])).trim() };
  } catch (err: any) {
    const detail = err?.message ?? err;
    return { ok: false, code: 'git', reason: `Le commit de fusion a échoué : ${detail}` };
  }
}

/** Ouvre les fichiers en conflit dans l'éditeur (aucune modification écrite). */
export async function openConflicts(root: string, files: string[]): Promise<number> {
  for (const file of files) {
    await vscode.env.openExternal(vscode.Uri.file(path.join(root, file)));
  }
  return files.length;
}
