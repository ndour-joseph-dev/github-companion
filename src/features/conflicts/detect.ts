import { SimpleGit } from 'simple-git';
import { detectOp, OpKind } from '../../git/repoState';

/** Ce qu'une résolution doit savoir : où en est git, et ce qui reste à faire. */
export interface ConflictReport {
  /** Opération interrompue (une fusion laisse MERGE_HEAD). */
  op?: OpKind;
  /** Fichiers non fusionnés dans l'index, chemins relatifs au dépôt. */
  files: string[];
}

/**
 * Lit les conflits sans rien modifier. `--diff-filter=U` ne sort que les
 * entrées non fusionnées de l'index (les « UU », « AA », « DU » de git
 * status) et `-z` évite de couper un nom de fichier contenant une espace.
 */
export async function readConflicts(git: SimpleGit): Promise<ConflictReport> {
  const op = await detectOp(git);
  try {
    const out = await git.raw(['diff', '--name-only', '--diff-filter=U', '-z']);
    return { op, files: out.split('\0').map((s) => s.trim()).filter(Boolean) };
  } catch {
    return { op, files: [] };
  }
}
