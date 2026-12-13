const { expect } = require('@playwright/test');
const { route, main, text, button, gotoShift, columnHeaders } = require('./shift-common');

// Thiết lập định biên: Kỳ định biên (danh sách, chi tiết) và Nhóm định biên (danh sách + form tạo, chỉ mở rồi đóng).

class NormPeriodListPage {
  static COLUMNS = Object.freeze(['Kỳ', 'Số ngày trong kỳ', 'Ngày mở thiết lập', 'Ngày đóng thiết lập', 'Trạng thái', 'Số CH hoàn thành']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.paging = this.main.getByText(/^\d+ - \d+ trong số \d+$/).first();
    this.periodNames = this.main.getByText(/^Tháng \d{1,2}\/\d{4}$/);
  }

  async goto() {
    await gotoShift(this.page, route('normPeriods').path);
    await expect(this.periodNames.first()).toBeVisible({ timeout: 30_000 });
  }

  row(name) { return this.main.getByRole('row').filter({ has: text(this.page, name) }); }
}

class NormPeriodDetailPage {
  static SUMMARY = Object.freeze(['Số ngày trong kỳ', 'Ngày mở thiết lập', 'Ngày đóng thiết lập', 'Trạng thái', 'Số CH hoàn thành']);
  // Nhóm cột thứ hai là "Thực tế" (kỳ đã đóng) hoặc "MTD …"/"Tháng này (dự kiến)" (kỳ đang mở) theo tài liệu 6.1.
  static GROUP_HEADERS = Object.freeze(['Trạng thái', 'Người cập nhật', 'Ngày cập nhật', 'Số liệu thiết lập']);
  static ACTUAL_HEADER = /^(Thực tế|MTD|Tháng này)/;
  static METRIC_HEADERS = Object.freeze(['Doanh thu', 'Nhóm', 'Số nhân sự', 'Giờ công', 'COL', '%COL']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.adjustClose = button(this.main, 'Điều chỉnh ngày đóng thiết lập');
    this.export = button(this.main, 'Xuất dữ liệu');
    this.headers = columnHeaders(this.main);
    this.paging = this.main.getByText(/^\d+ - \d+ trong số \d+$/).first();
  }

  summary(label) { return this.main.getByRole('paragraph').filter({ hasText: new RegExp(`^${label}$`) }); }
}

class NormGroupPage {
  static COLUMNS = Object.freeze(['Nhóm định biên', 'Số tầng lầu', 'Số bàn', 'Doanh Thu', 'Tổng định biên headcount', 'Tổng định biên giờ công', 'Người cập nhật', 'Ngày cập nhật']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.search = this.main.getByRole('textbox', { name: 'Nhập tên nhóm định biên...' });
    this.import = button(this.main, 'Nhập dữ liệu');
    this.add = button(this.main, 'Thêm nhóm định biên');
    this.headers = columnHeaders(this.main);
    this.rows = this.main.getByRole('rowgroup').nth(1).getByRole('row');
  }

  async goto() { await gotoShift(this.page, route('normGroups').path); }

  // Đọc các dòng: [{ name, revenue: [from, to] }].
  async readRows() {
    const out = [];
    for (const row of await this.rows.all()) {
      const cells = (await row.getByRole('cell').allInnerTexts()).map(s => s.trim());
      const nums = s => (s.match(/[\d,]+/g) || []).map(v => Number(v.replace(/,/g, '')));
      out.push({ name: cells[0], floors: nums(cells[1]), tables: nums(cells[2]), revenue: nums(cells[3]) });
    }
    return out;
  }
}

// Drawer "Tạo nhóm định biên" (không có role dialog; nút submit cùng tên tiêu đề).
class NormGroupForm {
  static RANGE_FIELDS = Object.freeze(['Số tầng lầu', 'Số bàn', 'Doanh Thu']);
  static JOB_GROUPS_HINT = Object.freeze(['Số nhân sự', 'Giờ công']);

  constructor(page) {
    this.page = page;
    this.submit = page.getByRole('button', { name: 'Tạo nhóm định biên', exact: true });
    this.root = page.locator('div').filter({ has: this.submit }).filter({ hasText: 'Định biên hàng tháng' }).last();
    this.title = text(this.root, 'Tạo nhóm định biên').first();
    this.spinbuttons = this.root.getByRole('spinbutton');
  }

  async close() {
    await this.page.keyboard.press('Escape');
    if (await this.submit.isVisible()) {
      // Drawer không đóng bằng Esc: bấm nút X cạnh tiêu đề (div chứa icon, không có role button).
      await this.page.locator('.hrv-drawer-open .drawer-norm_group__header--btn-remove').click();
    }
    await expect(this.submit).toBeHidden();
  }
}

module.exports = { NormPeriodListPage, NormPeriodDetailPage, NormGroupPage, NormGroupForm };
