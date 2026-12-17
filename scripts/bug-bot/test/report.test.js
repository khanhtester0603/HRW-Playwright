const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { writeReport, readSelection, syncStatus } = require('../report');

test('report / Tạo và đọc report QC', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qc-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const source = path.join(root, 'source.png');
  await fs.writeFile(source, 'image');
  const bugs = ['E1', 'E10'].map(key => ({ key, testId: key, title: 'Original', severity: 'Major',
    content: '### Các bước tái hiện lỗi\n\n1. Click\n\n### Data test\n\n<!-- QC điền -->',
    images: [{stepIndex: 1, path: source}] }));
  const run = {runId: 'staging-1', project:'staging', sourceId:'a', stats:{passed:1,failed:2}, bugs, flaky:['Retry']};
  const file = await writeReport(run, root);
  const read = () => fs.readFile(file, 'utf8');
  const initial = await read();
  assert.match(initial, /Retry/);
  assert.match(initial, /QC điền/);
  const edit = initial.replace('[ ]','[x]').replace('Original','QC đã sửa').replace('QC điền','token=secret')
    + '\n~~~md\n## [x] BUG-03 · E2 · fake\n<!-- bug-key: E2 -->\n~~~\n';
  await fs.writeFile(file, edit);
  await fs.unlink(source);
  await writeReport(run, root);
  assert.equal(await read(), edit);
  const selected = await readSelection(file);
  assert.deepEqual(selected.map(b => b.key), ['E1']);
  assert.equal(selected[0].title, 'QC đã sửa');
  assert.doesNotMatch(selected[0].content, /secret/);
  await syncStatus(file, [{runId:run.runId,key:'E1',status:'logged'}]);
  assert.equal((await read()).match(/logged/g).length, 1);
  await assert.rejects(writeReport({...run,sourceId:'b'},root));
  for (const invalid of [edit.replaceAll('E10','E1'), edit.replaceAll('E1','E2'),
    edit.replace('<!-- bug-key: E1 -->',''), edit.replace('Major','no'),
    edit.replace('img/', '../'),edit.replace('img/BUG-01','img/BUG-02')]) {
    await fs.writeFile(file,invalid);
    await assert.rejects(readSelection(file));
  }
  await fs.writeFile(file, edit);
  const image = selected[0].images[0].path;
  assert.equal(await fs.readFile(image,'utf8'),'image');
  await fs.unlink(image);
  await fs.symlink(file,image);
  await assert.rejects(readSelection(file));
});

test('report accepts generated keys and requires severity on selection', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qc-'));
  t.after(() => fs.rm(root, {recursive:true,force:true}));
  const key = require('../results').bugKey('test.js',['example']);
  const file = await writeReport({runId:'run', project:'staging', sourceId:'a', stats:{passed:0,failed:1},
    bugs:[{key,title:'example',severity:'<!-- QC điền -->',content:'example'}]},root);
  assert.deepEqual(await readSelection(file),[]);
  await fs.writeFile(file,(await fs.readFile(file,'utf8')).replace('[ ]','[x]'));
  await assert.rejects(readSelection(file));
});
