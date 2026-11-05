import { redact } from './sanitize';
import type { NetworkFailure, NetworkPhase } from './network';

/**
 * Ce qu'on a le droit d'affirmer sur l'envoi, selon le moment où le réseau a
 * lâché. Une vérification ne lit que des références distantes : rien n'a pu
 * partir. Un push interrompu en cours de transfert, lui, a peut-être été reçu
 * en partie par GitHub — l'affirmer dans un sens ou dans l'autre serait un
 * mensonge, et c'est justement ce que l'utilisateur veut savoir.
 */
export function finalWord(phase: NetworkPhase, failure: NetworkFailure): string {
  if (phase === 'fetch') return " Rien n'a été envoyé ni modifié.";
  if (failure === 'offline' || failure === 'auth') {
    // Refusé avant le moindre octet : le serveur n'a rien reçu.
    return " Rien n'est parti vers GitHub ; ton dépôt local est intact.";
  }
  return " Ton dépôt local est intact, mais GitHub a peut-être reçu une partie de " +
    "l'envoi : vérifie le dépôt sur GitHub avant de réessayer.";
}

export const AUTH_TEXT =
  'Le token GitHub est invalide ou expiré : renouvelle-le avec ' +
  '« Configurer le token GitHub », puis réessaie.';

export const OFFLINE_TEXT =
  'Impossible de joindre GitHub : vérifie ta connexion Internet, puis réessaie.';

export const TIMEOUT_TEXT =
  "GitHub n'a pas répondu à temps (réseau trop lent ou bloqué). Réessaie dans un instant.";

/** Cause inconnue : on cite ce que git a dit — secret masqué, longueur bornée. */
export function unknownCause(err: unknown): string {
  return redact(
    (err as { message?: string } | undefined)?.message ?? String(err ?? ''),
    'une commande distante'
  ).slice(0, 200);
}
