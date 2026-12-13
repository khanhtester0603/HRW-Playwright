const { test, expect } = require('../../../fixtures/shift-test');
const {
  gotoShift, route, waitForApi, captureWrites, parseHours,
  CampaignListPage, CampaignWeekPage, CampaignDetailPage, ShiftFormDialog,
} = require('../../../environments/staging/pages/SHIFT');

// SHIFT P1 · Kỳ chia ca (Admin, chỉ đọc). Kỳ hiện tại lấy từ campaign/latest/; kỳ đã có ca lấy động từ trang
// tổng hợp kỳ (đơn vị có trạng thái "Hoàn tất chia ca"). Không bấm Mở đăng ký / Hoàn tất / mục menu ⋮ / dòng gợi ý.
const TAG = { tag: ['@shift', '@shift-campaign'] };
test.describe.configure({ timeout: 180_000 });

async function latestCampaignId(page) {
  const res = await waitForApi(page, 'shift_arrange/campaign/latest/', () => gotoShift(page, route('calendarEmployee').path));
  const id = res.json?.data?.id;
  expect(id, 'campaign/latest/ trả id kỳ').toBeTruthy();
  return id;
}

// Tìm một (kỳ × đơn vị) đã hoàn tất chia ca trong các kỳ đã hết hạn gần nhất.
async function findCompletedDetail(page) {
  const list = new CampaignListPage(page);
  const paging = await waitForApi(page, 'shift_arrange/campaign/paging', () => list.goto());
  const weeks = (paging.json?.data || [])
    .filter(c => c.genericWeekId && new Date(c.campagignTime?.endDate) < new Date())
    .map(c => c.genericWeekId);
  for (const weekId of weeks.slice(0, 6)) {
    const week = new CampaignWeekPage(page);
    await week.goto(weekId);
    await expect(week.unitLinks.first()).toBeVisible({ timeout: 30_000 });
    if (await week.completedLinks.count()) {
      const href = await week.completedLinks.first().getAttribute('href');
      return { weekId, id: href.split('/').pop() };
    }
  }
  return null;
}

test.describe('SHIFT · Kỳ chia ca', TAG, () => {
  test('SHIFT-C01 · Danh sách kỳ: cột, trạng thái, tỉ lệ hoàn tất, cuộn tải trang 2', async ({ adminPage: page }) => {
    const list = new CampaignListPage(page);
    const pages = [];
    page.on('request', r => { if (/shift_arrange\/campaign\/paging/.test(r.url())) pages.push(new URL(r.url()).searchParams.get('page')); });
    const first = await waitForApi(page, 'shift_arrange/campaign/paging', () => list.goto());
    expect(first.url.searchParams.get('page')).toBe('1');
    for (const col of CampaignListPage.COLUMNS) await expect.soft(list.main.getByText(col, { exact: true }).first(), `Cột ${col}`).toBeVisible();
    await expect(list.main.getByText(/^(Đang mở thiết lập|Đã hết hạn)$/).first()).toBeVisible();
    await expect(list.main.getByText(/^\d+\/\d+$/).first()).toBeVisible();
    const before = await list.periodNames.count();
    expect(before).toBeGreaterThan(0);
    await list.scrollToLoadMore();
    await expect.poll(() => list.periodNames.count(), { message: 'Tải thêm kỳ khi cuộn' }).toBeGreaterThan(before);
    expect(pages, 'Gọi campaign/paging?page=2 khi cuộn').toContain('2');
  });

  test('SHIFT-C02 · Chi tiết kỳ hiện tại: đổi đơn vị thì URL đổi; menu ⋮ chỉ đọc nhãn', async ({ adminPage: page }) => {
    const id = await latestCampaignId(page);
    const detail = new CampaignDetailPage(page);
    await detail.goto(id);
    await expect(detail.periodSelect).toHaveValue(/^(Tuần|Tháng) \d+ \/ \d{4}$/);
    const unit = await detail.unitSelect.inputValue();

    const items = await detail.openMoreMenu();
    for (const label of ['Sao chép dữ liệu theo ngày', 'Sao chép dữ liệu kỳ quá khứ', 'Thiết lập màu ca']) {
      expect.soft(items, `Menu ⋮ có "${label}"`).toContain(label);
    }
    const documented = ['Thêm nhân viên hỗ trợ', 'Chia ca bằng AI', 'Chia ca hàng loạt', 'Chia ca từ Excel', 'Tên viết tắt cho ca'];
    const missing = documented.filter(l => !items.includes(l));
    if (missing.length) {
      test.info().annotations.push({ type: 'CXN', description: `Menu ⋮ (kỳ đang thiết lập) có [${items.join(', ')}]; thiếu so với tài liệu 5.2: ${missing.join(', ')}.` });
    }
    // Đóng menu ⋮ bằng cách tải lại trang (menu là popover, không có nút đóng).
    await detail.goto(id);
    const picker = await detail.openUnitPicker();
    const other = detail.unitOptions(picker).filter({ hasNotText: new RegExp(`^${unit}$`) }).nth(1);
    const otherName = (await other.innerText()).trim();
    expect(otherName).not.toBe(unit);
    await other.click();
    await expect(page).not.toHaveURL(new RegExp(`/shift/campaign/detail/${id}$`), { timeout: 30_000 });
    await expect(page).toHaveURL(/\/shift\/campaign\/detail\/[0-9a-f]{24}$/);
    await expect(detail.unitSelect).toHaveValue(otherName);
    expect(page.blockedWrites).toEqual([]);
  });

  test('SHIFT-C03 · Tab/nút theo trạng thái: kỳ đang thiết lập vs đơn vị đã hoàn tất chia ca', async ({ adminPage: page }) => {
    const id = await latestCampaignId(page);
    const detail = new CampaignDetailPage(page);
    await detail.goto(id);
    await expect(detail.statusBadge).toHaveText(/Đang Thiết lập|Chia ca|Mở đăng ký/i);
    const openTabs = await detail.tabNames();
    expect.soft(openTabs).toEqual(['Thông tin chung', 'Xem theo kỳ', 'Xem theo ngày']);
    if (/Thiết lập/i.test(await detail.statusBadge.innerText())) await expect(detail.openRegister).toBeVisible();

    const done = await findCompletedDetail(page);
    test.skip(!done, 'Không có đơn vị nào hoàn tất chia ca trong 6 kỳ gần nhất.');
    await detail.goto(done.id);
    await expect(detail.statusBadge).toHaveText('Hoàn tất chia ca');
    expect(await detail.tabNames()).toEqual(CampaignDetailPage.TABS_ALL);
    await expect(detail.openRegister).toBeHidden();
    await expect(detail.complete).toBeHidden();
    if (!(await detail.edit.isVisible())) {
      test.info().annotations.push({ type: 'CXN', description: 'Kỳ đã hết hạn + đơn vị đã hoàn tất: không có nút "Chỉnh sửa" (tài liệu 5.2 ghi có); có thêm tab "Xem theo đăng ký ca".' });
    }
  });

  test('SHIFT-C04 · Bấm + rồi ↗ mở form chia ca, Tạo bị khóa khi thiếu dữ liệu, Huỷ không gửi request', async ({ adminPage: page, readOnly }) => {
    // Test bấm "+" rồi ↗ trên ô THẬT của kỳ hiện tại (Admin). Chỉ an toàn khi readOnly chặn mọi request ghi;
    // tắt readOnly thì bỏ qua để không vô tình tạo ca trên kỳ thật.
    test.skip(!readOnly, 'Chỉ chạy ở chế độ chỉ đọc (readOnly=true).');
    const id = await latestCampaignId(page);
    const detail = new CampaignDetailPage(page);
    await detail.goto(id);
    await expect(detail.dailyTotalLabel).toBeVisible({ timeout: 30_000 });
    const addable = await expect.poll(() => detail.addableCells().count(), { timeout: 20_000 }).toBeGreaterThan(0).then(() => true, () => false);
    test.skip(!addable, 'Kỳ hiện tại không có ô nào cho phép thêm ca.');
    const form = new ShiftFormDialog(page);
    const writes = await captureWrites(page, async () => {
      const popup = await detail.openAddPopup(0);
      await expect(popup.title).toBeVisible();
      await popup.expand.click();
      await expect(form.root).toBeVisible();
      for (const label of ShiftFormDialog.FIELDS) await expect.soft(form.field(label), `Trường ${label}`).toBeVisible();
      await expect(form.shift).toHaveValue(/\S/);
      await expect(form.shiftType).toHaveValue('Ca chuẩn');
      await expect(form.create, 'Tạo bị khóa khi chưa chọn khung giờ').toBeDisabled();
      await form.close();
    });
    expect(writes).toEqual([]);
    expect(page.blockedWrites).toEqual([]);
  });

  test('SHIFT-C05 · Đơn vị đã có ca: tổng giờ khớp giữa NV, ngày, Tổng và các tab', async ({ adminPage: page }) => {
    const done = await findCompletedDetail(page);
    test.skip(!done, 'Không có đơn vị nào hoàn tất chia ca trong 6 kỳ gần nhất.');
    const detail = new CampaignDetailPage(page);
    await detail.goto(done.id);
    await detail.openTab('Xem theo kỳ');
    const total = parseHours(await detail.total.innerText());
    // Ma trận NV render sau dòng Tổng: chờ có giờ theo NV.
    await expect.poll(async () => (await detail.periodHours()).perEmployee.length, { timeout: 20_000 }).toBeGreaterThan(0);
    const { perEmployee, perJob, daily } = await detail.periodHours();
    const sum = values => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
    expect(total, 'Tổng > 0').toBeGreaterThan(0);
    expect.soft(sum(daily), 'Tổng giờ công trong ngày = Tổng').toBeCloseTo(total, 1);
    expect.soft(sum(perEmployee), 'Tổng giờ theo NV = Tổng').toBeCloseTo(total, 1);
    expect.soft(sum(perJob), 'Tổng giờ theo vị trí = Tổng').toBeCloseTo(total, 1);

    await detail.openTab('Thông tin chung');
    const info = await detail.main.innerText();
    const infoTotal = info.match(/Tổng\s+([\d.,]+)\s+([\d.,]+)\s+Giờ công đã chia/);
    expect(infoTotal, 'Bảng công đã chia có dòng Tổng').toBeTruthy();
    const period = Number(infoTotal[1].replace(',', '.'));
    expect(Math.abs(period - total), `Thông tin chung (kỳ) ${period}h ≈ Tổng ${total}h`).toBeLessThanOrEqual(0.5);
    if (period !== total) {
      test.info().annotations.push({ type: 'CXN', description: `Tổng kỳ ở Thông tin chung = ${period}h, header = ${total}h (làm tròn khác nhau; ca 21:00-23:59 hiển thị "21:00 - 00:00", 3h).` });
    }
    if (/\d\.\d{6,}/.test(info)) {
      test.info().annotations.push({ type: 'BUG', description: 'SHIFT-BUG-04: Bảng công đã chia (h) hiển thị số giờ chưa làm tròn (vd 2.9833333333333334).' });
    }
  });

  test('SHIFT-C06 · Ngày hết hạn ở danh sách khớp chi tiết kỳ [CXN]', async ({ adminPage: page }) => {
    const done = await findCompletedDetail(page);
    test.skip(!done, 'Không có đơn vị nào hoàn tất chia ca trong 6 kỳ gần nhất.');
    const week = new CampaignWeekPage(page);
    await week.goto(done.weekId);
    await expect(week.unitLinks.first()).toBeVisible({ timeout: 30_000 });
    const summary = await week.main.innerText();
    const listExpiry = summary.match(/Ngày hết hạn\s+(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
    const detail = new CampaignDetailPage(page);
    await detail.goto(done.id);
    await detail.openTab('Thông tin chung');
    const info = await detail.main.innerText();
    const detailExpiry = info.match(/Ngày hết hạn thiết lập\s+(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
    expect(listExpiry, 'Trang tổng hợp kỳ có Ngày hết hạn').toBeTruthy();
    expect(detailExpiry, 'Chi tiết kỳ có Ngày hết hạn thiết lập').toBeTruthy();
    const toDate = m => new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]));
    const diffMin = Math.abs(toDate(listExpiry) - toDate(detailExpiry)) / 60_000;
    expect(diffMin, 'Lệch tối đa 1 phút (00:00 hôm sau vs 23:59)').toBeLessThanOrEqual(1);
    if (diffMin) {
      test.info().annotations.push({ type: 'CXN', description: `Ngày hết hạn: tổng hợp kỳ "${listExpiry[0]}" vs chi tiết "${detailExpiry[0]}" (tài liệu 9.1 #5).` });
    }
  });
});
