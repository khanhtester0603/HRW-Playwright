const { stepWithShot } = require('../../../fixtures/platform-test');
const role = process.env.LND_ROLE || 'default';
const { checklist, bugAnnotations } = require('../../../fixtures/checklist');
const { test, expect, withLndPage } = require('../../../fixtures/lnd-test');
const { TEMP_SUBJECT, EXAM_QUESTIONS, RUN, SUBJECT_CODE_MAX_LENGTH } = require('../../../fixtures/lnd-data');
const {
  main, tableRow, searchSubjects, createDraftSubject, fillSubjectGeneralInfo, continueToContentStep,
  contentItem, contentItemActionTooltips, addTextLesson, addSubjectExam, deleteDraftSubject,
  cleanupLeftoverTempSubjects,
} = require('../../../environments/staging/pages/LND/lnd-pages');

// D1. Môn nháp [GHI-XOÁ ĐƯỢC] P1. Mỗi case tạo một môn nháp AITEST tạm và xoá trong afterEach.
// Mã môn tối đa 20 ký tự nên dùng AITEST-T/U/V<RUN> thay cho AITEST-MH-TMP-<RUN>.
test.describe('LnD môn nháp tạm', () => {
  test.describe.configure({ timeout: 240_000 });

  let draftId = null;

  test.beforeAll(async ({ browser, lndAuthFile }) => {
    test.setTimeout(180_000);
    const removed = await withLndPage(browser, lndAuthFile, cleanupLeftoverTempSubjects);
    if (removed.length) console.log(`Đã dọn môn nháp tạm còn sót: ${removed.join(', ')}`);
  });

  test.afterEach(async ({ page }) => {
    if (!draftId) return;
    const id = draftId;
    draftId = null;
    await deleteDraftSubject(page, id);
  });

  test('W-01 Tạo môn nháp chỉ với Mã và Tên, rồi xoá', { tag: ['@lnd', '@lnd-write'], annotation: [...checklist(
    'Nhập Mã, Tên ở /lnd/create và chờ tự lưu (lnd/subject/post)',
    'URL chuyển /lnd/edit/:id, nút Hủy đổi thành Xóa',
    'Danh sách có dòng mã đó, nhãn Bản nháp, trạng thái Ẩn',
    'Bấm Xóa, xác nhận; danh sách không còn dòng (F1)',
  ), ...bugAnnotations({
    case: 'LND-W-01', severity: 'Major', data: TEMP_SUBJECT.code('T'),
    expected: 'Môn tự lưu thành bản nháp ở trạng thái Ẩn và biến mất khỏi danh sách sau khi xóa.',
  })] }, async ({ page }) => {
    const code = TEMP_SUBJECT.code('T');
    await stepWithShot(page, 'Tạo môn bằng mã và tên rồi kiểm tra nút Xóa', async () => {
      expect(code.length).toBeLessThanOrEqual(SUBJECT_CODE_MAX_LENGTH);
      draftId = await createDraftSubject(page, { code, name: TEMP_SUBJECT.name });
      await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Hủy', exact: true })).toHaveCount(0);
    }, { role });

    await stepWithShot(page, 'Kiểm tra bản nháp ở trạng thái Ẩn', async () => {
      await searchSubjects(page, code);
      const row = tableRow(page, code);
      await expect(row).toHaveCount(1, { timeout: 20_000 });
      await expect(row.getByRole('cell').nth(1)).toContainText('Bản nháp');
      await expect(row.getByRole('cell').last()).toHaveText('Ẩn');
    }, { role });

    await stepWithShot(page, 'F1: Xóa môn nháp xoá thật', async () => {
      const id = draftId;
      draftId = null;
      await deleteDraftSubject(page, id);
      await searchSubjects(page, code);
      await expect(main(page).getByText('Không tìm thấy môn học nào')).toBeVisible({ timeout: 20_000 });
      await expect(tableRow(page, code)).toHaveCount(0);
    }, { role });
  });

  test('W-02 Thêm thông tin chung và bài học Trình soạn thảo', { tag: ['@lnd', '@lnd-write'], annotation: checklist(
    'Tạo môn nháp, điền ảnh đại diện (cắt ảnh), Tự học, mô tả, Tiếp tục',
    'Thêm bài học AITEST Bài 1 loại Trình soạn thảo',
    'Kiểm tra câu tự đạt 100 điểm và 4 nút thao tác của dòng bài học',
  ) }, async ({ page }) => {
    draftId = await createDraftSubject(page, { code: TEMP_SUBJECT.code('U'), name: TEMP_SUBJECT.name });
    await fillSubjectGeneralInfo(page);
    await continueToContentStep(page);
    await addTextLesson(page, { name: 'AITEST Bài 1', content: 'AITEST nội dung bài 1' });

    await expect(contentItem(page, 'AITEST Bài 1')).toBeVisible();
    await expect(main(page).getByText('Học viên sẽ tự động đạt 100 điểm khi hoàn thành tất cả bài học')).toBeVisible();
    // 4 nút là icon có tooltip; nút cuối mở menu Thêm phân loại/bài học/đề thi.
    expect(await contentItemActionTooltips(page, 'AITEST Bài 1'))
      .toEqual(['Chỉnh sửa bài học', 'Nhân bản bài học', 'Xóa bài học', 'Thêm nội dung']);
  });

  test('W-03 Thêm đề thi trong môn: 2 câu Đúng/Sai, chia điểm, thi lại', { tag: ['@lnd', '@lnd-write'], annotation: checklist(
    'Tạo môn nháp như W-02',
    'Thêm đề thi 5 phút, 2 câu Đúng/Sai, bật chia điểm tự động và cho phép thi lại',
    'Kiểm tra mỗi câu 50 điểm, đề trong danh sách và ô Điểm tối thiểu',
  ) }, async ({ page }) => {
    draftId = await createDraftSubject(page, { code: TEMP_SUBJECT.code('V'), name: TEMP_SUBJECT.name });
    await fillSubjectGeneralInfo(page);
    await continueToContentStep(page);
    await addTextLesson(page, { name: 'AITEST Bài 1', content: 'AITEST nội dung bài 1' });

    const examName = `AITEST Đề trong môn ${RUN}`;
    // F6: "Điểm thi lại" là ô bắt buộc (bỏ trống báo "Vui lòng nhập điểm thi lại"); tooltip: học viên được thi lại
    // nếu điểm thi thấp hơn hoặc bằng điểm thi lại.
    const summary = await addSubjectExam(page, {
      name: examName, minutes: 5, questions: EXAM_QUESTIONS, retakeScore: 50, retakeTimes: 1,
    });
    // Sau khi chia điểm tự động, bảng bên trái hiện "Câu hỏi 2/2" và "Điểm mỗi câu 50" (không có bộ đếm x/100).
    expect(summary).toContain('2/2');
    expect(summary).toMatch(/Điểm mỗi câu 50\b/);

    await expect(contentItem(page, examName)).toBeVisible();
    await expect(main(page)).toContainText(/1\s*Đề thi đã thiết lập/);
    await expect(main(page).getByText('Điểm tối thiểu để hoàn thành môn học')).toBeVisible();
    await expect(main(page).getByText('/100', { exact: true })).toBeVisible();
    // "Thời lượng học" chỉ hiện ở trang chi tiết môn, không hiện ở màn sửa nháp: không assert ở đây.
  });
});
