const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createHash } = require('node:crypto');

const TTL = 60 * 60_000;
const hash = value => createHash('sha256').update(value).digest('hex');
const stat = path => fs.lstatSync(path, { throwIfNoEntry: false });
const owned = info => !process.getuid || info.uid === process.getuid();

function secureDirectory(dir) {
  const info = stat(dir);
  if (!info?.isDirectory() || !owned(info)) throw new Error('Unsafe DEPL auth directory');
  if ((info.mode & 0o7777) !== 0o700) fs.chmodSync(dir, 0o700);
}

function secureFiles(dir, pattern, counts = { directories: 0, files: 0, removed: 0 }) {
  secureDirectory(dir);
  counts.directories++;
  for (const name of fs.readdirSync(dir)) {
    const file = join(dir, name);
    const info = stat(file);
    if (!info?.isFile() || !owned(info) || info.nlink !== 1) continue;
    if ((info.mode & 0o7777) !== 0o600) fs.chmodSync(file, 0o600);
    counts.files++;
    if (pattern.test(name) && Date.now() - info.mtimeMs >= TTL) {
      fs.rmSync(file, { force: true });
      counts.removed++;
    }
  }
}

function secureLegacy(root) {
  const counts = { directories: 0, files: 0, removed: 0 };
  if (!stat(root)?.isDirectory()) return counts;
  for (const run of fs.readdirSync(root, { withFileTypes: true })) {
    if (!run.isDirectory()) continue;
    const dir = join(root, run.name, '.auth');
    if (stat(dir)?.isDirectory()) {
      secureFiles(dir, /^(admin|duyet1|cht|nvch|canhan|ngoai)\.json$/, counts);
    }
  }
  return counts;
}

async function cachedAuth(run, role, loginFn) {
  const dir = join(tmpdir(), 'hrw-depl-auth-' + (process.getuid?.() ?? 'user') + '-' + hash(__dirname).slice(0, 16));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  secureFiles(dir, /^[a-f0-9]{64}\.json$/);
  const file = join(dir, hash(JSON.stringify([run, role])) + '.json');
  const info = stat(file);
  if (info) {
    if (!info.isFile() || !owned(info) || info.nlink !== 1) throw new Error('Unsafe DEPL auth file');
    try {
      const state = JSON.parse(fs.readFileSync(file, 'utf8'));
      // Playwright uses -1 for session cookies, positive timestamps are in seconds.
      if (Array.isArray(state?.cookies) && Array.isArray(state.origins) &&
          !state.cookies.some(c => c.expires > 0 && c.expires * 1000 <= Date.now())) return state;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    fs.unlinkSync(file);
  }
  const state = await loginFn();
  fs.writeFileSync(file, JSON.stringify(state), { flag: 'wx', mode: 0o600 });
  return state;
}

module.exports = { cachedAuth, secureLegacy };
