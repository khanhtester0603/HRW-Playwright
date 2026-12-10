const { test: base, expect } = require('./platform-test');
const { accountForRole } = require('../environments/staging/accounts');
const { openOrgForm, hasOrgForm, selectOrganization, submitLogin, expectWorkplace } = require('../environments/staging/pages/login-page');

const test = base.extend({
  role: [null, { option: true }],
  // Trace ghi lại cả mật khẩu điền vào form đăng nhập; ảnh chụp khi fail thì an toàn vì ô mật khẩu được che.
  trace: 'off',
  video: 'off',
  page: async ({ page, role }, use) => {
    if (role !== null) {
      const account = accountForRole(role);
      if (!account.org || !account.username || !account.password) {
        throw new Error(`Thiếu cấu hình tài khoản Zuizui cho role "${role}". Xem README.`);
      }
      await selectOrganization(page, account.org);
      await submitLogin(page, account);
      await expectWorkplace(page);
    }
    await use(page);
  },
});

module.exports = { test, expect, accountForRole, openOrgForm, hasOrgForm, selectOrganization, submitLogin, expectWorkplace };
