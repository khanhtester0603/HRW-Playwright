const { expect } = require('@playwright/test');
const {
  paths, exactText, main, pageOf, gotoAnnouncement, uiSelect, uiSelectFrom, chooseUiSelect, actionHeader, targetPicker,
} = require('./announcement-common');

// Loại thông báo (/settings/announcementtypes). Danh sách là div-table: mỗi dòng là thẻ <a> dẫn tới trang sửa.

const typeColumns = ['Tên', 'Nơi ban hành', 'Trạng thái', 'Thời gian', 'Thao tác'];

function typeList(page) {
  const root = main(page);
  const head = root.locator('.ui-section-head').first();
  const selects = head.locator('.dropdown').filter({ has: page.locator('.ui-select') });
  const rows = root.locator('a.div-row-link');
  const pagination = root.locator('.hrv-pagination');
  return {
    root,
    // Hai dropdown lọc (lựa chọn có sẵn trong DOM khi đóng): Trạng thái có "Ngưng hoạt động"; Đơn vị ban hành có ô tìm.
    status: uiSelectFrom(selects.filter({ has: page.locator('li.list-item').filter({ hasText: exactText('Ngưng hoạt động') }) }).first()),
    issuer: uiSelectFrom(selects.filter({ has: page.locator('.box-searchControl') }).first()),
    search: root.getByRole('textbox', { name: 'Tìm kiếm', exact: true }),
    create: root.getByRole('button', { name: 'Tạo loại thông báo', exact: true }),
    columns: Object.fromEntries(typeColumns.map(name => [name, root.locator('.div-table-head .div-cell').filter({ hasText: exactText(name) })])),
    rows,
    // Tên dài bị cắt "…" trong ô: so khớp theo tiền tố hoặc theo id.
    rowByName: name => rows.filter({ has: page.locator('.div-cell').first().filter({ hasText: name }) }),
    rowById: id => root.locator(`a.div-row-link[href="${paths.typeEdit(id)}"]`),
    pagination: {
      root: pagination,
      total: pagination.locator('.hrv-pagination-total-text'),
      page: n => pagination.locator('li.hrv-pagination--item').filter({ hasText: exactText(String(n)) }),
    },
  };
}

// Ô theo cột: vị trí lấy từ hàng tiêu đề .div-table-head của cùng bảng (XPath), không cố định nth().
function typeCell(row, label) {
  const head = 'ancestor::*[.//div[contains(@class,"div-table-head")]][1]//div[contains(@class,"div-table-head")]//div[contains(@class,"div-cell")]';
  return row.locator(`xpath=./div[contains(@class,"div-cell")][count(${head}[normalize-space(.)="${label}"]/preceding-sibling::div) + 1]`);
}

// Các ô của một dòng loại. Cột Thao tác có 2 icon không nhãn, tooltip "Chỉnh sửa" và "Xóa" (theo thứ tự).
function typeRow(row) {
  const actions = typeCell(row, 'Thao tác').locator('.ui-table-action-item');
  return {
    root: row,
    name: typeCell(row, 'Tên'),
    issuer: typeCell(row, 'Nơi ban hành'),
    status: typeCell(row, 'Trạng thái').locator('.hrv-badges-body'),
    time: typeCell(row, 'Thời gian'),
    editIcon: actions.first(),
    deleteIcon: actions.last(),
  };
}

async function gotoTypeList(page) {
  await gotoAnnouncement(page, paths.types);
  const list = typeList(page);
  await expect(list.pagination.total.or(list.rows.first()).first()).toBeVisible({ timeout: 30_000 });
  return list;
}

async function searchTypes(page, query) {
  const list = typeList(page);
  const loaded = page.waitForResponse(r => r.url().includes('/im_api/settings/announcementtypes') && r.request().method() === 'GET', { timeout: 30_000 }).catch(() => null);
  await list.search.fill(query);
  await list.search.press('Enter');
  await loaded;
}

// ---------- Form tạo / sửa loại ----------

// Nhãn form dùng class text-title-list (khác form-group thường): tìm form-group chứa nhãn.
function typeField(scope, label) {
  return scope.locator('.form-group').filter({ has: pageOf(scope).locator('label.text-title-list').filter({ hasText: exactText(label) }) }).first();
}

function typeForm(page) {
  const root = main(page);
  const header = actionHeader(page);
  const field = label => typeField(root, label);
  const rounds = root.locator('.jobtitle_list-container');
  const statusBox = root.locator('.ui-group-list-container').filter({ hasText: 'Trạng thái' });
  return {
    root,
    header,
    // Form tạo: "Tạo loại thông báo". Form sửa: tên loại + badge trạng thái.
    heading: header.title,
    statusBadge: header.root.locator('.hrv-badges-body'),
    cancel: header.button('Hủy'),
    save: header.button('Lưu'),
    update: header.button('Cập nhật'),
    field,
    name: root.getByPlaceholder('Nhập tên loại thông báo', { exact: true }),
    issuer: uiSelect(field('Đơn vị ban hành')),
    approvalNote: field('Vị trí công việc duyệt').locator('.text-note-list'),
    rounds: {
      root: rounds,
      // Link "Thêm vòng duyệt" bị khoá (class isDisabled) khi chưa chọn đơn vị.
      add: root.getByText('Thêm vòng duyệt', { exact: true }),
      items: rounds.locator('.jobtitle_input-container'),
      round: n => approvalRoundInput(page, n),
    },
    to: targetPicker(field('Đối tượng nhận mặc định')),
    cc: targetPicker(field('Đối tượng CC mặc định')),
    creators: targetPicker(field('Đối tượng tạo thông báo')),
    allowAddTo: root.getByRole('checkbox', { name: 'Cho phép người viết thêm đối tượng nhận' }),
    allowAddCc: root.getByRole('checkbox', { name: 'Cho phép người viết thêm đối tượng CC' }),
    status: {
      root: statusBox,
      active: root.getByRole('radio', { name: /^Hoạt động/ }),
      inactive: root.getByRole('radio', { name: /^Ngưng hoạt động/ }),
    },
  };
}

// Một vòng duyệt trong form: tiêu đề h4 "Vòng duyệt #n", vị trí đã chọn, nút Thay đổi (đã có vị trí) hoặc Thêm,
// icon xoá vòng (.cancel-icon). Bấm Thay đổi/Thêm mở popover chọn vị trí (combobox-user-popover).
function approvalRoundInput(page, n) {
  const root = main(page).locator('.jobtitle_input-container').filter({ has: page.getByRole('heading', { name: `Vòng duyệt #${n}`, exact: true }) });
  const popover = root.locator('.combobox-user-popover');
  return {
    root,
    selected: root.locator('.combobox-user-group-list-item-text-primary'),
    change: root.locator('li.btn-user-addnew').filter({ hasText: /^\s*Thay đổi\s*$/ }),
    add: root.locator('li.btn-user-addnew').filter({ hasText: /^\s*Thêm\s*$/ }),
    removeSelected: root.locator('.icon-delete-item'),
    removeRound: root.locator('.cancel-icon'),
    search: root.locator('input.input-search-user'),
    popover: {
      root: popover,
      close: popover.locator('.combobox-user-icon-close'),
      // Tab: Gần đây / Theo cây công ty / Theo vị trí công việc.
      tab: name => popover.locator('li.combobox-user-tablist-item').filter({ hasText: exactText(name) }),
      item: name => popover.locator('li.combobox-user-group-list-item').filter({ has: page.locator('.combobox-user-group-list-item-text-primary').filter({ hasText: exactText(name) }) }),
    },
  };
}

async function openTypeCreate(page) {
  await gotoAnnouncement(page, paths.typeCreate);
  const form = typeForm(page);
  await expect(form.name).toBeVisible({ timeout: 20_000 });
  return form;
}

async function openTypeEdit(page, id) {
  await gotoAnnouncement(page, paths.typeEdit(id));
  const form = typeForm(page);
  await expect(form.name).not.toHaveValue('', { timeout: 20_000 });
  return form;
}

// Chọn đơn vị rồi bấm "Thêm vòng duyệt": lần đầu tự thêm Vòng #1 = một vị trí của đơn vị (kèm Thay đổi) và
// Vòng #2 trống (kèm Thêm).
async function chooseTypeIssuer(page, issuer) {
  const form = typeForm(page);
  await chooseUiSelect(form.issuer, issuer, { search: issuer });
  return form;
}

// ---------- GHI (chưa kiểm chứng; chỉ dùng cho loại AITEST) ----------
async function submitTypeForm(page) {
  const form = typeForm(page);
  const written = page.waitForResponse(r => r.url().includes('/im_api/') && !['GET', 'OPTIONS'].includes(r.request().method()) && /announcement_?type/i.test(r.url()), { timeout: 30_000 });
  await (await form.update.isVisible() ? form.update : form.save).click();
  return written;
}

module.exports = {
  typeColumns,
  typeList,
  typeRow,
  gotoTypeList,
  searchTypes,
  typeField,
  typeForm,
  approvalRoundInput,
  openTypeCreate,
  openTypeEdit,
  chooseTypeIssuer,
  submitTypeForm,
};
