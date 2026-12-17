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
  assert.equal(read(1).screenshotSkipped, 'disabled');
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
  sender.screenshot = async ({ timeout }) => { assert.ok(timeout > 0); throw Error('fake credential leaked'); };
  assert.equal(await run(sender), 42);
  assert.ok(!read(7).screenshot);
  assert.equal(read(7).screenshotSkipped, 'capture-error');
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

test('evidence / Verify redaction in the saved PNG and skip unsafe frames', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'shots-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const previous = process.env.HRW_STEP_SHOTS;
  t.after(() => previous === undefined ? delete process.env.HRW_STEP_SHOTS : process.env.HRW_STEP_SHOTS = previous);
  process.env.HRW_STEP_SHOTS = '1';
  const info = { project: { name: 'local' }, testId: 'id', retry: 0,
    outputPath: name => path.join(dir, name),
    attach: async (name, options) => {
      if (options.body) fs.writeFileSync(info.outputPath(name), options.body);
    } };
  const step = createStepWithShot({ info: () => info, step: (_, fn) => fn() });
  const page = await browser.newPage();
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto('http://local.test/form');
  let index = 0;
  async function run(html) {
    await page.setContent(html);
    await step(page, 'Save', async () => {}, { role: 'qc' });
    return JSON.parse(fs.readFileSync(info.outputPath('step-' + ++index + '.json')));
  }
  const fields = [
    '<input name=access_token value=abcd>',
    '<textarea>Cookie: sid=fake</textarea>',
    '<input value="Authorization: Bearer fake">',
    '<input placeholder="Basic YWJjZGVmZw==">',
    '<input value="eyJfake.payload.signature">',
    '<input value="abcdefghijklmnopqrstuvwxyz0123456789ABCD">',
    '<select name=token><option>fake</option></select>',
    '<select><option value=1>nv@example.com</option></select>',
    '<select><option>Public</option><option label="nv@example.com" value=2>Other</option></select>',
    '<div contenteditable>fake</div>',
    '<div role=textbox>fake</div>',
    '<div data-sensitive>fake</div>',
    '<input value="Task title">',
  ];
  const metadata = await run('<style>body{margin:0}body>*{display:block;width:250px;height:32px;margin:0;box-sizing:border-box}</style>' + fields.join(''));
  assert.equal(await page.locator('[data-bot-mask]').count(), 0);
  assert.equal(await page.locator('input').first().evaluate(el => getComputedStyle(el).opacity), '1');
  const png = fs.readFileSync(info.outputPath(metadata.screenshot)).toString('base64');
  const covered = await page.evaluate(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return [...document.body.children].map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return ctx.getImageData(x, y, width, height).data.every((v, i) => v === [255, 0, 255, 255][i % 4]);
    });
  }, png);
  assert.deepEqual(covered, fields.map((_, i) => i < fields.length - 1));
  for (const [html, reason] of [
    ['<span>Cookie</span><div>sid=foo</div>', 'sensitive-text'],
    ['<span>Access To<b>ken</b></span><div>abc</div>', 'sensitive-text'],
    ['Authorization: Basic fake', 'sensitive-text'],
    ['<style>div::after{content:"token=fake"}</style><div></div>', 'sensitive-text'],
    ['<div data-private style="display:contents">fake</div>', 'unsafe-element'],
    ['<div id=host></div><script>host.attachShadow({mode:"open"}).innerHTML="fake"</script>', 'unsafe-element'],
    ['<div id=host></div><script>host.attachShadow({mode:"closed"}).innerHTML="Bearer fake"</script>', 'unsafe-element'],
    ['<secret-box></secret-box>', 'unsafe-element'],
    ['<canvas></canvas>', 'unsafe-element'],
  ]) {
    assert.equal((await run(html)).screenshotSkipped, reason);
    assert.ok(!fs.existsSync(info.outputPath('step-' + index + '.png')));
  }
  const context = page.context();
  const openSession = context.newCDPSession;
  context.newCDPSession = async () => { throw Error('fake private details'); };
  assert.equal((await run('<input name=token>')).screenshotSkipped, 'capture-error');
  assert.equal(await page.locator('[data-bot-mask]').count(), 0);
  context.newCDPSession = openSession;
  const screenshot = page.screenshot.bind(page);
  page.screenshot = async options => {
    await page.locator('#host').evaluate(el => el.attachShadow({ mode: 'closed' }).textContent = 'Bearer fake');
    return screenshot(options);
  };
  assert.equal((await run('<div id=host></div>')).screenshotSkipped, 'unsafe-element');
  assert.ok(!fs.existsSync(info.outputPath('step-' + index + '.png')));
  page.screenshot = async options => {
    await page.fill('input', 'Bearer fake');
    return screenshot(options);
  };
  assert.equal((await run('<input value="Task">')).screenshotSkipped, 'page-changed');
  assert.equal(await page.locator('[data-bot-mask]').count(), 0);
});

test('API step skips UI screenshot and records new soft failures only', async () => {
  const rows = [];
  const info = { project: { name: 'local' }, errors: [Error('previous')],
    attach: async (_, options) => rows.push(JSON.parse(options.body)) };
  const step = createStepWithShot({ info: () => info, step: (_, fn) => fn() });
  const page = { url: () => 'https://local.test/unrelated' };
  const options = { role: 'D1', apiPath: '/call/example' };
  await step(page, 'first', async () => {}, options);
  await step(page, 'second', async () => info.errors.push(Error('soft')), options);
  assert.deepEqual(rows.map(row => row.result), ['passed', 'failed']);
  assert.equal(rows[1].screenshotSkipped, 'api-only');
  assert.equal(rows[1].url, 'https://local.test/call/example');
});

test('evidence / R12 che dữ liệu cá nhân bị chia giữa nhiều phần tử', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'shots-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const previous = process.env.HRW_STEP_SHOTS;
  t.after(() => previous === undefined ? delete process.env.HRW_STEP_SHOTS : process.env.HRW_STEP_SHOTS = previous);
  process.env.HRW_STEP_SHOTS = '1';
  const info = { project: { name: 'local' }, testId: 'id', retry: 0,
    outputPath: name => path.join(dir, name),
    attach: async (name, options) => { if (options.body) fs.writeFileSync(info.outputPath(name), options.body); } };
  const step = createStepWithShot({ info: () => info, step: (_, fn) => fn() });
  const page = await browser.newPage();
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto('http://local.test/form');
  let index = 0;
  async function run(html) {
    await page.setContent(html);
    await step(page, 'Save', async () => {}, { role: 'qc' });
    return JSON.parse(fs.readFileSync(info.outputPath('step-' + ++index + '.json')));
  }
  const rows = [
    ['mail1', 'nv<span>@example.com</span>'],
    ['mail2', '<span>nv@</span><span>example.com</span>'],
    ['tel', '<span>0912</span> <span>345</span> <b>678</b>'],
    ['digits', 'Mã <span>12345</span><span>6789</span>'],
    ['mixed', '<span>a@b.c</span> và <i>nv</i><i>@x.vn</i>'],
    ['plain', '<span>Lưu</span> <span>thành công</span> <i>12</i><i>345</i>'],
  ];
  const css = '<style>body{margin:0}body>div{display:block;width:300px;height:32px;margin:0}</style>';
  const html = css + rows.map(([id, body]) => `<div id=${id}>${body}</div>`).join('') +
    '<div id=hidden><span>nv</span><script>"@a.b"</script><span>Ẩn</span></div>';
  const metadata = await run(html);
  assert.ok(metadata.screenshot, JSON.stringify(metadata));
  assert.equal(await page.locator('[data-bot-mask]').count(), 0);
  const png = fs.readFileSync(info.outputPath(metadata.screenshot)).toString('base64');
  const covered = await page.evaluate(async ({ data, ids }) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return ids.map(id => {
      const { x, y, width, height } = document.getElementById(id).getBoundingClientRect();
      const pixels = ctx.getImageData(x, y, width, height).data;
      const magenta = pixels.every((v, i) => v === [255, 0, 255, 255][i % 4]);
      return magenta;
    });
  }, { data: png, ids: [...rows.map(([id]) => id), 'hidden'] });
  // Ảnh gốc của bản tái hiện (email chia hai span) trước đây giữ nguyên chữ; nay phủ kín dòng chứa email.
  assert.deepEqual(covered, [true, true, true, true, true, false, false]);
  // Chỉ <body> chứa trọn giá trị: không có vùng che an toàn nên bỏ ảnh và ghi lý do.
  for (const body of ['nv<span>@example.com</span>', '0912 <span>345 678</span><div>Lưu</div>']) {
    const skipped = await run(body);
    assert.equal(skipped.screenshotSkipped, 'sensitive-text');
    assert.ok(!fs.existsSync(info.outputPath('step-' + index + '.png')));
  }
  assert.equal(await page.locator('[data-bot-mask]').count(), 0);
});
