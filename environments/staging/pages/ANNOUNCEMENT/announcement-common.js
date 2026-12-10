const { expect } = require('@playwright/test');

// Selector dùng chung cho module Thông báo (app IC). Giao diện gần như không có nhãn ARIA: dropdown, bộ lọc,
// menu ⋯ và bộ chọn đối tượng đều là div/li tự dựng. Ưu tiên getByRole/getByText theo nhãn; chỗ nào phải
// dùng class thì đã ghi chú. Đã đối chiếu trên staging bằng thao tác chỉ đọc ngày 10/12/2026.

const ANNOUNCEMENT_BASE_URL = (process.env.ANNOUNCEMENT_BASE_URL || 'https://ic.zuizui.io').replace(/\/$/, '');

const paths = {
  recipientList: '/announcements/list',
  managerList: '/announcements/manager/all',
  create: '/announcements/manager/create',
  types: '/settings/announcementtypes',
  typeCreate: '/settings/announcementtypes/create',
  typeEdit: id => `/settings/announcementtypes/edit/${id}`,
  recipientDetail: (id, tab = 'all') => `/announcements/list/${tab}/detail/${id}`,
  managerDetail: (id, tab = 'all') => `/announcements/manager/${tab}/detail/${id}`,
};

// Lựa chọn trong dropdown tab đầu danh sách → route tương ứng (mục 2.1 tài liệu).
const recipientTabs = {
  'Tất cả': '/announcements/list/all',
  'Đang hoặc chưa hiệu lực': '/announcements/list/all/is_or_not_yet_activateds',
  'Đang hiệu lực': '/announcements/list/all/activatings',
  'Chưa hiệu lực': '/announcements/list/all/not_yet_activateds',
  'Hết hiệu lực': '/announcements/list/all/expireds',
  'Đã đọc': '/announcements/list/all/readed',
  'Chưa đọc': '/announcements/list/all/not_yet_readed',
  'Đánh dấu sao': '/announcements/list/starreds',
};

const managerTabs = {
  'Tất cả': '/announcements/manager/all',
  'Nháp': '/announcements/manager/created/drafts',
  'Đã gửi': '/announcements/manager/created/sent',
  'Chưa xử lý': '/announcements/manager/approve/waiting',
  'Đã xử lý': '/announcements/manager/approve/done',
  'Đã đọc': '/announcements/manager/all/readed',
  'Chưa đọc': '/announcements/manager/all/not_yet_readed',
  'Đánh dấu sao': '/announcements/manager/starreds',
};

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactText = value => new RegExp(`^\\s*${escapeRegex(value)}\\s*$`);
const text = (scope, label) => scope.getByText(label, { exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const main = page => page.locator('main');
// Locator dùng trong `has` được tìm bên trong phần tử ngoài, nên phải tạo từ page, không nối từ scope.
const pageOf = scope => (typeof scope.page === 'function' ? scope.page() : scope);

// Mở một trang của module và chờ phần nội dung chính. Lần mở trực tiếp đầu tiên đôi khi trả về trang trắng:
// tải lại một lần (giống gotoLnd).
async function gotoAnnouncement(page, path) {
  await page.goto(`${ANNOUNCEMENT_BASE_URL}${path}`, { waitUntil: 'domcontentloaded' });
  const ready = main(page).locator('.ui-wrapper');
  try {
    await ready.first().waitFor({ state: 'visible', timeout: 20_000 });
  } catch {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready.first().waitFor({ state: 'visible', timeout: 30_000 });
  }
}

async function expectStillInAnnouncement(page) {
  await expect(page, 'Không bị chuyển về trang đăng nhập hoặc trang lỗi').toHaveURL(
    url => url.origin === ANNOUNCEMENT_BASE_URL && /^\/(announcements|settings\/announcementtypes)/.test(url.pathname),
  );
}

// Sidebar 3 mục. Nhãn thực tế: "Thông báo", "Quản lý thông báo", "Loại thông báo" (tài liệu viết hoa từng chữ).
function sidebar(page) {
  const root = page.locator('.hrv-menu-container');
  return {
    root,
    recipient: root.getByRole('link', { name: 'Thông báo', exact: true }),
    manager: root.getByRole('link', { name: 'Quản lý thông báo', exact: true }),
    types: root.getByRole('link', { name: 'Loại thông báo', exact: true }),
  };
}

// Dropdown tự dựng (.ui-select): bấm để mở, lựa chọn là li.list-item trong .dropdown-menu.show.
// Một số dropdown có ô tìm (.box-searchControl input, không placeholder).
function uiSelect(scope) {
  return uiSelectFrom(scope.locator('.dropdown').filter({ has: pageOf(scope).locator('.ui-select') }).first());
}

// Như uiSelect nhưng nhận thẳng phần tử .dropdown bao ngoài.
function uiSelectFrom(root) {
  const menu = root.locator('.dropdown-menu.show');
  return {
    root,
    trigger: root.locator('.ui-select'),
    value: root.locator('.content-comboboxselect'),
    menu,
    search: menu.locator('.box-searchControl input'),
    options: menu.locator('li.list-item'),
    option: name => menu.locator('li.list-item').filter({ hasText: exactText(name) }),
    // Khi mở, lớp .backdrop-control phủ trang (kể cả chính ô chọn): bấm vào nó để đóng không chọn gì.
    backdrop: root.locator('.backdrop-control'),
  };
}

async function closeUiSelect(select) {
  await select.backdrop.dispatchEvent('click');
  await expect(select.menu).toBeHidden();
}

async function chooseUiSelect(select, name, { search } = {}) {
  await select.trigger.click();
  await expect(select.menu).toBeVisible();
  if (search !== undefined) await select.search.fill(search);
  await select.option(name).first().click();
  await expect(select.value).toContainText(name);
}

// Ô chọn nhiều (.multi-select) trong bộ lọc: lựa chọn đã chọn hiện thành badge.
function multiSelect(scope) {
  const root = scope.locator('.multi-select').first();
  const menu = root.locator('.select-menu-outer');
  return {
    root,
    trigger: root.locator('.multiSelect-control'),
    value: root.locator('.select-value'),
    selected: root.locator('.select-value .hrv-badges-body'),
    search: menu.locator('.box-searchControl input'),
    options: menu.locator('li.list-item'),
    option: name => menu.locator('li.list-item').filter({ hasText: exactText(name) }),
  };
}

// form-group theo nhãn <label>. Nhãn thật có khoảng trắng thừa ("Đơn vị ban hành ") nên so khớp sau khi trim.
function formGroup(scope, label) {
  return scope.locator('.form-group').filter({ has: pageOf(scope).locator('label').filter({ hasText: exactText(label) }) });
}

// Thẻ có tiêu đề (Thống kê, Lịch sử, Thiết lập thời gian, Tùy chỉnh bình luận, Thiết lập nhắc nhở đọc).
function card(scope, title) {
  return scope.locator('.ui-card').filter({ has: pageOf(scope).locator('.ui-card-header').filter({ hasText: exactText(title) }) });
}

// Hộp thoại Bootstrap (.modal.show, role=dialog) theo tiêu đề. Thu hồi / Từ chối / Duyệt đều có tiêu đề
// "Thông báo", nên có thể truyền thêm chữ trong thân để phân biệt.
function modal(page, title, bodyText) {
  let dialog = page.getByRole('dialog').filter({ has: page.locator('.hrv-modal-title').filter({ hasText: exactText(title) }) });
  if (bodyText) dialog = dialog.filter({ hasText: bodyText });
  return {
    root: dialog,
    title: dialog.locator('.hrv-modal-title'),
    body: dialog.locator('.hrv-modal-body'),
    close: dialog.locator('.hrv-close'),
    button: name => dialog.locator('.hrv-modal-footer').getByRole('button', { name, exact: true }),
  };
}

// Header trang chi tiết / form: nút ←, tiêu đề, badge trạng thái, các nút hành động.
function actionHeader(page) {
  const root = main(page).locator('.ui-action-header-container').first();
  return {
    root,
    back: root.locator('.btn-action-back'),
    title: root.locator('.ui-action-header-title'),
    badge: root.locator('.ui-action-header-title .badge, .hrv-badges-body').first(),
    button: name => root.getByRole('button', { name, exact: true }),
  };
}

// Bộ chọn đối tượng (Gửi đến, CC, đối tượng mặc định của loại). Đối tượng đã chọn là badge; mục mặc định có
// ★ (.hrw-treecompany-star-update). Icon thứ nhất mở cây chọn (popover có ô "Nhập mã NV, tên NV, đơn vị để tìm...").
function targetPicker(group) {
  const page = group.page();
  return {
    root: group,
    input: group.getByPlaceholder('Chọn đối tượng', { exact: true }),
    badges: group.locator('.hrw-treecompany-badges'),
    badge: name => group.locator('.hrw-treecompany-badges').filter({ hasText: exactText(name) }),
    defaultBadges: group.locator('.hrw-treecompany-badges').filter({ has: page.locator('.hrw-treecompany-star-update') }),
    removeBadge: name => group.locator('.hrw-treecompany-badges').filter({ hasText: exactText(name) }).locator('.hrw-treecompany-icon-close-item'),
    // Icon cuối là mở cây; khi đã có badge có thêm icon × xoá tất cả đứng trước.
    treeIcon: group.locator('.hrw-treecompany-icon').last(),
    clearAll: group.locator('.hrw-treecompany-icon').first(),
    allowAddMore: group.getByRole('checkbox'),
  };
}

// Popover "Tìm kiếm gần nhất" (bấm ô Chọn đối tượng) và popover cây chọn (bấm icon sơ đồ).
function pickerPopovers(page) {
  const recent = page.locator('.hrv-popover:visible').filter({ has: text(page, 'Tìm kiếm gần nhất') });
  const tree = page.locator('.hrv-popover:visible').filter({ has: page.getByPlaceholder('Nhập mã NV, tên NV, đơn vị để tìm...') });
  return {
    recent,
    recentItem: name => recent.locator('li.t-s-item').filter({ hasText: name }),
    tree,
    treeSearch: tree.getByPlaceholder('Nhập mã NV, tên NV, đơn vị để tìm...'),
    treeMode: tree.getByText(/^Theo (đơn vị|vị trí công việc|nơi làm việc)$/).first(),
    treeNode: name => tree.getByText(name, { exact: true }),
  };
}

// Thêm một đối tượng vào bộ chọn bằng ô tìm: bấm vào ô, gõ mã/tên, chọn dòng khớp trong popover
// "Tìm kiếm gần nhất" (dòng dạng "Tên • Mã / Vị trí • Đơn vị / Công ty").
async function pickTarget(picker, query, match = query) {
  const page = picker.root.page();
  // Khi đã có badge, ô nhập co lại 0px: bấm vào mép phải vùng badge để focus ô "Chọn đối tượng".
  const box = picker.root.locator('.hrw-treecompany-box-item-search').first();
  const size = await box.boundingBox();
  await box.click({ position: { x: Math.max(5, size.width - 20), y: size.height / 2 } });
  await expect(picker.root.locator('input:focus')).toHaveCount(1, { timeout: 5_000 });
  const searched = page.waitForResponse(r => /colleague\/search|search/.test(r.url()) && r.url().includes(encodeURIComponent(query).slice(0, 6)), { timeout: 15_000 }).catch(() => null);
  await page.keyboard.type(query, { delay: 30 });
  await searched;
  const item = page.locator('.hrv-popover:visible li.t-s-item').filter({ hasText: match }).first();
  await expect(item).toBeVisible({ timeout: 15_000 });
  await item.click();
  await page.keyboard.press('Escape').catch(() => {});
}

// Datepicker jQuery daterangepicker (form tạo, modal hết hiệu lực): chọn năm/tháng, ngày, giờ:phút AM/PM rồi
// "Xác nhận". Trả false nếu ngày bị khoá (không có ô td.available tương ứng).
async function pickDateTime(opener, when, { confirm = true } = {}) {
  const page = opener.page();
  await opener.click();
  const cal = page.locator('.daterangepicker:visible').last();
  await expect(cal).toBeVisible();
  const left = cal.locator('.drp-calendar.left');
  await left.locator('.yearselect').selectOption(String(when.getFullYear()));
  await left.locator('.monthselect').selectOption(String(when.getMonth()));
  const day = left.locator('td.available:not(.off):not(.disabled)').filter({ hasText: new RegExp(`^${when.getDate()}$`) }).first();
  if (!await day.count()) {
    await cal.locator('.cancelBtn').click();
    return false;
  }
  // Modal hết hiệu lực dùng bản auto-apply (không có giờ, đóng ngay khi chọn ngày).
  const autoApply = /auto-apply/.test(await cal.getAttribute('class') || '');
  await day.click();
  if (autoApply) return true;
  const hours = when.getHours();
  if (await cal.locator('.hourselect').count()) {
    await cal.locator('.hourselect').first().selectOption(String(hours % 12 || 12));
    await cal.locator('.minuteselect').first().selectOption(String(when.getMinutes()));
    await cal.locator('.ampmselect').first().selectOption(hours < 12 ? 'AM' : 'PM');
  }
  await cal.locator(confirm ? '.applyBtn' : '.cancelBtn').click();
  await expect(cal).toBeHidden();
  return true;
}

// Toast lỗi chung. Lưu ý: khi chặn request ghi ở tầng mạng, widget báo lỗi (ta_api/receivefeedback/checkseen/add)
// cũng hiện toast này trên mọi trang, không phải lỗi module.
function feedback(page) {
  return {
    genericError: text(page, 'Xin lỗi, đã có lỗi khi thực hiện'),
    toast: page.locator('.hrv-notification-notice-message'),
  };
}

module.exports = {
  ANNOUNCEMENT_BASE_URL,
  paths,
  recipientTabs,
  managerTabs,
  escapeRegex,
  exactText,
  text,
  button,
  main,
  pageOf,
  gotoAnnouncement,
  expectStillInAnnouncement,
  sidebar,
  uiSelect,
  uiSelectFrom,
  closeUiSelect,
  chooseUiSelect,
  multiSelect,
  formGroup,
  card,
  modal,
  actionHeader,
  targetPicker,
  pickerPopovers,
  pickTarget,
  pickDateTime,
  feedback,
};
