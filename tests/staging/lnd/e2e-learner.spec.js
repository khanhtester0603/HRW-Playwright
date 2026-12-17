const { stepWithShot } = require('../../../fixtures/platform-test');
const role = process.env.LND_ROLE || 'default';
const { checklist, bugAnnotations } = require('../../../fixtures/checklist');
const { test, expect, withLndPage } = require('../../../fixtures/lnd-test');
const { ADMIN_EMPLOYEE_CODE, E2E, EXAM_QUESTIONS, runStamp } = require('../../../fixtures/lnd-data');
const {
  main, gotoLnd, searchList, tableRow, searchSubjects, createDraftSubject, fillSubjectGeneralInfo,
  continueToContentStep, contentItem, addTextLesson, addSubjectExam, setMinimumScore, publishSubject,
  readVersionHistory, hideSubject, pickEmployee, ratingStars,
} = require('../../../environments/staging/pages/LND/lnd-pages');

// D2. Luồng học viên E2E [GHI-TỒN DƯ] P1 — @persistent (Platform chọn qua @lnd-persistent để không lẫn ca Thông báo).
// Mỗi lượt tạo 1 môn AITEST-E<RUN> (mã tối đa 20 ký tự), 1 lượt học cho chính admin, 1 đánh giá; cuối luồng
// môn được chuyển Ẩn (W-10, afterAll). Môn đã có lượt học không xoá được, nên dữ liệu này tồn dư.
// KHÔNG chạy trong `npm test`; chạy thủ công, tối đa 1 lần/tuần: npm run test:lnd:persistent
//
// Lưu ý: W-04 và W-09 đã kiểm chứng selector trên môn tạm (đã xoá). W-05 chỉ kiểm chứng popup (không gửi).
// W-06..W-08 (học, thi, đánh giá) dựng theo tài liệu và màn kết quả của lượt học AITEST có sẵn; cần xác nhận
// selector ở lần chạy @persistent đầu tiên.

const formatDateTime = date => {
  const s = runStamp(date);
  return `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)} ${s.slice(8, 10)}:${s.slice(10, 12)}`;
};
// Chấp nhận lệch tối đa `minutes` phút so với mốc thời gian.
const aroundTime = (date, minutes = 2, format = formatDateTime) => new RegExp(
  Array.from({ length: minutes * 2 + 1 }, (_, i) => format(new Date(date.getTime() + (i - minutes) * 60_000)))
    .map(text => text.replace(/[/]/g, '\\/').replace(/ /g, '\\s+')).join('|'),
);
const shortDateTime = date => formatDateTime(date).replace(/\/\d{4}/, ''); // dd/MM HH:mm như cột Phiên bản mới nhất

// Chạy tiếp trên môn/lượt học đã có (tránh sinh thêm dữ liệu tồn dư khi một bước sau bị lỗi):
// LND_E2E_SUBJECT_ID bỏ qua W-04, LND_E2E_LEARNING_TURN_ID bỏ qua W-05. Cần đặt LND_RUN giống lượt chạy cũ.
const state = {
  subjectId: process.env.LND_E2E_SUBJECT_ID || null,
  learningTurnId: process.env.LND_E2E_LEARNING_TURN_ID || null,
};
const resumed = { subject: !!state.subjectId, learningTurn: !!state.learningTurnId };
// LND_E2E_FROM=retake (kèm LND_E2E_LEARNING_TURN_ID): lượt học đã thi trượt lần 1, chạy tiếp W-07 từ bước Thi lại.
const fromRetake = resumed.learningTurn && process.env.LND_E2E_FROM === 'retake';

const learningTurnRow = (page, id) => page.getByRole('row').filter({ has: page.locator(`a[href="/lnd/course/${id}"]`) });

async function openMyLearningTurns(page, tab) {
  await gotoLnd(page, '/lnd/me/learning_turn');
  await main(page).getByText(tab, { exact: true }).first().click();
}

async function expectLearningTurn(page, { tab, result, score, status }) {
  await openMyLearningTurns(page, tab);
  const row = learningTurnRow(page, state.learningTurnId);
  await expect(row).toBeVisible({ timeout: 20_000 });
  const cells = row.getByRole('cell');
  if (score !== undefined) await expect(cells.nth(6), 'Điểm TB').toHaveText(score);
  if (result) await expect(cells.nth(7), 'Kết quả').toHaveText(result);
  if (status) await expect(cells.nth(8), 'Trạng thái').toHaveText(status);
  return row;
}

// Bắt đầu làm bài: bấm "Bắt đầu làm bài thi" ở màn chờ nếu hộp "Nhắc nhở" chưa tự mở (sau khi xác nhận thi lại, hộp này tự mở).
// Hộp "Nhắc nhở" có hai nút "Để sau" và "Bắt đầu làm bài".
async function startExam(page) {
  const reminder = page.getByRole('dialog').filter({ hasText: 'Nhắc nhở' });
  if (!await reminder.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
    await main(page).getByText(/^(Bắt đầu|Tiếp tục) làm bài thi$/).click();
  }
  // "Tiếp tục làm bài thi" (bài đã bắt đầu) vào thẳng bài thi, không qua hộp Nhắc nhở.
  const submit = page.getByRole('button', { name: 'Nộp bài', exact: true });
  await expect(reminder.or(submit).first()).toBeVisible();
  if (await reminder.isVisible()) {
    await reminder.getByRole('button', { name: 'Bắt đầu làm bài', exact: true }).click();
    await expect(reminder).toBeHidden();
  }
  await expect(submit).toBeVisible();
}

// Câu hỏi hiển thị trong textbox bị khoá (giá trị, không phải text); đáp án có dạng "A. Đúng" / "B. Sai".
// Câu thứ `index` (0-based) có đúng một đáp án theo mỗi nhãn, nên chọn theo thứ tự.
async function answer(page, index, { text }, label) {
  await expect(page.getByRole('textbox', { disabled: true }).nth(index)).toHaveValue(text);
  await page.getByText(new RegExp(`^[A-Z]\\. ${label}$`)).nth(index).click();
}

async function answerAll(page, pick) {
  for (const [index, question] of EXAM_QUESTIONS.entries()) await answer(page, index, question, question[pick]);
  await expect(page.getByRole('progressbar').locator('xpath=..')).toContainText(`${EXAM_QUESTIONS.length}/${EXAM_QUESTIONS.length}`);
}

// Nộp bài (không có hộp xác nhận). Modal kết quả hiện trước; đóng bằng nút X (class result-body__close, không có nhãn ARIA).
// Sau đó popup "Bạn có hài lòng với môn học ...?" mở ra. Trả về nội dung modal kết quả.
async function submitExam(page) {
  const submitted = page.waitForResponse(r => r.url().includes('/lnd/learning_turn/submit_exam'), { timeout: 30_000 });
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  expect((await submitted).ok(), 'API nộp bài thành công').toBe(true);
  const result = page.getByRole('dialog').filter({ has: page.locator('.result-body__close') });
  await expect(result).toBeVisible({ timeout: 20_000 });
  const text = (await result.innerText()).replace(/\s+/g, ' ');
  await result.locator('.result-body__close').click();
  await expect(result).toBeHidden();
  return text;
}

const ratingPopup = page => page.getByRole('dialog').filter({ hasText: 'Bạn có hài lòng với môn học' });

// F3: popup đánh giá có nút "Đóng" và nút X; bấm "Đóng" thì popup tắt, không gửi request.
async function closeRatingPopupWithoutSubmit(page) {
  const popup = ratingPopup(page);
  await expect(popup).toBeVisible({ timeout: 15_000 });
  let ratingRequests = 0;
  const count = request => { if (request.url().includes('/lnd/rating/')) ratingRequests += 1; };
  page.on('request', count);
  try {
    await popup.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(popup).toBeHidden();
    await expect(examStat(page, 'Điểm đạt được')).toContainText('0/100');
    await expect(page.getByText('Thi lại', { exact: true })).toBeVisible();
  } finally {
    page.off('request', count);
  }
  expect(ratingRequests, 'F3: đóng popup không gửi đánh giá').toBe(0);
}

// Popup đánh giá tự mở lại mỗi lần vào màn đề thi khi học viên chưa đánh giá: đóng nếu có.
async function closeRatingPopupIfShown(page) {
  const popup = ratingPopup(page);
  if (await popup.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
    await popup.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(popup).toBeHidden();
  }
}

// W-08: 5 sao (sao thứ 5, class drawer-rating-star) và nhận xét, rồi "Gửi đánh giá".
async function submitRating(page) {
  const popup = ratingPopup(page);
  await expect(popup).toBeVisible({ timeout: 15_000 });
  await popup.locator('.drawer-rating-star').nth(4).click();
  await popup.getByPlaceholder('Nhập đánh giá...').fill(E2E.ratingComment);
  const sent = page.waitForResponse(r => r.url().includes('/lnd/rating/comment'), { timeout: 30_000 });
  await popup.getByRole('button', { name: 'Gửi đánh giá', exact: true }).click();
  expect((await sent).ok(), 'API gửi đánh giá thành công').toBe(true);
  await expect(popup).toBeHidden();
}

const examStat = (page, label) => page.getByText(label, { exact: true }).locator('xpath=..');

test.describe.serial('LnD luồng học viên E2E', { tag: ['@lnd', '@persistent', '@lnd-persistent'] }, () => {
  test.describe.configure({ timeout: 300_000 });

  test.afterAll(async ({ browser, lndAuthFile }) => {
    // W-10: luôn chuyển môn E2E sang Ẩn khi luồng kết thúc (kể cả khi có bước fail).
    test.setTimeout(120_000);
    if (!state.subjectId) return;
    await withLndPage(browser, lndAuthFile, async page => {
      await hideSubject(page, state.subjectId);
      await searchSubjects(page, E2E.subjectCode);
      await expect(tableRow(page, E2E.subjectCode).getByRole('cell').last(), 'W-10: danh sách Trạng thái Ẩn').toHaveText('Ẩn');
    });
  });

  test('W-04 Tạo môn E2E và xuất bản', { annotation: checklist(
    'Tạo môn như W-02 + W-03, điểm tối thiểu 50',
    'Xuất bản và xác nhận',
    'Danh sách: Hiển thị, không còn Bản nháp, Phiên bản mới nhất là lúc vừa xuất bản',
  ) }, async ({ page }) => {
    test.skip(resumed.subject, 'Dùng môn có sẵn từ LND_E2E_SUBJECT_ID');
    state.subjectId = await createDraftSubject(page, { code: E2E.subjectCode, name: E2E.subjectName });
    await fillSubjectGeneralInfo(page);
    await continueToContentStep(page);
    await addTextLesson(page, { name: E2E.lesson1, content: E2E.lesson1Content });
    await addSubjectExam(page, { name: E2E.exam, minutes: 5, questions: EXAM_QUESTIONS, retakeScore: 50, retakeTimes: 1 });
    await setMinimumScore(page, 50);
    const publishedAt = new Date();
    await publishSubject(page);

    await searchSubjects(page, E2E.subjectCode);
    const cells = tableRow(page, E2E.subjectCode).getByRole('cell');
    await expect(cells.nth(1)).toHaveText(E2E.subjectName);
    await expect(cells.nth(1)).not.toContainText('Bản nháp');
    await expect(cells.nth(4), 'Phiên bản mới nhất').toHaveText(aroundTime(publishedAt, 2, shortDateTime));
    await expect(cells.last()).toHaveText('Hiển thị');
  });

  test('W-05 Tạo lượt học cho admin', { annotation: checklist(
    'Quản lý lượt học → Tạo lượt học: môn E2E, học viên admin, 7 Ngày',
    'Không bật "Vẫn tạo lượt học mới dù học viên đã đạt"',
    'Lượt học của tôi tab Đang học có dòng môn này, Tự học, TG bắt đầu là lúc tạo',
  ) }, async ({ page }) => {
    test.skip(!state.subjectId, 'Cần môn từ W-04');
    test.skip(resumed.learningTurn, 'Dùng lượt học có sẵn từ LND_E2E_LEARNING_TURN_ID');
    await gotoLnd(page, '/lnd/manager/learning_turn');
    await main(page).getByText('Tạo lượt học', { exact: true }).click();
    const popup = page.getByRole('dialog').filter({ hasText: 'Tạo lượt học' });
    await expect(popup).toBeVisible();
    const subjectBox = popup.getByRole('combobox').first();
    await subjectBox.click();
    await subjectBox.pressSequentially(E2E.subjectName, { delay: 20 });
    await page.getByRole('option', { name: E2E.subjectName, exact: true }).click();
    await pickEmployee(page, popup.locator('.hrw-treecompany-input'), ADMIN_EMPLOYEE_CODE);
    await popup.getByRole('heading', { name: 'Tạo lượt học' }).click(); // đóng popover chọn học viên
    await popup.getByRole('spinbutton').fill('7');
    await expect(popup.getByRole('combobox').last()).toHaveValue('Ngày');
    const createdAt = new Date();
    await popup.getByRole('button', { name: 'Tạo', exact: true }).click();
    await expect(popup).toBeHidden({ timeout: 20_000 });

    await openMyLearningTurns(page, 'Đang học');
    const row = page.getByRole('row').filter({ hasText: E2E.subjectCode });
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    const href = await row.getByRole('link').first().getAttribute('href');
    state.learningTurnId = href.match(/\/lnd\/course\/([0-9a-f]{24})/)?.[1];
    expect(state.learningTurnId, 'Lấy được learningTurnId').toBeTruthy();
    await expect(row.getByRole('cell').nth(1)).toHaveText('Tự học');
    await expect(row.getByRole('cell').nth(4), 'TG bắt đầu học').toHaveText(aroundTime(createdAt));
  });

  test('W-06 Học bài 1 và hoàn thành', { annotation: checklist(
    'Mở lượt học → Tiếp tục học → Hoàn thành bài học → Xác nhận',
    'Tự chuyển sang đề thi; Bài 1 có dấu hoàn thành',
  ) }, async ({ page }) => {
    test.skip(resumed.learningTurn, 'Lượt học có sẵn đã qua bước học bài');
    test.skip(!state.learningTurnId, 'Cần lượt học từ W-05');
    await gotoLnd(page, `/lnd/course/${state.learningTurnId}`);
    await page.getByRole('button', { name: 'Tiếp tục học' }).or(page.getByRole('link', { name: 'Tiếp tục học' }))
      .or(main(page).getByText('Tiếp tục học', { exact: true })).first().click();
    await expect(page).toHaveURL(/\/lnd\/course\/learn\?.*lessonId=/);
    await expect(page.getByText(E2E.lesson1Content)).toBeVisible();
    await page.getByText('Hoàn thành bài học', { exact: true }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Bạn xác nhận đã hiểu rõ nội dung bài học?' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Xác nhận' }).click();
    // Không assert tham số isManagerView (mục 11.17).
    await expect(page).toHaveURL(/examId=/, { timeout: 20_000 });

    await gotoLnd(page, `/lnd/course/${state.learningTurnId}`);
    await expect(page.locator('.lnd-item-lesson').filter({ hasText: E2E.lesson1 }).locator('.icon-complete')).toBeVisible();
  });

  test('W-07/W-08 Thi trượt, đánh giá, thi lại và đạt', { annotation: [...checklist(
    'Màn chờ: 2 câu, tỉ lệ 100%; Bắt đầu làm bài thi',
    'Lần 1: chọn sai cả 2 câu, Nộp bài; đóng popup đánh giá không gửi (F3)',
    'Kết quả lần 1: chưa đạt, cần 50 điểm, có Thi lại; lượt học Đã hoàn thành/Không đạt',
    'Thi lại: xác nhận huỷ kết quả trước, chọn đúng 2 câu, Nộp bài',
    'Lần 2: đạt 100, gửi đánh giá 5 sao (W-08), không còn Thi lại; cùng lượt học Đạt 100',
  ), ...bugAnnotations({
    case: 'LND-W-07-W-08', severity: 'Major', data: E2E.subjectCode,
    expected: 'Lần đầu không đạt, đóng popup không gửi đánh giá. Thi lại đạt 100 điểm, gửi đánh giá 5 sao và giữ nguyên lượt học.',
  })] }, async ({ page }, testInfo) => {
    test.skip(resumed.learningTurn && !fromRetake, 'Lượt học có sẵn đã qua bước thi');
    test.skip(!state.learningTurnId, 'Cần lượt học từ W-05');
    await gotoLnd(page, `/lnd/course/${state.learningTurnId}`);
    await main(page).getByText(E2E.exam, { exact: true }).first().click();
    await expect(page).toHaveURL(/examId=/);
    const examUrl = page.url();

    await stepWithShot(page, 'Màn chờ đề thi', async () => {
      await expect(examStat(page, 'Số lượng câu hỏi')).toContainText('2 câu');
      await expect(examStat(page, 'Tỉ lệ bài thi đối với kết quả môn học')).toContainText(/100\s*%/);
    }, { role });

    if (!fromRetake) await stepWithShot(page, 'Lần 1: chọn sai cả 2 câu, nộp bài, đóng popup đánh giá không gửi (F3)', async () => {
      await startExam(page);
      await answerAll(page, 'wrong');
      const result = await submitExam(page);
      // Nội dung modal "chưa đạt" chưa kiểm chứng (lần dò thử bài bị tự nộp khi hết giờ): kiểm tra mềm.
      expect.soft(result, 'Modal kết quả lần 1').toMatch(/CHƯA ĐẠT/i);
      expect.soft(result, 'Modal kết quả lần 1').toMatch(/50 ĐIỂM/i);
      await closeRatingPopupWithoutSubmit(page);
      testInfo.annotations.push({ type: 'F3', description: 'Popup đánh giá đóng được bằng "Đóng" (hoặc X) mà không gửi' });
    }, { role });

    if (!fromRetake) await stepWithShot(page, 'Lượt học sau lần 1: Đã hoàn thành, Không đạt', async () => {
      await expectLearningTurn(page, { tab: 'Đã hoàn thành', result: 'Không đạt', score: '0', status: 'Đã hoàn thành' });
    }, { role });

    await stepWithShot(page, 'Thi lại: chọn đúng 2 câu, nộp bài, gửi đánh giá (W-08)', async () => {
      await gotoLnd(page, examUrl.replace(/^https?:\/\/[^/]+/, ''));
      // Khi chạy tiếp (LND_E2E_FROM=retake) mà lần thi lại đã được xác nhận trước đó thì không còn nút Thi lại.
      const retakeConfirmed = fromRetake && await main(page).getByText(/^Đang (chờ )?thi$/)
        .waitFor({ timeout: 10_000 }).then(() => true, () => false);
      if (!retakeConfirmed) {
        await expect(page.getByText('Thi lại', { exact: true })).toBeVisible({ timeout: 20_000 });
        await closeRatingPopupIfShown(page);
        await page.getByText('Thi lại', { exact: true }).click();
        const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận thi lại' });
        await expect(confirm).toContainText('Kết quả của bài thi trước đó sẽ bị huỷ');
        await confirm.getByRole('button', { name: 'Xác nhận', exact: true }).click();
      }
      await startExam(page);
      await answerAll(page, 'correct');
      const result = await submitExam(page);
      expect(result).toContain('CHÚC MỪNG BẠN ĐÃ ĐẠT MÔN HỌC');
      expect(result).toContain('100 ĐIỂM');
      await submitRating(page);
      await expect(examStat(page, 'Điểm đạt được')).toContainText('100/100');
      await expect(examStat(page, 'Số câu trả lời đúng')).toContainText('2/2 câu');
      await expect(page.getByText('Thi lại', { exact: true })).toHaveCount(0);
      // Màn kết quả không có nút "Xem bài thi" (khác danh sách gốc): không assert.
    }, { role });

    await stepWithShot(page, 'Cùng lượt học: Đạt, Điểm TB 100, không sinh lượt mới', async () => {
      await expectLearningTurn(page, { tab: 'Đã hoàn thành', result: 'Đạt', score: '100', status: 'Đã hoàn thành' });
      await main(page).getByText('Tất cả', { exact: true }).first().click();
      await expect(page.getByRole('row').filter({ hasText: E2E.subjectCode })).toHaveCount(1, { timeout: 20_000 });
    }, { role });
  });

  test('W-08 Đánh giá E2E xuất hiện ở Quản lý đánh giá', { annotation: checklist(
    'Tìm nhận xét AITEST đánh giá E2E <RUN>',
    'Đúng 1 dòng, 5 sao, Loại Đánh giá môn học',
  ) }, async ({ page }) => {
    test.skip(!state.learningTurnId, 'Cần lượt học từ W-05');
    await gotoLnd(page, '/lnd/manager/rating');
    await searchList(page, 'Nhập nội dung để tìm kiếm...', E2E.ratingComment);
    const row = tableRow(page, E2E.ratingComment);
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    expect(await ratingStars(row)).toBe(5);
    await expect(row.getByRole('cell').nth(4)).toHaveText('Đánh giá môn học');
  });

  test('W-09 Tạo phiên bản mới; lượt học cũ giữ phiên bản 1', { annotation: checklist(
    'Chi tiết môn → Thiết lập nội dung → Chỉnh sửa nội dung, thêm AITEST Bài 2, Lưu nháp',
    'Danh sách hiện nhãn Có bản nháp',
    'Tạo phiên bản mới: ghi chú trống thì không xác nhận được; nhập ghi chú, không bật tuỳ chọn',
    'Lịch sử có 2 phiên bản; lượt học cũ không có Bài 2 và có link Xem phiên bản mới nhất',
  ) }, async ({ page }) => {
    test.skip(!state.subjectId, 'Cần môn từ W-04');
    await gotoLnd(page, `/lnd/manager/detail/${state.subjectId}`);
    await main(page).getByText('Thiết lập nội dung', { exact: true }).click();
    await page.getByRole('button', { name: 'Chỉnh sửa nội dung' }).click();
    await expect(page).toHaveURL(new RegExp(`/lnd/edit/${state.subjectId}\\?tab=2`));
    await addTextLesson(page, { name: E2E.lesson2, content: E2E.lesson2Content });
    await page.getByRole('button', { name: 'Lưu nháp' }).first().click();

    const listPage = await page.context().newPage();
    await searchSubjects(listPage, E2E.subjectCode);
    await expect(tableRow(listPage, E2E.subjectCode).getByRole('cell').nth(1)).toContainText('Có bản nháp');
    await listPage.close();

    await page.getByRole('button', { name: 'Tạo phiên bản mới' }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận tạo phiên bản mới' });
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('button', { name: 'Tạo phiên bản mới' }), 'Ghi chú trống thì không xác nhận được').toBeDisabled();
    await confirm.getByRole('textbox', { name: 'Nhập ghi chú cho phiên bản mới' }).fill(E2E.versionNote);
    // Không bật "Gửi thông báo..." và "Cập nhật phiên bản mới nhất đến các học viên ĐANG học..." (mặc định tắt).
    await confirm.getByRole('button', { name: 'Tạo phiên bản mới' }).click();
    await expect(page).toHaveURL(/\/lnd\/manager\/list/, { timeout: 20_000 });

    await gotoLnd(page, `/lnd/manager/detail/${state.subjectId}`);
    const history = await readVersionHistory(page);
    expect(history.match(/Ngày xuất bản/g) || []).toHaveLength(2);
    expect(history).toContain(`Ghi chú: ${E2E.versionNote}`);

    if (state.learningTurnId) {
      await gotoLnd(page, `/lnd/course/${state.learningTurnId}`);
      await expect(main(page).getByText(E2E.lesson1, { exact: true })).toBeVisible();
      await expect(main(page).getByText(E2E.lesson2, { exact: true })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Xem phiên bản mới nhất' })).toBeVisible();
    }
  });
});
