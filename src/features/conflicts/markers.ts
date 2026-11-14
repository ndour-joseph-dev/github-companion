import * as fs from 'fs';
import * as path from 'path';

/** Au-delà de cette taille, on ne lit pas : on ne prétend pas avoir vérifié. */
const MAX_BYTES = 2 * 1024 * 1024;

const DEBUT = /^<<<<<<<(\s|$)/;
const SEPARATEUR = /^=======\s*$/;
const FIN = /^>>>>>>>(\s|$)/;

export interface MarkerScan {
  /** Lignes de début ou de fin trouvées : 0 = aucun marqueur de conflit. */
  blocks: number;
  /** Toutes les lignes de marqueurs (1-based), séparateurs compris. */
  lines: number[];
  /** Pourquoi le contenu n'a pas pu être lu : `blocks: 0` n'est pas une preuve. */
  skipped?: string;
}

/**
 * Cherche les marqueurs laissés par git. Un `=======` seul ne suffit pas à
 * conclure — c'est aussi un titre Markdown valide ; seuls `<<<<<<<` et
 * `>>>>>>>` signalent un conflit qui n'a pas été résolu.
 */
function scanText(content: string): MarkerScan {
  const lines: number[] = [];
  let blocks = 0;
  content.split('\n').forEach((line, index) => {
    if (DEBUT.test(line) || FIN.test(line)) {
      blocks++;
      lines.push(index + 1);
    } else if (SEPARATEUR.test(line)) {
      lines.push(index + 1);
    }
  });
  return { blocks, lines };
}

/** Même analyse, depuis le disque, avec les cas où lire serait trompeur. */
export function scanMarkers(root: string, rel: string): MarkerScan {
  const abs = path.join(root, rel);
  try {
    const stat = fs.statSync(abs);
    if (!stat.isFile()) return { blocks: 0, lines: [], skipped: 'ce n’est pas un fichier' };
    if (stat.size > MAX_BYTES) return { blocks: 0, lines: [], skipped: 'fichier trop volumineux' };
    const content = fs.readFileSync(abs, 'utf8');
    if (content.includes('\0')) return { blocks: 0, lines: [], skipped: 'fichier binaire' };
    return scanText(content);
  } catch {
    return { blocks: 0, lines: [], skipped: 'fichier illisible' };
  }
}
