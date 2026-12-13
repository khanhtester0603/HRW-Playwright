const { route, main, text, button, gotoShift, escapeRegex } = require('./shift-common');

// Nhóm Cá nhân: Làm thêm, Phiếu đổi ca, Nghỉ phép, Thông tin thu nhập, Đăng ký ca.

// Tab dạng listitem "Tên (số)".
const countTab = (scope, label) => scope.getByRole('listitem').filter({ hasText: new RegExp(`^${escapeRegex(label)} \\(\\d+\\)$`) });
const tabCount = async tab => Number((await tab.innerText()).match(/\((\d+)\)/)?.[1]);

class MyOvertimePage {
  static TABS = Object.freeze(['Tất cả', 'Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã hủy', 'Đang theo dõi']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.create = button(this.main, 'Tạo phiếu');
    this.sort = this.main.getByText(/^Sắp xếp theo:\s*Ngày đăng ký$/);
    this.dateFilter = this.main.getByText(/^Ngày đăng ký:\s*Từ \d{2}\/\d{2}\/\d{4} đến \d{2}\/\d{2}\/\d{4}$/);
    this.empty = text(this.main, 'Chưa có phiếu làm thêm');
  }

  async goto() { await gotoShift(this.page, route('myOvertime').path); }
  tab(label) { return countTab(this.main, label); }
  count(label) { return tabCount(this.tab(label)); }
}

// Phiếu đổi ca: 4 tab, mỗi tab đổi tham số type= trên API shift_ticket/paging.
class MyShiftTicketsPage {
  static TABS = Object.freeze([
    { label: 'Tôi đổi', type: '0' },
    { label: 'Đổi cho tôi', type: '1' },
    { label: 'Tôi duyệt', type: '2' },
    { label: 'Tất cả', type: '3' },
  ]);
  static COLUMNS = Object.freeze(['Mã phiếu', 'Đơn vị', 'Nhân viên đổi', 'Ca nguồn', 'Nhân viên được đổi', 'Ca đích', 'Thời gian tạo', 'Trạng thái']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.export = button(this.main, 'Xuất dữ liệu');
    this.changeShift = button(this.main, 'Đổi ca');
    this.filter = this.main.getByText(/Thời gian tạo: \d{2}\/\d{2}\/\d{4} - \d{2}\/\d{2}\/\d{4}/);
  }

  async goto() { await gotoShift(this.page, route('ticket').path); }
  // Tab là text thuần (không có role tab).
  tab(label) { return this.main.getByText(label, { exact: true }).first(); }
}

class MyLeavesPage {
  static COLUMNS = Object.freeze(['Tên nhân viên', 'Loại phép', 'Thời gian nghỉ', 'Trạng thái', 'Lý do nghỉ', 'Ngày tạo phép', 'Người phê duyệt', 'Tính năng']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.create = button(this.main, 'Tạo phép mới');
    this.tabList = this.main.getByRole('listitem').filter({ hasText: /^Danh sách phiếu nghỉ phép$/ });
    this.tabBalance = this.main.getByRole('listitem').filter({ hasText: /^Chi tiết phép tồn$/ });
    this.dateRangeLabel = text(this.main, 'Thời gian nghỉ phép');
    this.dateRange = this.main.getByRole('textbox').first();
    this.table = this.main.getByRole('table');
    this.monthGroups = this.main.getByRole('row', { name: /^Tháng \d{1,2} Năm \d{4}$/ });
  }

  async goto() { await gotoShift(this.page, route('myLeaves').path); }
}

class MyIncomePage {
  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.periodLabel = text(this.main, 'Kỳ lương');
    this.period = this.main.getByText(/^T\d{1,2}\/\d{4}$/);
    this.table = this.main.getByRole('table').first();
    this.bodyRows = this.table.getByRole('rowgroup').nth(1).getByRole('row');
    // Ô "Thông tin nhân viên" (tên, mã NV, vị trí) của dòng đầu: assert riêng ô này để lỗi không in số liệu thu nhập.
    this.employeeInfoCell = this.bodyRows.first().getByRole('cell').first();
  }

  async goto() { await gotoShift(this.page, route('myIncome').path); }
}

class ShiftRegisterPage {
  constructor(page) {
    this.page = page;
    this.main = main(page);
  }

  async goto() { await gotoShift(this.page, route('register').path); }
}

module.exports = { countTab, tabCount, MyOvertimePage, MyShiftTicketsPage, MyLeavesPage, MyIncomePage, ShiftRegisterPage };
