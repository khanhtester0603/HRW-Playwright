const { paths, text, labels, button, buttons, placeholder, dateRange, ownText, region, pageTitle } = require('./servicepoint-common');

function reportTable(page, path, title, columnNames) {
  const header = region(page, columnNames[0], columnNames.at(-1));
  const filters = region(page, 'Bộ lọc đang áp dụng:', 'Đặt lại');
  return {
    path,
    title: pageTitle(page, title),
    exportData: button(page, 'Xuất dữ liệu'),
    filters: {
      root: filters,
      date: dateRange(filters),
      reset: text(filters, 'Đặt lại'),
    },
    columns: labels(header, columnNames),
  };
}

function overviewReport(page) {
  const filters = region(page, 'Mẫu chấm điểm', 'Đơn vị');
  const sections = page.locator('main .report-overall-assignType');
  const byType = sections.filter({ has: text(page, 'Thống kê phiếu chấm điểm theo loại') });
  const rankings = sections.filter({ has: text(page, 'Thống kê theo thứ hạng') });
  const tabs = section => labels(section.locator('.header-list-tab'), ['Đơn vị', 'Nhân viên']);
  const byTypeTabs = tabs(byType);
  const rankingTabs = tabs(rankings);
  const calendar = page.locator('.DayPicker:visible');
  return {
    path: paths.overview,
    title: pageTitle(page, 'Báo cáo vận hành tổng quan'),
    filters: labels(filters, ['Mẫu chấm điểm', 'Đơn vị']),
    period: page.getByText(/^Thời gian lọc dữ liệu:/),
    timeTabs: labels(page, ['Tuần', 'Tháng', 'Quý', 'Tuỳ chỉnh']),
    templatePicker: filters.getByRole('combobox', { name: 'Mẫu chấm điểm', exact: true }),
    calendar: {
      root: calendar,
      day: label => calendar.getByRole('gridcell', { name: label, exact: true }),
      month: buttons(calendar, ['Previous Month', 'Next Month']),
    },
    summary: labels(page, ['Số phiếu chấm điểm được tạo', 'Số phiếu không đạt phát sinh']),
    byType: {
      title: text(byType, 'Thống kê phiếu chấm điểm theo loại'),
      unit: byTypeTabs['Đơn vị'],
      employee: byTypeTabs['Nhân viên'],
      charts: labels(byType, ['Kiểm tra theo kỳ', 'Chấm điểm chủ động', 'Tự đánh giá']),
    },
    rankings: {
      title: text(rankings, 'Thống kê theo thứ hạng'),
      unit: rankingTabs['Đơn vị'],
      employee: rankingTabs['Nhân viên'],
      panels: labels(rankings, ['10 đơn vị có điểm dịch vụ cao nhất', 'Các đơn vị cần cải thiện', '10 tiêu chí thường vi phạm']),
    },
  };
}

function qualityReport(page) {
  const report = reportTable(page, paths.quality, 'Báo cáo chất lượng dịch vụ', [
    'Đối tượng được chấm', 'Số phiếu đã chấm', 'Số phiếu hết hạn', 'Điểm trung bình',
    'Số phiếu không đạt phát sinh', 'Tổng số điểm trừ',
  ]);
  const issueHeader = region(page, 'Số phiếu không đạt phát sinh', 'Chưa hoàn tất');
  report.filters.subjectType = text(report.filters.root, 'Loại đối tượng');
  report.issueColumns = labels(issueHeader, ['Tổng', 'Đã hoàn tất', 'Chưa hoàn tất']);
  return report;
}

function performanceReport(page) {
  return reportTable(page, paths.performance, 'Báo cáo hiệu suất nhân viên chấm điểm', [
    'Nhân viên', 'Phiếu chấm điểm đã hoàn tất', 'Phiếu chấm điểm chưa hoàn tất', 'Còn hạn', 'Hết hạn',
    'Phiếu không đạt đã tạo', 'Phiếu không đạt đã duyệt', 'Đúng hạn', 'Trễ hạn',
  ]);
}

function myUnitReport(page) {
  const filters = region(page, 'Thời gian', 'Lọc theo mẫu');
  return {
    path: paths.myUnit,
    title: pageTitle(page, 'Báo cáo Đơn vị của tôi'),
    filters: {
      root: filters,
      unit: placeholder(filters, 'Chọn đơn vị'),
      date: dateRange(filters),
      gradingType: text(filters, 'Lọc theo loại chấm điểm'),
      template: text(filters, 'Lọc theo mẫu'),
    },
    panels: labels(page, ['A. Báo cáo về điểm dịch vụ', 'Điểm trung bình của đơn vị',
      'Điểm trung bình trong 6 tháng gần nhất', 'Điểm trung bình trên toàn quốc',
      'B. Thống kê về phiếu không đạt', 'Tỷ lệ phân bổ theo tình trạng xử lý',
      'Số điểm trừ', 'Top 5 tiêu chí phát sinh lỗi']),
  };
}

function employeeViolationsReport(page) {
  return {
    ...reportTable(page, paths.employeeViolations, 'Báo cáo nhân viên vi phạm', [
      'Nhân viên', 'Đơn vị', 'Mẫu chấm điểm', 'Tiêu chí', 'Số lần vi phạm', 'Số điểm bị trừ',
    ]),
    search: placeholder(page, 'Nhập tên, mã nhân viên để tìm kiếm...'),
    empty: text(page, 'Không có kết quả'),
  };
}

function configPage(page) {
  const headers = page.locator('main .config-sp-item-header');
  const title = name => ownText(headers, name);
  const section = name => page.locator('main .config-sp-item')
    .filter({ has: page.locator('.config-sp-item-header').filter({ has: ownText(page, name) }) });
  const sectionNames = [
    'VTCV xử lý phiếu không đạt tại đơn vị', 'Nền tảng xử lý phiếu không đạt', 'Duyệt nhắc nhở',
    'Phạm vi chọn nhân viên vi phạm', 'Quyền xóa phiếu không đạt', 'Danh sách các nhóm tiêu chí',
    'Phân loại lý do không thực hiện phiếu không đạt', 'Thời hạn duyệt phiếu không đạt',
  ];
  return {
    path: paths.config,
    title: pageTitle(page, 'Cấu hình'),
    sections: Object.fromEntries(sectionNames.map(name => [name, title(name)])),
    settings: labels(page, [
      'Ưu tiên nhân viên đang trong ca',
      'Chỉ cho phép xử lý phiếu không đạt bằng ứng dụng Haraworks trên điện thoại',
      'Cho phép xử lý phiếu trên cả ứng dụng và website', 'Cho phép duyệt nhắc nhở', 'Đơn vị phát sinh phiếu',
      'Trong công ty', 'Ngoài hệ thống', 'Có thời hạn',
    ]),
    edit: name => button(section(name), 'Chỉnh sửa'),
    editActions: name => buttons(section(name), ['Hủy', 'Lưu']),
    addPosition: button(section('VTCV xử lý phiếu không đạt tại đơn vị'), 'Thêm vị trí'),
    addCriterionGroup: button(section('Danh sách các nhóm tiêu chí'), 'Thêm nhóm tiêu chí'),
    addSkipReason: button(section('Phân loại lý do không thực hiện phiếu không đạt'), 'Thêm lý do'),
    switchFor: name => section(name).locator('button.hrv-switch'),
    approvalDuration: section('Thời hạn duyệt phiếu không đạt').locator('input[type="number"]'),
  };
}

const criteriaReportBlocked = page => text(page.frameLocator('main iframe'), 'Bạn không có quyền xem báo cáo này');

module.exports = {
  overviewReport, qualityReport, performanceReport, myUnitReport, employeeViolationsReport,
  configPage, criteriaReportBlocked,
};
