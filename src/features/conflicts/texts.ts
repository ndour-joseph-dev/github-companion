import { MarkerScan } from './markers';
import { ResolutionOp } from './result';

/** La consigne commune : sans elle, les marqueurs restent dans le fichier. */
const SUPPRESS =
  'Garde le code que tu veux, puis SUPPRIME ces trois lignes : un fichier qui en ' +
  'garde une seule ne compile pas.';

const MERGE_GUIDE =
  'Git a inséré des marqueurs dans le fichier : « <<<<<<< » ouvre TA version ' +
  '(celle de ta branche), « ======= » sépare, « >>>>>>> » ouvre la version qui ' +
  'arrive du cloud. ' +
  SUPPRESS;

/**
 * Un rebase inverse les deux côtés : HEAD est la branche d'arrivée, et la partie
 * basse est ton commit rejoué. Expliquer la fusion avec les mots du merge
 * enverrait l'utilisateur garder la mauvaise version.
 */
const REBASE_GUIDE =
  'Dans un rebase, git rejoue tes commits un par un sur la branche d’arrivée : les ' +
  'marqueurs sont donc inversés par rapport à une fusion. « <<<<<<< » ouvre la ' +
  'version DÉJÀ EN PLACE (la branche d’arrivée), « ======= » sépare, « >>>>>>> » ' +
  'ouvre TON commit en cours de rejeu. ' +
  SUPPRESS;

/** Message d'entrée : quels fichiers, et quoi faire de concret. */
export function guideMessage(files: string[], op: ResolutionOp): string {
  const label = op === 'rebase' ? 'Rebase en cours' : 'Fusion en cours';
  const guide = op === 'rebase' ? REBASE_GUIDE : MERGE_GUIDE;
  return `${label} : ${files.length} fichier(s) en conflit — ${files.join(', ')}. ${guide}`;
}

/** Refus d'un `git add` tant que des marqueurs subsistent, avec leurs lignes. */
export function markerRefusal(file: string, scan: MarkerScan): string {
  const shown = scan.lines.slice(0, 8).join(', ');
  const rest = scan.lines.length > 8 ? '…' : '';
  return (
    `${file} contient encore des marqueurs de conflit (ligne(s) ${shown}${rest}). ` +
    'Supprime <<<<<<<, ======= et >>>>>>>, puis réessaie.'
  );
}

/** Ce qu'il reste à faire après une résolution partielle. */
export function remainingMessage(file: string, files: string[]): string {
  return (
    `${file} marqué résolu (git add). Il reste ${files.length} fichier(s) en ` +
    `conflit : ${files.join(', ')}.`
  );
}

/** Conflit encore ouvert alors qu'on demande à terminer : rien n'est commité. */
export function unresolved(files: string[]): string {
  return (
    `${files.length} fichier(s) encore en conflit : ${files.join(', ')}. ` + 'Résous-les d’abord.'
  );
}

/** Après un `--continue` : git s'est arrêté sur le commit suivant, c'est normal. */
export function rebaseMore(files: string[]): string {
  return (
    `Commit suivant en conflit : ${files.join(', ')}. ` +
    'C’est le fonctionnement d’un rebase : résous-les, puis continue à nouveau.'
  );
}

/** Le rebase est toujours en cours alors qu'il ne reste aucun conflit. */
export function rebaseStuck(error?: string): string {
  return (
    'Le rebase est toujours en cours et git a refusé de continuer' +
    (error ? ` : ${error}` : '.') +
    ' Vérifie « git status » : « git rebase --skip » abandonne le commit en cours, ' +
    '« git rebase --abort » annule tout le rebase.'
  );
}

/** Question posée avant l'étape finale (le libellé sert aussi de réponse). */
export const ASK_FINISH_MERGE =
  'Tous les conflits sont résolus. Terminer la fusion ? Le commit de fusion sera créé ' +
  'avec le message que git a préparé.';
export const ASK_CONTINUE_REBASE =
  'Tous les conflits sont résolus. Continuer le rebase ? Tes commits sont rejoués un ' +
  'par un : un conflit peut réapparaître sur les suivants.';
export const LABEL_FINISH = 'Terminer la fusion';
export const LABEL_CONTINUE = 'Continuer le rebase';

/** Résultat final, avec la conséquence à connaître pour le push. */
export function doneMessage(op: ResolutionOp, detail?: string): string {
  if (op === 'rebase') {
    return (
      `Rebase terminé : commit ${detail}. Si la branche était déjà publiée, son ` +
      'historique a changé : un push ordinaire sera refusé par git.'
    );
  }
  return `Fusion terminée : commit ${detail}. Tu peux pousser ta branche.`;
}
