const { checklist } = require('../../../fixtures/checklist');
const { test, expect } = require('../../../fixtures/lnd-test');
const { FIXED } = require('../../../fixtures/lnd-data');
const {
  main, gotoLnd, searchList, tableRow, readVersionHistory, subjectStatusText, ratingStars,
} = require('../../../environments/staging/pages/LND/lnd-pages');

// C. ĐỌC trên dữ liệu AITEST có sẵn [ĐỌC] P2. Không bấm Nhân bản, Xóa, công tắc, Chỉnh sửa hay "Tiếp tục học".
test.describe('LnD đọc dữ liệu AITEST', () => {
  test('R-01 Chi tiết môn AITEST-MH-01: trạng thái, lịch sử phiên bản, nội dung', { tag: ['@lnd', '@lnd-read'], annotation: checklist(
    'Mở chi tiết môn, kiểm tra 2 tab và công tắc trạng thái Ẩn',
    'Menu ⋯ → Xem lịch sử phiên bản: 2 phiên bản',
    'Tab Thiết lập nội dung: Bài 1-3, đề thi và điểm tối thiểu 50',
  ) }, async ({ page }) => {
    const { subject } = FIXED;
    await gotoLnd(page, `/lnd/manager/detail/${subject.id}`);
    await expect(main(page).getByText('Thiết lập chung', { exact: true })).toBeVisible();
    await expect(main(page).getByText('Thiết lập nội dung', { exact: true })).toBeVisible();
    await expect(subjectStatusText(page)).toHaveText(`Trạng thái: ${subject.status}`);

    const history = await readVersionHistory(page);
    expect(history.match(/Ngày xuất bản/g) || []).toHaveLength(2);
    for (const version of subject.versions) expect(history).toContain(version);

    await main(page).getByText('Thiết lập nội dung', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Chỉnh sửa nội dung' })).toBeVisible();
    for (const lesson of subject.lessons) await expect(main(page).getByText(lesson)).toBeVisible();
    await expect(main(page).getByText(subject.exam, { exact: true })).toBeVisible();
    await expect(main(page).getByText('Điểm tối thiểu để hoàn thành môn học')).toBeVisible();
    await expect(main(page).getByRole('spinbutton')).toHaveValue(subject.minScore);
  });

  test('R-02 Lượt học của tôi: AITEST Môn học 01 đã hoàn thành, Đạt 100', { tag: ['@lnd', '@lnd-read'], annotation: checklist(
    'Mở Lượt học của tôi, tab Đã hoàn thành',
    'Dòng AITEST Môn học 01: Đạt, Điểm TB 100, Đã hoàn thành',
  ) }, async ({ page }) => {
    await gotoLnd(page, '/lnd/me/learning_turn');
    await main(page).getByText('Đã hoàn thành', { exact: true }).first().click();
    const row = page.getByRole('row').filter({ has: page.locator(`a[href="/lnd/course/${FIXED.learningTurn.id}"]`) });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row).toContainText(FIXED.subject.name);
    const cells = row.getByRole('cell');
    await expect(cells.nth(6), 'Điểm TB').toHaveText(FIXED.learningTurn.score);
    await expect(cells.nth(7), 'Kết quả').toHaveText(FIXED.learningTurn.result);
    await expect(cells.nth(8), 'Trạng thái').toHaveText(FIXED.learningTurn.status);
  });

  test('R-03 Chi tiết lượt học giữ phiên bản 1', { tag: ['@lnd', '@lnd-read'], annotation: checklist(
    'Mở /lnd/course/<learningTurnId>',
    'Không có Bài 3, có link Xem phiên bản mới nhất',
  ) }, async ({ page }) => {
    await gotoLnd(page, `/lnd/course/${FIXED.learningTurn.id}`);
    await expect(main(page).getByText(FIXED.subject.lessons[0])).toBeVisible();
    await expect(main(page).getByText(FIXED.subject.lessons[2])).toHaveCount(0);
    await expect(main(page).getByText('Bài 3')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Xem phiên bản mới nhất' })).toBeVisible();
  });

  test('R-04 Quản lý đánh giá: đánh giá AITEST 4 sao', { tag: ['@lnd', '@lnd-read'], annotation: checklist(
    'Tìm "AITEST đánh giá thử nghiệm" ở Quản lý đánh giá',
    'Đúng 1 dòng, 4 sao, Loại Đánh giá môn học',
  ) }, async ({ page }) => {
    await gotoLnd(page, '/lnd/manager/rating');
    await searchList(page, 'Nhập nội dung để tìm kiếm...', FIXED.rating.content);
    const row = tableRow(page, FIXED.rating.content);
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    await expect(page.locator('tbody tr')).toHaveCount(1);
    expect(await ratingStars(row)).toBe(FIXED.rating.stars);
    await expect(row.getByRole('cell').nth(4)).toHaveText(FIXED.rating.type);
  });

  test('R-05 Quản lý đề thi: AITEST Đề thi 01', { tag: ['@lnd', '@lnd-read'], annotation: checklist(
    'Mở AITEST Đề thi 01 ở Quản lý đề thi',
    'Mã AITEST DT, có nút Chỉnh sửa, không có nút xoá trực tiếp',
  ) }, async ({ page }) => {
    await gotoLnd(page, '/lnd/exam/manager');
    await searchList(page, 'Nhập mã, tên đề thi để tìm kiếm...', FIXED.exam.name);
    const row = tableRow(page, FIXED.exam.name);
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    await expect(row.getByRole('cell').first()).toHaveText(FIXED.exam.code);
    await row.getByRole('cell', { name: FIXED.exam.name, exact: true }).click();

    const viewer = page.locator('.lnd-learning-drawer__header').filter({ hasText: 'Xem đề thi' });
    await expect(viewer).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toBeVisible();
    await expect(page.getByText('Mã đề thi *').locator('xpath=..')).toContainText(FIXED.exam.code);
    // Không có nút xoá hiển thị trực tiếp. Lưu ý: menu "⋯" của màn Xem đề thi hiện có mục "Xóa đề thi"
    // (khác tài liệu mục 7.6). Không mở menu này trong case đọc.
    await expect(viewer.getByRole('button', { name: /^X[oó]a/ })).toHaveCount(0);
    await viewer.locator('.lnd-learning-drawer__header-delete').first().click();
    await expect(viewer).toBeHidden();
  });

  test('R-06 Báo cáo học tập: môn AITEST đang Ẩn', { tag: ['@lnd', '@lnd-read'], annotation: checklist(
    'Chọn Giai đoạn 01/12/2026 – 07/12/2026',
    'Top 10 đã tải dữ liệu và không có AITEST Môn học 01',
    'Mở Báo cáo môn học, tìm AITEST-MH-01 và kiểm tra trạng thái Ẩn, 1 lượt học, đánh giá trung bình 4',
  ) }, async ({ page }) => {
    const { subject, rating } = FIXED;
    await gotoLnd(page, '/lnd/report/overview');
    await main(page).getByText('Giai đoạn', { exact: true }).click();
    await page.getByRole('gridcell', { name: 'Tue Dec 01 2026' }).click();
    const reloaded = page.waitForResponse(response => {
      const { pathname, searchParams } = new URL(response.url());
      return pathname.endsWith('/lnd/report/top') &&
        searchParams.get('from') === '2026-11-30T17:00:00.000Z' &&
        searchParams.get('to') === '2026-12-07T16:59:59.999Z';
    });
    await page.getByRole('gridcell', { name: 'Mon Dec 07 2026' }).click();
    await main(page).getByText('Lượt học mới').click();
    const response = await reloaded;
    expect(response.ok()).toBe(true);
    const { data: { subjectTops } } = await response.json();
    expect(subjectTops.length).toBeGreaterThan(0);
    expect(subjectTops.length).toBeLessThanOrEqual(10);
    expect(subjectTops.map(entry => entry.subjectId)).not.toContain(subject.id);
    await expect(main(page).getByText('Thời gian lọc dữ liệu: 01/12/2026 - 07/12/2026')).toBeVisible();
    const topSubjects = main(page).getByText('Top 10 môn học được học nhiều nhất', { exact: true })
      .locator('xpath=ancestor::div[.//text()[contains(., "Xem báo cáo môn học")]][1]');
    await expect(topSubjects).toContainText(subjectTops[0].subjectName);
    await expect(topSubjects).not.toContainText(subject.name);

    await topSubjects.getByText('Xem báo cáo môn học', { exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === '/lnd/report/subject');
    const placeholder = 'Nhập mã, tên môn học để tìm kiếm...';
    await searchList(page, placeholder, subject.code);
    await page.getByRole('textbox', { name: placeholder, exact: true }).press('Enter');
    const row = tableRow(page, subject.code);
    await expect(row).toHaveCount(1, { timeout: 15_000 });
    const cells = row.getByRole('cell');
    await expect(cells.first()).toContainText(subject.name);
    await expect(cells.nth(2), 'Trạng thái').toHaveText(subject.status);
    await expect(cells.nth(5), 'Số lượt học phát sinh').toHaveText('1');
    await expect(cells.nth(7), 'Đánh giá trung bình').toHaveText(String(rating.stars));
  });
});
