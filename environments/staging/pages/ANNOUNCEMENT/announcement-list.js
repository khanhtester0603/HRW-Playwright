const { expect } = require('@playwright/test');
const {
  recipientTabs, managerTabs, exactText, button, main, gotoAnnouncement, uiSelect, multiSelect, formGroup,
} = require('./announcement-common');

// Danh sách Thông báo (người nhận, /announcements/list/...) và Quản lý thông báo (/announcements/manager/...).
// Hai màn dùng chung bố cục: dropdown tab, ô Tìm kiếm, Hiển thị bộ lọc, bảng, phân trang.

const listColumns = ['Mã', 'Nơi ban hành', 'Tiêu đề', 'Loại', 'Trạng thái', 'Thời gian'];
const filterFields = ['Đơn vị ban hành', 'Loại', 'Trạng thái', 'Thời gian ban hành', 'Tình trạng'];

function listPage(page) {
  const root = main(page);
  const head = root.locator('.ui-section-head').first();
  const table = root.locator('table.hrv-table');
  const rows = table.locator('tbody tr');
  const pagination = root.locator('.hrv-pagination');
  return {
    root,
    // Dropdown tab là .ui-select đầu tiên của phần đầu danh sách.
    tab: uiSelect(head),
    search: root.getByRole('textbox', { name: 'Tìm kiếm', exact: true }),
    showFilter: button(root, 'Hiển thị bộ lọc'),
    hideFilter: button(root, 'Rút gọn bộ lọc'),
    // Nút Tạo thông báo là link (chỉ có ở Quản lý thông báo).
    createLink: root.getByRole('link', { name: 'Tạo thông báo', exact: true }),
    // Chip bộ lọc đang áp dụng, ví dụ "Trạng thái: Chưa hiệu lực, Đang ... (2)". Icon × là svg không nhãn.
    chips: head.locator('.hrv-badges--status-primary-string'),
    chip: label => head.locator('.hrv-badges--status-primary-string').filter({ hasText: new RegExp(`^${label}:`) }),
    chipRemove: label => head.locator('.hrv-badges--status-primary-string').filter({ hasText: new RegExp(`^${label}:`) }).locator('svg'),
    table,
    columns: Object.fromEntries(listColumns.map(name => [name, table.getByRole('columnheader', { name, exact: true })])),
    rows,
    rowByCode: code => rows.filter({ has: page.getByRole('link', { name: code, exact: true }) }),
    rowByTitle: title => rows.filter({ has: page.locator('td.announcement-row--name').filter({ hasText: exactText(title) }) }),
    // Dòng chưa đọc in đậm: class announcement-row--not-read (đã đọc: announcement-row--readed).
    unreadRows: table.locator('tbody tr.announcement-row--not-read'),
    readRows: table.locator('tbody tr.announcement-row--readed'),
    pagination: {
      root: pagination,
      total: pagination.locator('.hrv-pagination-total-text'),
      pageSize: pagination.locator('.hrv-pagination-dropdown--number'),
      pageSizeButton: pagination.locator('.hrv-pagination-dropdown--btn'),
      page: n => pagination.locator('li.hrv-pagination--item').filter({ hasText: exactText(String(n)) }),
      activePage: pagination.locator('li.hrv-pagination--item-active'),
    },
    empty: root.getByText(/^Không tìm thấy kết quả|Không có dữ liệu/).first(),
  };
}

// Các ô của một dòng. Cột 1 là ☆ (svg .ui-action-item-star), cột 7 là 📎 (chỉ có svg khi có file đính kèm).
function listRow(row) {
  const cells = row.locator('td');
  return {
    root: row,
    star: cells.nth(0).locator('.ui-action-item-star'),
    code: cells.nth(1),
    issuer: cells.nth(2),
    title: cells.nth(3),
    type: cells.nth(4),
    status: cells.nth(5).locator('.badge'),
    attachment: cells.nth(6).locator('svg'),
    time: cells.nth(7),
    link: cells.nth(1).getByRole('link'),
  };
}

// Bảng tải xong khi thấy tổng số kết quả hoặc dòng đầu.
async function waitForList(page) {
  const list = listPage(page);
  // Danh sách trống hiện "Không tìm thấy kết quả!".
  await expect(list.pagination.total.or(list.rows.first()).or(list.empty).first()).toBeVisible({ timeout: 30_000 });
}

async function gotoRecipientList(page, tab = 'Đang hoặc chưa hiệu lực') {
  await gotoAnnouncement(page, recipientTabs[tab]);
  await waitForList(page);
}

async function gotoManagerList(page, tab = 'Tất cả') {
  await gotoAnnouncement(page, managerTabs[tab]);
  await waitForList(page);
}

// Đổi tab bằng dropdown và chờ URL tương ứng.
async function selectListTab(page, name, { manager = false } = {}) {
  const tabs = manager ? managerTabs : recipientTabs;
  const list = listPage(page);
  await list.tab.trigger.click();
  await expect(list.tab.menu).toBeVisible();
  await list.tab.option(name).click();
  await expect(page).toHaveURL(url => url.pathname === tabs[name]);
  await waitForList(page);
}

// Ô Tìm kiếm lọc khi gõ (không cần Enter); chờ API danh sách trả về.
async function searchList(page, query) {
  const list = listPage(page);
  // Tìm kiếm gọi lại API của tab kèm ?text=… (Nháp dùng endpoint khác manager/…).
  const loaded = page.waitForResponse(r => r.url().includes('/im_api/announcements/') && r.url().includes('text='), { timeout: 30_000 }).catch(() => null);
  await list.search.fill(query);
  await list.search.press('Enter');
  await loaded;
}

// Bộ lọc mở rộng: 5 trường + Đặt lại bộ lọc / Áp dụng bộ lọc.
function filterPanel(page) {
  const root = main(page).locator('.list-filter-more');
  const field = label => formGroup(root, label);
  return {
    root,
    field,
    fields: Object.fromEntries(filterFields.map(label => [label, field(label)])),
    issuer: multiSelect(field('Đơn vị ban hành')),
    type: uiSelect(field('Loại')),
    status: multiSelect(field('Trạng thái')),
    issuedAt: field('Thời gian ban hành').locator('.hrv-daterangepicker'),
    readState: multiSelect(field('Tình trạng')),
    reset: button(root, 'Đặt lại bộ lọc'),
    apply: button(root, 'Áp dụng bộ lọc'),
  };
}

async function openFilter(page) {
  const list = listPage(page);
  await list.showFilter.click();
  await expect(filterPanel(page).root).toBeVisible();
}

// Đánh dấu sao một dòng (GHI: đổi trạng thái sao của tài khoản đang đăng nhập).
async function toggleRowStar(page, code) {
  const star = listRow(listPage(page).rowByCode(code)).star;
  await star.click();
}

module.exports = {
  listColumns,
  filterFields,
  listPage,
  listRow,
  waitForList,
  gotoRecipientList,
  gotoManagerList,
  selectListTab,
  searchList,
  filterPanel,
  openFilter,
  toggleRowStar,
};
