const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test: base, expect, login } = require('./zuizui-test');
const { SHIFT_BASE_URL, shiftAccount } = require('./shift-data');
const { blockShiftWrites } = require('../environments/staging/pages/SHIFT/shift-common');

// Đăng nhập theo vai trò (admin, manager, employee), mỗi vai trò một lần cho mỗi worker, lưu storageState rồi dùng lại.
// Không lưu trace/ảnh/video để tránh lộ phiên. Mật khẩu chỉ đọc từ biến môi trường / .env.zuizui.local.
// Thiếu mật khẩu của vai trò nào thì test dùng vai trò đó bị skip (không fail).

async function loginRole(browser, role, file) {
  const context = await browser.newContext();
  context.setDefaultTimeout(30_000);
  context.setDefaultNavigationTimeout(60_000);
  try {
    const page = await context.newPage();
    const rejected = () => /\/account\/(invalidinfo|login)/.test(page.url());
    let loginError = null;
    await login(page, shiftAccount(role)).catch(e => { loginError = e; });
    if (!rejected()) await page.goto(`${SHIFT_BASE_URL}/shift/calendar/employee`, { waitUntil: 'domcontentloaded' });
    if (/\/account\/invalidinfo/.test(page.url())) {
      // Sai mật khẩu / tài khoản không hợp lệ: không thử lại để tránh khoá tài khoản.
      throw Object.assign(new Error(`Đăng nhập vai trò ${role} bị từ chối: sai thông tin đăng nhập (account/invalidinfo).`), { noRetry: true });
    }
    if (rejected()) throw new Error(`Đăng nhập vai trò ${role} chưa xong: vẫn ở trang đăng nhập.`);
    if (loginError) throw loginError;
    await expect(page).toHaveURL(url => url.origin === SHIFT_BASE_URL && url.pathname.startsWith('/shift'), { timeout: 30_000 });
    await context.storageState({ path: file });
  } finally {
    await context.close();
  }
}

const hasAccount = role => {
  const account = shiftAccount(role);
  return Boolean(account.username && account.password);
};

const test = base.extend({
  trace: 'off',
  screenshot: 'off',
  video: 'off',
  // Chế độ chỉ đọc (mặc định bật): chặn POST/PUT/DELETE tới /call/** trừ allowlist trong shift-data.js.
  readOnly: [true, { option: true }],

  // storageState (cookie phiên) lưu trong thư mục tạm của hệ điều hành, xoá khi worker kết thúc.
  // Kết quả đăng nhập (kể cả lỗi) được nhớ theo vai trò: mỗi worker đăng nhập mỗi vai trò tối đa 1 lần (Admin tối đa 2).
  shiftAuth: [async ({ browser }, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'shift-auth-'));
    const results = new Map();
    const authFile = role => {
      if (!results.has(role)) {
        const file = join(dir, `shift-${role}.json`);
        const attempt = () => loginRole(browser, role, file).then(() => file);
        // Admin: thử lại một lần khi trang đăng nhập chậm. QLĐV/NV (tài khoản test dễ bị khoá) và lỗi sai thông tin: không thử lại.
        const retry = role === 'admin';
        results.set(role, attempt().catch(e => (e.noRetry || !retry ? Promise.reject(e) : attempt())));
        results.get(role).catch(() => {});
      }
      return results.get(role);
    };
    try {
      await use(authFile);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, { scope: 'worker', timeout: 300_000 }],

  // as(role) → page mới trong context đã đăng nhập vai trò đó; page.blockedWrites liệt kê request ghi đã bị chặn.
  as: async ({ browser, shiftAuth, readOnly }, use) => {
    const contexts = [];
    const open = async role => {
      test.skip(!hasAccount(role), `Thiếu tài khoản cho vai trò ${role} (xem fixtures/shift-data.js).`);
      const state = await shiftAuth(role).catch(e => ({ error: e }));
      test.skip(Boolean(state.error), `Không đăng nhập được vai trò ${role}: ${state.error?.message.split('\n')[0]}`);
      const context = await browser.newContext({ storageState: state, viewport: { width: 1440, height: 900 } });
      contexts.push(context);
      context.setDefaultTimeout(20_000);
      context.setDefaultNavigationTimeout(60_000);
      const page = await context.newPage();
      page.blockedWrites = readOnly ? await blockShiftWrites(page) : [];
      return page;
    };
    await use(open);
    for (const context of contexts) await context.close().catch(() => {});
  },
  adminPage: async ({ as }, use) => use(await as('admin')),
  managerPage: async ({ as }, use) => use(await as('manager')),
  employeePage: async ({ as }, use) => use(await as('employee')),
});

module.exports = { test, expect, hasAccount };
