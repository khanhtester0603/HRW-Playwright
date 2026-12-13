const { mkdirSync, rmSync, existsSync, writeFileSync, utimesSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const { test: base, expect } = require('./platform-test');
const { login } = require('../environments/staging/pages/login-page');
const {
  ANN_BASE_URL, RUN, RUN_ERROR, LOG_DIR, runnerMarker, annAccount, missingAnnAccount,
} = require('./announcement-data');

// Cờ cho phép ghi dữ liệu AITEST lên staging. Script `npm run test:announcement` đặt sẵn ANN_ALLOW_WRITE=1;
// chạy trực tiếp `npx playwright test ...` mà không đặt cờ thì mọi ca ghi bị skip, chỉ ca gắn @ann-readonly chạy.
const ALLOW_WRITE = process.env.ANN_ALLOW_WRITE === '1';
const READONLY_TAG = '@ann-readonly';

// Ghi marker "runner này có chạy ca Thông báo" (một lần mỗi worker) để globalTeardown biết lượt nào cần dọn.
// Các ca sau chỉ cập nhật mtime: marker của runner đang chạy luôn mới, nên bước dọn marker mồ côi trong
// globalTeardown (PID chết hoặc cũ hơn 24 giờ, xem announcement-teardown.js) không xoá nhầm nó.
let markerWritten = false;
function markRunner() {
  const marker = runnerMarker(process.ppid);
  if (markerWritten && existsSync(marker)) {
    const now = new Date();
    try { utimesSync(marker, now, now); } catch { /* marker vừa bị xoá: bỏ qua */ }
    return;
  }
  mkdirSync(LOG_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(marker, JSON.stringify({ run: RUN, runnerPid: process.ppid, at: new Date().toISOString() }), { mode: 0o600 });
  markerWritten = true;
}

// Đăng nhập theo vai trò (admin, tao, d1, d2, nhan, ngoai), mỗi vai trò một lần cho mỗi worker, lưu storageState
// rồi dùng lại. Không lưu trace/ảnh/video để tránh lộ phiên. Mật khẩu đọc từ .env.zuizui.local.

async function loginRole(browser, role, file) {
  const account = annAccount(role);
  const context = await browser.newContext();
  context.setDefaultTimeout(30_000);
  context.setDefaultNavigationTimeout(60_000);
  try {
    const page = await context.newPage();
    await login(page, account);
    await page.goto(`${ANN_BASE_URL}/announcements/list`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(url => url.origin === ANN_BASE_URL && url.pathname.startsWith('/announcements'), { timeout: 30_000 });
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    await context.storageState({ path: file });
  } finally {
    await context.close();
  }
}

// Lấy _hid (tham số mọi request /call/...) từ request đầu tiên trang gửi.
async function readHid(page) {
  const request = await page.waitForRequest(r => r.url().includes('/call/') && r.url().includes('_hid='), { timeout: 30_000 });
  return new URL(request.url()).searchParams.get('_hid');
}

// Gọi API của app trong phiên của page (cookie dùng chung), trả { status, ok, json }.
function annApi(page, hid) {
  async function call(method, path, body) {
    const url = new URL(`${ANN_BASE_URL}/call/${path.replace(/^\//, '')}`);
    if (hid) url.searchParams.set('_hid', hid);
    const response = await page.request.fetch(url.toString(), {
      method,
      headers: { 'content-type': 'application/json' },
      data: body === undefined ? undefined : body,
      failOnStatusCode: false,
    });
    let json = null;
    try { json = await response.json(); } catch { /* không phải JSON */ }
    return { status: response.status(), ok: response.ok(), json, url: url.toString() };
  }
  return {
    call,
    get: path => call('GET', path),
    post: (path, body = {}) => call('POST', path, body),
    detail: (id, managerView = true) => call('POST', `im_api/announcements/${id}?isManagerView=${managerView}`, {}),
    list: (path, body = {}) => call('POST', `im_api/announcements/${path}?page=1&page_size=50`, body),
  };
}

const test = base.extend({
  trace: 'off',
  screenshot: 'off',
  video: 'off',
  // Hàm lấy file storageState của một vai trò (đăng nhập lần đầu khi cần).
  annAuth: [async ({ browser }, use, workerInfo) => {
    const files = new Map();
    const authFile = async role => {
      if (!files.has(role)) {
        // storageState (cookie phiên) để ngoài repo/test-results, trong thư mục tạm của hệ điều hành; xoá khi worker dừng.
        const file = join(tmpdir(), 'hrw-playwright-auth', `ann-${role}-${process.pid}-${workerInfo.workerIndex}.json`);
        await loginRole(browser, role, file);
        files.set(role, file);
      }
      return files.get(role);
    };
    try {
      await use(authFile);
    } finally {
      for (const file of files.values()) if (existsSync(file)) rmSync(file, { force: true });
    }
  }, { scope: 'worker', timeout: 300_000 }],
  // as(role) → { page, api, hid }: trang mới trong context đã đăng nhập vai trò đó. Đóng khi test kết thúc.
  as: async ({ browser, annAuth }, use, testInfo) => {
    if (RUN_ERROR) throw new Error(RUN_ERROR);
    testInfo.skip(!ALLOW_WRITE && !testInfo.tags.includes(READONLY_TAG),
      'Ca ghi dữ liệu AITEST lên staging: đặt ANN_ALLOW_WRITE=1 (npm run test:announcement đã đặt sẵn) để chạy.');
    markRunner();
    const contexts = [];
    const requireAccounts = (...roles) => {
      const missing = roles.flatMap(role => {
        const vars = missingAnnAccount(role);
        return vars.length ? [`${role.toUpperCase()}: ${vars.join(', ')}`] : [];
      });
      test.skip(missing.length > 0, `Thiếu biến môi trường tài khoản Thông báo — ${missing.join('; ')}`);
    };
    const open = async role => {
      requireAccounts(role);
      const context = await browser.newContext({ storageState: await annAuth(role), viewport: { width: 1440, height: 900 } });
      contexts.push(context);
      // Context tự tạo không nhận actionTimeout của config: đặt giới hạn để thao tác lỗi không treo tới hết test.
      context.setDefaultTimeout(30_000);
      context.setDefaultNavigationTimeout(60_000);
      const page = await context.newPage();
      const hidPromise = readHid(page);
      await page.goto(`${ANN_BASE_URL}/announcements/list`, { waitUntil: 'domcontentloaded' });
      const hid = await hidPromise;
      return { page, hid, api: annApi(page, hid), role };
    };
    open.requireAccounts = requireAccounts;
    try {
      await use(open);
    } finally {
      for (const context of contexts) await context.close().catch(() => {});
    }
  },
});

module.exports = { test, expect, annApi };
