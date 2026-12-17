const { stepWithShot } = require('../../../fixtures/platform-test');
const role = process.env.LND_ROLE || 'default';
const { checklist, bugAnnotations } = require('../../../fixtures/checklist');
const { test, expect } = require('../../../fixtures/lnd-test');
const { LND_BASE_URL } = require('../../../fixtures/lnd-data');
const { main, gotoLnd, expectStillInLnd } = require('../../../environments/staging/pages/LND/lnd-pages');

// B. SMOKE CHỈ ĐỌC [ĐỌC] P1. Mỗi dòng: mở URL, chờ tải xong, kiểm tra URL đúng (không bị chuyển về trang
// lỗi/đăng nhập), text mong đợi hiển thị và không có response HTTP 5xx. Không bấm nút ghi dữ liệu nào.
// Bỏ qua /lnd/report/mentor (trang trống, mục 11.1).
// texts: tìm trong <main> (tab, nhãn, nút dạng text); columns: tiêu đề cột bảng; buttons: nút có role button.
const PAGES = [
  {
    id: 'SM-01', path: '/lnd', expectedPath: '/lnd/dashboard',
    texts: ['Thống kê môn học của bạn', 'Cần học', 'Không đạt', 'Đã hoàn thành', 'Chứng nhận đã đạt', 'Dành cho bạn'],
  },
  { id: 'SM-02a', path: '/lnd/category', texts: ['Tất cả', 'Đang học', 'Đã hoàn thành', 'Không đạt', 'Chưa học'] },
  { id: 'SM-02b', path: '/lnd/subjects/me', texts: ['Tất cả', 'Đang học', 'Mới', 'Đã hoàn thành', 'Không đạt'] },
  { id: 'SM-02c', path: '/lnd/classes/me', textboxes: [/Nhập tên lớp học để tìm kiếm/] },
  { id: 'SM-02d', path: '/lnd/learning-path/me', texts: [/^(Đang học|Đã hoàn thành) \(\d+\)$/] },
  {
    id: 'SM-02e', path: '/lnd/me/learning_turn',
    texts: ['Đang học', 'Chưa bắt đầu', 'Đã hoàn thành', 'Bị đình chỉ', 'Hết hạn', 'Tất cả'],
    columns: ['Môn học', 'Hình thức học', 'Kết quả', 'Trạng thái'],
  },
  { id: 'SM-02f', path: '/lnd/exam/me', columns: ['Kỳ thi', 'Nguồn', 'Thời gian mở thi', 'Điểm', 'Trạng thái'] },
  { id: 'SM-02g', path: '/lnd/certificates/me', texts: ['Đã đạt được', 'Gợi ý cho bạn'] },
  // Staging lúc khảo sát: "Không có lớp đang mở chỉ định học". Chỉ kiểm tra trang mở được và có ô tìm kiếm.
  { id: 'SM-03a', path: '/lnd/direct-manager/assign', textboxes: [/Nhập tên lớp học để tìm kiếm/] },
  {
    id: 'SM-03b', path: '/lnd/direct-manager/report',
    columns: ['Tên học viên', 'Đơn vị', 'Môn được gán'], buttons: ['Xuất dữ liệu', 'Chỉ định học'],
  },
  { id: 'SM-04a', path: '/lnd/dashboard/lecturer', texts: ['Môn phụ trách', 'Lớp đang dạy', 'Kỳ thi đang phụ trách'] },
  { id: 'SM-04b', path: '/lnd/classes/lecturer', textboxes: [/Nhập tên lớp học để tìm kiếm/] },
  { id: 'SM-04c', path: '/lnd/subjects/lecturer', textboxes: [/Nhập mã, tên môn học để tìm kiếm/] },
  {
    id: 'SM-04d', path: '/lnd/exam/lecturer',
    texts: ['Chờ thi', 'Đang mở thi', 'Hết thời gian mở thi', 'Đã kết thúc', 'Tất cả'],
  },
  // Khi tính năng Tổng quan người hướng dẫn ra mắt, dòng này sẽ fail: cập nhật text mong đợi.
  { id: 'SM-05a', path: '/lnd/mentor?tabId=0', texts: ['Chức năng đang phát triển'] },
  { id: 'SM-05b', path: '/lnd/mentor?tabId=1', texts: ['Sắp diễn ra', 'Đang diễn ra', 'Chờ đánh giá', 'Hoàn thành'] },
  { id: 'SM-05c', path: '/lnd/mentor?tabId=2', buttons: ['Thêm người hướng dẫn'] },
  {
    id: 'SM-06a', path: '/lnd/manager/list',
    columns: ['Mã', 'Tên', 'Hình thức học', 'Phiên bản mới nhất', 'Trạng thái'],
  },
  {
    id: 'SM-06b', path: '/lnd/class/manager',
    texts: ['Đang diễn ra', 'Chưa bắt đầu', 'Đã kết thúc', 'Đã hủy', 'Nháp', 'Tất cả'],
  },
  { id: 'SM-06c', path: '/lnd/learning-path/manager', texts: ['Tất cả', 'Nháp', 'Đang sử dụng', 'Ngưng sử dụng'] },
  // "Xuất dữ liệu" và "Tạo lượt học" ở trang này là text, không có role button.
  {
    id: 'SM-06d', path: '/lnd/manager/learning_turn',
    texts: ['Xuất dữ liệu', 'Tạo lượt học'], columns: ['Là lượt học cuối'],
  },
  { id: 'SM-06e', path: '/lnd/certificate', columns: ['Tên chứng nhận', 'Phân loại', 'Trạng thái'] },
  { id: 'SM-06f', path: '/lnd/exam/manager', columns: ['Mã', 'Tên', 'Thời gian làm bài (phút)'] },
  {
    id: 'SM-06g', path: '/lnd/exam/test/manager',
    texts: ['Chờ thi', 'Đang mở thi', 'Hết thời gian mở thi', 'Đã kết thúc', 'Tất cả'],
  },
  { id: 'SM-06h', path: '/lnd/lecturer/list', columns: ['Giảng viên', 'Chuyên môn'], buttons: ['Nhập dữ liệu'] },
  // Trang danh mục là cây, tiêu đề cột chỉ là text.
  { id: 'SM-06i', path: '/lnd/manager/categories', texts: ['Tên danh mục', 'Hiển thị đến đối tượng'] },
  { id: 'SM-06j', path: '/lnd/manager/rating', columns: ['Người tạo', 'Số sao', 'Nội dung', 'Loại'] },
  // Trang banner không dùng <table>, tiêu đề cột là text.
  { id: 'SM-06k', path: '/lnd/banner', texts: ['Thứ tự', 'Môn học', 'Ảnh banner', 'Trạng thái'] },
  {
    id: 'SM-07a', path: '/lnd/report/overview',
    texts: ['Tuần', 'Tháng', 'Quý', 'Năm', 'Lượt học mới', 'Môn học mới', 'Lớp học mới'],
  },
  { id: 'SM-07b', path: '/lnd/report/student', buttons: ['Xuất dữ liệu'] },
  { id: 'SM-07c', path: '/lnd/report/lecture', table: true },
  { id: 'SM-07d', path: '/lnd/report/subject', table: true },
  { id: 'SM-07e', path: '/lnd/report/certificate', table: true },
  { id: 'SM-08a', path: '/lnd/role/manager', columns: ['Đối tượng áp dụng', 'Trạng thái'] },
  // Nhãn thực tế là "Thông báo dành cho Quản lý trực tiếp". Không bấm lưu.
  { id: 'SM-08b', path: '/lnd/system/setting', texts: ['Thông báo dành cho Quản lý trực tiếp', 'Mẫu ghi chú của giảng viên'] },
  { id: 'SM-08c', path: '/lnd/setting/subject', columns: ['Tên nhóm'] },
  { id: 'SM-08d', path: '/lnd/setting/certificate', columns: ['Tên phân loại'] },
  { id: 'SM-08e', path: '/lnd/setting/location-class', columns: ['Tên phòng học'] },
  { id: 'SM-08f', path: '/lnd/auto-create-learning-turn', buttons: ['Xem nhật ký sinh lượt'] },
];

test.describe('LnD smoke chỉ đọc', () => {
  for (const item of PAGES) {
    test(`${item.id} ${item.path}`, { tag: ['@lnd', '@lnd-smoke'], annotation: [...checklist(
      `Mở ${item.path} và chờ tải xong`,
      'Kiểm tra URL đúng, không bị chuyển về trang đăng nhập/lỗi',
      'Kiểm tra text, cột và nút mong đợi',
      'Không có response HTTP 5xx',
    ), ...bugAnnotations({
      case: 'LND-' + item.id, severity: 'Major', data: item.path,
      expected: 'Đúng đường dẫn ' + (item.expectedPath || item.path) + ', không có HTTP 5xx. Hiển thị ' +
        [item.texts, item.columns, item.buttons, item.textboxes, item.table ? ['bảng'] : []].flat().filter(Boolean).join(', '),
    })] }, async ({ page }) => {
      const serverErrors = [];
      page.on('response', response => {
        if (response.status() >= 500) serverErrors.push(`${response.status()} ${response.url()}`);
      });

      await stepWithShot(page, 'Mở và kiểm tra URL ' + item.path, async () => {
        await gotoLnd(page, item.path);
        await expectStillInLnd(page);
        const expected = new URL(item.expectedPath || item.path, LND_BASE_URL);
        await expect(page).toHaveURL(url => url.pathname === expected.pathname
          && [...expected.searchParams].every(([key, value]) => url.searchParams.get(key) === value), { timeout: 20_000 });
      }, { role });
      await stepWithShot(page, 'Kiểm tra nội dung trang và phản hồi HTTP', async () => {
        const content = main(page);
        for (const text of item.texts || []) {
          await expect(content.getByText(text).first(), `Thấy "${text}"`).toBeVisible({ timeout: 20_000 });
        }
        for (const column of item.columns || []) {
          await expect(page.getByRole('columnheader', { name: column, exact: true }).first(), `Có cột "${column}"`)
            .toBeVisible({ timeout: 20_000 });
        }
        for (const name of item.buttons || []) {
          await expect(page.getByRole('button', { name, exact: true }).first(), `Có nút "${name}"`).toBeVisible({ timeout: 20_000 });
        }
        for (const name of item.textboxes || []) {
          await expect(page.getByRole('textbox', { name }).first(), `Có ô tìm kiếm ${name}`).toBeVisible({ timeout: 20_000 });
        }
        if (item.table) await expect(content.getByRole('table').first()).toBeVisible({ timeout: 20_000 });

        expect.soft(serverErrors, 'Không có response HTTP 5xx').toEqual([]);
      }, { role });
    });
  }

  // SM-09 (P2): chỉ đúng với tài khoản admin (thấy đủ các nhóm menu).
  const MENU = [
    { group: 'Học viên', link: 'Lượt học', path: '/lnd/me/learning_turn' },
    { group: 'Quản lý trực tiếp', link: 'Báo cáo nhân viên', path: '/lnd/direct-manager/report' },
    { group: 'Giảng viên', link: 'Tổng quan giảng viên', path: '/lnd/dashboard/lecturer' },
    { group: 'Người hướng dẫn', link: 'Người hướng dẫn', path: '/lnd/mentor' },
    { group: 'Quản lý đào tạo', link: 'Quản lý môn học', path: '/lnd/manager/list' },
    { group: 'Báo cáo', link: 'Báo cáo tổng quan', path: '/lnd/report/overview' },
    { group: 'Phân quyền', link: 'Phân quyền', path: '/lnd/role/manager' },
    { group: 'Thiết lập', link: 'Cấu hình chung', path: '/lnd/system/setting' },
  ];

  test('SM-09 Menu trái đủ nhóm và đi đúng URL', { tag: ['@lnd', '@lnd-smoke'], annotation: [...checklist(
    'Mở /lnd/dashboard và kiểm tra đủ 8 nhóm menu',
    'Bấm một mục mỗi nhóm và kiểm tra URL',
  ), ...bugAnnotations({
    case: 'LND-SM-09', severity: 'Major', data: '/lnd/dashboard',
    expected: 'Có đủ 8 nhóm menu, mỗi liên kết mở đúng trang tương ứng.',
  })] }, async ({ page }) => {
    const nav = await stepWithShot(page, 'Kiểm tra nhóm menu trên Dashboard', async () => {
      await gotoLnd(page, '/lnd/dashboard');
      const nav = page.getByRole('list').filter({ has: page.getByText('Quản lý đào tạo', { exact: true }) }).first();
      for (const { group } of MENU) {
        await expect(nav.getByText(group, { exact: false }).first(), `Có nhóm menu "${group}"`).toBeAttached();
      }
      return nav;
    }, { role });
    for (const { group, link, path } of MENU) {
      await stepWithShot(page, `${group} → ${link}`, async () => {
        await nav.hover();
        const target = nav.getByRole('link', { name: link, exact: true });
        if (!await target.isVisible()) {
          await nav.getByText(group, { exact: true }).first().click();
        }
        await target.click();
        await expect(page).toHaveURL(url => url.origin === LND_BASE_URL && url.pathname === path, { timeout: 20_000 });
        await main(page).waitFor();
      }, { role });
    }
  });
});
