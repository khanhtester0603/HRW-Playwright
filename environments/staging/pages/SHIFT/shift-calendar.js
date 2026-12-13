const { expect } = require('@playwright/test');
const { route, main, text, button, panel, gotoShift } = require('./shift-common');

// Lịch làm việc cá nhân / đơn vị và 3 form mở từ thanh công cụ (Đổi ca, Đăng ký phép, Yêu cầu tạo công).
// Chỉ mở form để đọc trường rồi đóng bằng Hủy/Huỷ/Esc; không bấm "Gửi yêu cầu".

// Drawer của app (hrv-drawer) khi đóng vẫn nằm trong DOM, chỉ trượt ra ngoài màn hình và mất class hrv-drawer-open.
async function expectDrawerClosed(page, title) {
  await expect(page.locator('.hrv-drawer-open').filter({ has: page.getByText(title, { exact: true }) })).toHaveCount(0);
}

const LEGEND = Object.freeze([
  'Ca chưa chấm công', 'Ca đã chấm vào', 'Ca chờ duyệt', 'Ca đã duyệt', 'Ca bị từ chối', 'Ca NV yêu cầu tạo',
  'Ca quản lý tạo tay', 'Chấm công ngoài IP/vị trí cho phép', 'Đi hỗ trợ đơn vị khác', 'Nghỉ phép chờ duyệt',
  'Nghỉ phép đã duyệt', 'Ngày lễ',
]);
const HOURS_ROWS = Object.freeze(['Đã xếp ca', 'Đã chấm công', 'Chờ duyệt', 'Đã duyệt', 'Đã từ chối']);
const WEEK_DAYS = Object.freeze(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);

class EmployeeCalendarPage {
  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.today = button(this.main, 'Hôm nay');
    // Nhãn tháng có thể là Unicode tổ hợp (NFD) nên không so khớp chữ "Tháng" trực tiếp.
    this.monthLabel = this.main.getByText(/^(Ngày\s+\d{1,2}\s+)?Th\S{1,4}ng\s+\d{1,2},\s+\d{4}$/).first();
    this.changeShift = button(this.main, 'Đổi ca');
    this.leave = button(this.main, 'Đăng ký phép');
    this.timekeepingRequest = button(this.main, 'Yêu cầu tạo công');
    this.todayCard = this.main.getByText(/lịch làm việc/i).first();
    this.hoursTitle = this.main.getByText('Giờ công từ đầu tháng của tôi', { exact: true });
    this.legendTitle = this.main.getByText('Chú thích ca', { exact: true });
  }

  async goto() {
    await gotoShift(this.page, route('calendarEmployee').path);
    await expect(this.today).toBeVisible({ timeout: 30_000 });
  }

  dayButton(day) {
    return this.main.getByRole('button', { name: new RegExp(`^${day} \\d{1,2}$`) });
  }

  legend(label) {
    return this.main.getByText(label, { exact: false }).first();
  }

  timeSlot(label) {
    return this.main.getByText(label, { exact: true }).first();
  }
}

class StoreCalendarPage extends EmployeeCalendarPage {
  constructor(page) {
    super(page);
    this.department = this.main.getByRole('combobox', { name: 'Đơn vị' });
    this.viewMode = this.main.getByRole('combobox').filter({ hasText: /Xem lịch (ngày|tuần)/ });
    this.colleagues = this.main.getByText('Đồng nghiệp đang ở đơn vị', { exact: true });
  }

  async goto() {
    await gotoShift(this.page, route('calendarStore').path);
  }
}

// Modal "Yêu cầu đổi ca". Lưu ý: khi chưa có ca, nút Hủy bị disable → đóng bằng Esc.
class ChangeShiftModal {
  constructor(page) {
    this.page = page;
    this.root = panel(page, 'Yêu cầu đổi ca');
    this.unit = this.root.getByRole('combobox', { name: 'Đơn vị *' });
    this.sourceShift = this.root.getByRole('combobox', { name: 'Ca nguồn *' });
    this.targetEmployee = this.root.getByRole('combobox', { name: 'Nhân viên được đổi *' });
    this.targetShift = this.root.getByRole('combobox', { name: 'Ca đích' });
    this.note = this.root.getByRole('textbox', { name: 'Nhập ghi chú' });
    this.cancel = button(this.root, 'Hủy');
    this.submit = button(this.root, 'Gửi yêu cầu');
  }

  label(name) {
    return this.root.getByText(name, { exact: true });
  }

  async close() {
    if (await this.cancel.isEnabled()) await this.cancel.click();
    else await this.page.keyboard.press('Escape');
    await expect(this.submit).toBeHidden();
  }
}

// Modal "Tạo Phép" (nút Đăng ký phép trên lịch). Esc không đóng: phải bấm Huỷ.
class LeaveModal {
  constructor(page) {
    this.page = page;
    this.root = panel(page, 'Tạo Phép');
    this.shift = this.root.getByRole('combobox', { name: 'Ca làm việc *' });
    this.approver = this.root.getByRole('combobox', { name: 'Người duyệt trực tiếp *' });
    this.leaveType = this.root.getByRole('combobox', { name: 'Loại phép *' });
    this.duration = this.root.getByRole('combobox', { name: 'Thời gian nghỉ' });
    this.reason = this.root.getByRole('textbox', { name: 'Lý do nghỉ phép *' });
    this.totalLabel = this.root.getByText('Tổng thời gian nghỉ phép', { exact: true });
    this.total = this.root.getByText(/^\d+([.,]\d+)? ngày$/);
    this.myLeavesLink = this.root.getByText('Xem danh sách phiếu nghỉ phép của tôi', { exact: true });
    this.addFollower = this.root.getByText('Thêm người theo dõi', { exact: true });
    this.cancel = button(this.root, 'Huỷ');
    this.submit = button(this.root, 'Gửi yêu cầu');
  }

  async close() {
    await this.cancel.click();
    await expectDrawerClosed(this.page, 'Tạo Phép');
  }
}

// Drawer "Yêu cầu tạo công": 2 tab "Đã có ca được chia" / "Tạo ca mới".
class TimekeepingRequestModal {
  constructor(page) {
    this.page = page;
    this.root = panel(page, 'Yêu cầu tạo công');
    this.tabAssigned = text(this.root, 'Đã có ca được chia');
    this.tabNew = text(this.root, 'Tạo ca mới');
    this.unit = this.root.getByRole('textbox', { name: 'Chọn đơn vị' });
    this.date = this.root.getByRole('textbox', { name: 'Chọn ngày' });
    this.shift = this.root.getByRole('textbox', { name: 'Chọn ca làm việc' });
    this.shiftMode = this.root.getByRole('textbox', { name: 'Chọn hình thức chia ca' });
    this.overnight = this.root.getByText('Là ca qua đêm', { exact: false });
    this.attachmentLabel = this.root.getByText('File đính kèm *', { exact: true });
    this.attachmentHint = this.root.getByText(/dung luợng tối đa 30Mb/);
    this.reason = this.root.getByRole('textbox', { name: 'Nhập lý do yêu cầu tạo công...' });
    this.cancel = button(this.root, 'Huỷ');
    this.submit = button(this.root, 'Gửi yêu cầu');
  }

  description(kind) {
    return kind === 'new'
      ? this.root.getByText(/Gửi yêu cầu tạo công với ca chưa được chia trên hệ thống/)
      : this.root.getByText(/Gửi yêu cầu tạo công với ca đã được quản lý chia trước đó/);
  }

  async close() {
    await this.cancel.click();
    await expectDrawerClosed(this.page, 'Yêu cầu tạo công');
  }
}

module.exports = {
  expectDrawerClosed, LEGEND, HOURS_ROWS, WEEK_DAYS, EmployeeCalendarPage, StoreCalendarPage, ChangeShiftModal, LeaveModal, TimekeepingRequestModal,
};
