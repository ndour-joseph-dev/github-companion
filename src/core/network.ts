import { AUTH_TEXT, finalWord, OFFLINE_TEXT, TIMEOUT_TEXT, unknownCause } from './networkTexts';

/**
 * Ce qui a empêché une commande distante d'aboutir. La distinction n'est pas
 * décorative : elle décide de la réponse. Un réseau absent ne se répare pas en
 * insistant, et un token refusé ne se règle pas en attendant.
 */
export type NetworkFailure = 'offline' | 'timeout' | 'auth' | 'other';

/**
 * D'où l'échec a été vu. Le même `timeout` ne signifie pas la même chose selon
 * qu'il tombe sur une lecture (`fetch`) ou sur l'envoi lui-même.
 */
export type NetworkPhase = 'fetch' | 'push';

/**
 * Plafond de temps des commandes de DIAGNOSTIC distant. Un `git fetch` sur un
 * réseau qui ne répond pas tient plusieurs minutes : sans ce plafond, le
 * message d'échec n'arriverait jamais et le bouton resterait figé.
 * Il ne s'applique pas au transfert lui-même (un push volumineux est lent à
 * juste titre) : seule la vérification préalable est bornée.
 */
export const NETWORK_TIMEOUT_MS = 60_000;

// Les messages de git sont traduits (« fatal : impossible d'accéder à … ») mais
// la cause, elle, vient de curl et reste en anglais : ce sont ces formulations
// qu'on reconnaît, dans les deux langues par prudence.
const AUTH_SIGNS = [
  'authentication failed',
  'bad credentials',
  'permission denied',
  'returned error: 401', // une URL qui contient « 401 » n'est pas un refus
  'http 401',
];
const OFFLINE_SIGNS = [
  'could not resolve host',
  'network is unreachable',
  'connection refused',
  'connexion refusée',
  'no route to host',
  'failed to connect', // curl : « Failed to connect to 10.255.255.1:443 »
  'could not connect', // curl : « Could not connect to server »
  'connection reset by peer',
];
const TIMEOUT_SIGNS = ['timed out', 'timeout'];

function lowerMessage(err: unknown): string {
  const raw = (err as { message?: string } | undefined)?.message;
  return (raw ?? String(err)).toLowerCase();
}

/** Classe un échec distant pour choisir la bonne réponse, sans deviner. */
export function classifyNetworkFailure(err: unknown): NetworkFailure {
  const msg = lowerMessage(err);
  if (AUTH_SIGNS.some((s) => msg.includes(s))) return 'auth';
  if (OFFLINE_SIGNS.some((s) => msg.includes(s))) return 'offline';
  if (TIMEOUT_SIGNS.some((s) => msg.includes(s))) return 'timeout';
  return 'other';
}

/** Message destiné à l'utilisateur, adapté à ce qui a réellement échoué. */
export function describeNetworkFailure(
  failure: NetworkFailure,
  err: unknown,
  phase: NetworkPhase = 'fetch'
): string {
  const end = finalWord(phase, failure);
  if (failure === 'auth') return AUTH_TEXT + end;
  if (failure === 'offline') return OFFLINE_TEXT + end;
  if (failure === 'timeout') return TIMEOUT_TEXT + end;
  const raw = unknownCause(err);
  return `Impossible de joindre GitHub : ${raw || 'échec inconnu'}.${end}`;
}

/**
 * Message à afficher si l'échec vient du réseau, `undefined` s'il vient de git.
 * Un refus du serveur (non-fast-forward, 422) a déjà son propre message : le
 * traduire en « problème de connexion » enverrait l'utilisateur au mauvais
 * endroit. C'est à l'appelant de dire à quel moment l'échec a été vu.
 */
export function networkMessage(err: unknown, phase: NetworkPhase = 'fetch'): string | undefined {
  const failure = classifyNetworkFailure(err);
  return failure === 'other' ? undefined : describeNetworkFailure(failure, err, phase);
}
