const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { createStepWithShot } = require('../evidence');
const { bugAnnotations } = require('../../../fixtures/checklist');
const fs = require('node:fs');
const path = require('node:path');

test('evidence / Thu bằng chứng đúng phiên', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'shots-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const attachments = new Map();
  const info = { project: { name: 'local' }, testId: 'id', retry: 1,
    outputPath: name => path.join(dir, name),
    attach: async (name, options) => attachments.set(name, options) };
  const step = createStepWithShot({ info: () => info, step: (_, fn) => fn() });
  const [sender, receiver] = await Promise.all(['sender', 'receiver'].map(async role => {
    const page = await browser.newPage();
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<button>OK</button>' }));
    await page.goto('http://local.test/' + role + '?secret=x');
    return page;
  }));
  const run = (page, fn = async () => 42) => step(page, 'Check', fn, { role: 'receiver' });
  const read = i => JSON.parse(attachments.get('step-' + i + '.json').body);
  const previous = process.env.HRW_STEP_SHOTS;
  t.after(() => previous === undefined ? delete process.env.HRW_STEP_SHOTS : process.env.HRW_STEP_SHOTS = previous);
  process.env.HRW_STEP_SHOTS = '0';
  assert.equal(await run(sender), 42);
  assert.ok(!read(1).screenshot);
  process.env.HRW_STEP_SHOTS = '1';
  const originalError = Error('original');
  const caught = await run(receiver, () => { throw originalError; }).catch(e => e);
  const metadata = read(2);
  assert.equal(metadata.role, 'receiver');
  assert.equal(metadata.retry, 1);
  assert.equal(caught, originalError);
  assert.equal(metadata.url, 'http://local.test/receiver');
  assert.ok(fs.statSync(attachments.get('step-2.png').path).size);
  await receiver.setContent('<input type=text autocomplete=current-password value=visible>');
  await run(receiver);
  assert.ok(!read(3).screenshot);
  await receiver.setContent('<button>Đăng nhập</button>');
  await run(receiver);
  assert.ok(!read(4).screenshot);
  await receiver.close();
  await run(receiver);
  assert.ok(!read(5).screenshot);
  const screenshot = sender.screenshot.bind(sender);
  sender.screenshot = async options => {
    const bytes = await screenshot(options);
    await sender.goto('http://local.test/login');
    return bytes;
  };
  await run(sender);
  assert.ok(!read(6).screenshot);
  assert.ok(!fs.existsSync(info.outputPath('step-6.png')));
  await sender.goto('http://local.test/sender');
  sender.screenshot = async ({ timeout }) => { assert.ok(timeout > 0); throw Error('timeout'); };
  assert.equal(await run(sender), 42);
  assert.ok(!read(7).screenshot);
  assert.deepEqual(bugAnnotations({ case: 'TNB-1', data: 'password=foo' }), [
    { type: 'case', description: 'TNB-1' }, { type: 'data', description: '[redacted]' },
  ]);
});

test('evidence / Che có chọn lọc, giữ chữ để QC đối chiếu', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'shots-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const info = { project: { name: 'local' }, testId: 'id', retry: 0, outputPath: name => path.join(dir, name), attach: async () => {} };
  const step = createStepWithShot({ info: () => info, step: (_, fn) => fn() });
  const page = await browser.newPage();
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body:
    '<div id=ok>Lưu thành công</div><div id=mail>nv@example.com</div><div id=tel>0912 345 678</div><img id=pic src="data:,">' +
    '<input id=title value="Tên task"><input id=phone value="0912345678"><input id=em type=email>' }));
  await page.goto('http://local.test/form');
  let masked;
  const screenshot = page.screenshot.bind(page);
  page.screenshot = async options => {
    assert.equal(options.style, undefined);
    masked = await options.mask[0].evaluateAll(list => list.map(e => e.id).filter(Boolean));
    return screenshot(options);
  };
  const previous = process.env.HRW_STEP_SHOTS;
  t.after(() => previous === undefined ? delete process.env.HRW_STEP_SHOTS : process.env.HRW_STEP_SHOTS = previous);
  process.env.HRW_STEP_SHOTS = '1';
  await step(page, 'Lưu', async () => {}, { role: 'qc' });
  assert.deepEqual(masked.sort(), ['em', 'mail', 'phone', 'pic', 'tel']);
  assert.equal(await page.locator('[data-bot-mask]').count(), 0);
  assert.ok(fs.statSync(path.join(dir, 'step-1.png')).size);
});
