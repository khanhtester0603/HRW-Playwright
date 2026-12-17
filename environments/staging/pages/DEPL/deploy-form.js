const {
  paths, main, text, button, placeholder, labels, buttons, withCount, fileInput, editor, title, escapeRegex,
} = require('./deploy-common');
const { dialog, close, programDialogs } = require('./deploy-dialogs');
const pickerOption = (page, name) => page.getByRole('option', { name, exact: true })
  .or(page.locator('.hrv-popover:visible .t-s-item').filter({ has: text(page, name) }));
const employeeOption = (page, name) => {
  const items = page.locator('.t-s-item:visible');
  const label = text(page, name);
  return items.and(label).or(items.filter({ has: label }));
};
const storeCount = scope => scope.getByText(/^\d+\s*\/\s*\d+\s+cửa hàng$/i);
const storeName = (scope, nameOrCode) => scope.getByText(new RegExp('^' + escapeRegex(nameOrCode) + '(?:\\s+.*)?$'));

// Card controls render as icon-only spans. Use the SVG symbol to distinguish the actions.
function cardActions(root) {
  const controls = root.locator(':scope > .line-hover-functions .function-dragdrop-btn');
  const action = icon => controls.filter({ has: root.page().locator(`svg use[*|href="#next-icon-${icon}"]`) });
  return {
    remove: action('trash-solid'),
    duplicate: action('replica'),
    add: action('plus-background-solid'),
  };
}

function storePicker(page) {
  const root = dialog(page, 'Chọn cửa hàng áp dụng');
  const notification = dialog(page, 'Thiết lập người nhận thông báo');
  const filters = ['Vùng miền', 'Khu vực', 'Bao gồm cửa hàng chưa khai trương'];
  const store = nameOrCode => root.locator('.deployment-table-department-body .deployment-table-department-line')
    .filter({ has: storeName(page, nameOrCode) });
  return {
    root,
    search: placeholder(root, 'Tìm theo tên cửa hàng'),
    filters: labels(root, filters),
    filterToggle: text(root, 'Lọc theo'),
    columns: labels(root, ['Cửa hàng', 'Khu vực']),
    store,
    // The hrv wrapper intercepts clicks on the input. Use check({ force: true }).
    storeCheckbox: nameOrCode => store(nameOrCode).locator('input[type="checkbox"]'),
    selectAll: text(root, 'Chọn tất cả'),
    deselectAll: text(root, 'Bỏ chọn tất cả'),
    selected: withCount(root, 'Cửa hàng đã chọn'),
    clearSelected: root.getByText(/^X[oó][aá] tất cả$/),
    recipient: text(root, 'Đối tượng nhận thông báo khi chương trình được ban hành'),
    customizeRecipient: root.getByText(/^T[uù][yỳ] chỉnh$/),
    approve: button(root, 'Đồng ý'),
    close: close(root),
    notification: {
      root: notification,
      allStoreStaff: notification.getByText(/^Tất cả nhân viên(?: thuộc cửa hàng)?$/),
      customize: notification.getByText(/^T[uù][yỳ] chỉnh$/),
      position: name => pickerOption(page, name),
      approve: button(notification, 'Đồng ý'),
      close: close(notification),
    },
  };
}

function storeResultApproval(page, scope) {
  const root = dialog(page, 'Thiết lập người duyệt');
  return {
    title: text(scope, 'Duyệt kết quả của cửa hàng'),
    choices: {
      none: text(scope, 'Không bắt buộc duyệt kết quả'),
      parentUnit: text(scope, 'Duyệt bởi quản lý đơn vị cha của cửa hàng'),
      customize: scope.getByText(/^T[uù][yỳ] chỉnh$/),
    },
    edit: text(scope, 'Chỉnh sửa'),
    dialog: {
      root,
      // The heading provides a click target outside the dropdown.
      heading: text(root, 'Thiết lập người duyệt'),
      unassignedOnly: text(root, 'Chỉ hiển thị cửa hàng chưa có người duyệt'),
      notify: text(root, 'Gửi thông báo đến người duyệt khi trạng thái công việc được thay đổi'),
      assign: button(root, 'Gán người duyệt'),
      store: nameOrCode => storeName(root, nameOrCode),
      approver: name => employeeOption(page, name),
      search: placeholder(root, 'Nhập tên cửa hàng để tìm kiếm'),
      save: button(root, 'Xác nhận'),
      close: close(root),
    },
  };
}

function taskFields(page, root, name, subtask = false) {
  const fields = root.locator(':scope > div:not(:has(.task-line-container))');
  return {
    root,
    name,
    descriptionToggle: text(fields, 'Thêm mô tả'),
    description: fields.locator('textarea').or(editor(fields)),
    attach: fields.getByText(/^\+?\s*Thêm file đính kèm$/),
    upload: fileInput(fields.locator('.hrv-uploadfile--container')),
    assign: text(fields, 'Thêm người thực hiện'),
    assignees: labels(page.locator('.hrv-popover:visible'), ['Chỉ định 1 người thực hiện', 'Triển khai cho các cửa hàng']),
    employee: page.getByPlaceholder('Chọn nhân viên thực hiện', { exact: true }),
    employeeOption: value => employeeOption(page, value),
    stores: storeCount(fields),
    schedule: {
      title: text(fields, 'Thời gian thực hiện'),
      toggle: fields.locator('.hrv-date-time-picker-container'),
      withTime: text(page.locator('.hrv-date-time-picker:visible'), 'Thêm thời gian'),
      range: text(page.locator('.hrv-date-time-picker:visible'), 'Chọn khoảng ngày'),
      dates: page.getByPlaceholder(/^dd\/mm\/yyyy$/i).filter({ visible: true }),
    },
    completion: labels(fields, [
      'Chỉ cần nhấn nút xác nhận đã hoàn thành công việc',
      'Yêu cầu thêm file kết quả đính kèm',
      ...(!subtask ? ['Hoàn thành tất cả các công việc con'] : []),
    ]),
    ...(!subtask ? {
      addSubtask: text(fields, 'Thêm công việc con'),
      storeResultApproval: storeResultApproval(page, root.locator(':scope > .task-line-container-done-option')),
    } : {}),
  };
}

function importTasks(page) {
  const root = dialog(page, 'Nhập công việc từ file');
  return {
    root,
    template: root.getByText(/^Tải file mẫu(?:\s*\(.+\))?$/),
    file: fileInput(root),
    previewColumns: labels(root, ['Dòng', 'Loại', 'Tên', 'Thời gian', 'Thực hiện']),
    previewRow: name => root.getByRole('row').filter({ has: text(page, name) }),
    errorSummary: root.getByText(/^Có \d+\/\d+ dòng bị lỗi/),
    validSummary: root.getByText(/^Dữ liệu hợp lệ:/),
    downloadErrors: text(root, 'Tải file lỗi'),
    onlyErrors: text(root, 'Chỉ hiện dòng lỗi'),
    import: root.getByText(/^(?:(?:Nhập|Thay thế bằng) \d+ dòng|Nhập dữ liệu)$/),
    close: close(root),
    success: page.getByText(/^Đã nhập \d+ giai đoạn, \d+ công việc/),
    undo: text(page, 'Hoàn tác'),
  };
}

function programForm(page) {
  const root = main(page);
  const info = root.locator('.deployment-program-new__info');
  const taskList = root.locator('.deployment-program-new__task-list');
  const taskListActions = taskList.locator(':scope > .program-info-content > .program-info-content__item > .depl-task-list-footer');
  const taskCards = taskList.locator('.task-line-container:not(.task-line-container .task-line-container)');
  const datePicker = page.locator('.hrv-date-time-picker:visible');
  const name = placeholder(root, 'Nhập tên chương trình');
  const separatePosition = dialog(page, 'Thiết lập vị trí công việc xử lý tại cửa hàng');
  const recipients = dialog(page, 'Thêm người nhận thông báo');
  const taskInput = scope => placeholder(scope.locator(':scope > .task-line-container-input'), 'Nhập tên công việc');
  const roundLabel = number => info.getByText(new RegExp('^Vòng duyệt ' + number + '\\s*\\*?$'));
  return {
    root,
    path: paths.create,
    draftPath: paths.draft,
    updatePath: paths.update,
    createTitle: title(page, 'Tạo chương trình triển khai'),
    updateTitle: title(page, 'Chỉnh sửa chương trình triển khai'),
    information: {
      title: text(info, 'Thông tin chương trình'),
      name,
      startDate: info.locator('.box-time-start'),
      endDate: info.locator('.box-time-end'),
      startDateToggle: info.locator('.box-time-start .hrv-date-time-picker-container'),
      endDateToggle: info.locator('.box-time-end .hrv-date-time-picker-container'),
      dateInputs: page.getByPlaceholder(/^dd\/mm\/yyyy$/i).filter({ visible: true }),
      includeTime: text(datePicker, 'Thêm thời gian'),
      channels: text(info, 'Kênh áp dụng'),
      channel: name => text(info.locator('.channels-checked-list'), name),
      storeCount: storeCount(info),
      type: text(info, 'Loại chương trình'),
      priority: text(info, 'Độ ưu tiên'),
      option: name => pickerOption(page, name),
      employeeOption: name => employeeOption(page, name),
      content: editor(info),
      attach: button(info, 'Thêm file đính kèm'),
      upload: fileInput(info.locator('.hrv-uploadfile--container')),
      addRound: text(info, '+ Thêm vòng duyệt'),
      approval: text(info, 'Người duyệt chương trình'),
      approvalRound: number => {
        const label = roundLabel(number);
        const round = label.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " deploy-approve_round-item ")][1]');
        return {
          label,
          root: round,
          employee: placeholder(round, 'Chọn nhân viên'),
          remove: round.locator('.deploy-approve_round-item-btn_remove'),
        };
      },
      support: placeholder(info, 'Nhập mã, tên nhân viên để tìm kiếm'),
      sortSupport: text(info, 'Sắp xếp'),
      addSeparatePosition: text(info, '+ Thêm thiết lập riêng'),
      separatePosition: {
        root: separatePosition,
        fields: labels(separatePosition, ['Chọn cửa hàng', 'Chọn vị trí công việc xử lý']),
        add: button(separatePosition, 'Thêm'),
        close: close(separatePosition),
      },
      addRecipients: text(info, '+ Thêm người nhận thông báo'),
      recipients: {
        root: recipients,
        allCompany: text(recipients, 'Tất cả nhân viên công ty đều nhận thông báo này'),
        close: close(recipients),
        save: button(recipients, /^(?:Lưu|Đồng ý|Thêm)$/),
      },
    },
    storePicker: storePicker(page),
    tasks: {
      title: text(taskList, 'Danh sách công việc'),
      addStage: text(taskListActions, 'Thêm giai đoạn'),
      addTask: text(taskListActions, 'Thêm công việc'),
      import: text(taskListActions, 'Nhập từ file'),
      collapseAll: text(taskList, 'Thu gọn tất cả'),
      stage: index => {
        const card = taskList.locator('.line-segment-wrapper').nth(index);
        return { root: card, name: placeholder(card, 'Tên giai đoạn'), ...cardActions(card) };
      },
      task: index => {
        const card = taskCards.nth(index);
        return {
          ...taskFields(page, card, taskInput(card)),
          ...cardActions(card.locator('xpath=..')),
        };
      },
      subtask: (parentIndex, index) => {
        const parent = taskCards.nth(parentIndex);
        const card = parent.locator('.task-line-container').nth(index);
        return {
          ...taskFields(page, card, taskInput(card), true),
          ...cardActions(card.locator('xpath=..')),
        };
      },
      importDialog: importTasks(page),
    },
    actions: buttons(root, ['Hủy', 'Lưu nháp', 'Tạo', 'Cập nhật']),
    createDisabledStyle: button(root, 'Tạo').and(root.locator('.footer-deployment-program__button--disable')),
    createValidation: text(page, 'Giai đoạn, Công việc cần có đủ tên, người thực hiện, thời gian thực hiện, thiết lập người duyệt.'),
    deleteDraft: root.locator('.footer-deployment-btn-icon'),
    dialogs: programDialogs(page),
  };
}

module.exports = { programForm };
