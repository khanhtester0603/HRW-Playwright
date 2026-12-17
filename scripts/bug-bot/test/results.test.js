const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { readRun, bugKey } = require('../results');

function spec(id, ...statuses) {
  return { id, title: 'Test ' + id, file: 'demo.spec.js', tests: [{
    projectName: 'staging', expectedStatus: 'passed',
    annotations: [{ type: 'case', description: id }],
    results: statuses.map((status, retry) => ({ status, retry })),
  }] };
}

for (const output of ['.', 'artifacts']) {
  test('results / Đọc kết quả và định danh case / ' + output, async t => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'results-'));
    t.after(() => fs.rm(dir, { recursive: true }));
    const artifacts = path.join(dir, output);
    await fs.mkdir(artifacts, { recursive: true });
    const image = path.join(artifacts, 'capture.png');
    await fs.writeFile(image, 'fixture');
    const first = spec('E1', 'failed', 'failed');
    const metadata = { project: 'staging', testId: 'E1', retry: 1, stepIndex: 1,
      stepTitle: 'Open', role: 'receiver', screenshot: 'step-1.png', url: 'https://example.org/demo' };
    const attach = overrides => ({ name: 'step-1.json', contentType: 'application/json',
      body: Buffer.from(JSON.stringify({ ...metadata, ...overrides })).toString('base64') });
    Object.assign(first.tests[0].results[1], {
      steps: [{ title: 'Open' }],
      attachments: [attach({}), attach({ retry: 0, role: 'wrong' }), attach({ testId: 'other', role: 'wrong' }),
        { name: 'step-1.png', path: image, contentType: 'image/png' }, { name: 'screenshot', path: image }],
    });
    const expected = spec('known', 'failed');
    expected.tests[0].expectedStatus = 'failed';
    const prod = spec('other', 'passed');
    prod.tests[0].projectName = 'production';
    const specs = [first, spec('E10', 'timedOut'), spec('retry', 'failed', 'passed'),
      spec('stop', 'interrupted'), spec('skip', 'skipped'), expected, prod];
    const report = { stats: { startTime: '2026-12-17T00:00:00Z' },
      suites: [{ title: 'demo.spec.js', suites: [{ title: 'Group', specs }] }] };
    await fs.writeFile(path.join(dir, 'results.json'), JSON.stringify(report));
    const [run, second] = await readRun(dir);
    assert.deepEqual(run.bugs.map(b => b.key), ['E1', 'E10']);
    assert.equal(run.flaky.length, 1);
    assert.equal(run.bugs[0].steps[0].role, 'receiver');
    assert.equal(run.bugs[0].images.length, 1);
    assert.notEqual(run.runId, second.runId);
    assert.deepEqual(await readRun(dir, 'production'), [second]);
    run.bugs[0].title = 'QC edit';
    assert.equal(run.bugs[0].key, 'E1');
  });
}

test('results / stable key', () => {
  const title = ['Group', 'Test'];
  const hash = createHash('sha256').update(JSON.stringify(['tests/demo.spec.js', title])).digest('hex');
  assert.equal(bugKey('tests\\demo.spec.js', title), 'AUTO-' + hash);
  assert.throws(() => bugKey('file', title, 'E1\nE2'));
});

test('results / repeated titles require a unique match by step index and title', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'results-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  const item = spec('E1', 'failed');
  const result = item.tests[0].results[0];
  result.steps = Array(4).fill({ title: 'Open' });
  result.attachments = [2, 3, 3, 4].map(stepIndex => ({
    name: `step-${stepIndex}.json`,
    body: Buffer.from(JSON.stringify({ project: 'staging', testId: 'E1', retry: 0, stepIndex,
      stepTitle: stepIndex === 4 ? 'Close' : 'Open', role: 'receiver' })).toString('base64'),
  }));
  await fs.writeFile(path.join(dir, 'results.json'), JSON.stringify({ suites: [{ specs: [item] }] }));
  const [run] = await readRun(dir);
  assert.deepEqual(run.bugs[0].steps.map(s => s.role), ['', 'receiver', '', '']);
});

test('results / legacy unnamed projects require explicit --env', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'results-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  const item = spec('E1', 'failed');
  for (const projectName of ['', undefined]) {
    item.tests[0].projectName = projectName;
    await fs.writeFile(path.join(dir, 'results.json'), JSON.stringify({ suites: [{ specs: [item] }] }));
    await assert.rejects(readRun(dir), /--env/);
    assert.equal((await readRun(dir, 'production'))[0].project, 'production');
  }
});

test('C05 / final retry keeps each session, URL and capture reason with its own step', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sessions-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  const item = spec('E2', 'failed', 'failed');
  const [first, last] = item.tests[0].results;
  await fs.writeFile(path.join(dir,'shot.png'), 'fixture');
  const png = step => ({ name: 'step-' + step + '.png', contentType: 'image/png', path: 'shot.png' });
  function metadata(stepIndex, role, screenshotSkipped, retry = 1) {
    return { name: 'step-' + stepIndex + '.json', body: Buffer.from(JSON.stringify({
      project:'staging', testId:'E2', retry, stepIndex, role, url:'https://example.org/' + role,
      stepTitle:'Open', screenshotSkipped, screenshot: screenshotSkipped ? undefined : png(stepIndex).name,
    })).toString('base64') };
  }
  first.attachments = [metadata(2,'old',undefined,0), png(2)];
  last.steps = Array(6).fill({ title:'Open' });
  last.attachments = [metadata(1,'sender'), png(1), metadata(2,'receiver','auth-text'),
    metadata(3,'receiver','disabled'), metadata(4,'sender','error: secret-value'),
    metadata(5,'sender'), metadata(6,'old',undefined,0), png(6)];
  await fs.writeFile(path.join(dir,'results.json'), JSON.stringify({ suites:[{ specs:[item] }] }));
  const [run] = await readRun(dir);
  const [bug] = run.bugs;
  assert.deepEqual(bug.images.map(i => i.stepIndex), [1]);
  assert.match(bug.content,/1\. Open · Vai trò sender · https:\/\/example.org\/sender/);
  assert.match(bug.content,/2\. Open · Vai trò receiver · https:\/\/example.org\/receiver · Thiếu ảnh.*nhạy cảm/);
  assert.doesNotMatch(JSON.stringify(run), /secret-value|\/old/);
  assert.deepEqual(bug.steps.map(s => s.missingReason),
    [undefined,'auth-text','disabled','capture-error','attachment','metadata']);
});
