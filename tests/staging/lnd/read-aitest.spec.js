const { checklist } = require('../../../fixtures/checklist');
const { test, expect } = require('../../../fixtures/lnd-test');
const { readData, olderTurn } = require('../../../fixtures/lnd-read');
const {
  main, gotoLnd, searchList, tableRow, readVersionHistory, subjectStatusText, ratingStars,
} = require('../../../environments/staging/pages/LND/lnd-pages');

const tags = ['@lnd', '@lnd-read'];
const options = (...steps) => ({ tag: tags, annotation: checklist(...steps) });
const dateTime = (date, seconds = false) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: seconds ? 'medium' : 'short',
}).format(new Date(date)).replace(',', '');

async function completedTurns(page, withVersions = false) {
  const endpoint = 'learning_turn/paging/me';
  const [published] = await Promise.all([
    withVersions ? readData(page, 'subject/list/reduced/publish') : undefined,
    readData(page, endpoint, () => gotoLnd(page, '/lnd/me/learning_turn')),
  ]);
  const { data: turns } = await readData(page, endpoint,
    () => main(page).getByText('Đã hoàn thành', { exact: true }).first().click(),
    params => params.has('Status'));
  expect(turns.length, 'Cần ít nhất một lượt học đã hoàn thành').toBeGreaterThan(0);
  expect(turns.every(t => t.status === 2), 'Bộ lọc chỉ trả lượt đã hoàn thành').toBe(true);
  return { turns, published };
}

async function searchBy(page, endpoint, placeholder, query) {
  return readData(page, endpoint, async () => {
    await searchList(page, placeholder, query);
    await page.getByPlaceholder(placeholder, { exact: true }).press('Enter');
  }, params => params.get('query') === query);
}

// Chỉ đọc. Thiếu dữ liệu phù hợp phải báo rõ thay vì bỏ qua ca kiểm thử.
test.describe('LnD đối chiếu dữ liệu trên giao diện', () => {
  test.describe.configure({ timeout: 60_000 });

  test('R-01 Chi tiết môn đã xuất bản, lịch sử và nội dung', options(
    'Chọn môn nhiều phiên bản có bài học và đề thi trong Quản lý môn học',
    'Đối chiếu trạng thái, số phiên bản và các mốc xuất bản',
    'Kiểm tra từng bài, đề thi và điểm tối thiểu',
  ), async ({ page }) => {
    const { data: subjects } = await readData(page, 'subject/paging', () => gotoLnd(page, '/lnd/manager/list'));
    const candidates = subjects.filter(s => !s.isDraft && s.subVersionIds?.length >= 2);
    let subject, detail;
    for (const candidate of candidates) {
      const data = await readData(page, 'subject/detail/' + candidate.id,
        () => gotoLnd(page, '/lnd/manager/detail/' + candidate.id));
      if (data.subjectContent.totalLesson && data.subjectContent.totalExam) {
        subject = candidate;
        detail = data;
        break;
      }
    }
    expect(subject, 'Trang đầu cần môn nhiều phiên bản có cả bài học và đề thi').toBeDefined();
    expect(detail.id).toBe(subject.id);
    expect([1, 2]).toContain(subject.status);
    await expect(main(page).getByText('Thiết lập chung', { exact: true })).toBeVisible();
    await expect(main(page).getByText(subject.code, { exact: true })).toBeVisible();
    await expect(subjectStatusText(page)).toHaveText(subject.status === 1 ? 'Trạng thái: Hiển thị' : 'Trạng thái: Ẩn');

    const history = await readVersionHistory(page);
    expect(history.match(/Ngày xuất bản/g) || []).toHaveLength(subject.subVersionIds.length);
    expect(detail.subVersions.map(v => v.id).sort()).toEqual([...subject.subVersionIds].sort());
    for (const version of detail.subVersions) expect(history).toContain(dateTime(version.publicationDate));

    await main(page).getByText('Thiết lập nội dung', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Chỉnh sửa nội dung' })).toBeVisible();
    const { items, passingScore, totalLesson, totalExam } = detail.subjectContent;
    expect(items).toHaveLength(totalLesson + totalExam);
    for (const item of items) await expect(main(page).getByText(item.name, { exact: true }).first()).toBeVisible();
    await expect(main(page).getByText('Điểm tối thiểu để hoàn thành môn học')).toBeVisible();
    await expect(main(page).getByRole('spinbutton')).toHaveValue(String(passingScore));
  });

  test('R-02 Lượt học đã hoàn thành và đạt', options(
    'Chọn lượt đã đạt trong tab Đã hoàn thành',
    'Đối chiếu tên môn, điểm, kết quả và trạng thái theo ID lượt học',
  ), async ({ page }) => {
    const { turns } = await completedTurns(page);
    const turn = turns.find(t => t.learningResult === 1 && Number.isFinite(t.averagePoint));
    expect(turn, 'Cần lượt học đã đạt có điểm').toBeDefined();
    expect(turn.averagePoint).toBeGreaterThanOrEqual(turn.passingScore);
    const row = page.getByRole('row').filter({ has: page.locator(`a[href="/lnd/course/${turn.id}"]`) });
    await expect(row).toContainText(turn.subjectName);
    const cells = row.getByRole('cell');
    await expect(cells.nth(6)).toHaveText(String(turn.averagePoint));
    await expect(cells.nth(7)).toHaveText('Đạt');
    await expect(cells.nth(8)).toHaveText('Đã hoàn thành');
  });

  test('R-03 Lượt học cũ giữ đúng phiên bản khi môn có bản mới', options(
    'So sánh phiên bản của lượt học với bản đã xuất bản mới nhất',
    'Kiểm tra mốc xuất bản, nội dung cũ và đích của liên kết Xem phiên bản mới nhất',
  ), async ({ page }) => {
    const { turns, published } = await completedTurns(page, true);
    const turn = olderTurn(turns, published);
    expect(turn, 'Cần lượt hoàn thành thuộc phiên bản cũ của môn đang hiển thị').toBeDefined();
    const latest = published.find(v => v.parentId === turn.parentSubjectId);
    const { subject } = await readData(page, 'learning_turn/detail/' + turn.id,
      () => gotoLnd(page, '/lnd/course/' + turn.id));
    expect(subject.id).toBe(turn.subjectId);
    expect(subject.id).not.toBe(latest.id);
    await expect(main(page)).toContainText(dateTime(turn.subjectPublishDate, true));
    const items = subject.subjectContent.items;
    expect(items).toHaveLength(turn.totalLesson + turn.totalExam);
    for (const item of items) await expect(main(page).getByText(item.name, { exact: true }).first()).toBeVisible();
    const link = page.getByRole('link', { name: 'Xem phiên bản mới nhất' });
    await expect(link).toBeVisible();
    const path = '/lnd/course/latest_version/' + latest.id;
    await expect(link).toHaveAttribute('href', path);

    // So sánh ngay trên tab cũ để phát hiện bài của phiên bản mới bị hiển thị lẫn.
    const preview = await page.context().newPage();
    try {
      const { subject: current } = await readData(preview, 'learning_turn/detail',
        () => gotoLnd(preview, path), params => params.get('subjectId') === latest.id);
      expect(current.id).toBe(latest.id);
      expect(Date.parse(current.publicationDate)).toBeGreaterThan(Date.parse(subject.publicationDate));
      for (const item of current.subjectContent.items) {
        if (!items.some(old => old.name === item.name)) {
          await expect(main(page).getByText(item.name, { exact: true })).toHaveCount(0);
        }
      }
    } finally {
      await preview.close();
    }
  });

  test('R-04 Tìm đánh giá môn học và đối chiếu số sao', options(
    'Chọn nhận xét môn học có nội dung phân biệt được',
    'Tìm theo nội dung, kiểm tra ID, số sao và loại đánh giá',
  ), async ({ page }) => {
    const endpoint = 'rating/comment/paging';
    const { data } = await readData(page, endpoint, () => gotoLnd(page, '/lnd/manager/rating'));
    const rating = data.find(r => r.type === 0 && r.description?.trim().length >= 4
      && data.filter(x => x.description?.includes(r.description.trim())).length === 1);
    expect(rating, 'Cần nhận xét môn học có nội dung riêng biệt').toBeDefined();
    const query = rating.description.trim();
    const result = await searchBy(page, endpoint, 'Nhập nội dung để tìm kiếm...', query);
    expect(result.data.map(r => r.id)).toContain(rating.id);
    const row = tableRow(page, query);
    await expect(row).toHaveCount(1);
    await expect(page.locator('tbody tr')).toHaveCount(result.data.length);
    expect(rating.rating).toBeGreaterThanOrEqual(1);
    expect(rating.rating).toBeLessThanOrEqual(5);
    await expect.poll(() => ratingStars(row)).toBe(rating.rating);
    const type = rating.isHidden ? 'Đánh giá môn học (Ẩn danh)' : 'Đánh giá môn học';
    await expect(row.getByRole('cell').nth(4)).toHaveText(type);
  });

  test('R-05 Tìm theo mã và xem chi tiết đề thi', options(
    'Chọn đề thi có mã và tên từ danh sách, tìm lại theo mã',
    'Đối chiếu mã trong màn Xem đề thi, nút Chỉnh sửa và không có nút xóa trực tiếp',
  ), async ({ page }) => {
    const endpoint = 'exam/manager/paging';
    const { data } = await readData(page, endpoint, () => gotoLnd(page, '/lnd/exam/manager'));
    const exam = data.find(e => e.code?.trim() && e.name?.trim());
    expect(exam, 'Cần đề thi có mã và tên').toBeDefined();
    const result = await searchBy(page, endpoint, 'Nhập mã, tên đề thi để tìm kiếm...', exam.code);
    expect(result.data.map(e => e.id)).toContain(exam.id);
    const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: exam.code, exact: true }) });
    await expect(row).toHaveCount(1);
    await expect(row.getByRole('cell').first()).toHaveText(exam.code);
    await row.getByRole('cell', { name: exam.name, exact: true }).click();
    const viewer = page.locator('.lnd-learning-drawer__header').filter({ hasText: 'Xem đề thi' });
    await expect(viewer).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toBeVisible();
    await expect(page.getByText('Mã đề thi *').locator('xpath=..')).toContainText(exam.code);
    await expect(viewer.getByRole('button', { name: /^X[oó]a/ })).toHaveCount(0);
    await viewer.locator('.lnd-learning-drawer__header-delete').first().click();
    await expect(viewer).toBeHidden();
  });

  test('R-06 Đối chiếu Top 10 theo năm với Báo cáo môn học', options(
    'Chọn Năm, kiểm tra kỳ báo cáo và danh sách môn trong Top 10',
    'Mở Báo cáo môn học, tra theo mã và đối chiếu trạng thái, lượt học, đánh giá',
  ), async ({ page }) => {
    await readData(page, 'report/top', () => gotoLnd(page, '/lnd/report/overview'));
    let period;
    const { subjectTops } = await readData(page, 'report/top',
      () => main(page).getByText('Năm', { exact: true }).click(),
      params => {
        const from = params.get('from');
        const to = params.get('to');
        period = [from, to].map(d => dateTime(d).split(' ')[0]).join(' - ');
        const days = (Date.parse(to) - Date.parse(from)) / 86400000;
        return days >= 365 && days <= 367;
      });
    await expect(main(page).getByText('Thời gian lọc dữ liệu: ' + period, { exact: true })).toBeVisible();
    expect(subjectTops.length).toBeGreaterThan(0);
    expect(subjectTops.length).toBeLessThanOrEqual(10);
    expect(new Set(subjectTops.map(s => s.subjectId)).size).toBe(subjectTops.length);
    const topSubjects = main(page).getByText('Top 10 môn học được học nhiều nhất', { exact: true })
      .locator('xpath=ancestor::div[.//text()[contains(., "Xem báo cáo môn học")]][1]');
    for (const subject of subjectTops) await expect(topSubjects).toContainText(subject.subjectName);
    const top = subjectTops.find(s => s.avgRating > 0) || subjectTops[0];
    const report = await readData(page, 'report/subject',
      () => topSubjects.getByText('Xem báo cáo môn học', { exact: true }).click());
    await expect(page).toHaveURL(url => url.pathname === '/lnd/report/subject');
    const subject = report.find(s => s.subjectId === top.subjectId);
    expect(subject, 'Môn trong Top 10 phải có trong Báo cáo môn học').toBeDefined();
    expect(subject.subjectName).toBe(top.subjectName);
    expect(subject.subjectCode).toBeTruthy();
    expect([1, 2]).toContain(subject.status);
    const placeholder = 'Nhập mã, tên môn học để tìm kiếm...';
    await searchList(page, placeholder, subject.subjectCode);
    await page.getByPlaceholder(placeholder, { exact: true }).press('Enter');
    const row = page.getByRole('row').filter({ has: page.getByText(subject.subjectCode, { exact: true }) });
    await expect(row).toHaveCount(1);
    const cells = row.getByRole('cell');
    await expect(cells.first()).toContainText(subject.subjectName);
    await expect(cells.nth(2)).toHaveText(subject.status === 1 ? 'Hiện' : 'Ẩn');
    await expect(cells.nth(5)).toHaveText(String(subject.totalLearningTurn));
    await expect(cells.nth(7)).toHaveText(String(subject.avgRating));
  });
});
