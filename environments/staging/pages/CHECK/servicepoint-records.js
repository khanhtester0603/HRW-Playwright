const {
  paths, text, button, placeholder, field, labels, buttons, withCount, fileInput,
  visibleOption, pickerResult, dialog, menu, menuItem, region, localControl, detailLink, pageTitle, filterToggle,
} = require('./servicepoint-common');

function recordList(page, path, title, headerSelector, tabNames, columnNames, filterNames) {
  const filterPanel = page.locator('.hrv-drawer-open .service-point__drawerFilter__wrapper:visible')
    .filter({ has: button(page, 'Áp dụng') });
  const header = page.locator(headerSelector);
  return {
    path,
    title: pageTitle(page, title),
    tabs: Object.fromEntries(tabNames.map(name => [name, withCount(page, name)])),
    search: placeholder(page, 'Nhập tên phiếu để tìm kiếm...'),
    create: button(page, 'Tạo phiếu').and(page.locator('button:not([role="dialog"] *)')),
    exportData: button(page, 'Xuất dữ liệu'),
    pagination: page.getByText(/^\d+\s*-\s*\d+\s+trong số\s+[\d.,]+$/),
    appliedFilters: text(page, 'Bộ lọc đang áp dụng:'),
    resetFilters: text(page, 'Đặt lại'),
    empty: text(page, 'Không có kết quả'),
    columns: labels(header, columnNames),
    row: id => detailLink(page, path, id),
    filters: {
      toggle: filterToggle(page),
      root: filterPanel,
      close: filterPanel.locator('.service-point__drawerFilter-header .buttonClose'),
      fields: labels(filterPanel, filterNames),
      apply: button(filterPanel, 'Áp dụng'),
    },
  };
}

function checklistList(page) {
  const list = recordList(page, paths.checklist, 'Phiếu chấm điểm', 'main .sp-list-table-header',
    ['Cần chấm', 'Đã chấm', 'Chấm cho tôi', 'Chấm đơn vị của tôi', 'Đang theo dõi', 'Tất cả'],
    ['Phiếu chấm điểm', 'Đối tượng được chấm', 'Người chấm', 'Thời hạn chấm', 'Điểm'],
    ['Thời gian tạo', 'Thời hạn chấm', 'Thời gian thực chấm', 'Tình trạng chấm', 'Trạng thái hết hạn', 'Mẫu chấm điểm']);
  const root = dialog(page, 'Tạo phiếu chấm điểm');
  return {
    ...list,
    createDialog: {
      root,
      labels: labels(root, ['Loại đối tượng được chấm', 'Đối tượng được chấm điểm']),
      unit: root.locator('input[type="radio"][value="1"]'),
      employee: root.locator('input[type="radio"][value="2"]'),
      unitPicker: placeholder(root, 'Chọn đơn vị được chấm'),
      employeePicker: placeholder(root, 'Chọn nhân viên được chấm'),
      template: field(root, 'Mẫu chấm điểm'),
      templateOption: name => visibleOption(page, name),
      actions: buttons(root, ['Hủy', 'Tạo phiếu']),
    },
  };
}

function checklistDetail(page) {
  const actions = menu(page, 'Xóa').or(menu(page, 'Thay đổi ngày hết hạn'));
  const info = region(page, 'Thông tin phiếu', 'Lịch sử cập nhật phiếu');
  const results = region(page, 'Tổng điểm', 'Thông tin IP');
  const deleteDialog = region(page, 'Xóa phiếu chấm điểm', 'Đóng');
  const followersDialog = dialog(page, 'Người theo dõi');
  const deadline = dialog(page, 'Thay đổi ngày hết hạn');
  const grader = dialog(page, 'Thay đổi người chấm');
  return {
    title: name => text(page, name),
    menuToggle: page.locator('main .checklist-detail-header .buttonClose'),
    actions: Object.fromEntries(['Thay đổi ngày hết hạn', 'Thay đổi người chấm', 'Chỉnh sửa', 'Xóa']
      .map(name => [name, menuItem(actions, name)])),
    deleteDialog: { root: deleteDialog, actions: buttons(deleteDialog, ['Đóng', 'Xóa']) },
    deadlineDialog: {
      root: deadline,
      date: text(deadline, 'Chọn thời hạn'),
      actions: buttons(deadline, ['Đóng', 'Cập nhật']),
    },
    graderDialog: {
      root: grader,
      picker: placeholder(grader, 'Chọn nhân viên'),
      result: (name, code) => pickerResult(page, name, code),
      actions: buttons(grader, ['Đóng', 'Cập nhật']),
    },
    criterionTabs: Object.fromEntries(['Tất cả', 'Không đạt', 'Đạt'].map(name => [name, withCount(page, name)])),
    segmentTitle: name => text(page, name),
    segment: (title, criterion) => region(page, title, criterion),
    // Use the displayed point label to identify the smallest criterion card.
    criterion: (scope, name, pointLabel) => {
      const root = region(scope, name, pointLabel);
      return {
        root,
        title: text(root, name),
        points: text(root, pointLabel),
        guidance: text(root, 'Xem hướng dẫn chấm điểm'),
        passingEvidence: text(root, 'Bằng chứng đạt'),
        flags: labels(root, ['Điểm liệt trong phân đoạn', 'Điểm liệt toàn bộ phiếu', 'Cá nhân']),
      };
    },
    startGrading: button(page, 'Bắt đầu chấm điểm'),
    comments: text(page, 'Bình luận liên quan'),
    commentEditor: text(page, 'Viết bình luận'),
    results: labels(results, ['Tổng điểm', 'Người chấm điểm', 'Thời gian chấm', 'Thông tin IP', 'Thông tin vị trí']),
    infoTabs: labels(info, ['Thông tin phiếu', 'Lịch sử cập nhật phiếu']),
    infoFields: labels(
      region(page, 'Thông tin phiếu', 'Kỳ chấm điểm'),
      ['Trạng thái', 'Thời hạn chấm', 'Đối tượng được chấm', 'Người chấm điểm',
        'Kỳ chấm điểm', 'Mẫu chấm điểm', 'Loại chấm điểm', 'Mô tả', 'Hết hạn'],
    ),
    failedRecords: text(page, 'Số phiếu không đạt phát sinh'),
    followers: text(page, 'Người theo dõi'),
    editFollowers: page.locator('main .checklist-detail-box-info')
      .filter({ has: text(page, 'Người theo dõi') }).locator('.buttonClose:has(svg[viewBox="0 0 20 20"])'),
    followersDialog: {
      root: followersDialog,
      picker: placeholder(followersDialog, 'Chọn nhân viên'),
      result: (name, code) => pickerResult(page, name, code),
      actions: buttons(followersDialog, ['Đóng', 'Xác nhận']),
    },
  };
}

function evidenceDialog(page, title) {
  const root = dialog(page, title);
  return {
    root,
    upload: fileInput(root),
    description: placeholder(root, 'Nhập mô tả'),
    actions: buttons(root, ['Đóng', 'Xác nhận']),
  };
}

function gradingScreen(page) {
  const resume = dialog(page, 'Phiếu đang chấm');
  const fail = evidenceDialog(page, 'Bằng chứng không đạt');
  const summary = region(page, 'Đã chấm', 'Tổng điểm');
  const criteria = page.locator('main .detail-content-criterion-content');
  return {
    summary: labels(summary, ['Đã chấm', 'Tổng điểm']),
    criterion: (scope, name, controlLabel) => region(scope, name, controlLabel),
    criterionByName: name => criteria.filter({ has: text(page, name) }),
    actions: buttons(page, ['Hủy', 'Hoàn tất chấm điểm']),
    pass: criterion => criterion.locator('.point-check-achieved'),
    fail: criterion => criterion.locator('.point-check-not-achieved'),
    linearPoint: (criterion, point) => text(criterion, String(point)),
    enteredPoint: criterion => placeholder(criterion, 'Nhập'),
    pointSlider: criterion => criterion.locator('input[type="range"]'),
    standard: (criterion, name) => text(criterion, name),
    editEvidence: criterion => text(criterion, 'Chỉnh sửa'),
    passEvidence: evidenceDialog(page, 'Bằng chứng đạt'),
    failEvidence: {
      ...fail,
      suggestion: value => text(fail.root, value),
      classification: placeholder(fail.root, 'Chọn'),
      deadlineType: labels(fail.root, ['Khoảng thời gian', 'Ngày cố định']),
      duration: field(fail.root, 'Chọn khoảng thời gian'),
      option: name => visibleOption(page, name),
      violatorScope: labels(fail.root, ['Trong đơn vị', 'Trong công ty', 'Ngoài hệ thống']),
      violator: placeholder(fail.root, 'Chọn nhân viên'),
    },
    resumeDialog: { root: resume, actions: buttons(resume, ['Chấm lại từ đầu', 'Tiếp tục chấm']) },
  };
}

function violationList(page) {
  const list = recordList(page, paths.violations, 'Phiếu không đạt', 'main .sp-list_issue-main-table-header',
    ['Cần xử lý', 'Cần duyệt', 'Đơn vị của tôi', 'Tất cả'],
    ['Mã phiếu', 'Phiếu không đạt', 'Thời gian tạo', 'Bằng chứng', 'Đối tượng được chấm', 'Người xử lý',
      'Thời hạn xử lý', 'Kết quả xử lý', 'Ghi chú kết quả xử lý', 'Người duyệt', 'Trạng thái'],
    ['Thời hạn xử lý', 'Thời gian tạo', 'Trạng thái', 'Tình trạng trễ hạn', 'Mẫu chấm điểm', 'Nhóm tiêu chí']);
  const root = dialog(page, 'Tạo phiếu không đạt');
  return {
    ...list,
    rowCode: code => text(page, `#${code}`),
    createDialog: {
      root,
      labels: labels(root, ['Loại đối tượng được chấm', 'Chấm cho', 'Chọn thời hạn xử lý']),
      unit: root.locator('input[type="radio"][value="1"]'),
      employee: root.locator('input[type="radio"][value="2"]'),
      unitPicker: placeholder(root, 'Chọn đơn vị'),
      employeePicker: placeholder(root, 'Chọn nhân viên'),
      template: placeholder(root, 'Chọn mẫu'),
      criterion: placeholder(root, 'Chọn tiêu chí'),
      option: name => visibleOption(page, name),
      upload: fileInput(root),
      description: placeholder(root, 'Nhập mô tả'),
      actions: buttons(root, ['Đóng', 'Xác nhận']),
    },
  };
}

function gradingPeriodList(page) {
  const header = page.locator('main .ballot-violate-main-table-header');
  return {
    path: paths.gradingPeriod,
    title: pageTitle(page, 'Kỳ chấm điểm'),
    tabs: labels(page.locator('main .header-list-tab__item'), ['Đang mở', 'Đã hết hạn', 'Tất cả']),
    search: placeholder(page, 'Nhập tên kỳ chấm điểm để tìm kiếm'),
    create: button(page, 'Tạo kỳ'),
    filter: filterToggle(page),
    columns: labels(header, ['Kỳ chấm điểm', 'Mẫu chấm điểm', 'Đối tượng được chấm',
      'Loại chấm điểm', 'Người tạo', 'Tiến độ hoàn thành', 'Trạng thái']),
    row: id => detailLink(page, paths.gradingPeriod, id),
  };
}

function gradingPeriodDetail(page) {
  const main = page.locator('main');
  const summary = main.locator('.campaign-box-statistic');
  const actions = menu(page, 'Xóa kỳ');
  const deadline = dialog(page, 'Thay đổi ngày hết hạn');
  const issueDeadline = dialog(page, 'Thay đổi hạn xử lý phiếu không đạt');
  const remove = dialog(page, 'Xóa kỳ chấm điểm');
  return {
    title: name => text(main, name),
    menuToggle: main.locator('.ballot-violate-detail-header .buttonClose'),
    menu: Object.fromEntries(['Thay đổi ngày hết hạn', 'Thay đổi thời hạn xử lý phiếu không đạt', 'Xóa kỳ']
      .map(name => [name, text(actions, name)])),
    deadlineDialog: { root: deadline, actions: buttons(deadline, ['Đóng', 'Đồng ý']) },
    issueDeadlineDialog: {
      root: issueDeadline,
      deadlineTypes: labels(issueDeadline, ['Người chấm điểm tự thiết lập', 'Ngày cố định']),
      actions: buttons(issueDeadline, ['Đóng', 'Cập nhật']),
    },
    deleteDialog: { root: remove, actions: buttons(remove, ['Đóng', 'Xóa']) },
    summary: labels(summary, [
      'Thời hạn chấm', 'Tiến độ hoàn thành', 'Mẫu chấm điểm', 'Trạng thái',
    ]),
    status: name => text(summary, name),
    columns: labels(main.locator('.department-main-table-header'), [
      'Tên phiếu', 'Đối tượng được chấm', 'Người chấm', 'Điểm tổng',
    ]),
    checklist: id => detailLink(main, paths.checklist, id),
  };
}

function violationDetail(page) {
  const actions = menu(page, 'Đánh dấu không xử lý').or(menu(page, 'Chỉnh sửa').filter({ has: text(page, 'Xóa') }));
  const info = region(page, 'Thông tin phiếu', 'Điểm trừ');
  const store = region(page, 'Thông tin cửa hàng', 'Khu vực');
  const created = region(page, 'Đã tạo phiếu', 'Tiêu chí không đạt');
  const completed = page.locator('main .detail-content-left-box')
    .filter({ has: text(page, 'Đã xử lý phiếu') });
  const process = dialog(page, 'Xử lý phiếu');
  const processed = dialog(page, 'Hoàn tất xử lý');
  const reject = dialog(page, 'Từ chối kết quả xử lý');
  const approve = dialog(page, 'Xác nhận duyệt kết quả xử lý');
  const skip = dialog(page, 'Đánh dấu không xử lý');
  const edit = dialog(page, 'Chỉnh sửa phiếu không đạt');
  const remove = region(page, 'Xác nhận xóa phiếu không đạt', 'Đóng');
  const deadline = dialog(page, 'Thay đổi thời hạn hoàn tất');
  const assignee = dialog(page, 'Thay đổi người xử lý');
  const reviewer = dialog(page, 'Thay đổi người duyệt kết quả');
  const editInfo = label => page.locator('main .detail-info-item')
    .filter({ has: text(page, label) }).locator('.detail-info-item-action');
  const noDeduction = scope => localControl(scope, 'Không trừ điểm tiêu chí này', 'input[type="checkbox"]', 'input[@type="checkbox"]');
  return {
    breadcrumb: code => text(page, `Chi tiết phiếu #${code}`),
    title: name => text(page, name),
    menuToggle: page.locator('main .ballot-violate-detail-header .buttonClose'),
    menu: Object.fromEntries(['Đánh dấu không xử lý', 'Chỉnh sửa', 'Xóa']
      .map(name => [name, menuItem(actions, name)])),
    timeline: {
      created: labels(created, ['Đã tạo phiếu', 'Nội dung', 'Tiêu chí không đạt', 'Nhóm tiêu chí', 'Phân loại lỗi']),
      completed: {
        ...labels(completed, ['Đã xử lý phiếu', 'Mô tả', 'Trễ hạn']),
        'Kết quả xử lý': completed.getByText(/^Kết quả xử lý(?: lần \d+)?$/),
      },
      completedEvent: result => completed.filter({ has: text(page, result) }),
    },
    rejectedEvent: text(completed, 'Đã từ chối'),
    tabs: labels(page, ['Bình luận', 'Lịch sử cập nhật']),
    status: name => text(info, name),
    info: labels(info, ['Hạn duyệt', 'Thời hạn xử lý', 'Người xử lý', 'Người duyệt', 'Điểm trừ', 'Mẫu chấm điểm', 'Phiếu chấm điểm phát sinh']),
    store: labels(store, ['Tên cửa hàng', 'Địa chỉ', 'Cửa hàng trưởng', 'Số điện thoại', 'Khu vực']),
    actions: buttons(page, ['Xử lý phiếu', 'Xử lý lại', 'Từ chối', 'Duyệt']),
    editInfo: {
      deadline: editInfo('Thời hạn xử lý'),
      assignee: editInfo('Người xử lý'),
      reviewer: editInfo('Người duyệt'),
    },
    processDialog: {
      root: process,
      upload: fileInput(process),
      violatorScope: labels(process, ['Trong đơn vị', 'Trong công ty', 'Ngoài hệ thống']),
      violator: placeholder(process, 'Chọn nhân viên'),
      externalViolator: placeholder(process, 'Nhân viên vi phạm'),
      description: placeholder(process, 'Nhập mô tả'),
      actions: buttons(process, ['Đóng', 'Hoàn tất']),
    },
    processedDialog: { root: processed, acknowledge: button(processed, 'Đã hiểu') },
    rejectDialog: {
      root: reject,
      reason: reject.locator('textarea:visible'),
      actions: buttons(reject, ['Đóng', 'Từ chối kết quả xử lý']),
    },
    approveDialog: {
      root: approve,
      noDeduction: noDeduction(approve),
      actions: buttons(approve, ['Đóng', 'Duyệt']),
    },
    skipDialog: {
      root: skip,
      classification: skip.getByRole('combobox'),
      reasonOption: name => visibleOption(page, name),
      note: placeholder(skip, 'Nhập ghi chú'),
      noDeduction: noDeduction(skip),
      actions: buttons(skip, ['Đóng', 'Xác nhận']),
    },
    editDialog: {
      root: edit,
      upload: fileInput(edit),
      description: placeholder(edit, 'Nhập mô tả'),
      actions: buttons(edit, ['Đóng', 'Cập nhật']),
    },
    deleteDialog: { root: remove, actions: buttons(remove, ['Đóng', 'Xóa']) },
    deadlineDialog: {
      root: deadline,
      date: text(deadline, 'Chọn thời hạn hoàn tất'),
      addTime: text(deadline, 'Thêm thời gian'),
      actions: buttons(deadline, ['Đóng', 'Đồng ý']),
    },
    assigneeDialog: {
      root: assignee,
      picker: placeholder(assignee, 'Chọn nhân viên'),
      result: (name, code) => pickerResult(page, name, code),
      actions: buttons(assignee, ['Đóng', 'Đồng ý']),
    },
    reviewerDialog: {
      root: reviewer,
      picker: placeholder(reviewer, 'Chọn nhân viên'),
      result: (name, code) => pickerResult(page, name, code),
      actions: buttons(reviewer, ['Đóng', 'Đồng ý']),
    },
  };
}

module.exports = {
  checklistList, checklistDetail, gradingScreen, violationList, violationDetail,
  gradingPeriodList, gradingPeriodDetail,
};
