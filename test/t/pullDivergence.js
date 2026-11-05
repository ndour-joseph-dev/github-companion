// Branches divergentes : `git pull` échoue tant que personne ne dit comment
// réconcilier (« fatal : Besoin de spécifier comment réconcilier des branches
// divergentes »). L'extension lançait le pull dès qu'il y avait du retard, sans
// regarder les commits locaux en attente : le message brut de git remontait tel
// quel, et le bouton Synchroniser ne faisait plus rien alors que la situation
// était normale (une modification faite directement sur GitHub).
//
// Ce test verrouille les quatre décisions (rien à faire, avance rapide, demander,
// annuler) ET le comportement réel de git derrière chacune.
const os = require('os');
const path = require('path');
const fs = require('fs');
const { load, requireFromRoot, vscode, ROOT } = require('../harness/load');
const a = require('../harness/assert');
const G = require('../harness/git');

const steps = load('features/pull/steps.js');
const { pullWithAuth } = load('git/gitAuth.js');
const simpleGit = requireFromRoot('simple-git');

const TOKEN = 'ghp_' + 'D'.repeat(36); // remote local : l'en-tête HTTP est ignoré

(async () => {
  // 1. Le message final dit ce qui s'est passé (rien en avance rapide).
  a.eq(steps.describeStrategy(undefined), '', 'avance rapide : aucune stratégie à annoncer');
  a.inc(steps.describeStrategy('rebase'), 'rejoués', 'le rebasage est annoncé');
  a.inc(steps.describeStrategy('merge'), 'fusion', 'la fusion est annoncée');

  // 2. Un « cloud » nu et deux postes clonés, pour observer les vraies décisions.
  function duo(name) {
    const origin = G.bare(name);
    const work = (suffix) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), `gc-${name}-${suffix}-`));
      G.sh(os.tmpdir(), ['clone', origin, dir]);
      G.sh(dir, ['config', 'user.email', 'test@example.com']);
      G.sh(dir, ['config', 'user.name', 'Test']);
      G.sh(dir, ['config', 'commit.gpgsign', 'false']);
      return dir;
    };
    const nous = work('nous');
    const autre = work('autre');
    G.write(nous, 'a.txt', 'base\n');
    G.commit(nous, 'base commune');
    G.sh(nous, ['push', '-u', 'origin', 'main']);
    G.sh(autre, ['pull', 'origin', 'main']);
    return { nous, autre };
  }

  /** Un commit local d'un côté, un commit poussé de l'autre : branches divergentes. */
  function diverge(d) {
    G.write(d.nous, 'local.txt', 'travail local\n');
    G.commit(d.nous, 'commit local');
    G.write(d.autre, 'cloud.txt', 'travail du cloud\n');
    G.commit(d.autre, 'commit du cloud');
    G.sh(d.autre, ['push', 'origin', 'main']);
    return d;
  }

  /** Faux service : n'expose que ce que fetchAndPull utilise, et note les appels. */
  function service(dir, calls) {
    return {
      raw: () => simpleGit(dir),
      // Le fetch passe par l'instance bornée (plafond de temps) ; le pull, non.
      net: () => simpleGit(dir),
      pullWithToken: async (token, branch, strategy) => {
        calls.push(strategy);
        await pullWithAuth(simpleGit(dir), token, branch, strategy);
      },
    };
  }

  // 3. Les situations réelles, observées de bout en bout.
  // 3a. À jour : rien n'est lancé, aucun dialogue.
  vscode.__reset();
  const callsUp = [];
  const up = await steps.fetchAndPull(service(duo('up').nous, callsUp), TOKEN, 'main');
  a.eq(up, { behind: 0, upstream: true }, 'à jour : aucune récupération à faire');
  a.eq(callsUp, [], 'à jour : git n’est pas lancé');
  a.eq(vscode.__state.messages.length, 0, 'à jour : aucun dialogue');

  // 3b. Retard seul : avance rapide, sans rien demander.
  const ff = duo('ff');
  G.write(ff.autre, 'cloud.txt', 'travail du cloud\n');
  G.commit(ff.autre, 'commit du cloud');
  G.sh(ff.autre, ['push', 'origin', 'main']);
  const callsFf = [];
  const resFf = await steps.fetchAndPull(service(ff.nous, callsFf), TOKEN, 'main');
  a.eq(resFf.behind, 1, 'retard seul : le retard est compté');
  a.eq(callsFf, [undefined], 'retard seul : avance rapide, aucune stratégie imposée');
  a.eq(vscode.__state.messages.length, 0, 'retard seul : aucun dialogue');

  // 3c. Divergence, dialogue fermé : rien ne bouge.
  const ask = diverge(duo('ask'));
  vscode.__reset();
  const callsAsk = [];
  const resAsk = await steps.fetchAndPull(service(ask.nous, callsAsk), TOKEN, 'main');
  const modal = vscode.__state.messages.find((m) => m.level === 'warning');
  a.eq(
    modal.actions,
    ['Rebaser mes commits', 'Fusionner'],
    'deux réconciliations proposées — VS Code ajoute la fermeture'
  );
  a.inc(modal.text, '1 commit(s) à récupérer', 'le retard est chiffré');
  a.inc(modal.text, '1 commit(s) local', 'les commits locaux sont chiffrés');
  a.eq(modal.actions.includes('Annuler'), false, 'aucun item « Annuler » déclaré (doublon évité)');
  a.eq(resAsk, undefined, 'fermer le dialogue annule');
  a.eq(callsAsk, [], 'annulé : git n’est pas lancé, le dépôt reste intact');
  a.inc(
    vscode.__state.messages.map((m) => m.text).join(' '),
    "Rien n'a été modifié",
    'l’annulation est dite'
  );

  // 3d. Divergence + rebasage : historique linéaire, les deux commits conservés.
  const rb = diverge(duo('rebase'));
  vscode.__reset();
  vscode.__reply('warning', 'Rebaser mes commits');
  const callsRb = [];
  const resRb = await steps.fetchAndPull(service(rb.nous, callsRb), TOKEN, 'main');
  a.eq(callsRb, ['rebase'], 'le choix « Rebaser » arrive à git');
  a.eq(resRb.strategy, 'rebase', 'la stratégie est retenue pour le journal');
  a.eq(G.sh(rb.nous, ['log', '--merges', '--oneline']).trim(), '', 'aucune fusion créée');
  a.inc(G.sh(rb.nous, ['log', '--format=%s']), 'commit local', 'le commit local est conservé');
  a.inc(
    G.sh(rb.nous, ['log', '--format=%s']),
    'commit du cloud',
    'le commit du cloud est récupéré'
  );
  a.eq(
    G.sh(rb.nous, ['rev-parse', 'HEAD~1']).trim(),
    G.sh(rb.autre, ['rev-parse', 'HEAD']).trim(),
    'après rebasage, le commit local repose sur celui du cloud'
  );

  // 3e. Divergence + fusion : un commit de fusion, les deux commits conservés.
  const mg = diverge(duo('merge'));
  vscode.__reset();
  vscode.__reply('warning', 'Fusionner');
  const callsMg = [];
  await steps.fetchAndPull(service(mg.nous, callsMg), TOKEN, 'main');
  a.eq(callsMg, ['merge'], 'le choix « Fusionner » arrive à git');
  a.ok(
    G.sh(mg.nous, ['log', '--merges', '--oneline']).trim().length > 0,
    'la fusion crée bien un commit de fusion'
  );
  a.inc(
    G.sh(mg.nous, ['log', '--format=%s']),
    'commit local',
    'le commit local survit à la fusion'
  );

  // 3f. Sans stratégie, git refuse — c'est le défaut d'origine, reproduit.
  const raw = diverge(duo('raw'));
  const avant = G.head(raw.nous);
  let echec = null;
  try {
    await pullWithAuth(simpleGit(raw.nous), TOKEN, 'main', undefined);
  } catch (e) {
    echec = String(e && e.message);
  }
  a.ok(!!echec, 'sans stratégie, git refuse de réconcilier (le défaut d’origine)');
  a.inc(String(echec).toLowerCase(), 'divergent', 'git nomme bien la divergence');
  a.eq(G.head(raw.nous), avant, 'l’échec ne déplace pas HEAD');
  a.eq(G.status(raw.nous).trim(), '', 'l’échec ne laisse rien en cours (aucune fusion)');

  // 4. Câblage : la divergence est tranchée AVANT de toucher au dépôt.
  const stepsSrc = fs.readFileSync(path.join(ROOT, 'src/features/pull/steps.ts'), 'utf8');
  a.incCode(
    stepsSrc,
    "planPull(result.behind, result.ahead) === 'diverged'",
    'la décision est prise sur le retard ET les commits locaux'
  );
  a.incCode(
    stepsSrc,
    'chooseDivergenceStrategy(result.behind, result.ahead)',
    'la stratégie vient du dialogue, jamais d’un défaut silencieux'
  );
  a.incCode(
    stepsSrc,
    'result.upstream && result.behind > 0',
    'aucun pull lancé quand il n’y a rien à récupérer'
  );
  a.ok(
    !/pullWithToken\(token, branch\)/.test(stepsSrc),
    'plus aucun pull lancé sans stratégie explicite'
  );
  const authSrc = fs.readFileSync(path.join(ROOT, 'src/git/gitAuth.ts'), 'utf8');
  a.incCode(authSrc, "'--rebase'", 'le rebasage est transmis à git');
  a.incCode(authSrc, "'--no-rebase'", 'la fusion aussi (elle l’emporte sur pull.rebase)');

  a.done('pullDivergence');
})().catch((error) => {
  console.error('✗ exception hors assertions :', error);
  process.exit(1);
});
