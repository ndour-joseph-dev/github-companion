// Un échec distant se CLASSE avant de se raconter : la réponse dépend de la
// cause. Un réseau absent ne se répare pas en insistant, et un token refusé ne
// se règle pas en attendant. Sans cette distinction, les trois cas recevaient
// le même message et l'utilisateur ne savait pas quoi corriger.
const { load } = require('../harness/load');
const a = require('../harness/assert');

const { classifyNetworkFailure, describeNetworkFailure, NETWORK_TIMEOUT_MS } = load(
  'core/network.js'
);

a.eq(
  classifyNetworkFailure(new Error('fatal: unable to access: Could not resolve host: github.com')),
  'offline',
  'DNS injoignable = pas de connexion'
);
a.eq(
  classifyNetworkFailure(new Error('error: RPC failed; curl 28 Operation timed out')),
  'timeout',
  'délai dépassé = réseau trop lent'
);
a.eq(
  classifyNetworkFailure(new Error('Authentication failed for https://github.com/a/b')),
  'auth',
  'token refusé = authentification'
);
a.eq(
  classifyNetworkFailure(new Error('! [rejected] main -> main (non-fast-forward)')),
  'other',
  'un refus git n’est pas une panne réseau'
);
a.eq(
  classifyNetworkFailure(new Error('fatal: connection refused')),
  'offline',
  'connexion refusée = pas de connexion'
);
// Messages réellement produits par git : la cause vient de curl et reste en
// anglais même quand git est localisé (« fatal : impossible d'accéder à … »).
a.eq(
  classifyNetworkFailure(
    new Error(
      "fatal : impossible d'accéder à 'https://127.0.0.1:1/x.git/' : " +
        'Failed to connect to 127.0.0.1:1 after 0 ms: Could not connect to server'
    )
  ),
  'offline',
  'remote injoignable = pas de connexion (message réel de git)'
);
// Un numéro de port ne doit pas être lu comme un code HTTP 401 : l'utilisateur
// irait renouveler un token parfaitement valide.
a.eq(
  classifyNetworkFailure(new Error('Failed to connect to 127.0.0.1:4010 after 0 ms')),
  'offline',
  'un port 4010 n’est pas un refus de token'
);

a.ok(
  /Internet/i.test(describeNetworkFailure('offline', new Error('x'))),
  'hors ligne : on parle de la connexion'
);
a.ok(
  /token/i.test(describeNetworkFailure('auth', new Error('x'))),
  'token : on parle du token à renouveler'
);
a.ok(
  /lent/i.test(describeNetworkFailure('timeout', new Error('x'))),
  'délai : on parle de la lenteur'
);
a.inc(describeNetworkFailure('other', new Error('boom')), 'boom', 'une cause inconnue est citée');
// Le message de git peut citer l'URL du remote : un token qui y traînerait ne
// doit pas atterrir sous les yeux de l'utilisateur (ni dans une capture d'écran).
const leaky = describeNetworkFailure(
  'other',
  new Error("fatal: unable to access 'https://user:ghp_AAAAAAAAAAAAAAAAAAAAAAAA@github.com/a/b'")
);
a.ok(!/ghp_/.test(leaky), 'aucun token ne sort dans le message');
a.ok(leaky.includes('github.com'), 'la cause reste lisible une fois le secret masqué');
a.ok(
  describeNetworkFailure('other', new Error('boom')).includes("Rien n'a été envoyé"),
  'aucun message ne laisse croire à un envoi partiel'
);
a.eq(NETWORK_TIMEOUT_MS, 60_000, 'le plafond de temps annoncé est celui appliqué');

a.done('network');
