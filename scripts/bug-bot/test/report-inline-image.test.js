const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { writeReport, readSelection } = require('../report');
const { toHtml, fromHtml, canonical } = require('../task-operations');

const content = ['Mô tả lỗi','URL','Các bước tái hiện lỗi','Kết quả mong đợi','Kết quả thực tế','Data test']
  .map(title => '### ' + title + '\n\n' + (title.startsWith('Các') ? '1. Click\n2. Save' : '<!-- QC điền -->')).join('\n\n');

async function report(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qc-inline-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const source = path.join(root, 'source.png');
  await fs.writeFile(source, 'image');
  const bugs = [{ key: 'E1', testId: 'E1', title: 'Inline', severity: 'Major', content,
    images: [{ stepIndex: 1, path: source }, { stepIndex: 2, path: source }] }];
  const file = await writeReport({ runId: 'staging-1', project: 'staging', sourceId: 'a', stats: { passed: 0, failed: 1 }, bugs }, root);
  const original = (await fs.readFile(file, 'utf8')).replace('[ ]', '[x]');
  return { file, original };
}

const uploaded = [1, 2].map(stepIndex => ({ stepIndex, url: `https://cdn.local.test/${stepIndex}.png`, sha256: String(stepIndex).repeat(64) }));
const imagesIn = html => [...html.matchAll(/<img src="([^"]+)"/g)].map(m => m[1]);

test('R15 / ảnh đứng riêng giữ nguyên và vào HTML đúng vị trí', async t => {
  const { file, original } = await report(t);
  assert.match(original, /^1\. Click\n {3}!\[\]\(img\/BUG-01-step-1\.png\)\n2\. Save\n {3}!\[\]\(img\/BUG-01-step-2\.png\)$/m);
  await fs.writeFile(file, original);
  const [bug] = await readSelection(file);
  assert.match(bug.content, /1\. Click\n {3}!\[\]\(img\/BUG-01-step-1\.png\)\n2\. Save\n {3}!\[\]\(img\/BUG-01-step-2\.png\)/);
  const html = toHtml(bug.content, uploaded);
  assert.deepEqual(imagesIn(html), uploaded.map(i => i.url));
  assert.doesNotMatch(html, /!\[/);
  assert.equal(fromHtml(html).text, canonical(bug.content));
});

test('R15 / ảnh trong câu được tách ra dòng riêng, không mất ảnh khi ghi', async t => {
  const { file, original } = await report(t);
  const edited = original
    .replace('1. Click\n   ![](img/BUG-01-step-1.png)', '1. Click Evidence ![](img/BUG-01-step-1.png) sau đó')
    .replace('2. Save\n   ![](img/BUG-01-step-2.png)', '2. Save ![alt](img/BUG-01-step-2.png)')
    .replace('### Kết quả thực tế\n\n<!-- QC điền -->', '### Kết quả thực tế\n\nLỗi hiển thị');
  assert.notEqual(edited, original);
  await fs.writeFile(file, edited);
  const [bug] = await readSelection(file);
  assert.deepEqual(bug.images.map(i => i.stepIndex), [1, 2]);
  assert.match(bug.content, /^1\. Click Evidence\n {3}!\[\]\(img\/BUG-01-step-1\.png\)\nsau đó\n2\. Save\n {3}!\[alt\]\(img\/BUG-01-step-2\.png\)$/m);
  const html = toHtml(bug.content, uploaded);
  assert.deepEqual(imagesIn(html), uploaded.map(i => i.url));
  assert.doesNotMatch(html, /!\[|img\/BUG/);
  assert.match(html, /<p>1\. Click Evidence<\/p><p><img [^>]+><\/p><p>sau đó<\/p>/);
  assert.equal(fromHtml(html).text, canonical(bug.content));
  assert.deepEqual(fromHtml(html).images.map(i => i.stepIndex), [1, 2]);
  // Hai ảnh liền nhau trong một câu.
  await fs.writeFile(file, original
    .replace('1. Click\n   ![](img/BUG-01-step-1.png)', '1. Click ![](img/BUG-01-step-1.png)![](img/BUG-01-step-2.png)')
    .replace('2. Save\n   ![](img/BUG-01-step-2.png)', '2. Save'));
  const [both] = await readSelection(file);
  assert.match(both.content, /^1\. Click\n {3}!\[\]\(img\/BUG-01-step-1\.png\)\n {3}!\[\]\(img\/BUG-01-step-2\.png\)\n2\. Save$/m);
  assert.deepEqual(imagesIn(toHtml(both.content, uploaded)), uploaded.map(i => i.url));
});

test('R15 / HTML từ chối ảnh nằm trong câu thay vì ghi thành chữ', () => {
  for (const markdown of ['Evidence ![](img/BUG-01-step-1.png)', '1. Click ![x](img/BUG-01-step-1.png) rồi lưu',
    '![](img/BUG-01-step-1.png) ![](img/BUG-01-step-2.png)', '![](https://evil.test/x.png)']) {
    assert.throws(() => toHtml(markdown, uploaded), /Ảnh phải nằm trên dòng riêng/);
  }
  assert.equal(toHtml('   ![](img/BUG-01-step-1.png)', uploaded).match(/<img /g).length, 1);
  assert.equal(toHtml('Văn bản thường [link](https://x.test)'), '<p>Văn bản thường [link](https://x.test)</p>');
});

test('R15 / chạy thử từ chối trước khi duyệt nếu mô tả còn ảnh trong câu', async t => {
  const { main } = require('../plan');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dry-inline-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  const file = path.join(dir, 'report.md');
  await fs.writeFile(file, 'report');
  await fs.writeFile(path.join(dir, 'manifest.json'), JSON.stringify({ project: 'staging' }));
  let writes = 0;
  const api = { listMembers: async () => [], createTask: async () => writes++, listChildren: async () => ({ items: [], nextCursor: null }) };
  t.mock.method(console, 'table', () => {});
  const bug = { key: 'E1', severity: 'High', runId: 'run', images: [{ stepIndex: 1, path: file }] };
  const deps = { priorityMap: { High: 2 }, verifyTarget: async () => ({ qcId: 'qc' }), loadHistory: async () => [],
    openSession: async () => ({ api, close: async () => {} }) };
  const args = ['--report', file, '--parent', 'https://tasks.zuizui.io/task/me/f'];
  await assert.rejects(main(args, { ...deps, readSelection: async () => [{ ...bug, content: '1. Click Evidence ![](img/BUG-01-step-1.png)' }] }),
    /Ảnh phải nằm trên dòng riêng/);
  await assert.rejects(fs.access(path.join(dir, 'plan.json')));
  const plan = await main(args, { ...deps, readSelection: async () => [{ ...bug, content: '1. Click Evidence\n   ![](img/BUG-01-step-1.png)' }] });
  assert.equal(plan.items[0].images.length, 1);
  assert.equal(writes, 0);
});
