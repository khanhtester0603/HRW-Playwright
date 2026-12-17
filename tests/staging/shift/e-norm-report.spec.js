const { test, expect } = require('../../../fixtures/shift-test');
const { annotateShift, stepWithShot } = require('./evidence');
const {
  route, gotoShift, waitForApi, text,
  NormPeriodListPage, NormPeriodDetailPage, NormGroupPage, NormGroupForm, DepartmentReportPage, WorkingHoursStatePage,
} = require('../../../environments/staging/pages/SHIFT');

// SHIFT P1 · Thiết lập định biên & Báo cáo (chỉ đọc). Form nhóm định biên chỉ mở rồi đóng; không Xuất/Nhập dữ liệu.
const TAG = { tag: ['@shift', '@shift-norm-report'] };
test.describe.configure({ timeout: 180_000 });

test.describe('SHIFT · Định biên', TAG, () => {
  test('SHIFT-D01 · Kỳ định biên: danh sách 6 cột; chi tiết có thẻ tóm tắt và nhóm cột Số liệu thiết lập/Thực tế', async ({ adminPage: page }) => {
    const list = new NormPeriodListPage(page);
    await waitForApi(page, 'shift_arrange/normperiod/paging', () => list.goto());
    await expect(list.paging).toBeVisible();
    await expect(list.main.getByRole('columnheader')).toHaveText(NormPeriodListPage.COLUMNS);
    await expect(list.main.getByText(/^(Đang mở thiết lập|Đã đóng)$/).first()).toBeVisible();
    // Kỳ có cửa hàng (mẫu số Số CH hoàn thành > 0).
    const row = list.main.getByRole('row').filter({ hasText: /\d+\/[1-9]\d*\s*$/ }).first();
    await expect(row).toBeVisible();
    const name = (await row.getByText(/^Tháng \d{1,2}\/\d{4}$/).innerText()).trim();
    await row.getByText(name, { exact: true }).click();
    await expect(page).toHaveURL(/\/shift\/normperiod\/[0-9a-f]{24}\/store/, { timeout: 30_000 });
    const detail = new NormPeriodDetailPage(page);
    await expect(detail.adjustClose).toBeVisible();
    await expect(detail.paging).toBeVisible({ timeout: 30_000 });
    await expect(detail.headers.first()).toBeVisible();
    await expect(detail.export).toBeVisible();
    for (const label of NormPeriodDetailPage.SUMMARY) await expect.soft(detail.summary(label), `Thẻ ${label}`).toBeVisible();
    for (const h of [...NormPeriodDetailPage.GROUP_HEADERS, ...NormPeriodDetailPage.METRIC_HEADERS]) {
      await expect.soft(detail.main.getByRole('columnheader', { name: h, exact: true }).first(), `Cột ${h}`).toBeVisible();
    }
    await expect.soft(detail.main.getByRole('columnheader', { name: NormPeriodDetailPage.ACTUAL_HEADER }).first(), 'Nhóm cột Thực tế/MTD').toBeVisible({ timeout: 15_000 });
    expect(page.blockedWrites).toEqual([]);
  });

  test('SHIFT-D02 · Nhóm định biên: danh sách 8 cột; form tạo đủ trường, nút Tạo khóa, đóng không gửi request', async ({ adminPage: page, readOnly }) => {
    // Test mở form/bấm trên dữ liệu thật: chỉ an toàn khi readOnly chặn mọi request ghi.
    test.skip(!readOnly, 'Chỉ chạy ở chế độ chỉ đọc (readOnly=true).');
    const groups = new NormGroupPage(page);
    await waitForApi(page, 'shift_arrange/norm_group/paging', () => groups.goto());
    await expect(groups.search).toBeVisible();
    await expect(groups.import).toBeVisible();
    await expect(groups.headers.filter({ hasText: /\S/ })).toHaveText(NormGroupPage.COLUMNS);
    const rows = await groups.readRows();
    expect(rows.length).toBeGreaterThan(0);
    const inverted = rows.filter(r => r.revenue.length === 2 && r.revenue[0] > r.revenue[1]);
    if (inverted.length) {
      test.info().annotations.push({ type: 'BUG', description: `SHIFT-BUG-05: nhóm định biên có Doanh thu Từ > Đến: ${inverted.map(r => `${r.name} (${r.revenue.join(' - ')})`).join('; ')}.` });
    }

    await groups.add.click();
    const form = new NormGroupForm(page);
    await expect(form.title).toBeVisible();
    for (const f of [...NormGroupForm.RANGE_FIELDS, 'Định biên hàng tháng']) await expect.soft(text(form.root, f).first(), f).toBeVisible();
    // 3 trường phân loại × (Từ, Đến) + mỗi nhóm vị trí × (Số nhân sự, Giờ công).
    const spin = await form.spinbuttons.count();
    expect(spin).toBeGreaterThanOrEqual(6 + 2);
    expect(spin % 2).toBe(0);
    await expect(form.submit, 'Tạo nhóm định biên khóa khi chưa nhập tên').toBeDisabled();
    await form.close();
    expect(page.blockedWrites).toEqual([]);
  });
});

test.describe('SHIFT · Báo cáo', TAG, () => {
  test('SHIFT-B01 · Báo cáo giờ công theo đơn vị (Admin): 3 tab, chỉ số tổng quan, cột theo NV, checkbox đơn vị con', async ({ adminPage: page }) => {
    const report = new DepartmentReportPage(page);
    await report.goto();
    await expect(report.unit, 'Đơn vị mặc định được điền sau khi tải').toHaveValue(/\S/, { timeout: 30_000 });
    await expect(report.includeChildren).toBeVisible();
    for (const m of [...DepartmentReportPage.PENDING, ...DepartmentReportPage.OVERVIEW_METRICS]) await expect.soft(report.metric(m), m).toBeVisible();
    for (const mode of ['Tổng quan', 'Trung bình 1 ngày', 'Tháng']) await expect.soft(report.mode(mode)).toBeVisible();

    await report.tab('Giờ công theo nhân viên').click();
    await expect(report.headers.first()).toHaveText('Nhân viên');
    await expect(report.headers).toHaveText(DepartmentReportPage.EMPLOYEE_COLUMNS);
    await expect(report.main.getByRole('cell', { name: 'Tổng cộng', exact: true })).toBeVisible();

    await report.tab('Giờ công so với định biên').click();
    await expect(report.headers.nth(0)).toHaveText('Vị trí công việc');
    await expect(report.headers.nth(1)).toHaveText(/^MTD - đến ngày \d{2}\/\d{2} \(h\)$/);
    await expect(report.headers.nth(2)).toHaveText('Định biên (h)');
    await expect(report.headers.nth(3)).toHaveText('Giờ công dự kiến tháng này (h)');
  });

  test('SHIFT-R16 · Báo cáo giờ công theo đơn vị (QLĐV): chỉ số liệu đơn vị mình, không có checkbox đơn vị con', async ({ managerPage: page }) => {
    const report = new DepartmentReportPage(page);
    await report.goto();
    await expect(report.includeChildren).toHaveCount(0);
    await report.tab('Giờ công theo nhân viên').click();
    const rows = report.main.getByRole('row').filter({ has: page.getByRole('cell') });
    await expect(rows.first()).toBeVisible();
    const units = await report.main.getByRole('row').evaluateAll(rs => rs.map(r => r.cells?.[1]?.innerText?.trim()).filter(Boolean));
    for (const u of units.filter(u => u !== 'Đơn vị' && !/^\d/.test(u))) expect.soft(u).toBe('DP-AITEST-1');
  });

  test('SHIFT-B02 · Báo cáo trạng thái công gửi đúng khoảng thời gian trên API [SHIFT-BUG-03]', async ({ adminPage: page }) => {
    annotateShift('SHIFT-B02', 'Major', 'fromDate và toDate có định dạng YYYY-MM-DD.', 'Admin, báo cáo trạng thái công, bộ lọc mặc định');
    await stepWithShot(page, 'Kiểm tra ngày gửi lên API báo cáo trạng thái công', async () => {
      const state = new WorkingHoursStatePage(page);
      const res = await waitForApi(page, 'shift_arrange/report/units/workinghours', () => state.goto());
      await expect(state.filter).toBeVisible();
      await expect(state.headers).toHaveText(WorkingHoursStatePage.COLUMNS);
      // Chỉ phần assert tham số ngày là lỗi đã biết; lỗi ở các bước trên vẫn làm test fail thật.
      test.fail(true, 'SHIFT-BUG-03: report/units/workinghours nhận fromDate=undefined&toDate=undefined, mọi đơn vị = 0.');
      expect(res.url.searchParams.get('fromDate')).toMatch(/^\d{4}-\d{2}-\d{2}/);
      expect(res.url.searchParams.get('toDate')).toMatch(/^\d{4}-\d{2}-\d{2}/);
    }, { role: 'admin' });
  });

  test('SHIFT-B03 · Giờ công đã duyệt khớp giữa tab Tổng quan (Tháng) và Giờ công theo nhân viên [SHIFT-BUG-06]', async ({ adminPage: page }) => {
    annotateShift('SHIFT-B03', 'Major', 'Giờ đã duyệt ở Tổng quan (Tháng) khớp tổng theo nhân viên (chờ PO xác nhận).', 'Admin, báo cáo giờ công của đơn vị mặc định');
    const report = new DepartmentReportPage(page);
    const overview = await stepWithShot(page, 'Đọc giờ đã duyệt ở Tổng quan (Tháng)', async () => {
      await report.goto();
      await report.mode('Tháng').click();
      // Chế độ "Tháng" tính ở client (không gọi API): chờ nhãn "Tổng số giờ công đã duyệt" có số.
      await expect.poll(() => report.overviewValue('Tổng số giờ công đã duyệt'), { message: 'Tổng quan (Tháng) hiện số giờ đã duyệt', timeout: 15_000 }).not.toBeNaN();
      return report.overviewValue('Tổng số giờ công đã duyệt');
    }, { role: 'admin' });
    const totals = await stepWithShot(page, 'Đọc tổng giờ đã duyệt theo nhân viên', async () => {
      await waitForApi(page, 'shift_arrange/report/employees/workinghours', () => report.tab('Giờ công theo nhân viên').click());
      await expect.poll(async () => (await report.employeeTotals()).approved, { message: 'Dòng Tổng cộng có số Đã duyệt', timeout: 15_000 }).not.toBeNaN();
      return report.employeeTotals();
    }, { role: 'admin' });
    await stepWithShot(page, 'Đọc định biên và đối chiếu giờ đã duyệt giữa các tab', async () => {
      await report.tab('Giờ công so với định biên').click();
      const norm = await report.normTotals();
      test.info().annotations.push({
        type: 'CXN',
        description: `Đơn vị ${await report.unit.inputValue()}: Tổng quan (Tháng) đã duyệt = ${overview}h; theo NV đã duyệt = ${totals.approved}h; so với định biên MTD = ${norm.mtd}h (tài liệu 9.1 #2).`,
      });
      // Điểm Cần xác nhận (tài liệu 9.1 #2), chờ PO: chỉ assert so khớp là lỗi đã biết. Khi PO chốt/sửa thì bỏ test.fail.
      test.fail(true, 'SHIFT-BUG-06: giờ công đã duyệt lệch giữa Tổng quan (Tháng) và Giờ công theo nhân viên (tài liệu 9.1 #2).');
      expect(overview, 'Tổng quan (Tháng) = Tổng cộng Đã duyệt theo NV').toBe(totals.approved);
    }, { role: 'admin' });
  });
});
