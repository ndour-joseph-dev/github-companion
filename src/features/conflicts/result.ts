/**
 * Les deux opérations que la résolution guidée sait terminer. Elles diffèrent
 * sur la fin (commit de fusion vs rejeu du commit suivant) et sur le sens des
 * marqueurs, donc ce type circule de la détection jusqu'aux textes.
 */
export type ResolutionOp = 'merge' | 'rebase';

/**
 * Résultat d'une étape de résolution. La raison d'un refus est écrite pour
 * l'utilisateur : elle est affichée telle quelle, avec les lignes fautives.
 */
export type StepResult =
  | { ok: true; detail?: string }
  | {
      ok: false;
      /** markers : marqueurs restants · conflicts : conflit encore ouvert · git : git a refusé. */
      code: 'markers' | 'unreadable' | 'conflicts' | 'git';
      reason: string;
    };
