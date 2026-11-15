import { SimpleGit } from 'simple-git';
import { redact } from '../../core/sanitize';
import { detectOp } from '../../git/repoState';
import { readConflicts } from './detect';
import { StepResult } from './result';
import { rebaseMore, rebaseStuck, unresolved } from './texts';

/** Le SHA court suffit : il ne sert qu'à désigner le commit dans un message. */
async function shortHead(git: SimpleGit): Promise<string> {
  return (await git.raw(['rev-parse', '--short', 'HEAD'])).trim();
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
  if (files.length > 0) return { ok: false, code: 'conflicts', reason: unresolved(files) };
  try {
    await git.raw(['commit', '--no-edit']);
    if (await detectOp(git)) {
      return {
        ok: false,
        code: 'git',
        reason: 'La fusion est toujours en cours après le commit : vérifie avec git status.',
      };
    }
    return { ok: true, detail: await shortHead(git) };
  } catch (err: any) {
    return { ok: false, code: 'git', reason: `Le commit de fusion a échoué : ${redact(err?.message ?? err)}` };
  }
}

/**
 * Rejoue le commit en cours d'un rebase. Ce n'est PAS la fin du rebase : git
 * peut s'arrêter au commit suivant.
 *
 * `rebase --continue` ouvre un éditeur sur le message, et simple-git interdit
 * d'en configurer un (protection contre l'exécution arbitraire). On crée donc
 * le commit tel que git l'a préparé : la continuation n'a plus rien à éditer.
 * Si l'index est identique à HEAD, ce commit est refusé — git abandonne alors
 * le commit vide, exactement comme avec un `--continue` classique.
 */
export async function continueRebase(git: SimpleGit): Promise<StepResult> {
  const { op, files } = await readConflicts(git);
  if (op !== 'rebase') {
    return { ok: false, code: 'git', reason: "Aucun rebase en cours : il n'y a rien à continuer." };
  }
  if (files.length > 0) return { ok: false, code: 'conflicts', reason: unresolved(files) };

  let failure: string | undefined;
  await git.raw(['commit', '--no-edit']).catch(() => {});
  try {
    await git.raw(['rebase', '--continue']);
  } catch (err: any) {
    failure = redact(err?.message ?? String(err));
  }

  // L'état réel de git tranche, jamais le texte de l'erreur : un rebase peut
  // s'arrêter sur le commit suivant, et c'est un fonctionnement normal.
  const after = await readConflicts(git);
  if (after.op === 'rebase') {
    if (after.files.length > 0) {
      return { ok: false, code: 'conflicts', reason: rebaseMore(after.files) };
    }
    return { ok: false, code: 'git', reason: rebaseStuck(failure) };
  }
  if (failure) return { ok: false, code: 'git', reason: `Le rebase a échoué : ${failure}` };
  return { ok: true, detail: await shortHead(git) };
}
