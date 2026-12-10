const { expect } = require('@playwright/test');
const { staging: { appOrigin, loginOrigin } } = require('../..');

// Từ 10/12/2026 staging đổi luồng đăng nhập: zuizui.io mở thẳng form Tên đăng nhập/Mật khẩu, đăng nhập xong
// mới tới id.zuizui.io/account/selectorg để chọn công ty (chỉ khi tài khoản thuộc nhiều công ty).
// Các hàm dưới đây chạy được cả luồng cũ (nhập mã tổ chức trước) lẫn luồng mới.

// Trang chọn công ty chỉ hiện tên, không có mã tổ chức: ánh xạ mã → tên (đổi bằng ZUIZUI_COMPANY_NAME nếu cần).
const COMPANY_NAMES = { THL: 'Tiên Học Lễ' };
const companyName = org => process.env.ZUIZUI_COMPANY_NAME || COMPANY_NAMES[String(org || '').toUpperCase()] || org;

// Mã tổ chức gắn với page để bước chọn công ty sau đăng nhập biết cần chọn công ty nào.
const pendingOrg = new WeakMap();

const isOrgForm = url => url.origin === loginOrigin && url.pathname === '/account/org';
const isLoginForm = url => url.origin === loginOrigin && url.pathname === '/account/login';

// Luồng cũ: form mã tổ chức. Luồng mới không còn form này.
async function openOrgForm(page) {
  await page.goto(appOrigin);
  await expect(page).toHaveURL(url => isOrgForm(url));
}

async function hasOrgForm(page) {
  await page.goto(appOrigin);
  await expect(page).toHaveURL(url => isOrgForm(url) || isLoginForm(url));
  return isOrgForm(new URL(page.url()));
}

// Mở form đăng nhập. Luồng cũ: nhập mã tổ chức rồi Tiếp tục. Luồng mới: ghi nhớ mã để chọn công ty sau đăng nhập.
async function selectOrganization(page, org) {
  pendingOrg.set(page, org);
  if (await hasOrgForm(page)) {
    await page.getByRole('textbox').fill(org);
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  }
  await expect(page).toHaveURL(url => url.origin === loginOrigin);
  await expect(page.getByRole('textbox', { name: 'Tên đăng nhập', exact: true })).toBeVisible();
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

// Trang chọn công ty (luồng mới, tài khoản thuộc nhiều công ty): bấm tên công ty rồi Tiếp tục.
async function chooseCompany(page, org = pendingOrg.get(page)) {
  const name = companyName(org);
  if (!name) throw new Error('Thiếu mã tổ chức để chọn công ty sau khi đăng nhập.');
  await page.locator('.hrw-account-companies--item').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).first().click();
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
}

async function expectWorkplace(page) {
  const atWorkplace = url => url.origin === appOrigin && url.pathname === '/';
  await expect(page).toHaveURL(url => atWorkplace(url) || (url.origin === loginOrigin && url.pathname === '/account/selectorg'), { timeout: 20_000 });
  if (!atWorkplace(new URL(page.url()))) await chooseCompany(page);
  await expect(page).toHaveURL(atWorkplace, { timeout: 20_000 });
}

// Đăng nhập trọn gói: mở form, gửi, chọn công ty nếu được hỏi, chờ vào màn hình làm việc.
async function loginZuizui(page, { org, username, password }) {
  await selectOrganization(page, org);
  await submitLogin(page, { username, password });
  await expectWorkplace(page);
}

module.exports = {
  openOrgForm, hasOrgForm, selectOrganization, submitLogin, chooseCompany, expectWorkplace, loginZuizui, companyName,
};
