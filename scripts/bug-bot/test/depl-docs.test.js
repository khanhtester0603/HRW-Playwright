const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const { readRun } = require('../results');

process.env.DEPL_RUN ||= 'QA1';
const { REQUIRED_DOCS, DOCS_DIR, missingDocs, assertDocs } = require('../../../fixtures/depl/depl-data');
const { STORE_GUARD_VERSION } = require('../../../fixtures/depl/store-guard');

const names = REQUIRED_DOCS.map(file => path.relative(DOCS_DIR, file));

// Fixture giả tái tạo được: đủ cấu trúc docs/DEPL, nội dung không phải dữ liệu thật.
async function fakeDocs(t, skip = []) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'depl-docs-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  for (const name of names) {
    if (skip.includes(name)) continue;
    await fs.mkdir(path.join(dir, path.dirname(name)), { recursive: true });
    await fs.writeFile(path.join(dir, name), 'AITEST fixture giả\n');
  }
  return dir;
}

test('DEPL docs / danh sách bắt buộc gồm test data, test case và mọi file nhập', () => {
  assert.ok(names.includes('test-data-trien-khai-chuong-trinh.md'));
  assert.ok(names.includes('test-cases-trien-khai-chuong-trinh.md'));
  assert.ok(names.includes(path.join('data', 'aitest_ketqua.png')));
  assert.equal(names.filter(name => name.startsWith('data' + path.sep)).length, 10);
  assert.ok(names.every(name => !name.startsWith('..')));
});

test('DEPL docs / báo thiếu file, file rỗng và thư mục thay cho file', async t => {
  const full = await fakeDocs(t);
  const files = names.map(name => path.join(full, name));
  assert.deepEqual(missingDocs(files), []);
  assert.doesNotThrow(() => assertDocs(files, full));
  const partial = await fakeDocs(t, [names[0], names[3]]);
  await fs.writeFile(path.join(partial, names[4]), '');
  await fs.rm(path.join(partial, names[5]));
  await fs.mkdir(path.join(partial, names[5]));
  const partialFiles = names.map(name => path.join(partial, name));
  assert.deepEqual(missingDocs(partialFiles).map(file => path.relative(partial, file)), [names[0], names[3], names[4], names[5]]);
  assert.throws(() => assertDocs(partialFiles, partial),
    new RegExp(`Dừng trước khi ghi staging: thiếu 4 file.*${names[0].replace(/\./g, '\\.')}.*DEPL_DOCS_DIR`));
});

// Chạy fixture DEPL thật với trình duyệt giả. State tạm có sẵn kết quả kiểm nhân viên "không đạt" (FAKE-STOP),
// nên sau bước kiểm tài liệu fixture dừng ngay: không tra tài khoản, không đọc .env, không đăng nhập.
async function runFixture(t, docsDir) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'depl-docs-run-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'state.json'), JSON.stringify({ storeGuard: { version: STORE_GUARD_VERSION, at: Date.now(), ok: false, bad: ['FAKE-STOP'] } }));
  const fixture = JSON.stringify(require.resolve('../../../fixtures/depl/depl-test'));
  await fs.writeFile(path.join(dir, 'playwright.config.js'), `module.exports={workers:1,retries:0,projects:[{name:'staging'}],
    reporter:[['json',{outputFile:__dirname+'/results.json'}]]}`);
  await fs.writeFile(path.join(dir, '0.spec.js'), `
    const {test:base}=require(${fixture});
    const test=base.extend({
      browser: [async ({},use)=>{await use({newContext(){throw Error('Unexpected browser call')}})}, {scope:'worker'}],
    });
    test('DEPL-00 chuẩn bị: dọn lượt cũ', async()=>{throw Error('Unexpected cleanup')});
  `);
  // Chặn cứng mọi lần đọc file .env trong tiến trình con và ghi lại nếu có.
  const hook = path.join(dir, 'no-env.js');
  await fs.writeFile(hook, `const fs=require('node:fs');const mark=${JSON.stringify(path.join(dir, 'env-read'))};
    const deny=f=>{if(/[\\/]\\.env/.test(String(f))){fs.appendFileSync(mark,String(f)+'\\n');throw Object.assign(Error('blocked'),{code:'EACCES'})}};
    for(const k of ['readFileSync','openSync']){const o=fs[k];fs[k]=function(f,...a){deny(f);return o.call(this,f,...a)}}
    for(const k of ['readFile','open']){const o=fs.promises[k];fs.promises[k]=function(f,...a){deny(f);return o.call(this,f,...a)}}`);
  const { code = 0 } = await exec(process.execPath, [require.resolve('@playwright/test/cli'), 'test'], {
    cwd: dir, env: { ...process.env, DEPL_RUN: dir, DEPL_ALLOW_WRITE: '1', DEPL_DOCS_DIR: docsDir,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require ${JSON.stringify(hook)}` },
  }).catch(e => e);
  await assert.rejects(fs.access(path.join(dir, 'env-read')), 'fixture không được đọc .env');
  const [report] = await readRun(dir);
  return { code, error: report.bugs[0]?.error || '' };
}

test('DEPL docs / checkout sạch thiếu docs/DEPL dừng trước đăng nhập và dọn lượt cũ', async t => {
  const empty = await fs.mkdtemp(path.join(os.tmpdir(), 'depl-docs-empty-'));
  t.after(() => fs.rm(empty, { recursive: true, force: true }));
  const missing = await runFixture(t, empty);
  assert.equal(missing.code, 1);
  assert.match(missing.error, /thiếu 12 file tài liệu DEPL/);
  assert.doesNotMatch(missing.error, /FAKE-STOP|Unexpected (browser call|cleanup)/);
  // Đủ file giả qua DEPL_DOCS_DIR: qua bước kiểm tài liệu, tới bước kiểm nhân viên (dừng bởi state giả).
  const ok = await runFixture(t, await fakeDocs(t));
  assert.equal(ok.code, 1);
  assert.match(ok.error, /lần trước không đạt \(FAKE-STOP\)/);
  assert.doesNotMatch(ok.error, /tài liệu DEPL|tài khoản|Unexpected (browser call|cleanup)/);
});
