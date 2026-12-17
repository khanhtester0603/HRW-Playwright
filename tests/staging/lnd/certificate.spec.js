const { stepWithShot } = require('../../../fixtures/platform-test');
const role = process.env.LND_ROLE || 'default';
const { checklist, bugAnnotations } = require('../../../fixtures/checklist');
const { test, expect, withLndPage } = require('../../../fixtures/lnd-test');
const { TEMP_SUBJECT, CERTIFICATE_NAME, CERTIFICATE_LEFTOVER_NAME } = require('../../../fixtures/lnd-data');
const {
  gotoLnd, createDraftSubject, fillSubjectGeneralInfo, continueToContentStep, addTextLesson, publishSubject,
  deletePublishedSubject, cleanupLeftoverTempSubjects, certificateRow, deleteCertificate, cleanupLeftoverCertificates,
} = require('../../../environments/staging/pages/LND/lnd-pages');

// D3. Chứng nhận [GHI-XOÁ ĐƯỢC] P2.
// Môn "AITEST Môn học 01" đang Ẩn nên không chọn được trong "Các môn học cần đạt". Theo quyết định của coordinator,
// beforeAll tạo và xuất bản môn tạm AITEST-C<RUN> (chưa có lượt học nên xoá được) để làm môn cần đạt.
// afterAll xoá chứng nhận rồi xoá môn. Không assert việc cấp chứng nhận.
const SUBJECT = { code: TEMP_SUBJECT.code('C'), name: TEMP_SUBJECT.name };

test.describe('LnD chứng nhận', () => {
  test.describe.configure({ timeout: 180_000 });

  let subjectId = null;
  let certificateCreated = false;

  test.beforeAll(async ({ browser, lndAuthFile }) => {
    test.setTimeout(300_000);
    await withLndPage(browser, lndAuthFile, async page => {
      const certificates = await cleanupLeftoverCertificates(page, CERTIFICATE_LEFTOVER_NAME);
      const subjects = await cleanupLeftoverTempSubjects(page);
      if (certificates.length || subjects.length) console.log(`Đã dọn dữ liệu tạm còn sót: ${[...certificates, ...subjects].join(', ')}`);

      subjectId = await createDraftSubject(page, SUBJECT);
      await fillSubjectGeneralInfo(page);
      await continueToContentStep(page);
      await addTextLesson(page, { name: 'AITEST Bài 1', content: 'AITEST nội dung bài 1' });
      await publishSubject(page);
    });
  });

  test.afterAll(async ({ browser, lndAuthFile }) => {
    test.setTimeout(120_000);
    await withLndPage(browser, lndAuthFile, async page => {
      if (certificateCreated) {
        await gotoLnd(page, '/lnd/certificate');
        if (await certificateRow(page, CERTIFICATE_NAME).count()) await deleteCertificate(page, CERTIFICATE_NAME);
      }
      if (subjectId) await deletePublishedSubject(page, subjectId);
    });
  });

  test('W-11 Thêm chứng nhận cho môn học rồi xoá', { tag: ['@lnd', '@lnd-write'], annotation: [...checklist(
    'Thêm chứng nhận: tên AITEST Chứng nhận <RUN>, dành cho Môn học, môn cần đạt là môn tạm AITEST-C<RUN>',
    'Mô tả AITEST, giữ Đang hoạt động và mẫu mặc định (F4), lưu',
    'Dòng mới: Đang sử dụng, môn cần đạt đúng',
    'Xóa từ menu cột cuối, xác nhận; dòng biến mất',
  ), ...bugAnnotations({
    case: 'LND-W-11', severity: 'Major', data: CERTIFICATE_NAME,
    expected: 'Chứng nhận dùng mẫu mặc định hiện đúng môn và trạng thái Đang sử dụng, sau khi xóa không còn trong danh sách.',
  })] }, async ({ page }) => {
    test.skip(!subjectId, 'Không tạo được môn tạm');
    await stepWithShot(page, 'Chọn môn cần đạt và nhập mô tả chứng nhận', async () => {
      await gotoLnd(page, '/lnd/certificate');
      await page.getByText('Thêm chứng nhận', { exact: true }).first().click();
      const drawer = page.locator('.drawerAddCertificate.hrv-drawer-open');
      await expect(drawer).toBeVisible();

      await drawer.getByRole('textbox').first().fill(CERTIFICATE_NAME);
      await expect(drawer.getByRole('combobox').nth(0), 'Chứng nhận dành cho').toHaveValue('Môn học');
      // Ô "Các môn học cần đạt" chọn được nhiều môn: danh sách vẫn mở sau khi chọn, đóng bằng Escape.
      const subjects = drawer.getByRole('combobox').nth(1);
      await subjects.click();
      await subjects.pressSequentially(SUBJECT.name, { delay: 20 });
      await page.getByRole('option', { name: `${SUBJECT.code} - ${SUBJECT.name}`, exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(drawer.getByText(`${SUBJECT.code} - ${SUBJECT.name}`, { exact: true })).toBeVisible();

      await drawer.getByRole('textbox', { name: /Editor editing area/ }).click();
      await page.keyboard.type('AITEST');
      await expect(drawer.getByText('Đang hoạt động', { exact: true })).toBeVisible();
    }, { role });

    await stepWithShot(page, 'Lưu với mẫu mặc định và kiểm tra chứng nhận trong danh sách', async () => {
      // F4: lưu được ngay với mẫu chứng nhận mặc định, không cần bấm "Chỉnh sửa" mẫu.
      const saved = page.waitForResponse(r => r.url().includes('/lnd/certification/post'), { timeout: 30_000 });
      await drawer.getByRole('button', { name: 'Thêm chứng nhận' }).click();
      expect((await saved).ok(), 'API lưu chứng nhận thành công').toBe(true);
      certificateCreated = true;
      await expect(drawer).toBeHidden();

      const row = certificateRow(page, CERTIFICATE_NAME);
      await expect(row).toHaveCount(1, { timeout: 20_000 });
      const cells = row.getByRole('cell');
      await expect(cells.nth(2), 'Các môn học/đề thi cần đạt').toHaveText(SUBJECT.name);
      await expect(cells.nth(5), 'Trạng thái').toHaveText('Đang sử dụng');
    }, { role });

    await stepWithShot(page, 'Dọn: Xóa từ menu cột cuối', async () => {
      await deleteCertificate(page, CERTIFICATE_NAME);
      certificateCreated = false;
    }, { role });
  });
});
