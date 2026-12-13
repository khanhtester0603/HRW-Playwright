const { expect } = require('@playwright/test');
const { SHIFT_BASE_URL, READ_ONLY_ALLOWLIST, INFRA_ALLOWLIST, BACKGROUND_WRITES } = require('../../../../fixtures/shift-data');

// Phần dùng chung của module Xếp ca (SXCC): route, tiêu đề trang, sidebar, chặn request ghi, gọi API đọc.
// Giao diện ít nhãn ARIA: chỉ dùng class khi không có nhãn/role (ghi chú từng chỗ).

// 20 route ở mục 2 tài liệu; title là tiêu đề header khi vào bằng Admin (đã đối chiếu staging 12/12/2026).
const SHIFT_ROUTES = Object.freeze([
  { key: 'calendarEmployee', group: 'Cá nhân', menu: 'Lịch làm việc cá nhân', path: '/shift/calendar/employee', title: 'Lịch làm việc cá nhân' },
  { key: 'calendarStore', group: 'Cá nhân', menu: 'Lịch làm việc đơn vị', path: '/shift/calendar/store', title: 'Lịch làm việc đơn vị' },
  { key: 'register', group: 'Cá nhân', menu: 'Đăng ký ca', path: '/shift/register', title: 'Đăng ký ca' },
  { key: 'myOvertime', group: 'Cá nhân', menu: 'Làm thêm', path: '/shift/me/overtime/list', title: 'Danh sách phiếu làm thêm' },
  { key: 'ticket', group: 'Cá nhân', menu: 'Phiếu đổi ca', path: '/shift/ticket', title: 'Danh sách phiếu đổi ca' },
  { key: 'myLeaves', group: 'Cá nhân', menu: 'Nghỉ phép', path: '/shift/me/leaves', title: 'Danh sách phiếu nghỉ phép của tôi' },
  { key: 'myIncome', group: 'Cá nhân', menu: 'Thông tin thu nhập', path: '/shift/incomes/report/me', title: 'Thu nhập của tôi' },
  { key: 'campaignList', group: 'Quản lý đơn vị', menu: 'Kỳ chia ca', path: '/shift/campaign/list', title: 'Danh sách kỳ chia ca' },
  { key: 'employees', group: 'Quản lý đơn vị', menu: 'Nhân viên', path: '/shift/supervisor/employees', title: 'Danh sách nhân viên' },
  { key: 'timekeeping', group: 'Quản lý đơn vị', menu: 'Duyệt công', path: '/shift/supervisor/timekeepingsheet/V2', title: 'Duyệt công' },
  { key: 'leaveApproval', group: 'Quản lý đơn vị', menu: 'Duyệt phép', path: '/shift/supervisor/leaves', title: 'Danh sách phiếu nghỉ phép' },
  { key: 'employeeRequest', group: 'Quản lý đơn vị', menu: 'Duyệt yêu cầu công phép', path: '/shift/supervisor/employeerequest', title: 'Danh sách duyệt yêu cầu công, ca, phép' },
  { key: 'passwordReset', group: 'Quản lý đơn vị', menu: 'Cấp lại mật khẩu', path: '/shift/supervisor/passwordreset', title: 'Lịch sử cấp mật khẩu' },
  { key: 'overtimeManage', group: 'Quản lý đơn vị', menu: 'Quản lý làm thêm', path: '/shift/supervisor/overtime/list', title: 'Quản lý làm thêm' },
  { key: 'normPeriods', group: 'Thiết lập định biên', menu: 'Kỳ định biên', path: '/shift/normperiod/list', title: 'Danh sách kỳ định biên' },
  { key: 'normGroups', group: 'Thiết lập định biên', menu: 'Nhóm định biên', path: '/shift/norm_group', title: 'Nhóm định biên' },
  { key: 'reportDepartment', group: 'Báo cáo', menu: 'Giờ công theo đơn vị', path: '/shift/report/department', title: 'Báo cáo giờ công theo đơn vị' },
  { key: 'reportState', group: 'Báo cáo', menu: 'Trạng thái công', path: '/shift/report/workinghours/state', title: 'Báo cáo trạng thái công' },
  { key: 'permission', group: 'Phân quyền', menu: 'Phân quyền', path: '/shift/permission/config', title: 'Phân quyền' },
  { key: 'settings', group: 'Cấu hình', menu: 'Cấu hình', path: '/shift/setting', title: 'Cấu hình' },
]);
const route = key => SHIFT_ROUTES.find(r => r.key === key);

const SIDEBAR_GROUPS = Object.freeze(['Cá nhân', 'Quản lý đơn vị', 'Thiết lập định biên', 'Báo cáo', 'Phân quyền', 'Cấu hình']);

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const main = page => page.locator('main').first();
const text = (scope, label) => scope.getByText(label, { exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const columnHeaders = scope => scope.getByRole('columnheader');

// Tiêu đề trang ở header (class: không có role heading). Trang Đăng ký ca và Nhân viên dùng breadcrumb.
const pageTitle = page => page.locator('.hrv-header-page-title, .hrv-breadcrumb-text').filter({ visible: true }).first();

// Panel/modal/drawer có tiêu đề `title` và chứa nút `buttonName`. Các form của app không có role dialog,
// nên lấy thẻ div trong cùng chứa cả tiêu đề và nút (div cuối cùng theo thứ tự DOM).
function panel(page, title, buttonName = 'Gửi yêu cầu') {
  return page.locator('div')
    .filter({ has: page.getByText(title, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: buttonName, exact: true }) })
    .last();
}

// Mở một trang Xếp ca, chờ header + vùng main hiển thị. Lần mở đầu đôi khi trả trang trắng: tải lại một lần.
async function gotoShift(page, path) {
  await page.goto(`${SHIFT_BASE_URL}${path}`, { waitUntil: 'domcontentloaded' });
  try {
    await main(page).waitFor({ state: 'visible', timeout: 30_000 });
  } catch {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await main(page).waitFor({ state: 'visible', timeout: 30_000 });
  }
}

const pathOf = page => new URL(page.url()).pathname;

async function expectPermissionDenied(page) {
  await expect(page, 'Bị chuyển sang trang /permission').toHaveURL(url => url.pathname === '/permission', { timeout: 20_000 });
  await expect(text(page, 'Bạn không có quyền truy cập')).toBeVisible();
}

async function expectRedirectToCalendar(page) {
  await expect(page, 'Bị chuyển về Lịch làm việc cá nhân').toHaveURL(url => url.pathname === '/shift/calendar/employee', { timeout: 20_000 });
}

// Toast lỗi/thông báo của app (không có role alert): tìm theo nội dung.
const toast = (page, message) => page.getByText(message instanceof RegExp ? message : new RegExp(escapeRegex(message))).last();

// Sidebar: mặc định thu gọn thành cột icon, mở rộng khi rê chuột. Class là định danh duy nhất (không có role navigation).
class ShiftSidebar {
  constructor(page) {
    this.page = page;
    this.root = page.locator('.hrv-menu-container').first();
    this.campaignShortcut = this.root.locator('a[href^="/shift/campaign/detail/"]');
  }

  async expand() {
    await this.root.hover();
    await expect(this.group('Cá nhân')).toBeVisible();
    // Menu mở rộng có hiệu ứng: chờ số nhóm hiển thị ổn định.
    let last = -1;
    await expect.poll(async () => {
      const now = (await this.visibleGroups()).length;
      const stable = now === last;
      last = now;
      return stable;
    }, { intervals: [300, 300, 500, 500, 1000] }).toBe(true);
  }

  group(name) {
    return this.root.locator('.hrv-menu-new-item-text').filter({ hasText: new RegExp(`^${escapeRegex(name)}$`) });
  }

  link(path) {
    return this.root.locator(`a[href="${path}"]`);
  }

  async visibleGroups() {
    const names = [];
    for (const name of SIDEBAR_GROUPS) {
      if (await this.group(name).filter({ visible: true }).count()) names.push(name);
    }
    return names;
  }
}

const isGraphqlQuery = request => /\/ta_api\/graphql/.test(request.url()) && /^\{"query":"\s*query/.test(request.postData() || '');

// Chặn MỌI request không phải GET/HEAD/OPTIONS (mọi host), trừ allowlist đọc của /call/**, truy vấn GraphQL đọc
// và hạ tầng (Cloudflare, đăng nhập OIDC). Trả mảng request /call/** đã chặn để assert (thường phải rỗng);
// request khác bị chặn (analytics, RUM…, và BACKGROUND_WRITES do app tự gửi) ghi ở blocked.other, không tính là lỗi.
async function blockShiftWrites(page, allowlist = READ_ONLY_ALLOWLIST) {
  const blocked = [];
  // non-enumerable để expect(blocked).toEqual([]) không so cả thuộc tính này
  Object.defineProperty(blocked, 'other', { value: [], enumerable: false });
  await page.route('**/*', async routeObj => {
    const request = routeObj.request();
    const url = request.url();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method()) || INFRA_ALLOWLIST.some(re => re.test(url))
      || allowlist.some(re => re.test(url)) || isGraphqlQuery(request)) {
      return routeObj.continue();
    }
    const asserted = url.includes('/call/') && !BACKGROUND_WRITES.some(re => re.test(url));
    (asserted ? blocked : blocked.other).push(`${request.method()} ${url.split('?')[0]}`);
    return routeObj.abort('blockedbyclient');
  });
  return blocked;
}

// Theo dõi request ghi trong lúc chạy fn (dùng cho assert "bấm Hủy không gửi request").
async function captureWrites(page, fn) {
  const writes = [];
  const listener = request => {
    if (request.url().includes('/call/') && request.method() !== 'GET'
      && !READ_ONLY_ALLOWLIST.some(re => re.test(request.url())) && !BACKGROUND_WRITES.some(re => re.test(request.url()))
      && !isGraphqlQuery(request)) {
      writes.push(`${request.method()} ${request.url().split('?')[0]}`);
    }
  };
  page.on('request', listener);
  try {
    await fn();
  } finally {
    page.off('request', listener);
  }
  return writes;
}

// Chờ response GET của một API (path con của /call/hr_api/) trong lúc chạy action.
async function waitForApi(page, pathPart, action, timeout = 30_000) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().includes(pathPart) && r.request().method() === 'GET', { timeout }),
    action(),
  ]);
  let json = null;
  try { json = await response.json(); } catch { /* không phải JSON */ }
  return { response, json, url: new URL(response.url()), status: response.status() };
}

// Gọi GET API trong phiên của page (dùng chung cookie). url: URL đầy đủ, thường lấy từ request thật rồi đổi tham số.
async function apiGet(page, url) {
  const response = await page.request.get(url.toString(), { failOnStatusCode: false });
  let json = null;
  try { json = await response.json(); } catch { /* không phải JSON */ }
  return { status: response.status(), json };
}

// Số giờ dạng "15 giờ", "3 giờ 00 phút", "14,9", "2.98" → số thực.
function parseHours(value) {
  const s = String(value).trim();
  const hm = s.match(/(\d+(?:[.,]\d+)?)\s*giờ(?:\s*(\d+)\s*phút)?/);
  if (hm) return Number(hm[1].replace(',', '.')) + (hm[2] ? Number(hm[2]) / 60 : 0);
  const n = s.match(/-?\d+(?:[.,]\d+)?/);
  return n ? Number(n[0].replace(',', '.')) : NaN;
}

module.exports = {
  SHIFT_BASE_URL, SHIFT_ROUTES, SIDEBAR_GROUPS, route, escapeRegex, main, text, button, columnHeaders, pageTitle, panel,
  gotoShift, pathOf, expectPermissionDenied, expectRedirectToCalendar, toast, ShiftSidebar,
  blockShiftWrites, captureWrites, waitForApi, apiGet, parseHours,
};
