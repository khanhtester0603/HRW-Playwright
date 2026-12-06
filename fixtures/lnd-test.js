const { mkdirSync, readFileSync, rmSync } = require('node:fs');
const { dirname, join } = require('node:path');
const { test: base, expect } = require('./platform-test');
const { accountForRole } = require('../environments/staging/accounts');
const { selectOrganization, submitLogin, expectWorkplace } = require('../environments/staging/pages/login-page');
const { LND_BASE_URL } = require('./lnd-data');

// Đăng nhập Zuizui một lần cho mỗi worker rồi dùng lại phiên cho mọi test LnD.
// Tài khoản lấy theo role (mặc định `default`), cấu hình trong .env.zuizui.local. Không hard-code mật khẩu.
const LND_ROLE = process.env.LND_ROLE || 'default';

async function loginToLnd(browser, file) {
  const account = accountForRole(LND_ROLE);
  if (!account.org || !account.username || !account.password) {
    throw new Error(`Thiếu cấu hình tài khoản Zuizui cho role "${LND_ROLE}". Xem README.`);
  }
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await selectOrganization(page, account.org);
    await submitLogin(page, account);
    await expectWorkplace(page);
    await page.goto(`${LND_BASE_URL}/lnd/dashboard`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(url => url.origin === LND_BASE_URL && url.pathname.startsWith('/lnd'), { timeout: 30_000 });
    mkdirSync(dirname(file), { recursive: true });
    await context.storageState({ path: file });
  } finally {
    await context.close();
  }
}

const test = base.extend({
  // Không lưu trace, ảnh chụp, video để tránh lưu dữ liệu phiên (giống bộ test Zuizui).
  trace: 'off',
  screenshot: 'off',
  video: 'off',
  lndAuthFile: [async ({ browser }, use, workerInfo) => {
    const file = join(workerInfo.project.outputDir, '.auth', `lnd-${process.pid}-${workerInfo.workerIndex}.json`);
    // Trang đăng nhập staging đôi khi phản hồi chậm: thử lại một lần.
    await loginToLnd(browser, file).catch(() => loginToLnd(browser, file));
    try {
      await use(file);
    } finally {
      rmSync(file, { force: true });
    }
  }, { scope: 'worker', timeout: 120_000 }],
  storageState: async ({ lndAuthFile }, use) => {
    await use(lndAuthFile);
  },
  page: async ({ page, lndAuthFile }, use) => {
    // Khi bật "Hiện trình duyệt" (HRW_KEEP_BROWSER=1), context không nhận storageState, nên nạp cookie thủ công.
    if (process.env.HRW_KEEP_BROWSER === '1') {
      const { cookies } = JSON.parse(readFileSync(lndAuthFile, 'utf8'));
      await page.context().addCookies(cookies);
    }
    await use(page);
  },
});

// Mở một trang LnD ngoài phạm vi test (dùng trong beforeAll/afterAll).
async function withLndPage(browser, lndAuthFile, fn) {
  const context = await browser.newContext({ storageState: lndAuthFile });
  try {
    return await fn(await context.newPage());
  } finally {
    await context.close();
  }
}

module.exports = { test, expect, withLndPage };
