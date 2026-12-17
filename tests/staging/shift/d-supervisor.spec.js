const { test, expect } = require('../../../fixtures/shift-test');
const { annotateShift, stepWithShot } = require('./evidence');
const { DEPTS } = require('../../../fixtures/shift-data');
const {
  route, gotoShift, waitForApi, apiGet, text,
  SupervisorEmployeesPage, TimekeepingApprovalPage, LeaveApprovalPage, EmployeeRequestPage, PasswordResetPage, OvertimeManagePage,
  CampaignDetailPage,
} = require('../../../environments/staging/pages/SHIFT');

// SHIFT P1 · Nhóm Quản lý đơn vị (chỉ đọc). Không bấm Duyệt / Cấp mật khẩu / Nhập dữ liệu / Xuất dữ liệu.
const TAG = { tag: ['@shift', '@shift-supervisor'] };
test.describe.configure({ timeout: 180_000 });

const items = json => {
  const data = json?.data?.data ?? json?.data ?? [];
  return Array.isArray(data) ? data : [];
};

test.describe('SHIFT · Quản lý đơn vị (Admin)', TAG, () => {
  test('SHIFT-M01 · Admin mở 6 trang quản lý: cột, bộ lọc, nút (không bấm)', async ({ adminPage: page }) => {
    annotateShift('SHIFT-M01', 'Major', 'Sáu trang quản lý hiện đúng cột, bộ lọc và nút, không phát sinh yêu cầu ghi.', 'Admin, nhóm Quản lý đơn vị');
    await stepWithShot(page, 'Nhân viên', async () => {
      const p = new SupervisorEmployeesPage(page);
      const res = await waitForApi(page, 'supervisor/employees/list', () => p.goto());
      expect(res.url.searchParams.get('isCheckSXCCSupervisor')).toBe('true');
      await expect(page).toHaveURL(/statusactive=1&employeetype=1/);
      await expect(p.total).toBeVisible();
      expect(await p.count()).toBeGreaterThan(0);
      await expect(p.unitFilter).toBeVisible();
      await expect(p.search).toBeVisible();
      for (const col of ['Nhân viên', 'Loại quá trình', 'Trạng thái làm việc', 'Đơn vị', 'Vị trí công việc', 'Quản lý trực tiếp']) {
        await expect.soft(text(p.main, col).first(), `Cột ${col}`).toBeVisible();
      }
    }, { role: 'admin' });
    await stepWithShot(page, 'Duyệt công', async () => {
      const p = new TimekeepingApprovalPage(page);
      const res = await waitForApi(page, 'supervisor/approve/list', () => p.goto());
      expect(res.url.searchParams.get('isGetByRole')).toBe('true');
      for (const b of [p.export, p.approveByCondition, p.search, p.reset]) await expect(b).toBeVisible();
      await expect(p.headers.nth(0)).toHaveText('Nhân viên');
      await expect(p.headers.nth(1)).toHaveText(/Công đã duyệt\/\s*Công đã chấm/);
      await expect(p.headers).toHaveCount(9);
    }, { role: 'admin' });
    await stepWithShot(page, 'Duyệt phép', async () => {
      const p = new LeaveApprovalPage(page);
      await p.goto();
      await expect(page).toHaveURL(/departmentId=\d+/);
      for (const f of LeaveApprovalPage.FILTERS) await expect.soft(text(p.main, f).first(), `Bộ lọc ${f}`).toBeVisible();
      await expect(p.headers.filter({ hasText: /\S/ })).toHaveText(LeaveApprovalPage.COLUMNS);
    }, { role: 'admin' });
    await stepWithShot(page, 'Duyệt yêu cầu công phép', async () => {
      const p = new EmployeeRequestPage(page);
      await waitForApi(page, 'supervisor/employeerequest/paging', () => p.goto());
      for (const f of EmployeeRequestPage.FILTERS) await expect.soft(text(p.main, f).first(), `Bộ lọc ${f}`).toBeVisible();
      await expect(p.headers).toHaveText(EmployeeRequestPage.COLUMNS);
    }, { role: 'admin' });
    await stepWithShot(page, 'Cấp lại mật khẩu', async () => {
      const p = new PasswordResetPage(page);
      await waitForApi(page, 'employeerequest/managed', () => p.goto());
      await expect(p.issueNew).toBeVisible();
      await expect(p.headers).toHaveText(PasswordResetPage.COLUMNS);
    }, { role: 'admin' });
    await stepWithShot(page, 'Quản lý làm thêm', async () => {
      const p = new OvertimeManagePage(page);
      await p.goto();
      await expect(p.tab('Tất cả')).toBeVisible({ timeout: 30_000 });
      for (const t of OvertimeManagePage.TABS) await expect.soft(p.tab(t), `Tab ${t}`).toBeVisible();
      for (const b of [p.import, p.export, p.createApprove, p.search, p.dateFilter]) await expect(b).toBeVisible();
    }, { role: 'admin' });
    expect(page.blockedWrites).toEqual([]);
  });

  test('SHIFT-R08 · Admin đổi đơn vị bất kỳ trên API Duyệt công thấy dữ liệu đơn vị đó', async ({ adminPage: page }) => {
    const res = await waitForApi(page, 'supervisor/approve/list', () => gotoShift(page, route('timekeeping').path));
    expect(items(res.json).length, 'Đơn vị mặc định có NV').toBeGreaterThan(0);
    const url = new URL(res.url);
    url.searchParams.set('departmentIds', String(DEPTS.aitest.id));
    const other = await apiGet(page, url);
    expect(other.json?.error, other.json?.message).toBeFalsy();
    const list = items(other.json);
    expect(list.length, `${DEPTS.aitest.name} có NV`).toBeGreaterThan(0);
    expect(JSON.stringify(list)).toContain(DEPTS.aitest.name);
  });
});

test.describe('SHIFT · Quản lý đơn vị (QLĐV)', TAG, () => {
  test('SHIFT-R06 · QLĐV chỉ thấy NV/phiếu của DP-AITEST-1', async ({ managerPage: page }) => {
    annotateShift('SHIFT-R06', 'High', 'Danh sách nhân viên và phiếu chỉ thuộc đơn vị đang quản lý.', `QLĐV ${DEPTS.aitest.name}`);
    await stepWithShot(page, 'Nhân viên', async () => {
      const p = new SupervisorEmployeesPage(page);
      const res = await waitForApi(page, 'supervisor/employees/list', () => p.goto());
      const list = items(res.json);
      expect(list.length).toBeGreaterThan(0);
      for (const e of list) expect.soft(JSON.stringify(e), `${e.userId} thuộc ${DEPTS.aitest.name}`).toContain(DEPTS.aitest.name);
      expect(await p.count()).toBe(list.length);
    }, { role: 'manager' });
    await stepWithShot(page, 'Duyệt công', async () => {
      const p = new TimekeepingApprovalPage(page);
      const res = await waitForApi(page, 'supervisor/approve/list', () => p.goto());
      expect(res.url.searchParams.get('departmentIds')).toBe(String(DEPTS.aitest.id));
      await expect(p.rows.first()).toBeVisible();
      for (const row of await p.rows.all()) await expect.soft(row).toContainText(DEPTS.aitest.name);
    }, { role: 'manager' });
    await stepWithShot(page, 'Duyệt phép', async () => {
      const p = new LeaveApprovalPage(page);
      await p.goto();
      await expect(page).toHaveURL(new RegExp(`departmentId=${DEPTS.aitest.id}`));
      await expect(text(p.main, DEPTS.aitest.name).first()).toBeVisible();
      for (const row of await p.rows.all()) {
        if ((await row.getByRole('columnheader').count()) === 0) await expect.soft(row).toContainText(DEPTS.aitest.name);
      }
    }, { role: 'manager' });
    await stepWithShot(page, 'Duyệt yêu cầu công phép', async () => {
      const p = new EmployeeRequestPage(page);
      const res = await waitForApi(page, 'supervisor/employeerequest/paging', () => p.goto());
      expect(res.json?.error).toBeFalsy();
      for (const r of items(res.json)) expect.soft(JSON.stringify(r)).toContain(DEPTS.aitest.name);
    }, { role: 'manager' });
  });

  test('SHIFT-R09 · QLĐV mở kỳ hiện tại của đơn vị mình (DP-AITEST-1), chỉ chọn được đơn vị mình quản lý', async ({ managerPage: page }) => {
    const latest = await waitForApi(page, 'shift_arrange/campaign/latest/', () => gotoShift(page, route('calendarEmployee').path));
    const id = latest.json?.data?.id;
    // Kỳ Tuần 51 mở thiết lập (10/12) trước khi DP-AITEST-1 vào Đơn vị chia ca (12/12) nên chưa có đơn vị này
    // (kiểm 13/12 00:31). Test tự chạy khi campaign/latest của QLĐV trả kỳ (dự kiến từ Tuần 52).
    test.skip(!id, `Chưa có kỳ chia ca cho DP-AITEST-1 (campaign/latest: "${latest.json?.message}"); chờ kỳ Tuần 52 đồng bộ.`);
    const detail = new CampaignDetailPage(page);
    await detail.goto(id);
    await expect(page).toHaveURL(url => url.pathname === `/shift/campaign/detail/${id}`);
    await expect(detail.unitSelect).toHaveValue(new RegExp(DEPTS.aitest.name));
    const picker = await detail.openUnitPicker();
    const units = (await detail.unitOptions(picker).allInnerTexts()).map(t => t.trim()).filter(Boolean);
    expect(units.length, 'Có ít nhất đơn vị của QLĐV').toBeGreaterThan(0);
    for (const u of units) expect.soft(u, 'QLĐV chỉ thấy đơn vị AITEST mình quản lý').toContain('DP-AITEST');
    expect(page.blockedWrites).toEqual([]);
  });

  test('SHIFT-R07 · QLĐV đổi departmentId sang đơn vị khác (13533) trên API Duyệt công/phép bị từ chối hoặc rỗng', async ({ managerPage: page }) => {
    const approve = await waitForApi(page, 'supervisor/approve/list', () => gotoShift(page, route('timekeeping').path));
    const url = new URL(approve.url);
    url.searchParams.set('departmentIds', String(DEPTS.qc.id));
    const res = await apiGet(page, url);
    expect(res.status).toBeLessThan(500);
    const leaked = items(res.json).filter(e => JSON.stringify(e).includes(DEPTS.qc.name));
    expect(leaked, 'Không lộ NV của HRW_QC').toEqual([]);
    expect(res.json?.error === true || items(res.json).length === 0, `Bị từ chối/rỗng: ${res.json?.message ?? ''}`).toBe(true);

    const leaves = await waitForApi(page, 'supervisor/leaves', () => gotoShift(page, route('leaveApproval').path));
    const lurl = new URL(leaves.url);
    lurl.searchParams.set('departmentId', String(DEPTS.qc.id));
    const lres = await apiGet(page, lurl);
    expect(lres.status).toBeLessThan(500);
    expect(JSON.stringify(lres.json ?? ''), 'Không lộ phiếu phép của HRW_QC').not.toContain(DEPTS.qc.name);
  });

  test('SHIFT-R14 · Cấp lại mật khẩu: QLĐV chỉ có nút "Cấp mật khẩu mới" (không bấm); Admin có nút này', async ({ as }) => {
    annotateShift('SHIFT-R14', 'Major', 'Cả hai vai trò thấy Cấp mật khẩu mới, QLĐV không thấy Cấp mật khẩu.', 'QLĐV và Admin, chỉ xem nút');
    const manager = await as('manager');
    await stepWithShot(manager, 'Kiểm tra nút của QLĐV', async () => {
      const pm = new PasswordResetPage(manager);
      await pm.goto();
      await expect(pm.issueNew).toBeVisible();
      await expect(pm.issue).toHaveCount(0);
      await expect(pm.headers).toHaveText(PasswordResetPage.COLUMNS);
    }, { role: 'manager' });

    const admin = await as('admin');
    await stepWithShot(admin, 'Kiểm tra nút của Admin', async () => {
      const pa = new PasswordResetPage(admin);
      await pa.goto();
      await expect(pa.issueNew).toBeVisible();
      if (!(await pa.issue.count())) {
        test.info().annotations.push({ type: 'CXN', description: 'Admin hiện chỉ có 1 nút "Cấp mật khẩu mới" (tài liệu 5.7/10.4 #6 ghi Admin có thêm "Cấp mật khẩu").' });
      }
    }, { role: 'admin' });
  });
});
