const { checklist, bugAnnotations } = require('../../fixtures/checklist');
const { randomUUID } = require('node:crypto');
const { test, expect, openTestSession, stepWithShot } = require('../../fixtures/platform-test');
const { loginToHaraworks } = require('../../environments/production/pages/login-page');
const { accountForRole } = require('../../environments/production/accounts');

const { InternalMailPage } = require('../../environments/production/pages/internal-mail-page');

const receiverRole = 'store_manager';
const receiverCode = 'AUTO000340';

test(`TNB · Admin gửi thư nội bộ và ${receiverCode} nhận được`, { tag: '@tnb', annotation: [...checklist(
  "Mở HaraWorks và xác nhận chuyển hướng đến /account/org",
  "Nhập mã tổ chức và bấm Tiếp tục",
  "Chờ form tại /account/login",
  "Đăng nhập bằng tài khoản admin",
  "Mở trực tiếp form soạn thư",
  `Chọn đúng người nhận ${receiverCode}`,
  "Nhập tiêu đề và nội dung rồi gửi thư",
  "Kiểm tra thư có trong mục Đã Gửi của admin",
  "Đăng nhập bằng tài khoản người nhận trong phiên riêng",
  "Mở hộp thư đến và đối chiếu nội dung",
), ...bugAnnotations({
  case: 'TNB-SEND-RECEIVE', severity: 'Major', data: 'admin → ' + receiverRole,
  expected: 'Thư có trong Đã gửi của admin và Hộp thư đến của đúng người nhận, tiêu đề và nội dung trùng khớp.',
})] }, async ({ page, browser }) => {
  test.setTimeout(150_000);
  const receiver = accountForRole(receiverRole);
  expect(receiver.username?.toUpperCase(), `Role ${receiverRole} phải trỏ đến ${receiverCode}.`).toBe(receiverCode);
  expect(Boolean(receiver.org && receiver.password), 'Thiếu cấu hình đăng nhập của người nhận.').toBe(true);

  const subject = `[TNB] Kiểm thử thư nội bộ ${randomUUID()}`;
  const message = `Thư kiểm thử tự động. Mã đối chiếu: ${subject}`;

  await loginToHaraworks(page, 'admin', { stepWithShot });
  const senderMail = new InternalMailPage(page);

  await stepWithShot(page, 'Mở trực tiếp form soạn thư', async () => {
    await senderMail.openCompose();
  }, { role: 'admin' });

  await stepWithShot(page, `Chọn đúng người nhận ${receiverCode}`, async () => {
    await senderMail.selectReceiver(receiver.username);
  }, { role: 'admin' });

  await stepWithShot(page, 'Nhập tiêu đề và nội dung rồi gửi thư', async () => {
    await senderMail.send(subject, message);
  }, { role: 'admin' });

  await stepWithShot(page, 'Kiểm tra thư có trong mục Đã Gửi của admin', async () => {
    await senderMail.expectSent(subject);
  }, { role: 'admin' });

  const receiverSession = await openTestSession(browser);
  try {
    const receiverPage = await receiverSession.newPage();
    await loginToHaraworks(receiverPage, receiverRole, { stepWithShot });

    await stepWithShot(receiverPage, `Mở hộp thư đến của ${receiverCode} và đối chiếu nội dung`, async () => {
      await new InternalMailPage(receiverPage).expectReceived(subject, message);
    }, { role: receiverRole });
  } finally {
    await receiverSession.release();
  }
});
