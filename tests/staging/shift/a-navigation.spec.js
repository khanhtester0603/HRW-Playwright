const { test, expect } = require('../../../fixtures/shift-test');
const { annotateShift, stepWithShot } = require('./evidence');
const {
  SHIFT_ROUTES, SIDEBAR_GROUPS, route, gotoShift, pageTitle, expectPermissionDenied, expectRedirectToCalendar, ShiftSidebar,
  waitForApi, apiGet,
} = require('../../../environments/staging/pages/SHIFT');
const { SHIFT_BASE_URL, PEOPLE } = require('../../../fixtures/shift-data');

// SHIFT P1 · Điều hướng & phân quyền route (chỉ đọc). Kỳ hiện tại lấy động từ shift_arrange/campaign/latest/.
const TAG = { tag: ['@shift', '@shift-nav'] };
test.describe.configure({ timeout: 120_000 });

// Quyền của QLĐV/NV phụ thuộc việc đơn vị của họ (DP-AITEST-1) có trong cấu hình "Đơn vị chia ca" hay không.
// Đọc bằng Admin qua GET anotherDepartmentSetting (chỉ đọc), nhớ theo worker. Owner đã thêm DP-AITEST-1 ngày 12/12/2026.
let aitestUnitConfigured;
async function isAitestUnitConfigured(as) {
  if (aitestUnitConfigured === undefined) {
    const admin = await as('admin');
    const res = await apiGet(admin, `${SHIFT_BASE_URL}/call/hr_api/anotherDepartmentSetting`);
    expect(res.status, 'Đọc cấu hình Đơn vị chia ca').toBe(200);
    aitestUnitConfigured = (res.json?.data || []).some(d => d.departmentId === PEOPLE.manager.dept.id);
  }
  return aitestUnitConfigured;
}

test.describe('SHIFT · Sidebar theo vai trò', TAG, () => {
  test('SHIFT-R01 · Admin thấy đủ 6 nhóm menu và link "Vào kỳ chia ca Tuần N"', async ({ adminPage: page }) => {
    const latest = await waitForApi(page, 'shift_arrange/campaign/latest/', () => gotoShift(page, route('calendarEmployee').path));
    const sidebar = new ShiftSidebar(page);
    await sidebar.expand();
    expect(await sidebar.visibleGroups()).toEqual(SIDEBAR_GROUPS);
    await expect(sidebar.campaignShortcut).toHaveCount(1);
    await expect(sidebar.campaignShortcut).toContainText(/^Vào kỳ chia ca (Tuần|Tháng) \d+$/);
    const latestId = latest.json?.data?.id;
    expect(latestId, 'campaign/latest/ trả id kỳ').toBeTruthy();
    await expect(sidebar.campaignShortcut).toHaveAttribute('href', `/shift/campaign/detail/${latestId}`);
  });

  test('SHIFT-R02 · QLĐV thấy nhóm menu theo cấu hình Đơn vị chia ca', async ({ as }) => {
    const configured = await isAitestUnitConfigured(as);
    const page = await as('manager');
    await gotoShift(page, route('calendarEmployee').path);
    const sidebar = new ShiftSidebar(page);
    await sidebar.expand();
    await expect(sidebar.link('/shift/register'), 'Đăng ký ca hiện trong nhóm Cá nhân').toBeVisible();
    if (configured) {
      // Sau khi DP-AITEST-1 vào Đơn vị chia ca: QLĐV thấy thêm Quản lý đơn vị và Báo cáo (tài liệu 10.4 #1).
      // Việc vào được /shift/campaign/list kiểm ở SHIFT-R04.
      expect(await sidebar.visibleGroups()).toEqual(['Cá nhân', 'Quản lý đơn vị', 'Báo cáo']);
    } else {
      test.info().annotations.push({ type: 'CXN', description: 'DP-AITEST-1 chưa có trong Đơn vị chia ca: QLĐV chỉ thấy nhóm Cá nhân (tài liệu 10.4 #1).' });
      expect(await sidebar.visibleGroups()).toEqual(['Cá nhân']);
      await expect(sidebar.campaignShortcut).toHaveCount(0);
    }
  });

  test('SHIFT-R02b · Link "Vào kỳ chia ca" của QLĐV trỏ tới kỳ hiện tại của đơn vị [SHIFT-BUG-07]', async ({ as }) => {
    annotateShift('SHIFT-R02b', 'Major', 'Ẩn link nếu chưa có kỳ, nếu có link thì trỏ đúng kỳ hiện tại.', 'QLĐV DP-AITEST-1, campaign/latest');
    test.skip(!(await isAitestUnitConfigured(as)), 'DP-AITEST-1 chưa có trong Đơn vị chia ca: QLĐV không có link vào kỳ.');
    const page = await as('manager');
    await stepWithShot(page, 'Mở lịch và đối chiếu link vào kỳ chia ca', async () => {
      const latest = await waitForApi(page, 'shift_arrange/campaign/latest/', () => gotoShift(page, route('calendarEmployee').path));
      const latestId = latest.json?.data?.id;
      // Khi kỳ hiện tại chưa đồng bộ đơn vị của QLĐV, campaign/latest trả "Chưa có dữ liệu kỳ" mà link vẫn hiện (href .../undefined).
      test.fail(!latestId, `SHIFT-BUG-07: campaign/latest trả "${latest.json?.message}" nhưng sidebar vẫn hiện link "Vào kỳ chia ca" trỏ tới /shift/campaign/detail/undefined.`);
      const sidebar = new ShiftSidebar(page);
      await sidebar.expand();
      if (!latestId) {
        await expect(sidebar.campaignShortcut, 'Chưa có kỳ thì không hiện link vào kỳ').toHaveCount(0, { timeout: 5_000 });
      } else if (await sidebar.campaignShortcut.count()) {
        await expect(sidebar.campaignShortcut).toHaveAttribute('href', `/shift/campaign/detail/${latestId}`);
      }
    }, { role: 'manager' });
  });

  test('SHIFT-R03 · Nhân viên chỉ thấy nhóm Cá nhân', async ({ employeePage: page }) => {
    await gotoShift(page, route('calendarEmployee').path);
    const sidebar = new ShiftSidebar(page);
    await sidebar.expand();
    expect(await sidebar.visibleGroups()).toEqual(['Cá nhân']);
    await expect(sidebar.campaignShortcut).toHaveCount(0);
    for (const r of SHIFT_ROUTES.filter(x => x.group === 'Cá nhân' && x.key !== 'calendarStore' && x.key !== 'ticket')) {
      await expect(sidebar.link(r.path), `Menu "${r.menu}"`).toBeVisible();
    }
  });
});

// SHIFT-R04: route chỉ dành cho Admin. Kỳ vọng theo hiện trạng staging (tài liệu mục 10.3).
// 'unit-configured': mở được khi đơn vị của người dùng (DP-AITEST-1) có trong Đơn vị chia ca, nếu chưa thì bị đưa về lịch cá nhân.
const ADMIN_ONLY = [
  ['manager', 'normPeriods', 'denied'], ['manager', 'normGroups', 'denied'], ['manager', 'reportState', 'denied'],
  ['manager', 'permission', 'denied'], ['manager', 'settings', 'denied'], ['manager', 'campaignList', 'unit-configured'],
  ['employee', 'normPeriods', 'denied'], ['employee', 'normGroups', 'denied'], ['employee', 'reportState', 'denied'],
  ['employee', 'permission', 'denied'], ['employee', 'settings', 'denied'], ['employee', 'campaignList', 'denied'],
  ['employee', 'reportDepartment', 'denied'], ['employee', 'employeeRequest', 'denied'], ['employee', 'overtimeManage', 'denied'],
  // Lịch đơn vị (10.4 #4 ghi QLĐV/NV bị chuyển về lịch cá nhân): sau khi DP-AITEST-1 vào Đơn vị chia ca thì cả hai mở được.
  ['manager', 'calendarStore', 'unit-configured'], ['employee', 'calendarStore', 'unit-configured'],
];

test.describe('SHIFT-R04 · QLĐV/NV vào thẳng route không có quyền', TAG, () => {
  for (const [role, key, expected] of ADMIN_ONLY) {
    const r = route(key);
    const label = { denied: 'bị chuyển /permission', calendar: 'bị đưa về lịch cá nhân', 'unit-configured': 'mở được nếu đơn vị có trong Đơn vị chia ca' }[expected];
    test(`SHIFT-R04 · ${role === 'manager' ? 'QLĐV' : 'NV'} → ${r.path} ${label}`, async ({ as }) => {
      const open = expected === 'unit-configured' && await isAitestUnitConfigured(as);
      const page = await as(role);
      await gotoShift(page, r.path);
      if (expected === 'denied') await expectPermissionDenied(page);
      else if (!open) await expectRedirectToCalendar(page);
      else {
        await expect(page).toHaveURL(url => url.pathname === r.path, { timeout: 20_000 });
        await expect(pageTitle(page)).toHaveText(r.title, { timeout: 20_000 });
      }
    });
  }
});

// SHIFT-R05: NV vào 4 trang quản lý vẫn mở khung trang + nút thao tác (lỗi đã biết, tài liệu 10.4 #3).
const MANAGER_PAGES_OPEN_FOR_EMPLOYEE = [
  { key: 'employees', suffix: 'EMPLOYEES', buttons: [] },
  { key: 'timekeeping', suffix: 'TIMEKEEPING', buttons: ['Xuất dữ liệu', 'Duyệt theo điều kiện'] },
  { key: 'leaveApproval', suffix: 'LEAVE', buttons: [] },
  { key: 'passwordReset', suffix: 'RESET', buttons: ['Cấp mật khẩu mới'] },
];

test.describe('SHIFT-R05 · NV vào trang quản lý phải bị chặn', TAG, () => {
  for (const { key, suffix, buttons } of MANAGER_PAGES_OPEN_FOR_EMPLOYEE) {
    const r = route(key);
    test(`SHIFT-R05 · NV → ${r.path} chuyển /permission, không hiện nút thao tác [SHIFT-BUG-01]`, async ({ employeePage: page }) => {
      annotateShift('SHIFT-R05-' + suffix, 'High', 'Chuyển đến /permission và không hiện nút thao tác.', `NV mở trực tiếp ${r.path}`);
      await stepWithShot(page, `Kiểm tra quyền truy cập ${r.menu}`, async () => {
        await gotoShift(page, r.path);
        // Chờ một trong hai trạng thái: trang quản lý render xong (tiêu đề) HOẶC đã bị chuyển sang /permission.
        // Không chờ cố định; không ép tiêu đề trước, để khi SHIFT-BUG-01 được sửa test không đỏ sai chỗ.
        let landed;
        await expect(async () => {
          if (new URL(page.url()).pathname === '/permission') { landed = 'permission'; return; }
          await expect(pageTitle(page)).toHaveText(r.title, { timeout: 1_000 });
          landed = 'manager';
        }, `Mở ${r.path}: hiện tiêu đề "${r.title}" hoặc chuyển /permission`).toPass({ timeout: 20_000 });
        if (landed === 'manager') {
          // Trang quản lý thật sự mở cho NV: lỗi đã biết. Lỗi ở bước mở trang phía trên vẫn làm test fail thật.
          test.fail(true, 'SHIFT-BUG-01: trang quản lý vẫn mở cho NV (chỉ báo toast), nút thao tác vẫn hiện.');
        } else {
          test.info().annotations.push({
            type: 'note',
            description: 'SHIFT-BUG-01 có vẻ đã được sửa: NV bị chuyển sang /permission. Cân nhắc cập nhật danh sách lỗi đã biết.',
          });
        }
        for (const name of buttons) {
          await expect.soft(page.getByRole('button', { name, exact: true }), `Không hiện nút ${name}`).toBeHidden();
        }
        await expectPermissionDenied(page);
      }, { role: 'employee' });
    });
  }

  test('SHIFT-R05b · NV mở Nhân viên: danh sách rỗng, API báo "không là quản lý" (hiện trạng)', async ({ employeePage: page }) => {
    const res = await waitForApi(page, 'supervisor/employees/list', () => gotoShift(page, route('employees').path));
    await expect(page.getByText(/^0 Nhân viên$/)).toBeVisible();
    expect(JSON.stringify(res.json || {})).toMatch(/không là quản lý|không phải quản lý|không quản lý/i);
  });
});

test.describe('SHIFT-N01 · Admin mở 20 route', TAG, () => {
  test('SHIFT-N01 · Admin mở đủ 20 route, đúng tiêu đề, không bị chuyển trang', async ({ adminPage: page }) => {
    annotateShift('SHIFT-N01', 'Major', 'Các trang mở đúng đường dẫn và tiêu đề, không phát sinh yêu cầu ghi.', `Admin, ${SHIFT_ROUTES.length} đường dẫn SHIFT`);
    test.setTimeout(600_000);
    for (const r of SHIFT_ROUTES) {
      await stepWithShot(page, `${r.menu} (${r.path})`, async () => {
        await gotoShift(page, r.path);
        await expect.soft(page, `${r.path} không bị chuyển hướng`).toHaveURL(url => url.pathname === r.path);
        await expect.soft(pageTitle(page), `Tiêu đề ${r.path}`).toHaveText(r.title, { timeout: 20_000 });
      }, { role: 'admin' });
    }
    expect(page.blockedWrites, 'Không có request ghi nào bị chặn').toEqual([]);
  });
});
