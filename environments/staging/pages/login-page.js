const { expect } = require('@playwright/test');
const { staging: { appOrigin, loginOrigin } } = require('../..');

// Luồng đăng nhập staging (từ 10/12/2026): không còn bước nhập mã tổ chức.
// zuizui.io → id.zuizui.io/account/login (Tên đăng nhập/Mật khẩu)
//   → nếu tài khoản thuộc nhiều công ty: /account/selectorg, chọn công ty rồi bấm Tiếp tục
//   → zuizui.io/
const DEFAULT_COMPANY = 'Tiên Học Lễ';

async function openLoginForm(page) {
  await page.goto(appOrigin);
  await expect(page).toHaveURL(url => url.origin === loginOrigin && url.pathname === '/account/login');
}

async function submitLogin(page, { username, password }) {
  try {
    await page.getByRole('textbox', { name: 'Tên đăng nhập', exact: true }).fill(username);
    await page.getByPlaceholder('Nhập mật khẩu', { exact: true }).fill(password);
  } catch {
    throw new Error('Không thể điền thông tin vào form đăng nhập Zuizui.');
  }
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

const isSelectCompanyPage = url => url.origin === loginOrigin && url.pathname === '/account/selectorg';

function companyItem(page, company = DEFAULT_COMPANY) {
  return page.locator('.hrw-account-companies--item').filter({ has: page.getByText(company, { exact: true }) });
}

// Chọn công ty nếu trang /account/selectorg xuất hiện; tài khoản chỉ thuộc một công ty được chuyển thẳng vào app.
async function selectCompany(page, company = DEFAULT_COMPANY) {
  const isResetPassword = url => url.origin === loginOrigin && url.pathname === '/account/reset_password';
  await expect(page).toHaveURL(
    url => url.origin === appOrigin || isSelectCompanyPage(url) || isResetPassword(url), { timeout: 20_000 });
  const url = new URL(page.url());
  if (isResetPassword(url)) throw new Error('Tài khoản Zuizui đang bị yêu cầu tạo mật khẩu mới (/account/reset_password).');
  if (!isSelectCompanyPage(url)) return;
  const item = companyItem(page, company);
  await expect(item, `Tài khoản không thuộc công ty "${company}".`).toHaveCount(1);
  await item.click();
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
}

async function expectWorkplace(page) {
  await expect(page).toHaveURL(url => url.origin === appOrigin && url.pathname === '/', { timeout: 20_000 });
}

async function login(page, account) {
  await openLoginForm(page);
  await submitLogin(page, account);
  await selectCompany(page, account.company || DEFAULT_COMPANY);
  await expectWorkplace(page);
}

module.exports = {
  DEFAULT_COMPANY, openLoginForm, submitLogin, companyItem, selectCompany, expectWorkplace, login,
};
