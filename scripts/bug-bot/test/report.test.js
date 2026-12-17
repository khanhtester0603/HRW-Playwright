const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { writeReport, readSelection, syncStatus } = require('../report');

const content = ['Mô tả lỗi','URL','Các bước tái hiện lỗi','Kết quả mong đợi','Kết quả thực tế','Data test']
  .map(title => '### ' + title + '\n\n' + (title.startsWith('Các') ? '1. Click' : '<!-- QC điền -->')).join('\n\n');

test('report / Tạo và đọc report QC', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qc-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const source = path.join(root, 'source.png');
  await fs.writeFile(source, 'image');
  const bugs = ['E1', 'E10'].map(key => ({ key, testId: key, title: 'Original', severity: 'Major',
    content,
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
  assert.equal(selected[0].content.match(/^### /gm).length,6);
  assert.match(selected[0].content,/1\. Click/);
  await fs.writeFile(file,edit.replace('1. Click','password=secret'));
  const [redacted] = await readSelection(file);
  assert.doesNotMatch(redacted.content,/secret/);
  assert.match(redacted.content,/!\[\]\(img\/BUG-01-step-1\.png\)/);
  assert.match(redacted.content,/### Data test\n\n<!-- QC điền -->/);
  await fs.writeFile(file,edit);
  await assert.rejects(syncStatus(file, [], 'stale'));
  const newHash = await syncStatus(file, [{runId:run.runId,key:'E1',status:'logged'}]);
  assert.equal(newHash,require('node:crypto').createHash('sha256').update(await read()).digest('hex'));
  assert.equal((await read()).match(/logged/g).length, 1);
  await assert.rejects(writeReport({...run,sourceId:'b'},root));
  for (const invalid of [edit.replace('project: staging','project: production'),
    edit.replace('Thời gian:', 'Thời gian: tomorrow'), edit.replace('### URL',''),
    edit.replace('### URL','### Data test').replace(/### Data test(?=\n\n<!-- QC điền -->\n\nTrạng thái)/,'### URL'),
    edit.replace('### URL','Trạng thái log: done\n### URL'),edit.replace('Trạng thái log:', 'Trạng thái log: fake\nTrạng thái log:'),
    edit.replaceAll('E10','E1'), edit.replaceAll('E1','E2'),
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
    bugs:[{key,title:'example',severity:'<!-- QC điền -->',content}]},root);
  assert.deepEqual(await readSelection(file),[]);
  await fs.writeFile(file,(await fs.readFile(file,'utf8')).replace('[ ]','[x]'));
  await assert.rejects(readSelection(file));
});

test('report preserves concurrent edits and resumes interrupted append', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qc-'));
  t.after(() => fs.rm(root, {recursive:true,force:true}));
  const run = {runId:'run', project:'staging', sourceId:'a', stats:{passed:0,failed:1},
    bugs:[{key:'A',title:'example',severity:'Major',content}]};
  const file = await writeReport(run,root);
  run.bugs.push({...run.bugs[0],key:'B'});
  const write = fs.writeFile;
  const edit = (await fs.readFile(file,'utf8')).replace('example','edited');
  const mock = t.mock.method(fs,'writeFile',async (...args) => {
    await write(...args);
    if (args[0].startsWith(file + '.')) await write(file,edit);
  });
  await assert.rejects(writeReport(run,root));
  mock.mock.restore();
  assert.equal(await fs.readFile(file,'utf8'),edit);
  const rename = fs.rename;
  const failure = t.mock.method(fs,'rename',async (from,to) => {
    if (to.endsWith('/manifest.json')) throw Error('interrupted');
    return rename(from,to);
  });
  await assert.rejects(writeReport(run,root));
  failure.mock.restore();
  await writeReport(run,root);
  assert.match(await fs.readFile(file,'utf8'),/edited[\s\S]*BUG-02/);
  assert.deepEqual(await readSelection(file),[]);
});

test('R04 / capture coverage is independent of logging and follows selected images', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'coverage-'));
  t.after(() => fs.rm(root,{recursive:true}));
  const source = path.join(root,'shot.png');
  await fs.writeFile(source,'fixture');
  const bugs = [[null,null],[null,'auth-url'],['disabled','disabled'],['metadata','error'],[]].map((reasons,i) => ({
    key:'E'+i, title:'Open', severity:'Major', content:content.replace('1. Click','1. Click\n2. Click'),
    steps:reasons.map((missingReason,index) => ({stepIndex:index+1,missingReason})),
    images:reasons.flatMap((reason,index) => reason ? [] : [{stepIndex:index+1,path:source}]),
  }));
  const file = await writeReport({runId:'run',project:'staging',sourceId:'a',stats:{passed:0,failed:5},bugs},root);
  const md = (await fs.readFile(file,'utf8')).replaceAll('[ ]','[x]');
  assert.match(md,/Ảnh: 2\/2/);
  assert.match(md,/Ảnh: 1\/2.*nhạy cảm/);
  assert.match(md,/Ảnh: 0\/2.*tắt chụp/);
  await fs.writeFile(file,md);
  const selected = await readSelection(file);
  assert.deepEqual(selected.map(b => b.evidence.status),['complete','partial','missing','missing','unknown']);
  assert.deepEqual(selected[1].evidence,{status:'partial',available:1,required:2,missing:[{stepIndex:2,reason:'auth-url'}]});
  await fs.writeFile(file,md.replace('![](img/BUG-01-step-1.png)',''));
  await syncStatus(file,[{runId:'run',key:'E0',status:'logged'}]);
  assert.match(await fs.readFile(file,'utf8'),/Ảnh: 1\/2.*bỏ.*[\s\S]*Trạng thái log: logged/);
});
