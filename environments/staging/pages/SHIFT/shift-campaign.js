const { expect } = require('@playwright/test');
const { route, main, text, button, gotoShift, SHIFT_BASE_URL } = require('./shift-common');

// Kỳ chia ca: danh sách kỳ, trang tổng hợp kỳ theo tuần (/shift/campaign/week/{weekId}), chi tiết (kỳ × đơn vị).
// Không bấm: Mở đăng ký, Hoàn tất chia ca, Chỉnh sửa, Xuất dữ liệu, các mục menu ⋮, dòng gợi ý "Đã chia gần đây".

class CampaignListPage {
  static COLUMNS = Object.freeze(['Kỳ', 'Ngày mở thiết lập', 'Ngày hết hạn', 'Trạng thái', 'Đơn vị hoàn tất chia ca']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    // Mỗi kỳ hiển thị "Tuần N / YYYY" hoặc "Tháng N / YYYY".
    this.periodNames = this.main.getByText(/^(Tuần|Tháng) \d{1,2} \/ \d{4}$/);
  }

  async goto() {
    await gotoShift(this.page, route('campaignList').path);
    await expect(this.periodNames.first()).toBeVisible({ timeout: 30_000 });
  }

  period(name) { return this.main.getByText(name, { exact: true }); }

  // Hàng của một kỳ: phần tử nhỏ nhất chứa tên kỳ và tỉ lệ x/y.
  periodRow(name) {
    return this.main.locator('div').filter({ has: this.period(name) }).filter({ hasText: /\d+\/\d+$/ }).last();
  }

  // Cuộn tới cuối danh sách cho tới khi app gọi trang tiếp theo (campaign/paging?page>=2). Danh sách render lại khi tải thêm.
  async scrollToLoadMore() {
    let loaded = false;
    const onResponse = r => {
      if (/shift_arrange\/campaign\/paging/.test(r.url()) && Number(new URL(r.url()).searchParams.get('page')) >= 2) loaded = true;
    };
    this.page.on('response', onResponse);
    try {
      const box = await this.periodNames.first().boundingBox();
      await this.page.mouse.move(box.x + 200, box.y + 100);
      await expect.poll(async () => {
        await this.periodNames.last().scrollIntoViewIfNeeded().catch(() => {});
        await this.page.mouse.wheel(0, 4000);
        return loaded;
      }, { message: 'Cuộn danh sách kỳ tải trang 2 (campaign/paging)', intervals: [500], timeout: 15_000 }).toBe(true);
    } finally {
      this.page.off('response', onResponse);
    }
  }
}

// Trang tổng hợp kỳ theo tuần: danh sách đơn vị, mỗi dòng là link tới chi tiết (kỳ × đơn vị).
class CampaignWeekPage {
  static COLUMNS = Object.freeze(['Đơn vị', 'Quản lý', 'Trạng thái', 'Số liệu chia ca', 'Số NV cửa hàng', 'Số NV hỗ trợ',
    'Tổng số ca', 'Tổng giờ công', 'Số ngày nghỉ', 'Người hoàn tất chia ca', 'Cập nhật lần cuối']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    this.unitLinks = this.main.locator('a[href^="/shift/campaign/detail/"]');
    this.completedLinks = this.main.locator('a[href^="/shift/campaign/detail/"]').filter({ hasText: 'Hoàn tất chia ca' });
    this.summary = this.main.getByText(/^Kỳ (Tuần|Tháng) \d+/).first();
  }

  async goto(weekId) { await gotoShift(this.page, `/shift/campaign/week/${weekId}`); }
}

// Chi tiết kỳ cho một đơn vị.
class CampaignDetailPage {
  static TABS_ALL = Object.freeze(['Thông tin chung', 'Xem theo đăng ký ca', 'Xem theo kỳ', 'Xem theo ngày', 'Xem theo khung giờ làm việc', 'Thống kê']);

  constructor(page) {
    this.page = page;
    this.main = main(page);
    // Ô chọn kỳ và đơn vị là input readonly trong popover tự viết (định danh bằng id/class).
    this.periodSelect = this.main.locator('#custom-sxcc-select-campaign-period-select input');
    this.unitSelect = this.main.locator('#department-select input');
    this.statusBadge = this.main.locator('.sxcc-campaign--header [class*="hrv-label--version-new"]').first();
    this.openRegister = button(this.main, 'Mở đăng ký');
    this.complete = button(this.main, 'Hoàn tất chia ca');
    this.edit = button(this.main, 'Chỉnh sửa');
    this.moreButton = this.main.locator('.btn-action-more');
    this.moreMenu = page.getByRole('tooltip').filter({ hasText: 'Sao chép' });
    this.total = this.main.getByText(/^Tổng: [\d.,]+ giờ$/);
    this.dailyTotalLabel = text(this.main, 'Tổng giờ công trong ngày');
  }

  async goto(id) {
    await gotoShift(this.page, `/shift/campaign/detail/${id}`);
    // Staging đôi khi không render ô Đơn vị ở lần tải đầu: tải lại một lần.
    try {
      await expect(this.unitSelect).toHaveValue(/\S/, { timeout: 25_000 });
      return;
    } catch {
      await this.page.reload({ waitUntil: 'domcontentloaded' });
    }
    await expect(this.unitSelect).toHaveValue(/\S/, { timeout: 30_000 });
  }

  // Tab: id="tab-N" class tab-campaign-item_left (không có role tab).
  tabs() { return this.main.locator('.tab-campaign-item_left'); }
  tab(name) { return this.tabs().filter({ hasText: new RegExp(`^${name}$`) }); }

  async openTab(name) {
    await this.tab(name).click();
    await expect(this.tab(name)).toHaveClass(/tabActive/);
  }

  async tabNames() { return (await this.tabs().allInnerTexts()).map(s => s.trim()); }

  async openMoreMenu() {
    await this.moreButton.click();
    await expect(this.moreMenu).toBeVisible();
    return (await this.moreMenu.innerText()).split('\n').map(s => s.trim()).filter(Boolean);
  }

  // Popover chọn đơn vị: danh sách tên đơn vị trong tooltip.
  async openUnitPicker() {
    await this.main.locator('#department-select').click();
    const picker = this.page.getByRole('tooltip').filter({ has: this.page.locator('.hrv-dropdown-menu-item') }).last();
    await expect(picker).toBeVisible();
    return picker;
  }

  unitOptions(picker) { return picker.locator('.hrv-dropdown-menu-item'); }

  // Ô ngày ở tab Xem theo kỳ (class; không có role gridcell). Ô còn trống có nút "+" (add-events-body-layout-button).
  cells() { return this.main.locator('.body-layout-schedule-item.is-seven-days'); }
  addableCells() { return this.cells().filter({ has: this.page.locator('.add-events-body-layout-button') }); }

  // Rê chuột lên ô rồi bấm "+" → popup "Đã chia gần đây".
  async openAddPopup(index = 0) {
    const cell = this.addableCells().nth(index);
    await cell.hover();
    await cell.locator('.add-events-body-layout-button').click();
    const popup = new RecentShiftPopup(this.page);
    await expect(popup.search).toBeVisible();
    return popup;
  }

  // Tab "Xem theo kỳ": giờ theo từng NV ("8 giờ 00 phút"), theo nhóm vị trí ("8 giờ") và dòng "Tổng giờ công trong ngày".
  async periodHours() {
    const lines = (await this.main.innerText()).split('\n').map(s => s.trim()).filter(Boolean);
    const dailyAt = lines.indexOf('Tổng giờ công trong ngày');
    const body = lines.slice(lines.findIndex(l => l.startsWith('Vị trí công việc')), dailyAt);
    const perEmployee = body.map(l => l.match(/^(\d+) giờ (\d{2}) phút$/)).filter(Boolean).map(m => Number(m[1]) + Number(m[2]) / 60);
    const perJob = body.map(l => l.match(/^([\d.,]+) giờ$/)).filter(Boolean).map(m => Number(m[1].replace(',', '.')));
    const daily = lines.slice(dailyAt + 1, dailyAt + 8).map(l => Number((l.match(/^([\d.,]+) giờ$/) || [])[1]?.replace(',', '.')));
    return { perEmployee, perJob, daily };
  }
}

// Popup "+" trên ô ngày: danh sách "Đã chia gần đây" + ô tìm + nút ↗ mở form đầy đủ. KHÔNG bấm dòng gợi ý (có thể tạo ca ngay).
class RecentShiftPopup {
  constructor(page) {
    this.page = page;
    this.root = page.getByRole('tooltip').filter({ has: page.locator('.pop-up-recommend-shift') });
    this.search = this.root.getByRole('textbox', { name: 'Nhập tên ca hoặc khung giờ' });
    this.title = this.root.getByText('Đã chia gần đây', { exact: true });
    // Nút ↗ là icon thứ hai trong hàng ô tìm (không có nhãn).
    this.expand = this.root.locator('.pop-up-recommend-shift .input-section > div').nth(1);
  }
}

// Form chia ca (popover) mở bằng ↗. Ở ô của vị trí công việc khi bật Đăng ký ca, tiêu đề là "{Vị trí} {Thứ, ngày}"
// và có thêm "Số lượng yêu cầu"; ở ô của nhân viên tiêu đề là "Chia ca cho {NV} – {ngày}" (tài liệu 5.2).
class ShiftFormDialog {
  static FIELDS = Object.freeze(['Ca làm việc *', 'Là ca qua đêm', 'Khung giờ', 'Màu', 'Giờ nghỉ giữa ca', 'Khu vực làm việc', 'Công việc cần thực hiện', 'Loại ca', 'Ghi chú']);

  constructor(page) {
    this.page = page;
    this.create = page.getByRole('button', { name: 'Tạo', exact: true });
    this.root = page.getByRole('tooltip').filter({ has: this.create });
    this.shift = this.root.getByRole('textbox', { name: 'Chọn ca' });
    this.shiftType = this.root.getByRole('textbox', { name: 'Loại ca' });
    this.note = this.root.getByRole('textbox', { name: 'Nhập ghi chú...' });
    // "Huỷ" là text, không phải button.
    this.cancel = this.root.getByText('Huỷ', { exact: true });
  }

  field(label) { return this.root.getByText(label, { exact: true }); }

  async close() {
    await this.cancel.click();
    await expect(this.create).toBeHidden();
  }
}

// Panel chi tiết khi bấm vào một ca có sẵn.
class ShiftDetailPanel {
  constructor(page) {
    this.page = page;
    this.root = page.locator('div').filter({ hasText: 'Khung giờ' }).filter({ hasText: 'Người xếp ca' }).last();
  }
}

const detailUrl = id => `${SHIFT_BASE_URL}/shift/campaign/detail/${id}`;

module.exports = { CampaignListPage, CampaignWeekPage, CampaignDetailPage, RecentShiftPopup, ShiftFormDialog, ShiftDetailPanel, detailUrl };
