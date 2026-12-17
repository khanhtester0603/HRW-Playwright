const { test, expect } = require('../../../fixtures/shift-test');
const { annotateShift, stepWithShot } = require('./evidence');
const { PEOPLE } = require('../../../fixtures/shift-data');
const {
  route, gotoShift, captureWrites, waitForApi, columnHeaders,
  LEGEND, HOURS_ROWS, WEEK_DAYS, EmployeeCalendarPage, StoreCalendarPage, ChangeShiftModal, LeaveModal, TimekeepingRequestModal,
  MyOvertimePage, MyShiftTicketsPage, MyLeavesPage, MyIncomePage,
} = require('../../../environments/staging/pages/SHIFT');

// SHIFT P1 · Nhóm Cá nhân (chỉ đọc). Các form chỉ mở để đọc trường rồi đóng; không bấm "Gửi yêu cầu".
const TAG = { tag: ['@shift', '@shift-personal'] };
test.describe.configure({ timeout: 120_000 });

test.describe('SHIFT · Lịch làm việc', TAG, () => {
  test('SHIFT-P01 · Lịch cá nhân: thanh công cụ, panel trái, chú thích 12 trạng thái, lưới tuần', async ({ adminPage: page }) => {
    const cal = new EmployeeCalendarPage(page);
    const api = await waitForApi(page, 'shift_arrange/timeworking/detail', () => cal.goto());
    expect(api.url.searchParams.get('weekId'), 'weekId dạng DDMMYYYY').toMatch(/^\d{8}$/);
    for (const b of [cal.today, cal.changeShift, cal.leave, cal.timekeepingRequest]) await expect(b).toBeVisible();
    await expect(cal.monthLabel).toBeVisible();
    await expect(cal.hoursTitle).toBeVisible();
    for (const row of HOURS_ROWS) await expect.soft(cal.main.getByText(row, { exact: false }).first(), `Dòng "${row}"`).toBeVisible();
    await expect(cal.legendTitle).toBeVisible();
    for (const label of LEGEND) await expect.soft(cal.legend(label), `Chú thích "${label}"`).toBeVisible();
    for (const day of WEEK_DAYS) await expect.soft(cal.dayButton(day), `Cột ${day}`).toBeVisible();
    await expect(cal.timeSlot('00:30')).toBeVisible();
    await expect(cal.timeSlot('23:30')).toBeAttached();
    expect(page.blockedWrites).toEqual([]);
  });

  test('SHIFT-P02 · Lịch đơn vị (Admin): dropdown Đơn vị, chế độ Xem lịch ngày/tuần, Đồng nghiệp đang ở đơn vị', async ({ adminPage: page }) => {
    const store = new StoreCalendarPage(page);
    await store.goto();
    await expect(page).toHaveURL(url => url.pathname === route('calendarStore').path);
    await expect(store.department).toHaveValue(/\S/);
    await expect(store.viewMode).toHaveText(/Xem lịch (ngày|tuần)/);
    await expect(store.colleagues).toBeVisible();
    for (const b of [store.changeShift, store.leave, store.timekeepingRequest]) await expect(b).toBeVisible();
  });
});

test.describe('SHIFT · Form trên lịch (mở rồi đóng)', TAG, () => {
  test('SHIFT-P03 · Modal Yêu cầu đổi ca: trường, dấu *, đóng không gửi request', async ({ adminPage: page, readOnly }) => {
    // Test mở form/bấm trên dữ liệu thật: chỉ an toàn khi readOnly chặn mọi request ghi.
    test.skip(!readOnly, 'Chỉ chạy ở chế độ chỉ đọc (readOnly=true).');
    const cal = new EmployeeCalendarPage(page);
    await cal.goto();
    const modal = new ChangeShiftModal(page);
    const writes = await captureWrites(page, async () => {
      await cal.changeShift.click();
      await expect(modal.root).toBeVisible();
      for (const label of ['Đơn vị *', 'Nhân viên đổi *', 'Ca nguồn *', 'Nhân viên được đổi *', 'Ca đích', 'Ghi chú']) {
        await expect.soft(modal.root.getByText(label, { exact: false }).first(), `Trường "${label}"`).toBeVisible();
      }
      await expect(modal.unit).toHaveValue(/\S/);
      await expect(modal.sourceShift).toBeVisible();
      await expect(modal.targetEmployee).toBeVisible();
      await expect(modal.targetShift).toBeVisible();
      await expect(modal.note).toBeVisible();
      await expect(modal.submit, 'Gửi yêu cầu bị khóa khi chưa đủ dữ liệu').toBeDisabled();
      if (await modal.cancel.isDisabled()) {
        test.info().annotations.push({ type: 'CXN', description: 'Nút Hủy của modal Yêu cầu đổi ca bị disable khi người dùng không có ca (chỉ đóng được bằng Esc/X).' });
      }
      await modal.close();
    });
    expect(writes, 'Không gửi request ghi').toEqual([]);
  });

  test('SHIFT-P04 · Modal Tạo phép: trường bắt buộc, tổng 0 ngày, Huỷ không gửi request [CXN Thời gian nghỉ]', async ({ adminPage: page, readOnly }) => {
    // Test mở form/bấm trên dữ liệu thật: chỉ an toàn khi readOnly chặn mọi request ghi.
    test.skip(!readOnly, 'Chỉ chạy ở chế độ chỉ đọc (readOnly=true).');
    const cal = new EmployeeCalendarPage(page);
    await cal.goto();
    const modal = new LeaveModal(page);
    const writes = await captureWrites(page, async () => {
      await cal.leave.click();
      await expect(modal.root).toBeVisible();
      await expect(modal.shift).toBeVisible();
      await expect(modal.approver).toBeVisible();
      await expect(modal.leaveType).toBeVisible();
      await expect(modal.reason).toBeVisible();
      await expect(modal.duration, 'Có lựa chọn Thời gian nghỉ (khác bản khảo sát 04/12)').toHaveValue(/Nghỉ (nguyên ngày|buổi sáng|buổi chiều)/);
      await expect(modal.root.getByText(/Từ ngày/).first()).toBeVisible();
      await expect(modal.root.getByText(/Đến ngày/).first()).toBeVisible();
      await expect(modal.totalLabel).toBeVisible();
      await expect(modal.total).toHaveText('0 ngày');
      await expect(modal.myLeavesLink).toBeVisible();
      await expect(modal.addFollower).toBeVisible();
      await expect(modal.submit).toBeDisabled();
      await modal.close();
    });
    expect(writes).toEqual([]);
  });

  test('SHIFT-P05 · Yêu cầu tạo công: 2 tab, File đính kèm *, giới hạn 30Mb, Huỷ không gửi request', async ({ adminPage: page, readOnly }) => {
    // Test mở form/bấm trên dữ liệu thật: chỉ an toàn khi readOnly chặn mọi request ghi.
    test.skip(!readOnly, 'Chỉ chạy ở chế độ chỉ đọc (readOnly=true).');
    const cal = new EmployeeCalendarPage(page);
    await cal.goto();
    const modal = new TimekeepingRequestModal(page);
    const writes = await captureWrites(page, async () => {
      await cal.timekeepingRequest.click();
      await expect(modal.root).toBeVisible();
      await expect(modal.tabAssigned).toBeVisible();
      await expect(modal.tabNew).toBeVisible();
      await expect(modal.description('assigned')).toBeVisible();
      await expect(modal.unit).toHaveValue(/\S/);
      await expect(modal.date).toBeVisible();
      await expect(modal.shift).toBeVisible();
      await expect(modal.attachmentLabel).toBeVisible();
      await expect(modal.attachmentHint).toBeVisible();
      await expect(modal.reason).toBeVisible();
      await expect(modal.submit).toBeDisabled();

      await modal.tabNew.click();
      await expect(modal.description('new')).toBeVisible();
      await expect(modal.shiftMode).toHaveValue(/\S/);
      await expect(modal.overnight).toBeVisible();
      await expect(modal.attachmentLabel).toBeVisible();
      await expect(modal.submit).toBeDisabled();
      await modal.close();
    });
    expect(writes).toEqual([]);
  });
});

test.describe('SHIFT · Trang cá nhân', TAG, () => {
  test('SHIFT-P06 · Làm thêm: 6 tab có số, sắp xếp, lọc tháng hiện tại, Tạo phiếu sang /me/overtime/create', async ({ adminPage: page }) => {
    const ot = new MyOvertimePage(page);
    await waitForApi(page, 'me/signovertime/list', () => ot.goto());
    for (const label of MyOvertimePage.TABS) await expect.soft(ot.tab(label), `Tab ${label}`).toBeVisible();
    await expect(ot.sort).toBeVisible();
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    await expect(ot.dateFilter).toContainText(`Từ 01/${mm}/${now.getFullYear()}`);
    await ot.create.click();
    await expect(page).toHaveURL(url => url.pathname === '/me/overtime/create', { timeout: 30_000 });
  });

  test('SHIFT-P07 · Phiếu đổi ca (Admin): 4 tab đổi type= trên API, 8 cột, lọc 30 ngày', async ({ adminPage: page }) => {
    const tickets = new MyShiftTicketsPage(page);
    const first = await waitForApi(page, 'shift_ticket/paging', () => tickets.goto());
    expect(first.url.searchParams.get('type')).toBe('0');
    await expect(tickets.export).toBeVisible();
    await expect(tickets.changeShift).toBeVisible();
    await expect(tickets.filter).toBeVisible();
    await expect(columnHeaders(tickets.main)).toHaveText(MyShiftTicketsPage.COLUMNS);
    for (const { label, type } of MyShiftTicketsPage.TABS.slice(1)) {
      const res = await waitForApi(page, 'shift_ticket/paging', () => tickets.tab(label).click());
      expect.soft(res.url.searchParams.get('type'), `Tab ${label}`).toBe(type);
      if (type === '2') expect.soft(res.url.searchParams.get('statuses'), 'Tôi duyệt lọc statuses=1').toBe('1');
    }
  });

  test('SHIFT-P08 · Nghỉ phép: 2 tab, 8 cột, nhóm theo tháng', async ({ adminPage: page }) => {
    const leaves = new MyLeavesPage(page);
    const history = await waitForApi(page, 'me/leave/history', () => leaves.goto());
    await expect(leaves.create).toBeVisible();
    await expect(leaves.tabList).toBeVisible();
    await expect(leaves.tabBalance).toBeVisible();
    await expect(leaves.dateRangeLabel).toBeVisible();
    await expect(leaves.dateRange).toHaveValue(/^\d{2}\/\d{2}\/\d{4} - \d{2}\/\d{2}\/\d{4}$/);
    const items = history.json?.data?.data ?? history.json?.data ?? [];
    if (Array.isArray(items) && items.length === 0) {
      // Không có phiếu phép trong khoảng ngày: bảng (và tiêu đề cột) không render.
      await expect(leaves.table).toHaveCount(0);
      test.info().annotations.push({ type: 'CXN', description: 'Nghỉ phép (không có phiếu trong khoảng ngày): không hiện bảng/tiêu đề cột, không có thông báo trống.' });
    } else {
      await expect(columnHeaders(leaves.main)).toHaveText(MyLeavesPage.COLUMNS);
    }
  });

  test('SHIFT-P08b · API lịch sử phép gửi query đúng cú pháp (một dấu ?) [SHIFT-BUG-02]', async ({ adminPage: page }) => {
    annotateShift('SHIFT-P08b', 'Minor', 'URL lịch sử phép chỉ có một dấu hỏi tách phần truy vấn.', 'Admin, me/leave/history');
    await stepWithShot(page, 'Mở Nghỉ phép và kiểm tra truy vấn lịch sử', async () => {
      const request = page.waitForRequest(r => r.url().includes('me/leave/history'), { timeout: 30_000 });
      await gotoShift(page, route('myLeaves').path);
      const url = (await request).url();
      test.fail(true, 'SHIFT-BUG-02: me/leave/history?fromDate=…&toDate=…?page=1& có hai dấu "?" nên page bị gộp vào toDate.');
      expect((url.match(/\?/g) || []).length, url.replace(/_hid=[^&]+/, '_hid=…')).toBe(1);
    }, { role: 'admin' });
  });

  test('SHIFT-P09 · Thu nhập (NV): bộ lọc Kỳ lương, bảng 1 dòng của chính mình', async ({ employeePage: page }) => {
    const income = new MyIncomePage(page);
    await income.goto();
    await expect(page).toHaveURL(/salaryPeriodId=\d+/);
    await expect(income.periodLabel).toBeVisible();
    await expect(income.period).toBeVisible();
    await expect(income.bodyRows).toHaveCount(1);
    await expect(income.employeeInfoCell, 'Ô Thông tin nhân viên có mã NV đăng nhập').toContainText(PEOPLE.employee.code);
  });

  test('SHIFT-R11 · NV mở các trang cá nhân (lịch, nghỉ phép, làm thêm, thu nhập), chỉ thấy dữ liệu của mình', async ({ employeePage: page }) => {
    // Tài liệu liệt kê 6 mục Cá nhân. Đăng ký ca và Phiếu đổi ca có ở R03 (menu) và P07; 3 modal trên lịch
    // (Yêu cầu đổi ca / Tạo phép / Yêu cầu tạo công) đã kiểm chi tiết ở P03–P05, ở đây chỉ kiểm nút hiện cho NV.
    const cal = new EmployeeCalendarPage(page);
    await cal.goto();
    for (const b of [cal.changeShift, cal.leave, cal.timekeepingRequest]) await expect(b).toBeVisible();

    const leaves = new MyLeavesPage(page);
    const history = await waitForApi(page, 'me/leave/history', () => leaves.goto());
    await expect(leaves.tabList).toBeVisible();
    const items = history.json?.data?.data ?? history.json?.data ?? [];
    if (Array.isArray(items) && items.length === 0) {
      // NV chưa có phiếu phép: bảng không render, cũng không có thông báo "chưa có dữ liệu".
      await expect(leaves.table).toHaveCount(0);
      test.info().annotations.push({ type: 'CXN', description: 'Nghỉ phép (NV không có phiếu): không hiện bảng/không có thông báo trống.' });
    } else {
      await expect(columnHeaders(leaves.main)).toHaveText(MyLeavesPage.COLUMNS);
    }
    const names = JSON.stringify(history.json?.data ?? '').match(/"fullName":"[^"]+"/g) || [];
    if (PEOPLE.employee.name) {
      for (const n of new Set(names)) expect.soft(n, 'Phiếu phép chỉ của NV đăng nhập').toContain(PEOPLE.employee.name);
    }

    const ot = new MyOvertimePage(page);
    await ot.goto();
    await expect(ot.tab('Tất cả')).toBeVisible();

    const income = new MyIncomePage(page);
    await income.goto();
    // Như P09: chờ chọn xong Kỳ lương (URL có salaryPeriodId) rồi mới đọc bảng, tránh đọc trạng thái rỗng lúc đang tải.
    await expect(page).toHaveURL(/salaryPeriodId=\d+/);
    await expect(income.bodyRows).toHaveCount(1);
    await expect(income.employeeInfoCell, 'Ô Thông tin nhân viên có mã NV đăng nhập').toContainText(PEOPLE.employee.code, { timeout: 15_000 });
    expect(page.blockedWrites).toEqual([]);
  });
});
