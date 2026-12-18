// Test offline cho scripts/seed-eh215.js: node --test scripts/seed-eh215.test.js
// Không mở trình duyệt, không gọi mạng. Playwright chỉ nhặt test trong ./tests nên file này không bị `npm test` chạy.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const seed = require('./seed-eh215');

const ID_A = '6b17ba0dda7e4c716ea69b10';
const ID_B = '6b17bd4ada7e4c716ea69bee';

test('thiếu cờ ghi: chỉ in kế hoạch, không nạp Playwright/không đăng nhập', async () => {
  assert.equal(seed.readConfig({ EH215_RUN: '202612181030' }, []).allowWrite, false);
  assert.equal(seed.readConfig({ EH215_RUN: '202612181030', EH215_ALLOW_WRITE: 'true' }, []).allowWrite, false);
  assert.equal(seed.readConfig({ EH215_RUN: '202612181030', EH215_ALLOW_WRITE: '1' }, []).allowWrite, true);
  assert.equal(seed.readConfig({ EH215_RUN: '202612181030' }, ['--apply']).allowWrite, true);

  const saved = { env: { ...process.env }, argv: process.argv, log: console.log, resolve: Module._resolveFilename };
  const loaded = [];
  const logs = [];
  process.env.EH215_RUN = '202612181030';
  delete process.env.EH215_ALLOW_WRITE;
  process.argv = [process.argv[0], 'seed-eh215.js'];
  console.log = (...args) => logs.push(args.join(' '));
  Module._resolveFilename = function (request, ...rest) {
    if (/playwright|accounts|login-page|lnd-pages|lnd-data/.test(request)) loaded.push(request);
    return saved.resolve.call(this, request, ...rest);
  };
  try {
    await seed.main();
  } finally {
    process.env = saved.env;
    process.argv = saved.argv;
    console.log = saved.log;
    Module._resolveFilename = saved.resolve;
  }
  assert.deepEqual(loaded, []);
  const out = logs.join('\n');
  assert.match(out, /Dry run/);
  assert.match(out, /AITEST-J202612181030/);
  assert.match(out, /AITEST-K202612181030/);
});

test('EH215_RUN bắt buộc và hợp lệ; EH215_DATE không còn bắt buộc', () => {
  assert.throws(() => seed.readConfig({}, []), /EH215_RUN/);
  assert.throws(() => seed.readConfig({ EH215_RUN: '2026-12-18' }, []), /EH215_RUN/);
  assert.throws(() => seed.readConfig({ EH215_RUN: '1234567890123' }, []), /EH215_RUN/);
  assert.doesNotThrow(() => seed.readConfig({ EH215_RUN: '202612181030' }, []));
});

test('tên/mã môn khác nhau giữa hai RUN và chứa nguyên RUN', () => {
  const a = seed.subjectPlan('202612181030');
  const b = seed.subjectPlan('202612181031');
  for (let i = 0; i < a.length; i += 1) {
    assert.notEqual(a[i].code, b[i].code);
    assert.notEqual(a[i].name, b[i].name);
    assert.ok(a[i].code.endsWith('202612181030') && a[i].name.endsWith('202612181030'));
  }
  assert.equal(new Set(a.map(s => s.code)).size, a.length);
  // RUN chỉ khác ở phần chữ: cách cũ (chỉ lấy chữ số) sẽ ra cùng mã.
  assert.notEqual(seed.subjectPlan('A1')[0].code, seed.subjectPlan('B1')[0].code);
});

test('mã môn <= 20 ký tự (giới hạn LnD), kể cả RUN dài nhất cho phép', () => {
  assert.equal(seed.SUBJECT_CODE_MAX_LENGTH, 20);
  for (const run of ['1', '202612181030', 'ABCDEFGHIJKL']) {
    for (const s of seed.subjectPlan(run)) assert.ok(s.code.length <= 20, s.code);
  }
});

test('chuẩn hoá ID: href (dùng lại) và response (tạo mới) ra cùng dạng', () => {
  assert.equal(seed.subjectIdFromHref(`/lnd/edit/${ID_A}`), ID_A);
  assert.equal(seed.subjectIdFromHref(`https://ic.zuizui.io/lnd/manager/detail/${ID_A}`), ID_A);
  assert.equal(seed.subjectIdFromResponse({ data: { lndSubject: { id: ID_A } } }), ID_A);
  assert.equal(seed.subjectIdFromHref(`/lnd/edit/${ID_A}`), seed.subjectIdFromResponse({ data: { lndSubject: { id: ID_A } } }));
  for (const bad of [null, '', '/lnd/manager/list', `/lnd/edit/${ID_A}/extra`, '/lnd/edit/xyz']) {
    assert.throws(() => seed.subjectIdFromHref(bad), /Cannot parse/);
  }
  for (const bad of [null, {}, { data: { lndSubject: {} } }, { data: { lndSubject: { id: 123 } } }, { data: { lndSubject: { id: 'abc' } } }]) {
    assert.throws(() => seed.subjectIdFromResponse(bad), /Cannot parse/);
  }
});

test('quyết định dùng lại/tạo mới chỉ theo khớp chính xác mã + tên; nhiều dòng khớp thì dừng', () => {
  const [m1] = seed.subjectPlan('202612181030');
  const exact = { code: m1.code, name: m1.name, hrefs: [`https://ic.zuizui.io/lnd/manager/detail/${ID_A}`] };
  assert.deepEqual(seed.decideSubject([], m1), { action: 'create' });
  assert.deepEqual(seed.decideSubject([exact], m1), { action: 'reuse', id: ID_A });
  // Khác RUN / chỉ khớp tên / chỉ khớp mã: không dùng lại.
  assert.deepEqual(seed.decideSubject([
    { ...exact, name: 'AITEST EH215 Mon 01 202612181029' },
    { ...exact, code: 'AITEST-J202612181029' },
    { ...exact, name: `${m1.name} copy` },
  ], m1), { action: 'create' });
  assert.throws(() => seed.decideSubject([exact, { ...exact, hrefs: [`/lnd/edit/${ID_B}`] }], m1), /Found 2 subjects/);
  assert.throws(() => seed.decideSubject([{ ...exact, hrefs: [`/lnd/edit/${ID_A}`, `/lnd/edit/${ID_B}`] }], m1), /2 distinct/);
  assert.throws(() => seed.decideSubject([{ ...exact, hrefs: [] }], m1), /0 distinct/);
});

test('dòng khớp còn nhãn nháp: dừng, không dùng lại, không tạo mới', () => {
  const [m1] = seed.subjectPlan('202612181030');
  const row = { code: m1.code, name: m1.name, hrefs: [`/lnd/edit/${ID_A}`] };
  assert.throws(() => seed.decideSubject([{ ...row, draft: true }], m1), /draft label/);
  assert.deepEqual(seed.decideSubject([{ ...row, draft: false }], m1), { action: 'reuse', id: ID_A });
  assert.equal(seed.hasDraftLabel(`${m1.name}\nBản nháp`), true);
  assert.equal(seed.hasDraftLabel(`${m1.name}\nCó bản nháp`), true);
  assert.equal(seed.hasDraftLabel(m1.name), false);
  assert.equal(seed.hasDraftLabel(undefined), false);
});
