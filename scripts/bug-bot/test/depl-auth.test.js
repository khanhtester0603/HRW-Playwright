const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { cachedAuth, secureLegacy } = require('../../../fixtures/depl/auth-cache');

const mode = file => fs.lstatSync(file).mode & 0o777;
const expire = file => fs.utimesSync(file, 0, 0);

function sandbox(t) {
  const root = fs.mkdtempSync(join(tmpdir(), 'depl-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('DEPL auth / private cache, role isolation, expiry and invalid JSON', async t => {
  const root = sandbox(t);
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = root;
  t.after(() => {
    if (previous === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previous;
  });
  let calls = 0;
  const login = async () => ({ cookies: [{ value: String(++calls) }], origins: [] });
  const get = (role = 'admin') => cachedAuth('../run', role, login);
  const first = await get();
  const dir = join(root, fs.readdirSync(root)[0]);
  const file = join(dir, fs.readdirSync(dir)[0]);
  assert.equal(mode(dir), 0o700);
  assert.equal(mode(file), 0o600);
  fs.chmodSync(dir, 0o755);
  fs.chmodSync(file, 0o644);
  assert.deepEqual(await get(), first);
  assert.equal(mode(dir), 0o700);
  assert.equal(mode(file), 0o600);
  expire(file);
  await get('cht');
  assert.equal(fs.existsSync(file), false);
  await get();
  fs.writeFileSync(file, '{');
  await get();
  assert.equal(calls, 4);
  fs.writeFileSync(file, JSON.stringify({ cookies: [{ expires: 1 }], origins: [] }));
  await get();
  assert.equal(calls, 5);
  fs.unlinkSync(file);
  fs.symlinkSync(dir, file);
  await assert.rejects(get(), /Unsafe DEPL auth file/);
});

test('DEPL auth / secure legacy files, remove only expired role sessions and skip symlinks', t => {
  const root = sandbox(t);
  const dir = join(root, 'run', '.auth');
  fs.mkdirSync(dir, { recursive: true });
  fs.chmodSync(dir, 0o755);
  const outside = join(root, 'outside');
  const fresh = join(dir, 'admin.json');
  const expired = join(dir, 'cht.json');
  const other = join(dir, 'other.json');
  for (const file of [fresh, expired, other, outside]) {
    fs.writeFileSync(file, '');
    fs.chmodSync(file, 0o644);
    if (file !== fresh) expire(file);
  }
  fs.symlinkSync(outside, join(dir, 'nvch.json'));
  fs.symlinkSync(join(root, 'run'), join(root, 'alias'));
  fs.mkdirSync(join(root, 'another'));
  fs.symlinkSync(dir, join(root, 'another', '.auth'));
  assert.deepEqual(secureLegacy(root), { directories: 1, files: 3, removed: 1 });
  assert.equal(mode(dir), 0o700);
  assert.equal(mode(fresh), 0o600);
  assert.equal(mode(other), 0o600);
  assert.equal(mode(outside), 0o644);
  assert.equal(fs.existsSync(expired), false);
});
