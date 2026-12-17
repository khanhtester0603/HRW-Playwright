const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { parseEnv } = require('node:util');
const { join, resolve } = require('node:path');
const { test: base, expect } = require('../platform-test');
const { accountForRole } = require('../../environments/staging/accounts');
const { login } = require('../../environments/staging/pages/login-page');
const { DEPL_ORIGIN, RUN, ROLES } = require('./depl-data');
const { deployApi } = require('./depl-api');
const { DEPL_BUGS } = require('./depl-bugs');
const { bugAnnotations } = require('../checklist');
const { cachedAuth, secureLegacy } = require('./auth-cache');

// Bộ test DEPL chạy tuần tự (1 worker) qua nhiều file. Trạng thái lượt chạy (id chương trình, id công việc…)
// và kết quả từng case ghi ra .depl-run/<RUN>/ để case sau đọc lại kể cả khi worker khởi động lại sau lỗi,
// và để chạy lại một phần với cùng DEPL_RUN.
const RUN_DIR = resolve(__dirname, '../../.depl-run', RUN);
const STATE_FILE = join(RUN_DIR, 'state.json');
const RESULTS_FILE = join(RUN_DIR, 'results.json');
mkdirSync(RUN_DIR, { recursive: true });

const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2));

const state = {
  all: () => readJson(STATE_FILE, {}),
  get: key => readJson(STATE_FILE, {})[key],
  set: (key, value) => { const s = readJson(STATE_FILE, {}); s[key] = value; writeJson(STATE_FILE, s); return value; },
  // Danh sách chương trình đã tạo trong lượt (để ghi mục 6 và dọn).
  addProgram: (entry) => {
    const s = readJson(STATE_FILE, {});
    s.programs = s.programs || [];
    const found = s.programs.find(p => p.id === entry.id);
    if (found) Object.assign(found, entry); else s.programs.push({ createdAt: new Date().toISOString(), ...entry });
    writeJson(STATE_FILE, s);
  },
};

// Kết quả theo ID case: Pass | Cần xác nhận | Fail | Bỏ qua.
const STATUS = { pass: 'Pass', cxn: 'Cần xác nhận', fail: 'Fail', skip: 'Bỏ qua' };
const results = {
  all: () => readJson(RESULTS_FILE, {}),
  set: (id, status, note = '') => {
    const r = readJson(RESULTS_FILE, {});
    r[id] = { status, note: String(note).slice(0, 600), at: new Date().toISOString() };
    writeJson(RESULTS_FILE, r);
  },
};

// Mật khẩu: chỉ từ biến môi trường hoặc .env.zuizui.local (theo tên biến ở bảng vai trò). Không log giá trị.
function envValue(key) {
  if (process.env[key]) return process.env[key];
  try {
    return parseEnv(readFileSync(resolve(__dirname, '../../.env.zuizui.local'), 'utf8'))[key];
  } catch { return undefined; }
}

function accountFor(role) {
  const r = ROLES[role];
  if (!r) throw new Error(`Vai trò DEPL không biết: ${role}`);
  const base = accountForRole('default');
  const override = accountForRole(`depl_${role}`);
  return {
    company: base.company,
    username: override.username || r.username || base.username,
    password: override.password || (r.passwordVar ? envValue(r.passwordVar) : base.password),
  };
}

async function loginRole(browser, role) {
  const account = accountFor(role);
  if (!account.username || !account.password) throw new Error(`Thiếu tài khoản cho vai trò DEPL "${role}". Xem test data mục 1.`);
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await login(page, account);
    await page.goto(`${DEPL_ORIGIN}/deploy`);
    await expect(page).toHaveURL(/\/deploy\//, { timeout: 30_000 });
    return await context.storageState();
  } finally {
    await context.close();
  }
}

// Phiên đăng nhập theo vai trò dùng lại trong cả lượt (tối đa 60 phút).
function authState(browser, role) {
  return cachedAuth(RUN, role, () => loginRole(browser, role).catch(() => loginRole(browser, role)));
}

// Trang của form tạo có beforeunload: chấp nhận để điều hướng không bị huỷ. Dialog khác (alert XSS…) ghi lại rồi đóng.
function guardDialogs(page, log) {
  page.on('dialog', dialog => {
    if (dialog.type() === 'beforeunload') return dialog.accept();
    log.push(`${dialog.type()}: ${dialog.message()}`);
    return dialog.dismiss();
  });
}

const test = base.extend({
  trace: 'off',
  video: 'off',
  screenshot: 'off',
  // as('cht') → Page đã đăng nhập bằng CHT (mỗi vai trò một context, đóng sau test).
  as: async ({ browser }, use, testInfo) => {
    const contexts = {};
    const dialogs = [];
    const open = async role => {
      if (!contexts[role]) {
        const context = await browser.newContext({ storageState: await authState(browser, role), viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
        const page = await context.newPage();
        guardDialogs(page, dialogs);
        contexts[role] = { context, page };
      }
      return contexts[role].page;
    };
    open.dialogs = dialogs;
    open.api = async role => deployApi((await open(role)).context().request);
    await use(open);
    if (dialogs.length) testInfo.annotations.push({ type: 'dialog', description: dialogs.join(' | ') });
    await Promise.all(Object.values(contexts).map(c => c.context.close().catch(() => {})));
  },
  // QC: trước mỗi lượt đọc nhân viên DP-AITEST-1 qua HR API; có tên không phải "Nguyễn Văn AI…" thì dừng.
  // Kết quả giữ 30 phút trong state của lượt.
  storeGuard: [async ({ browser }, use, testInfo) => {
    if (process.env.DEPL_ALLOW_WRITE !== '1' || testInfo.config.workers !== 1) {
      throw new Error('DEPL có ghi dữ liệu staging. Chạy DEPL_ALLOW_WRITE=1 npm run test:depl với một worker.');
    }
    secureLegacy(resolve(__dirname, '../../.depl-run'));
    const last = state.get('storeGuard');
    if (!last || Date.now() - last.at > 30 * 60_000) {
      const context = await browser.newContext({ storageState: await authState(browser, 'admin') });
      try {
        const page = await context.newPage();
        await page.goto('https://hr.zuizui.io/', { waitUntil: 'domcontentloaded' }).catch(() => {});
        const r = await page.request.get('https://hr.zuizui.io/call/hr_api/employees/list?page=1&page_size=50&statusactive=1&departmentId=14208');
        const body = await r.json().catch(() => ({}));
        const list = body?.data?.data || [];
        const names = list.map(e => e.fullName || e.name || e.displayName || '');
        const bad = names.filter(n => !/^Nguyễn Văn AI\b/.test(n));
        if (!list.length || bad.length) {
          state.set('storeGuard', { at: Date.now(), ok: false, bad, count: list.length });
          throw new Error(`Dừng: DP-AITEST-1 có nhân viên không phải AITEST hoặc đọc HR API lỗi (${r.status()}, ${list.length} người, lạ: ${bad.join(', ')})`);
        }
        state.set('storeGuard', { at: Date.now(), ok: true, count: list.length });
      } finally {
        await context.close();
      }
    } else if (!last.ok) {
      throw new Error(`Dừng: kiểm tra DP-AITEST-1 lần trước không đạt (${(last.bad || []).join(', ')})`);
    }
    await use();
  }, { auto: true }],
  // Ghi kết quả case. Tiêu đề test bắt đầu bằng ID ("DEPL-B02 …") hoặc khai báo nhiều ID qua annotation "ids".
  // Trong test: verdict.cxn(note) đánh Cần xác nhận (không fail); verdict.skip(note) đánh Bỏ qua và dừng test.
  verdict: [async ({}, use, testInfo) => {
    const ids = (testInfo.annotations.find(a => a.type === 'ids')?.description || testInfo.title.match(/^(DEPL-[A-Z]\d+)/)?.[1] || '')
      .split(',').map(s => s.trim()).filter(Boolean);
    const marks = {};
    const failures = new Map();
    const notes = [];
    const v = {
      ids,
      note: text => notes.push(text),
      cxn: (text, id) => { for (const i of id ? [id] : ids) marks[i] = { status: STATUS.cxn, note: text }; notes.push(text); },
      fail: (text, id) => {
        for (const key of id ? [id] : (ids.length ? ids : [null])) {
          const previous = failures.get(key);
          failures.set(key, previous ? previous + ' | ' + text : text);
        }
      },
      pass: (text, id) => { for (const i of id ? [id] : ids) marks[i] = { status: STATUS.pass, note: text }; },
      skip: text => { for (const i of ids) marks[i] = { status: STATUS.skip, note: text }; test.skip(true, text); },
      // Kiểm mềm cho kỳ vọng [CXN]/[NGHI LỖI]: sai thì đánh Cần xác nhận, không fail.
      check: async (fn, text, id) => {
        try { await fn(); return true; } catch (e) {
          v.cxn(`${text}: ${String(e.message).split('\n').find(l => l.trim() && !/^\s*at /.test(l)) || e.message}`.slice(0, 400), id);
          return false;
        }
      },
    };
    await use(v);
    // Một kiểm tra đạt sau đó không được ghi đè lỗi đã phát hiện.
    const marked = [...failures.keys()].filter(Boolean);
    for (const id of marked) {
      if (!ids.includes(id)) ids.push(id);
      marks[id] = { status: STATUS.fail, note: failures.get(id) };
    }
    const error = testInfo.error && String(testInfo.error.message || '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').filter(Boolean).slice(0, 3).join(' ');
    for (const id of ids) {
      if (marks[id] && marks[id].status !== STATUS.pass) { results.set(id, marks[id].status, [marks[id].note, error].filter(Boolean).join(' | ')); continue; }
      if (testInfo.status === 'skipped') results.set(id, STATUS.skip, testInfo.annotations.find(a => a.type === 'skip')?.description || notes.join('; '));
      else if (testInfo.status === 'passed') results.set(id, STATUS.pass, notes.join('; '));
      else results.set(id, STATUS.fail, error || testInfo.status);
    }
    // bug-bot chỉ đọc test failed/timedOut: case bị đánh Fail thì gắn thông tin bug và làm test thất bại.
    const failed = marked.length ? marked : (['failed', 'timedOut'].includes(testInfo.status) ? ids : []);
    // Mỗi lần thử có kết quả riêng. Bộ đọc JSON gom các test cùng case sau khi retry xong.
    const bugId = failed.find(id => DEPL_BUGS[id]) || failed[0];
    if (bugId) testInfo.annotations.push(...bugAnnotations({ case: bugId, ...DEPL_BUGS[bugId] }));
    if (failures.size && testInfo.status === 'passed') {
      throw new Error([...failures].map(([id, note]) => `${id || testInfo.title} Fail: ${note}`).join(' | '));
    }
  }, { auto: true }],
});

// Đánh dấu một test bao nhiêu ID case.
const ids = (...list) => ({ tag: '@depl', annotation: { type: 'ids', description: list.join(',') } });

// Lấy dữ liệu cần có từ lượt trước; nếu thiếu thì bỏ qua test (case phụ thuộc chưa tạo được dữ liệu).
function need(verdict, value, what) {
  if (value === undefined || value === null) verdict.skip(`Thiếu dữ liệu: ${what} (bước trước chưa tạo được)`);
  return value;
}

module.exports = { test, expect, state, results, STATUS, ids, need, RUN_DIR, accountFor };
