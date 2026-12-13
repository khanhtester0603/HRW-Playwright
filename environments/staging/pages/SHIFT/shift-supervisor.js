const { route, main, button, gotoShift, columnHeaders } = require('./shift-common');
const { countTab } = require('./shift-me');

// Nhóm Quản lý đơn vị. Không bấm: Duyệt theo điều kiện, Cấp mật khẩu mới, Nhập dữ liệu, Xuất dữ liệu, Tạo và duyệt phiếu.

class SupervisorEmployeesPage {
  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.total = this.main.getByText(/^\d+ Nhân viên$/).first();
    this.unitFilter = this.main.getByRole('textbox', { name: 'Chọn đơn vị' });
    this.search = this.main.getByRole('textbox', { name: 'Nhập mã, tên, số điện thoại để tìm kiếm...' });
  }

  async goto() { await gotoShift(this.page, route('employees').path); }
  async count() { return Number((await this.total.innerText()).match(/\d+/)[0]); }
}

class TimekeepingApprovalPage {
  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.search = this.main.getByRole('textbox', { name: 'Tìm kiếm theo tên, mã nhân viên' });
    this.export = button(this.main, 'Xuất dữ liệu');
    this.approveByCondition = button(this.main, 'Duyệt theo điều kiện');
    this.reset = this.main.getByText('Đặt lại', { exact: true });
    this.headers = columnHeaders(this.main);
    this.rows = this.main.getByRole('table').getByRole('rowgroup').nth(1).getByRole('row');
  }

  async goto() { await gotoShift(this.page, route('timekeeping').path); }
}

class LeaveApprovalPage {
  static COLUMNS = Object.freeze(['Tên nhân viên', 'Ca làm việc', 'Loại phép', 'Đơn vị', 'Thời gian tạo', 'Trạng thái', 'Từ ngày', 'Đến ngày', 'Tổng ngày nghỉ']);
  static FILTERS = Object.freeze(['Khoảng thời gian', 'Nhân viên', 'Đơn vị', 'Chức danh', 'Loại phép', 'Trạng thái']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.headers = columnHeaders(this.main);
    // Bảng render sẵn các dòng trống (placeholder): chỉ lấy dòng có nội dung.
    this.rows = this.main.getByRole('grid').getByRole('rowgroup').getByRole('row').filter({ hasText: /\S/ });
  }

  async goto() { await gotoShift(this.page, route('leaveApproval').path); }
}

class EmployeeRequestPage {
  static COLUMNS = Object.freeze(['Người yêu cầu', 'Loại yêu cầu', 'Yêu cầu duyệt cho ngày', 'Ghi chú yêu cầu', 'Ngày tạo yêu cầu', 'Tính năng']);
  static FILTERS = Object.freeze(['Loại yêu cầu', 'Đơn vị', 'Vị trí công việc', 'Nhân viên']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.headers = columnHeaders(this.main);
    // Bảng render sẵn các dòng trống (placeholder): chỉ lấy dòng có nội dung.
    this.rows = this.main.getByRole('grid').getByRole('rowgroup').getByRole('row').filter({ hasText: /\S/ });
  }

  async goto() { await gotoShift(this.page, route('employeeRequest').path); }
}

class PasswordResetPage {
  static COLUMNS = Object.freeze(['Nhân viên', 'Trạng thái', 'Ngày gửi yêu cầu', 'Ngày cấp', 'Người cấp', 'Thao tác']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.issueNew = button(this.main, 'Cấp mật khẩu mới');
    this.issue = button(this.main, 'Cấp mật khẩu');
    this.headers = columnHeaders(this.main);
  }

  async goto() { await gotoShift(this.page, route('passwordReset').path); }
}

class OvertimeManagePage {
  static TABS = Object.freeze(['Chờ tôi duyệt', 'Đã duyệt', 'Từ chối', 'Tất cả']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.search = this.main.getByRole('textbox', { name: 'Tìm kiếm...' });
    this.import = this.main.getByText('Nhập dữ liệu', { exact: true });
    this.export = this.main.getByText('Xuất dữ liệu', { exact: true });
    this.createApprove = this.main.getByText('Tạo và duyệt phiếu', { exact: true });
    this.dateFilter = this.main.getByText(/Bộ lọc đang áp dụng: \d{2}\/\d{2}\/\d{4} - \d{2}\/\d{2}\/\d{4}/);
  }

  async goto() { await gotoShift(this.page, route('overtimeManage').path); }
  tab(label) { return countTab(this.main, label); }
}

module.exports = {
  SupervisorEmployeesPage, TimekeepingApprovalPage, LeaveApprovalPage, EmployeeRequestPage, PasswordResetPage, OvertimeManagePage,
};
