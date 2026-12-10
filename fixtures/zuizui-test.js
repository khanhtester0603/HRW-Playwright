const { test: base, expect } = require('./platform-test');
const { accountForRole } = require('../environments/staging/accounts');
const {
  DEFAULT_COMPANY, openLoginForm, submitLogin, companyItem, selectCompany, expectWorkplace, login,
} = require('../environments/staging/pages/login-page');

const test = base.extend({
  role: [null, { option: true }],
  // Trace ghi lại cả mật khẩu điền vào form đăng nhập; ảnh chụp khi fail thì an toàn vì ô mật khẩu được che.
  trace: 'off',
  video: 'off',
  page: async ({ page, role }, use) => {
    if (role !== null) {
      const account = accountForRole(role);
      if (!account.username || !account.password) {
        throw new Error(`Thiếu cấu hình tài khoản Zuizui cho role "${role}". Xem README.`);
      }
      await login(page, account);
    }
    await use(page);
  },
});

module.exports = {
  test, expect, accountForRole, DEFAULT_COMPANY, openLoginForm, submitLogin, companyItem, selectCompany, expectWorkplace, login,
};
