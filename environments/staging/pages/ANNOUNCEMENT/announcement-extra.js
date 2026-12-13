const { expect } = require('@playwright/test');
const { exactText, main } = require('./announcement-common');

// Bổ sung locator cho các màn chưa có page object (lượt announcement-gap, 13/12/2026). Đã dò trên staging bằng
// thao tác chỉ đọc. File riêng để không sửa announcement-pages.js / announcement-common.js: spec require trực tiếp.

// Breadcrumb trên header app: "Thông Báo", "Quản Lý Thông Báo", "Loại thông báo", "Danh sách thông báo / Tạo thông báo".
function breadcrumb(page) {
  const root = page.locator('#hrv-header-breadcrumb');
  return {
    root,
    items: root.locator('li.hrv-breadcrumb-item'),
    texts: async () => (await root.locator('li.hrv-breadcrumb-item').allInnerTexts()).map(t => t.trim()).filter(Boolean),
  };
}

// Popover cây chọn đối tượng (bấm icon sơ đồ của Gửi đến / CC / đối tượng mặc định của loại).
// Đầu popover: nút chế độ ("Theo đơn vị" ▾) + ô tìm + các icon. Thân: các dòng .hrw-treeview--line-item.
// Placeholder ô tìm đổi theo chế độ, nên lấy popover theo phần đầu cây thay vì placeholder.
function targetTree(page) {
  const root = page.locator('.hrv-popover:visible').filter({ has: page.locator('.hrw-treeview--line-header') });
  const modeMenu = page.locator('.hrv-popover:visible .hrv-dropdown-menu').filter({ has: page.locator('.hrv-dropdown-menu-item').filter({ hasText: exactText('Theo nơi làm việc') }) });
  return {
    root,
    mode: root.locator('.hrw-treeview--line-header__dropdown'),
    search: root.locator('.hrw-treeview--line-header__input input'),
    items: root.locator('.hrw-treeview--line-item'),
    item: name => root.locator('.hrw-treeview--line-item').filter({ hasText: name }),
    modeMenu,
    modeOptions: modeMenu.locator('.hrv-dropdown-menu-item'),
    modeOption: name => modeMenu.locator('.hrv-dropdown-menu-item').filter({ hasText: exactText(name) }),
  };
}

// Đổi chế độ cây (Theo đơn vị / Theo vị trí công việc / Theo nơi làm việc). Trả về nội dung cây sau khi đổi.
async function switchTreeMode(page, name) {
  const tree = targetTree(page);
  await tree.mode.click();
  await expect(tree.modeMenu).toBeVisible();
  await tree.modeOption(name).click();
  await expect(tree.mode).toContainText(name);
  await expect(tree.items.first()).toBeVisible({ timeout: 20_000 });
  return (await tree.root.innerText()).replace(/\s+/g, ' ');
}

// Bộ lọc danh sách: lựa chọn của một ô multi-select (danh sách li trong menu, có sẵn trong DOM khi đóng).
function filterOptions(page, label) {
  return main(page).locator('.list-filter-more .form-group').filter({ has: page.locator('label').filter({ hasText: exactText(label) }) }).locator('.select-menu-outer li.list-item');
}

module.exports = { breadcrumb, targetTree, switchTreeMode, filterOptions };
