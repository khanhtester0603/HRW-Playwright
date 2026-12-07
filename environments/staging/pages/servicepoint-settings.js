const {
  paths, text, labels, button, buttons, placeholder, field, withCount, fileInput,
  visibleOption, pickerResult, drawer, dialog, menu, menuItem, region, localControl, pageTitle, filterToggle,
} = require('./servicepoint-common');

const checkbox = (scope, label) => localControl(scope, label, 'input[type="checkbox"]', 'input[@type="checkbox"]');
const switchClass = 'button.hrv-switch';
const switchXPath = 'button[contains(concat(" ", normalize-space(@class), " "), " hrv-switch ")]';

// MUI repeats outlined-size-small. Find the form control by its own label and
// query its input inside that wrapper instead of following the label's ID.
function muiInput(scope, label) {
  return text(scope, label)
    .locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " MuiFormControl-root ")][1]')
    .locator('input:not([aria-hidden="true"])');
}

function templateList(page) {
  return {
    path: paths.templates,
    title: pageTitle(page, 'Mẫu chấm điểm'),
    search: placeholder(page, 'Nhập tên mẫu chấm điểm để tìm kiếm...'),
    create: button(page, 'Tạo mới'),
    filter: filterToggle(page),
    columns: labels(page, ['Tên mẫu chấm điểm', 'Thời gian tạo', 'Cập nhật lần cuối', 'Trạng thái']),
    row: name => text(page, name),
  };
}

const templateOptionNames = [
  'Cho phép chấm điểm chủ động',
  'Chỉ cho phép chấm điểm bằng ứng dụng Haraworks trên điện thoại',
  'Chọn sẵn giá trị “Đạt” khi bắt đầu chấm điểm',
  'Yêu cầu nhập bằng chứng lúc chọn giá trị “Đạt”',
  'Xác thực vị trí khi chấm điểm',
  'Giới hạn người phụ trách',
  'Người theo dõi phiếu mặc định',
  'Cho phép tạo nhanh phiếu không đạt',
  'Cho phép xử lý phiếu không đạt đã hết hạn',
];

function templateSettings(root, editing = false) {
  const settings = region(root, 'Quyền & hình thức chấm điểm', 'Xử lý phiếu không đạt');
  const switchFor = label => localControl(settings, label, switchClass, switchXPath);
  const fields = labels(settings, [
    'Mẫu chấm điểm áp dụng cho', 'Đối tượng được quyền chấm',
    'Đối tượng được quyền tạo phiếu không đạt', 'Thời hạn xử lý phiếu không đạt mặc định',
  ]);
  if (editing) {
    fields['Đối tượng được quyền chấm'] = settings.getByText(/^Đối tượng được quyền chấm(?: \*)?$/);
    fields['Đối tượng được quyền tạo phiếu không đạt'] = settings.getByText(/^Đối tượng được quyền tạo phiếu không đạt(?: \*)?$/);
  }
  return {
    root: settings,
    sections: labels(settings, ['Quyền & hình thức chấm điểm', 'Xử lý phiếu không đạt']),
    fields,
    options: labels(settings, templateOptionNames),
    switchFor,
  };
}

function templateDetail(page, name) {
  const root = drawer(page, name, 'Danh sách tiêu chí chấm điểm');
  const actions = menu(page, 'Trạng thái hoạt động').filter({ has: text(page, 'Nhân bản') });
  const statusDialog = dialog(page, 'Chuyển trạng thái');
  const deleteDialog = dialog(page, 'Xóa mẫu chấm điểm');
  return {
    root,
    title: text(root, name),
    status: name => text(root, name),
    navigation: labels(root.locator('.details-templates-navbar'), ['Danh sách tiêu chí chấm điểm', 'Thiết lập']),
    total: root.getByText(/^Tổng điểm tối đa:/),
    segmentTitle: name => text(root, name),
    segment: (title, criterion) => region(root, title, criterion),
    criterionTitle: (segment, name) => text(segment, name),
    settings: templateSettings(root),
    menuToggle: root.locator('.service-point__drawerFilter-header .buttonClose:has(svg[viewBox="0 0 16 4"])'),
    menu: {
      status: menuItem(actions, 'Trạng thái hoạt động').locator(switchClass),
      edit: menuItem(actions, 'Chỉnh sửa'),
      duplicate: menuItem(actions, 'Nhân bản'),
      delete: menuItem(actions, 'Xóa'),
    },
    statusDialog: { root: statusDialog, confirm: button(statusDialog, 'Xác nhận') },
    deleteDialog: { root: deleteDialog, actions: buttons(deleteDialog, ['Đóng', 'Xóa']) },
  };
}

// The caller supplies the selected segment/criterion or scale row for repeated
// controls. These accessors never open the form, which autosaves new drafts.
function templateForm(page, title = 'Tạo mẫu chấm điểm') {
  const root = drawer(page, title, 'Danh sách tiêu chí chấm điểm');
  const confirm = dialog(page, 'Tạo mẫu');
  return {
    root,
    title: text(root, title),
    name: placeholder(root, 'Nhập tên mẫu chấm điểm'),
    description: root.getByRole('textbox', { name: /^Editor editing area: main\./ }),
    autosave: text(root, 'Thời gian tự động lưu (ms), min = 2000'),
    total: root.getByText(/^Tổng điểm tối đa:/),
    addSegment: button(root, 'Thêm phân đoạn'),
    addCriterion: scope => button(scope, 'Thêm tiêu chí'),
    segmentTitle: name => text(root, name),
    segment: (title, criterion) => region(root, title, criterion),
    emptySegmentTitle: segment => text(segment, 'Tên phân đoạn (ví dụ: A. Chấm điểm bên ngoài cửa hàng)...'),
    segmentName: segment => segment.getByPlaceholder(/^Tên phân đoạn/),
    criterionTitle: (segment, name) => text(segment, name),
    settings: templateSettings(root, true),
    subjectType: root.locator('input[type="radio"][value="1"], input[type="radio"][value="2"]'),
    durationUnit: muiInput(root, 'Giờ/Phút *'),
    actions: buttons(root, ['Xóa', 'Lưu nháp', 'Tạo mẫu', 'Cập nhật']),
    confirm: { root: confirm, actions: buttons(confirm, ['Đóng', 'Xác nhận']) },
    validation: labels(root, ['Vui lòng nhập tên mẫu chấm điểm', 'Vui lòng nhập nhập tên phân đoạn', 'Vui lòng nhập tiêu chí']),
  };
}

function templateCriterion(page, root) {
  const commonIssues = region(root, 'Phân loại lỗi', 'Thêm lỗi thường gặp');
  const suggestions = region(root, 'Nội dung lỗi gợi ý', 'Thêm lỗi');
  return {
    root,
    name: placeholder(root, 'Nhập tiêu chí'),
    group: muiInput(root, 'Nhóm tiêu chí'),
    type: muiInput(root, 'Kiểu chấm'),
    option: name => visibleOption(page, name),
    point: muiInput(root, 'Điểm'),
    scale: muiInput(root, 'Thang điểm'),
    scalePassed: row => checkbox(row, 'Đạt'),
    inputPointLabels: labels(root, ['Tối thiểu', 'Điểm đạt', 'Tối đa']),
    maximumStandardPoint: muiInput(root, 'Điểm tối đa *'),
    minimumPassingStandardPoint: muiInput(root, 'Điểm tối thiểu đạt *'),
    standardPoint: row => placeholder(row, 'Nhập'),
    standardDescription: row => placeholder(row, 'Ví dụ: Đèn bật sáng đầy đủ/không cháy bóng, mặt bảng sạch sẽ không bám bụi/mạng nhện.'),
    addStandard: button(root, 'Thêm thang điểm'),
    upload: fileInput(root),
    attachment: button(root, 'Thêm tệp đính kèm'),
    guidance: button(root, 'Thêm hướng dẫn'),
    settings: text(root, 'Thiết lập'),
    options: {
      critical: checkbox(root, 'Tiêu chí xét điểm liệt'),
      personal: checkbox(root, 'Vi phạm thuộc cá nhân'),
      classify: checkbox(root, 'Phân loại lỗi'),
      suggestDescription: checkbox(root, 'Nội dung lỗi gợi ý'),
      passingEvidence: checkbox(root, 'Thêm bằng chứng lúc chọn giá trị “Đạt"'),
      noViolation: checkbox(root, 'Không tạo phiếu không đạt'),
      noProcessing: checkbox(root, 'Không cần xử lý phiếu không đạt'),
    },
    criticalSegment: root.locator('input[value="is_critical"]'),
    criticalRecord: root.locator('input[value="is_All_critical"]'),
    commonIssues: {
      add: button(root, 'Thêm lỗi thường gặp'),
      names: placeholder(commonIssues, 'Nhập tên lỗi...'),
    },
    suggestions: {
      add: button(root, 'Thêm lỗi'),
      names: placeholder(suggestions, 'Nhập tên lỗi...'),
    },
    requireEvidence: text(root, 'Bắt buộc nhập mô tả và hình ảnh'),
  };
}

function scheduleList(page) {
  return {
    path: paths.schedules,
    title: pageTitle(page, 'Lịch sinh kỳ chấm điểm')
      .or(text(page.locator('.hrv-header-breadcrumb'), 'Danh sách lịch sinh kỳ chấm điểm')),
    search: placeholder(page, 'Nhập tên lịch để tìm kiếm...'),
    create: page.locator('main div.hrv-btn-primary').filter({ has: text(page, 'Tạo lịch') }),
    filter: filterToggle(page),
    columns: labels(page.locator('main .table-advance__header'), ['Tên lịch', 'Mẫu chấm điểm', 'Đối tượng được chấm', 'Loại chấm điểm',
      'Chu kỳ lặp lại', 'Thời gian tạo', 'Cập nhật lần cuối', 'Trạng thái']),
    row: name => text(page.locator('main .table-advance__body__row'), name),
  };
}

function scheduleDetail(page, name) {
  const root = drawer(page, name, 'Thời gian kỳ chấm điểm được tạo');
  const actions = menu(page, 'Trạng thái hoạt động').filter({ has: text(page, 'Nhân bản') });
  const remove = region(page, 'Bạn có chắc chắn muốn xóa lịch này?', 'Đồng ý');
  const extraPeriod = dialog(page, 'Tạo kỳ chấm điểm bổ sung');
  return {
    root,
    title: text(root, name),
    fields: labels(root, ['Loại đối tượng được chấm - Loại chấm điểm', 'Mẫu chấm điểm',
      'Thời gian kỳ chấm điểm được tạo', 'Đơn vị', 'Người chấm']),
    start: root.getByText(/^Ngày bắt đầu:/),
    deadline: root.getByText(/^Thời hạn chấm:/),
    status: name => text(root, name),
    units: withCount(root, 'Đơn vị được chấm'),
    unitSearch: placeholder(root, 'Nhập tên đơn vị'),
    unitRow: name => text(root, name),
    menuToggle: root.locator('.btn-more-detail-service'),
    menu: {
      status: localControl(actions, 'Trạng thái hoạt động', switchClass, switchXPath),
      extraPeriod: text(actions, 'Tạo kỳ chấm điểm bổ sung'),
      edit: text(actions, 'Chỉnh sửa'),
      duplicate: text(actions, 'Nhân bản'),
      delete: text(actions, 'Xoá'),
    },
    deleteDialog: { root: remove, actions: buttons(remove, ['Đóng', 'Đồng ý']) },
    extraPeriodDialog: {
      root: extraPeriod,
      name: placeholder(extraPeriod, 'Vui lòng nhập tên kỳ chấm điểm'),
      duration: extraPeriod.getByRole('spinbutton'),
      durationUnit: extraPeriod.getByRole('combobox'),
      actions: buttons(extraPeriod, ['Đóng', 'Tạo kỳ']),
    },
  };
}

function scheduleForm(page, title = 'Tạo lịch', period = false) {
  const root = drawer(page, title, 'Danh sách chấm điểm');
  const nameLabel = period ? 'Tên kỳ' : 'Tên lịch';
  const basic = region(root, nameLabel, 'Thời hạn xử lý phiếu không đạt');
  const assignment = region(root, 'Thiết lập đơn vị được chấm', 'Thêm đơn vị');
  const cycle = region(root, 'Thiết lập chu kỳ', 'Thời hạn của một kỳ');
  const addUnit = dialog(page, 'Thêm đơn vị được chấm điểm');
  const repeat = menu(page, 'Chu kỳ lặp lại');
  const confirm = dialog(page, 'Thông báo').filter({
    hasText: period ? /Bạn có chắc chắn muốn tạo\s+kỳ chấm điểm/ : /Bạn có chắc chắn muốn tạo\s+lịch/,
  });
  return {
    root,
    steps: labels(root.locator('ol, ul'), ['Thông tin cơ bản', 'Danh sách chấm điểm', 'Chu kỳ']),
    basic: {
      name: muiInput(basic, nameLabel),
      subjectType: field(basic, 'Đối tượng được chấm'),
      template: field(basic, 'Mẫu chấm điểm'),
      gradingTypes: labels(basic, ['Kiểm tra theo kỳ', 'Tự đánh giá']),
      deadlineTypes: labels(basic, ['Người chấm điểm tự thiết lập', 'Là ngày cố định, tính từ thời gian sinh kỳ']),
    },
    assignments: {
      title: text(assignment, 'Thiết lập đơn vị được chấm'),
      search: placeholder(root, 'Nhập tên đơn vị để tìm kiếm'),
      grader: placeholder(root, 'Người chấm'),
      add: button(root, 'Thêm đơn vị'),
      unit: name => text(root, name),
      selectUnit: name => checkbox(root, name),
    },
    addUnitDialog: {
      root: addUnit,
      unit: placeholder(addUnit, 'Đơn vị'),
      grader: placeholder(addUnit, 'Người chấm'),
      result: (name, code) => pickerResult(page, name, code),
      actions: buttons(addUnit, ['Hủy', 'Lưu']),
    },
    cycle: {
      root: cycle,
      fields: labels(cycle, ['Ngày bắt đầu', 'Lặp lịch', 'Thời gian tạo lịch', 'Thời hạn của một kỳ']),
      addTime: button(cycle, '+ Thêm giờ'),
      time: time => text(cycle, time),
      duration: cycle.getByRole('spinbutton'),
    },
    repeat: {
      root: repeat,
      frequency: field(repeat, 'Chu kỳ lặp lại'),
      day: day => text(repeat, String(day)),
      actions: buttons(repeat, ['Huỷ', 'Xác nhận']),
    },
    option: name => visibleOption(page, name),
    actions: { ...buttons(root, ['Tiếp tục', period ? 'Tạo kỳ' : 'Tạo lịch']), 'Trở về': text(root, 'Trở về') },
    confirm: { root: confirm, actions: buttons(confirm, ['Đóng', 'Đồng ý']) },
  };
}

const permissionAnchors = {
  'Phiếu chấm điểm': 'Chỉnh sửa kết quả chấm',
  'Phiếu không đạt': 'Xóa phiếu tạo thủ công',
  'Quản lý': 'Lịch sinh kỳ',
  'Xem báo cáo': 'Báo cáo Tổng quan',
  'Nhận báo cáo tổng hợp hàng ngày': 'Tất cả đơn vị',
};

function permissionDrawer(page, title) {
  const root = drawer(page, title, 'Quyền truy cập');
  const group = name => region(root, name, permissionAnchors[name]);
  return {
    root,
    tabs: labels(root, ['Quyền truy cập', 'Đối tượng áp dụng']),
    name: placeholder(root, 'Tên nhóm quyền'),
    description: placeholder(root, 'Mô tả'),
    status: text(root, 'Đang hoạt động'),
    statusSwitch: localControl(root, 'Đang hoạt động', switchClass, switchXPath),
    groups: labels(root, Object.keys(permissionAnchors)),
    group,
    selectAll: name => button(group(name), 'Chọn tất cả'),
    permission: (name, label) => checkbox(group(name), label),
    addObject: button(root, 'Thêm đối tượng'),
    object: name => text(root, name),
    actions: buttons(root, ['Hủy', 'Tạo', 'Lưu']),
  };
}

function permissionsPage(page) {
  const add = dialog(page, 'Thêm đối tượng');
  const remove = dialog(page, 'Xóa nhóm quyền');
  const rows = page.locator('main .permission-list-table_body-row');
  return {
    path: paths.permissions,
    title: pageTitle(page, 'Phân quyền'),
    search: placeholder(page, 'Nhập tên nhóm quyền để tìm kiếm...'),
    create: button(page, 'Tạo nhóm quyền').and(page.locator('button:not([role="dialog"] *)')),
    columns: labels(page, ['Nhóm quyền', 'Mô tả', 'Người cập nhật', 'Ngày cập nhật', 'Trạng thái']),
    row: name => text(rows, name),
    rowMenuToggle: name => rows.filter({ has: text(page, name) }).locator('.buttonClose:has(svg[viewBox="0 0 16 4"])'),
    details: permissionDrawer(page, 'Chi tiết nhóm quyền'),
    form: permissionDrawer(page, 'Tạo nhóm quyền'),
    addObjectDialog: {
      root: add,
      picker: placeholder(add, 'Chọn đối tượng áp dụng nhóm quyền'),
      result: (name, code) => pickerResult(page, name, code),
      actions: buttons(add, ['Hủy', 'Thêm']),
    },
    deleteDialog: { root: remove, actions: buttons(remove, ['Hủy', 'Xóa']) },
  };
}

module.exports = {
  templateList, templateDetail, templateForm, templateCriterion,
  scheduleList, scheduleDetail, scheduleForm,
  gradingPeriodForm: page => scheduleForm(page, 'Tạo kỳ', true),
  permissionsPage,
};
