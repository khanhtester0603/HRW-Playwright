const { expect } = require('@playwright/test');
const { route, main, text, button, gotoShift, escapeRegex } = require('./shift-common');

// Phân quyền và Cấu hình. Công tắc chỉ có getter đọc trạng thái, KHÔNG có hàm bấm (bấm có thể lưu ngay).

class PermissionConfigPage {
  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.search = this.main.getByRole('textbox', { name: 'Nhập tên nhóm quyền để tìm kiếm' });
    this.add = button(this.main, 'Thêm nhóm quyền');
    this.defaultObjects = text(this.main, 'Các đối tượng có quyền mặc định');
    this.statuses = this.main.getByText(/^(Đang sử dụng|Ngưng sử dụng)$/);
  }

  async goto() { await gotoShift(this.page, route('permission').path); }
  header(name) { return text(this.main, name); }
}

// Form "Thêm nhóm quyền" (panel không có role dialog). Đóng bằng "Hủy" (text, không phải button).
class PermissionGroupForm {
  static PERMISSIONS = Object.freeze({
    'Lịch làm việc': ['Xem lịch làm việc (tất cả đơn vị)'],
    'Phiếu đổi ca': ['Xem phiếu đổi ca (tất cả đơn vị)', 'Xuất dữ liệu'],
    'Kỳ chia ca': ['Thiết lập kỳ chia ca (tất cả đơn vị)', 'Xem kỳ chia ca (tất cả đơn vị)'],
    'Kỳ định biên': ['Điều chỉnh ngày đóng thiết lập', 'Xuất dữ liệu kỳ định biên', 'Thiết lập định biên (tất cả đơn vị)', 'Xem định biên (tất cả đơn vị)'],
    'Nhóm định biên': ['Thiết lập nhóm định biên', 'Xuất dữ liệu nhóm định biên', 'Xem nhóm định biên'],
    'Báo cáo': ['Xem báo cáo trạng thái công', 'Xem báo cáo giờ công theo đơn vị (tất cả đơn vị)'],
  });

  constructor(page) {
    this.page = page;
    this.save = page.getByRole('button', { name: 'Lưu', exact: true });
    this.root = page.locator('div').filter({ has: this.save }).filter({ hasText: 'Quyền truy cập' }).last();
    this.title = text(this.root, 'Thêm nhóm quyền');
    this.description = this.root.getByRole('textbox', { name: 'Mô tả' });
    this.nameLabel = text(this.root, 'Tên nhóm quyền');
    this.activeLabel = text(this.root, 'Đang sử dụng');
    this.tabAccess = text(this.root, 'Quyền truy cập').first();
    this.tabObjects = text(this.root, 'Đối tượng áp dụng');
    this.cancel = text(this.root, 'Hủy');
  }

  permission(name) { return this.root.getByRole('checkbox', { name, exact: true }); }

  async close() {
    await this.cancel.click();
    await expect(this.save).toBeHidden();
  }
}

class ShiftSettingsPage {
  static TABS = Object.freeze({
    'Cấu hình chung': ['Vị trí công việc chia ca', 'Cấu hình chức năng sử dụng', 'Đồng bộ dữ liệu', 'Người phụ trách', 'Đơn vị chia ca'],
    'Chia ca': ['Các bước chia ca', 'Hình thức chia ca', 'Loại ca', 'Khu vực làm việc', 'Nghỉ giữa ca', 'Người hỗ trợ', 'Thời gian mở kỳ',
      'Khung giờ làm việc', 'Màu ca', 'API thông tin tham khảo chia ca'],
    'Thiết lập định biên': ['Nhóm vị trí công việc', 'Trường phân loại cửa hàng', 'Thời gian mở kỳ', 'Cách tính chi phí theo giờ dự kiến',
      'Cấu hình %COL/Doanh thu', 'Cấu hình khác'],
    'Đổi ca': ['Cấu hình đổi ca', 'Nhóm đổi ca'],
  });
  static FEATURE_SWITCHES = Object.freeze(['Thiết lập định biên', 'Đổi ca', 'Yêu cầu tạo công với ca đã chia', 'Yêu cầu tạo công với ca mới']);
  static CHANGE_SHIFT_SWITCHES = Object.freeze(['Yêu cầu cửa hàng trưởng duyệt phiếu đổi ca', 'Thông báo cho Quản lý trực tiếp của Đơn vị cha khi phiếu đổi ca hoàn tất']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
  }

  async goto() { await gotoShift(this.page, route('settings').path); }

  // Tab trên cùng và menu trái: chỉ có class (không có role tab/menu).
  // Text của tab có khoảng trắng đầu (" Cấu hình chung") nên regex cho phép khoảng trắng hai đầu.
  tab(name) { return this.main.locator('.tabs-sxcc-setting-item').filter({ hasText: new RegExp(`^\\s*${escapeRegex(name)}\\s*$`) }); }
  leftItem(name) { return this.main.locator('.sxcc-setting-tab-left__item').filter({ hasText: new RegExp(`^\\s*${escapeRegex(name)}\\s*$`) }); }

  async openTab(name) {
    await this.tab(name).click();
    await expect(this.tab(name)).toHaveClass(/active/);
  }

  async openLeft(name) {
    await this.leftItem(name).click();
    await expect(this.leftItem(name)).toHaveClass(/active/);
  }

  async leftItems() { return (await this.main.locator('.sxcc-setting-tab-left__item').allInnerTexts()).map(s => s.trim()); }

  // Công tắc neo theo đúng dòng của nhãn; trạng thái đọc từ class hrv-switch-checked. Chỉ đọc.
  // Dòng chức năng: .sxcc-settings_body-item (tiêu đề ở .sxcc-settings_body-item-right-title).
  // Dòng cấu hình đổi ca: .sxcc-setting-tab-body__config-value (nhãn là span ngay sau công tắc).
  switchFor(label) {
    const exact = new RegExp(`^\\s*${escapeRegex(label)}\\s*$`);
    const featureRow = this.main.locator('.sxcc-settings_body-item')
      .filter({ has: this.page.locator('.sxcc-settings_body-item-right-title').filter({ hasText: exact }) });
    const configRow = this.main.locator('.sxcc-setting-tab-body__config-value')
      .filter({ has: this.page.locator('span').filter({ hasText: exact }) });
    return featureRow.or(configRow).locator('button.hrv-switch');
  }

  async isSwitchOn(label) {
    return /hrv-switch-checked/.test(await this.switchFor(label).getAttribute('class'));
  }
}

module.exports = { PermissionConfigPage, PermissionGroupForm, ShiftSettingsPage };
