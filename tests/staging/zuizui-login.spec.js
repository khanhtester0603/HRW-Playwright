const { checklist } = require('../../fixtures/checklist');
const { staging: { appOrigin, loginOrigin } } = require('../../environments');
const {
  test, expect, accountForRole, DEFAULT_COMPANY, openLoginForm, submitLogin, companyItem, selectCompany, expectWorkplace,
} = require('../../fixtures/zuizui-test');

async function expectAttendanceLink(page) {
  await expectWorkplace(page);
  await expect(page.getByRole('link', { name: 'Chấm công', exact: true })).toBeVisible({ timeout: 20_000 });
}

function requireAccount() {
  const account = accountForRole();
  expect(Boolean(account.username && account.password), 'Thiếu cấu hình tài khoản Zuizui. Xem README.').toBe(true);
  return account;
}

test('Form đăng nhập có trường mật khẩu được che và tùy chọn khôi phục', { tag: '@zuizui', annotation: checklist(
  "Mở Zuizui và xác nhận chuyển thẳng tới form đăng nhập (không còn bước mã tổ chức)",
  "Kiểm tra ô đăng nhập và trường mật khẩu được che",
  "Kiểm tra tùy chọn quên mật khẩu và đăng nhập bằng mã QR",
) }, async ({ page }) => {
  await openLoginForm(page);

  await expect(page.getByRole('textbox', { name: 'Tên đăng nhập', exact: true })).toBeVisible();
  const passwordField = page.getByPlaceholder('Nhập mật khẩu', { exact: true });
  await expect(passwordField).toBeVisible();
  await expect(passwordField).toHaveAttribute('type', 'password');
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bạn quên mật khẩu?', exact: true })).toHaveAttribute('href', '/account/forgetpassword');
  await expect(page.getByRole('button', { name: 'Đăng nhập bằng mã QR', exact: true })).toBeVisible();
});

test('Không thể tiếp tục khi chưa chọn công ty', { tag: '@zuizui', annotation: checklist(
  "Đăng nhập bằng tài khoản thuộc nhiều công ty",
  "Kiểm tra trang chọn công ty và nút Tiếp tục bị vô hiệu hóa khi chưa chọn",
  "Chọn công ty và kiểm tra nút Tiếp tục được bật",
) }, async ({ page }) => {
  const account = requireAccount();
  const company = account.company || DEFAULT_COMPANY;
  await openLoginForm(page);
  await submitLogin(page, account);

  const isSelectCompany = url => url.origin === loginOrigin && url.pathname === '/account/selectorg';
  await expect(page).toHaveURL(url => url.origin === appOrigin || isSelectCompany(url), { timeout: 20_000 });
  test.skip(!isSelectCompany(new URL(page.url())), 'Tài khoản chỉ thuộc một công ty nên không có trang chọn công ty.');
  await expect(page.getByText('Chọn một để tiếp tục')).toBeVisible();
  const next = page.getByRole('button', { name: 'Tiếp tục', exact: true });
  await expect(next).toBeDisabled();

  await companyItem(page, company).click();
  await expect(next).toBeEnabled();
});

test('Đăng nhập Zuizui và chọn công ty', { tag: '@zuizui', annotation: checklist(
  "Mở Zuizui và gửi form đăng nhập",
  "Chọn công ty",
  "Xác nhận đã vào màn hình làm việc",
  "Tải lại và kiểm tra phiên đăng nhập còn hiệu lực",
) }, async ({ page }) => {
  const account = requireAccount();

  await test.step('Mở Zuizui và gửi form đăng nhập', async () => {
    await openLoginForm(page);
    await submitLogin(page, account);
  });

  await test.step('Chọn công ty', async () => {
    await selectCompany(page, account.company || DEFAULT_COMPANY);
  });

  await test.step('Xác nhận đã vào màn hình làm việc', async () => {
    await expectAttendanceLink(page);
  });

  await test.step('Tải lại và kiểm tra phiên đăng nhập còn hiệu lực', async () => {
    await page.reload();
    await expectAttendanceLink(page);
  });
});
