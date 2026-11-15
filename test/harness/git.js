'use strict';
// Aides Git réelles : chaque test travaille dans un dépôt temporaire jetable.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function sh(cwd, args, env) {
  return execFileSync('git', args, {
    cwd,
    env: { ...process.env, ...(env || {}) },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function tmpRepo(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-' + name + '-'));
  sh(dir, ['init', '-b', 'main']);
  sh(dir, ['config', 'user.email', 'test@example.com']);
  sh(dir, ['config', 'user.name', 'Test']);
  sh(dir, ['config', 'commit.gpgsign', 'false']);
  return dir;
}

function bare(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-bare-' + name + '-'));
  sh(dir, ['init', '--bare', '-b', 'main']);
  return dir;
}

function write(dir, rel, content) {
  const p = path.join(dir, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
  return p;
}

function commit(dir, msg) {
  sh(dir, ['add', '-A']);
  sh(dir, ['commit', '-m', msg]);
  return head(dir);
}

function head(dir) {
  return sh(dir, ['rev-parse', 'HEAD']).trim();
}
function status(dir) {
  return sh(dir, ['status', '--porcelain']);
}

/**
 * Fabrique une VRAIE fusion en conflit : une branche « autre » puis la branche
 * courante modifient la même ligne, `git merge` s'arrête. Les marqueurs sont
 * ceux que git écrit, pas une imitation — c'est ce que l'extension doit lire.
 */
function conflict(dir, file = 'a.txt') {
  sh(dir, ['checkout', '-b', 'autre']);
  write(dir, file, 'version-autre\n');
  commit(dir, 'version autre');
  sh(dir, ['checkout', 'main']);
  write(dir, file, 'version-main\n');
  commit(dir, 'version main');
  try {
    sh(dir, ['merge', 'autre']);
  } catch {
    /* conflit attendu : git sort en erreur, c'est le but */
  }
  return dir;
}

/**
 * Fabrique un VRAI rebase en conflit : la branche « autre » rejoue son commit
 * sur main, qui a modifié la même ligne. `git rebase` s'arrête, HEAD détaché —
 * c'est bien l'état que l'extension doit lire, pas une imitation.
 */
function rebaseConflict(dir, file = 'a.txt') {
  sh(dir, ['checkout', '-b', 'autre']);
  write(dir, file, 'version-autre\n');
  commit(dir, 'version autre');
  sh(dir, ['checkout', 'main']);
  write(dir, file, 'version-main\n');
  commit(dir, 'version main');
  sh(dir, ['checkout', 'autre']);
  try {
    sh(dir, ['rebase', 'main'], { GIT_EDITOR: 'true', GIT_SEQUENCE_EDITOR: 'true' });
  } catch {
    /* conflit attendu : git sort en erreur, c'est le but */
  }
  return dir;
}

module.exports = { sh, tmpRepo, bare, write, commit, head, status, conflict, rebaseConflict };
