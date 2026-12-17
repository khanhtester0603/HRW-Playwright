const { stepWithShot } = require('../../../fixtures/platform-test');
const role = process.env.LND_ROLE || 'default';
const { checklist, bugAnnotations } = require('../../../fixtures/checklist');
const { test, expect } = require('../../../fixtures/lnd-test');
const { ADMIN_EMPLOYEE_CODE, DRAFT_EXAM_CODE, DRAFT_EXAM_NAME } = require('../../../fixtures/lnd-data');
const {
  main, gotoLnd, searchList, addQuestionOfType, enableAutoPoint, pickEmployee,
} = require('../../../environments/staging/pages/LND/lnd-pages');

// D4. Điền form Tạo đề thi ở Quản lý đề thi rồi đóng KHÔNG lưu [ĐỌC] P3. Không bấm "Tạo đề thi" trong form.
const EXAM_SEARCH = 'Nhập mã, tên đề thi để tìm kiếm...';
const drawerHeader = (page, title) => page.locator('.lnd-learning-drawer__header').filter({ hasText: title });

async function openCreateExamForm(page) {
  await gotoLnd(page, '/lnd/exam/manager');
  await page.getByRole('button', { name: 'Tạo đề thi', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nhập mã đề thi' })).toBeVisible();
}

// Đóng form bằng nút X ở đầu form và xác nhận "Hủy" (dữ liệu đã nhập bị xoá).
async function closeCreateExamForm(page) {
  await drawerHeader(page, 'Tạo đề thi').locator('.lnd-learning-drawer__header-delete').first().click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận hủy' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nhập mã đề thi' })).toBeHidden();
}

test.describe('LnD form tạo đề thi không lưu', () => {
  test.describe.configure({ timeout: 180_000 });

  test('W-12 Điền form Tạo đề thi, xem trước rồi đóng không lưu', { tag: ['@lnd', '@lnd-write'], annotation: [...checklist(
    'Mở form Tạo đề thi, kiểm tra mã AITEST-DT-01 được lọc thành AITESTDT01',
    'Điền Mã AITESTTMP, Điểm đạt 50, 1 câu Trắc nghiệm 2 lựa chọn',
    'Xem trước: đáp án đúng tô xanh',
    'Đóng form không lưu; không có đề AITESTTMP và không có request ghi (F5)',
  ), ...bugAnnotations({
    case: 'LND-W-12', severity: 'Major', data: DRAFT_EXAM_CODE,
    expected: 'Mã được lọc, xem trước tô xanh đáp án đúng. Đóng không lưu không phát sinh đề hoặc yêu cầu ghi.',
  })] }, async ({ page }) => {
    const writes = [];
    page.on('request', request => {
      if (!['GET', 'OPTIONS'].includes(request.method()) && request.url().includes('/lnd/')) {
        writes.push(`${request.method()} ${request.url().split('?')[0]}`);
      }
    });

    await stepWithShot(page, 'Mở form tạo đề thi', () => openCreateExamForm(page), { role });
    const code = page.getByRole('textbox', { name: 'Nhập mã đề thi' });

    await stepWithShot(page, 'Phụ: Mã đề thi bị lọc ký tự đặc biệt', async () => {
      await code.pressSequentially('AITEST-DT-01', { delay: 30 });
      await expect(code).toHaveValue('AITESTDT01');
      await code.fill('');
    }, { role });

    await stepWithShot(page, 'Điền thông tin và 1 câu Trắc nghiệm 2 lựa chọn', async () => {
      await page.getByRole('textbox', { name: 'Tên đề thi', exact: true }).fill(DRAFT_EXAM_NAME);
      await page.getByRole('textbox', { name: '_', exact: true }).fill('5');
      await code.pressSequentially(DRAFT_EXAM_CODE, { delay: 30 });
      await expect(code).toHaveValue(DRAFT_EXAM_CODE);
      await page.getByText('Điểm đạt *').locator('xpath=..').getByRole('spinbutton').fill('50');
      // Người phụ trách không được điền sẵn; bắt buộc để xem trước.
      await pickEmployee(page, page.getByRole('textbox', { name: 'Chọn người phụ trách' }), ADMIN_EMPLOYEE_CODE);

      await addQuestionOfType(page, 'Trắc nghiệm');
      await page.getByRole('textbox', { name: 'Câu hỏi * Điểm *' }).fill('AITEST câu trắc nghiệm: 1 + 1 = ?');
      // Mặc định có 3 lựa chọn: xoá lựa chọn C (icon xoá không có nhãn ARIA).
      const options = page.locator('.lnd-exam-item__option__list-item');
      await options.nth(2).locator('.icon-delete').click();
      await expect(options).toHaveCount(2);
      const choices = page.getByRole('textbox', { name: 'Nhập lựa chọn' });
      await choices.nth(0).fill('2');
      await choices.nth(1).fill('3');
      await options.nth(0).getByRole('radio').check({ force: true });
      await enableAutoPoint(page);
    }, { role });

    await stepWithShot(page, 'Xem trước: đáp án đúng tô xanh', async () => {
      await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
      await expect(page.getByText('Bạn đang ở chế độ xem trước đề thi')).toBeVisible();
      await expect(page.getByText('A. 2', { exact: true })).toHaveClass(/\bgreen\b/);
      await expect(page.getByText('B. 3', { exact: true })).not.toHaveClass(/\bgreen\b/);
      // Thoát xem trước bằng nút mũi tên ở đầu màn (không có nhãn ARIA).
      await drawerHeader(page, DRAFT_EXAM_NAME).filter({ has: page.locator('.lnd-learning-drawer__header-timer') })
        .locator('.lnd-learning-drawer__header-delete').click();
      await expect(page.getByText('Bạn đang ở chế độ xem trước đề thi')).toBeHidden();
    }, { role });

    await stepWithShot(page, 'Đóng không lưu và kiểm tra không có đề AITESTTMP', async () => {
      await closeCreateExamForm(page);
      await searchList(page, EXAM_SEARCH, DRAFT_EXAM_CODE);
      await expect(main(page).getByText('Danh sách đề thi trống')).toBeVisible({ timeout: 20_000 });
      // F5: form Tạo đề thi không tự lưu (không phát sinh request ghi nào).
      expect(writes).toEqual([]);
    }, { role });
  });
});
