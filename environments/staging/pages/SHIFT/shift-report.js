const { expect } = require('@playwright/test');
const { route, main, text, button, gotoShift, columnHeaders } = require('./shift-common');

// Báo cáo: Giờ công theo đơn vị (3 tab) và Trạng thái công.

class DepartmentReportPage {
  static TABS = Object.freeze(['Số liệu tổng quan', 'Giờ công theo nhân viên', 'Giờ công so với định biên']);
  static OVERVIEW_METRICS = Object.freeze(['Giờ công định biên', 'Giờ công đã xếp', '% Giờ công đã xếp/định biên', 'Giờ công đã duyệt', '% Giờ công đã duyệt/định biên']);
  static PENDING = Object.freeze(['Số công chờ duyệt', 'Số phiếu nghỉ phép chờ duyệt', 'Số yêu cầu công, phép chờ duyệt']);
  static EMPLOYEE_COLUMNS = Object.freeze(['Nhân viên', 'Đơn vị', 'Đã xếp ca (h)', 'Đã chấm công (h)', 'Đã duyệt (h)', 'Chưa duyệt (h)', 'Đã từ chối (h)']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.unit = this.main.getByRole('textbox', { name: 'Tìm kiếm' });
    this.includeChildren = text(this.main, 'Bao gồm số liệu đơn vị con');
    this.headers = columnHeaders(this.main);
  }

  async goto() {
    await gotoShift(this.page, route('reportDepartment').path);
    await expect(this.tab(DepartmentReportPage.TABS[0])).toBeVisible({ timeout: 30_000 });
  }

  // Tab là text thuần.
  tab(name) { return this.main.getByText(name, { exact: true }).first(); }
  metric(name) { return this.main.getByText(name, { exact: true }).first(); }

  // Ô "Tổng quan / Trung bình 1 ngày / Tháng".
  mode(name) { return this.main.getByText(name, { exact: true }).first(); }

  // Giá trị (giờ) của một chỉ số ở tab Tổng quan: đọc text ngay sau nhãn. Chế độ "Tháng" đổi nhãn thành "Tổng số giờ công …".
  async overviewValue(name) {
    const body = await this.main.innerText();
    const m = body.match(new RegExp(`(?:Tổng số )?${name}\\s*\\n\\s*([\\d.,]+)\\s*Giờ`, 'i'));
    return m ? Number(m[1].replace(',', '.')) : NaN;
  }

  // Tổng cộng ở tab "Giờ công theo nhân viên" → { scheduled, checked, approved, pending, rejected }.
  async employeeTotals() {
    const row = this.main.getByRole('row').filter({ has: this.page.getByRole('cell', { name: 'Tổng cộng', exact: true }) }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    const cells = (await row.getByRole('cell').allInnerTexts()).slice(1).map(s => Number(s.replace(/,/g, '')));
    const [scheduled, checked, approved, pending, rejected] = cells;
    return { scheduled, checked, approved, pending, rejected };
  }

  // Dòng "Tổng giờ công (h)" ở tab "Giờ công so với định biên" → { mtd, norm, forecast }.
  async normTotals() {
    const row = this.main.getByRole('row').filter({ has: this.page.getByRole('cell', { name: 'Tổng giờ công (h)', exact: true }) }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    const [, mtd, norm, forecast] = (await row.getByRole('cell').allInnerTexts()).map(s => s.trim());
    const n = v => (v === '-' ? null : Number(v.replace(/,/g, '')));
    return { mtd: n(mtd), norm: n(norm), forecast: n(forecast) };
  }
}

class WorkingHoursStatePage {
  static COLUMNS = Object.freeze(['Đơn vị', 'Đã xếp ca (h)', 'Đã chấm công (h)', 'Chờ duyệt (h)', 'Đã duyệt (h)', 'Đã từ chối (h)']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.export = button(this.main, 'Xuất dữ liệu');
    this.filter = this.main.getByText(/Thời gian: \d{2}\/\d{2}\/\d{4} - \d{2}\/\d{2}\/\d{4}/);
    this.headers = columnHeaders(this.main);
  }

  async goto() { await gotoShift(this.page, route('reportState').path); }
}

module.exports = { DepartmentReportPage, WorkingHoursStatePage };
