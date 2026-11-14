import { MarkerScan } from './markers';

/** Ce que veulent dire les trois marqueurs, en clair et sans jargon. */
const MARKER_GUIDE =
  'Git a inséré des marqueurs dans le fichier : « <<<<<<< » ouvre TA version ' +
  '(celle de ta branche), « ======= » sépare, « >>>>>>> » ouvre la version qui ' +
  'arrive du cloud. Garde le code que tu veux, puis SUPPRIME ces trois lignes : ' +
  'un fichier qui en garde une seule ne compile pas.';

/** Message d'entrée : quels fichiers, et quoi faire de concret. */
export function guideMessage(files: string[]): string {
  return (
    `Fusion en cours : ${files.length} fichier(s) en conflit — ${files.join(', ')}. ` +
    MARKER_GUIDE
  );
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
