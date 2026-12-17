const {
  paths, main, text, button, labels, buttons, withCount, link, fileInput, title, escapeRegex,
} = require('./deploy-common');
const { programDialogs, taskDialogs } = require('./deploy-dialogs');

const programActionNames = ['Chỉnh sửa', 'Xuất dữ liệu công việc', 'Nhân bản',
  'Điều chỉnh thời gian kết thúc', 'Xem báo cáo triển khai', 'Tải kết quả công việc CH',
  'Chia sẻ hình ảnh kết quả công việc'];

function programDetail(page) {
  const root = main(page);
  const menuItems = page.locator('.hrv-popover-inner .hrv-dropdown-menu-item:visible');
  const menu = page.locator('.hrv-popover:visible').filter({
    has: menuItems.filter({ hasText: /^Nhân bản$/ }),
  });
  const items = menu.locator('.hrv-popover-inner .hrv-dropdown-menu-item:visible');
  return {
    root,
    path: paths.program,
    breadcrumb: title(page, 'Chi tiết chương trình'),
    title: name => text(root, name).and(root.locator('.deployment-detail--name')),
    menuToggle: root.locator('span.btn-more-detail'),
    menu: {
      root: menu,
      ...Object.fromEntries(programActionNames.map(name => [
        name, items.filter({ hasText: new RegExp('^' + escapeRegex(name) + '$') }),
      ])),
      delete: items.filter({ hasText: /^X[oó][aá]$/ }),
    },
    overview: {
      ...labels(root, ['Kênh áp dụng', 'Nội dung']),
      time: root.getByText(/^Thời gian triển khai:?$/),
      owner: root.getByText(/^(?:Người )?chịu trách nhiệm chính:?$/i),
      type: root.getByText(/^Loại(?: chương trình)?:?$/),
      priority: root.getByText(/^Độ ưu tiên:?$/),
    },
    pending: root.getByText(/^Chương trình đang chờ duyệt bởi/),
    rejected: root.getByText(/^Chương trình bị từ chối vào lúc/),
    acknowledged: root.getByText(/^Bạn đã xác nhận hiểu rõ chương trình triển khai lúc/),
    actions: buttons(root, ['Từ chối', 'Duyệt', 'Ban hành chương trình', 'Xác nhận đã hiểu rõ']),
    taskSection: withCount(root, 'Các công việc cần thực hiện'),
    taskColumns: labels(root.locator('.task-table-header'), ['Công việc', 'Người thực hiện', 'Trạng thái']),
    task: (programId, taskId, subtaskId) => link(root, paths.task(programId, taskId, subtaskId)),
    taskName: name => text(root, name).and(root.locator('.task-table-body__task__name')),
    panels: labels(root, ['Liên hệ hỗ trợ giải đáp thắc mắc', 'Thông tin chương trình',
      'Thông tin người tạo', 'Người nhận thông báo về chương trình', 'Thống kê số lượng đọc, hiểu',
      'Lịch sử cập nhật', 'Bình luận']),
    readStatistics: labels(root, ['Nhân viên thuộc cửa hàng áp dụng', 'Quản lý thuộc cửa hàng áp dụng',
      'Người nhận thông báo']),
    approvalRound: number => withCount(root, 'Vòng duyệt ' + number),
    dialogs: programDialogs(page),
  };
}

function resultDetails(root, uploadArea = root) {
  return {
    root,
    fields: labels(root, ['Cửa hàng', 'Người thực hiện', 'Người duyệt', 'Hạn hoàn thành',
      'Cách thức hoàn thành', 'Chương trình', 'Kết quả', 'Ghi chú', 'Bình luận', 'Lịch sử cập nhật kết quả']),
    actions: buttons(root, ['Duyệt', 'Hoàn thành', 'Từ chối', 'Yêu cầu xử lý lại']),
    complete: button(root, 'Đánh dấu hoàn thành'),
    resultFile: root.getByText(/^\+?\s*Thêm file kết quả$/),
    upload: fileInput(uploadArea.locator('.hrv-uploadfile--container')),
  };
}

function storeTaskResult(page) {
  const root = page.locator('.deployment-result-detail-drawer').filter({ visible: true });
  return {
    ...resultDetails(root),
    close: root.locator('.depl_drawer_task-header-icon'),
    method: text(root, 'Cách thức hoàn thành công việc:'),
    dialogs: taskDialogs(page),
  };
}

function taskPopup(page) {
  const root = page.locator('.task-drawer-container').filter({ visible: true });
  const resultArea = root.locator('.task-drawer-body__result');
  const resultList = page.locator('.deployment-result-drawer').filter({ visible: true });
  return {
    ...resultDetails(root, resultArea),
    complete: root.locator('.task-drawer-body__completed-btn'),
    path: paths.task,
    title: name => text(root, name).and(root.locator('.task-drawer-body__name')),
    parentTitle: name => root.locator('.task-drawer-body__name-parent')
      .filter({ hasText: new RegExp('^' + escapeRegex(name) + '\\s*>>$') }),
    close: root.locator('.task-drawer-header__close'),
    overview: labels(root, ['Thời gian thực hiện', 'Trạng thái', 'Mô tả', 'Liên hệ hỗ trợ giải đáp thắc mắc']),
    guidance: {
      quick: root.getByText(/Nhấn nút bên dưới để xác nhận công việc đã được thực hiện/),
      attachFile: root.getByText(/Vui lòng đính kèm file kết quả để hoàn thành công việc này/),
      allSubtasks: root.getByText(/Công việc này sẽ được hoàn thành nếu tất cả các công việc con được hoàn thành/),
      store: root.getByText(/Công việc này yêu cầu cửa hàng đính kèm kết quả và đánh dấu hoàn thành/),
      completed: root.getByText(/^Công việc đã được thực hiện vào/),
    },
    subtaskName: name => text(root, name),
    storeResults: {
      area: resultArea,
      summary: resultArea.getByText(/^\d+\/\d+ cửa hàng đã hoàn thành công việc này\. Xem chi tiết$/),
      view: text(resultArea, 'Xem chi tiết'),
      root: resultList,
      close: resultList.locator('.deployment-result-drawer__header-close'),
      tabs: labels(resultList.locator('.deployment-result-drawer__tabs'), ['Tất cả', 'Chờ duyệt']),
      columns: labels(resultList.locator('.deployment-result-drawer__table'), [
        'Cửa hàng', 'Kết quả', 'Ghi chú', 'Người thực hiện', 'Người duyệt', 'Trạng thái',
      ]),
      store: name => text(resultList, name),
      detail: storeTaskResult(page),
    },
    dialogs: taskDialogs(page),
  };
}

module.exports = { programDetail, taskPopup, storeTaskResult };
