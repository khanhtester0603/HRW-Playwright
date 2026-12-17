const { paths, main, text, button, labels, title } = require('./deploy-common');
const { programSearch, taskSearch, tabs, filters, pagination, empty } = require('./deploy-lists');

function reportByProgram(page) {
  const root = main(page);
  return {
    root,
    path: paths.reportByProgram,
    title: title(page, 'Báo cáo chương trình triển khai'),
    search: programSearch(root),
    filters: filters(root, ['Khoảng thời gian']),
    exportData: button(root, 'Xuất dữ liệu'),
    columns: labels(root.locator('.service-point-report-main-report-header'), ['Chương trình', 'Thời gian triển khai', 'Tình trạng', 'Độ ưu tiên',
      'Loại', 'Kênh áp dụng', 'Cửa hàng đã hoàn thành tất cả công việc']),
    programName: name => text(root, name),
    empty: empty(root),
    pagination: pagination(root),
  };
}

function reportByTask(page) {
  const root = main(page);
  return {
    root,
    path: paths.reportByTask,
    title: title(page, 'Báo cáo công việc triển khai'),
    tabs: tabs(root, ['Thuộc chương trình đang diễn ra', 'Đã kết thúc', 'Tất cả']),
    filters: filters(root, ['Thời gian bắt đầu']),
    search: taskSearch(root),
    exportData: button(root, 'Xuất dữ liệu'),
    columns: labels(root.locator('.deploy-implemented-task--header'), ['Công việc', 'Chương trình', 'Thời gian thực hiện', 'Người thực hiện', 'Trạng thái']),
    taskName: name => text(root, name),
    empty: empty(root),
    pagination: pagination(root),
  };
}

function reportByStore(page) {
  const root = main(page);
  const header = root.locator('.service-point-report-main-report-header');
  const group = name => header.locator('.have-group').filter({ has: text(page, name) });
  return {
    root,
    path: paths.reportByStore,
    title: title(page, 'Báo cáo công việc triển khai theo cửa hàng'),
    filters: filters(root, ['Tình trạng chương trình', 'Khoảng thời gian']),
    columns: labels(header, ['Cửa hàng', 'Số công việc được giao', 'Chưa hoàn thành', 'Đã hoàn thành']),
    pendingColumns: labels(group('Chưa hoàn thành'), ['Tổng', 'Còn hạn', 'Trễ hạn']),
    completedColumns: labels(group('Đã hoàn thành'), ['Tổng', 'Đúng hạn', 'Trễ hạn']),
    store: name => text(root.locator('.table-service-report-row'), name),
    empty: empty(root),
    pagination: pagination(root),
  };
}

function configuration(page) {
  const root = main(page);
  return {
    root,
    path: paths.config,
    title: title(page, 'Cấu hình chương trình triển khai'),
    sections: labels(root, ['Cấu hình chung', 'Loại chương trình', 'Kênh áp dụng',
      'Vị trí công việc thực hiện tại cửa hàng', 'Độ ưu tiên', 'Loại yêu cầu xử lý lại']),
    general: {
      allowEditingPending: root.getByText(/cho phép người thực hiện chỉnh sửa kết quả công việc khi ở trạng thái chờ duyệt/i),
      allowCrossStoreResults: text(root, 'Cho phép xem kết quả công việc giữa các cửa hàng.'),
      defaultDeadline: text(root, 'Thời gian lọc Hạn hoàn thành mặc định tại danh sách công việc'),
    },
    responsibleParty: text(root, 'Đối tượng phụ trách'),
    configuredValue: name => text(root, name),
    empty: empty(root),
  };
}

module.exports = { reportByProgram, reportByTask, reportByStore, configuration };
