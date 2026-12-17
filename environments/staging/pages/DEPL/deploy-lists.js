const {
  paths, main, text, button, labels, withCount, title, link, escapeRegex,
} = require('./deploy-common');
const { taskDialogs } = require('./deploy-dialogs');

const programSearch = root => root.getByPlaceholder('Nhập tên chương trình hoặc mô tả', { exact: true });
const taskSearch = root => root.getByPlaceholder('Nhập tên công việc để tìm kiếm', { exact: true });
const dateRange = root => root.getByText(/^\d{2}\/\d{2}\/\d{4}\s*-\s*\d{2}\/\d{2}\/\d{4}$/);
const tabs = (root, names) => labels(root.locator('.tabs-custom-wrapper-items, .ticket-tabs__header__tabs'), names);
const pagination = root => root.getByText(/^\d+\s*-\s*\d+\s+trong số(?:\s+[\d.,]+)?$/);
const empty = root => root.getByText(/^(?:Không có (?:dữ liệu|kết quả)|Không tìm thấy|Danh sách trống)/i);

function filters(root, names) {
  const applied = root.locator('.rc-candidate-filter__tags, .Lnd__filter__container');
  const panel = root.page().locator('.hrv-drawer-open.filter-drawer');
  return {
    toggle: root.locator('.icon__filter, .filter-icon').filter({ visible: true }),
    panel,
    applied: text(applied, 'Bộ lọc đang áp dụng:'),
    reset: text(applied, 'Đặt lại'),
    dateRange: dateRange(applied),
    appliedStatus: applied.getByText(/^Trạng thái(?:\s*\(\d+\))?$/),
    appliedDeadline: applied.getByText(/^Hạn hoàn thành:/),
    appliedStart: applied.getByText(/^Thời gian bắt đầu:/),
    fields: labels(panel, names),
    apply: button(panel, 'Áp dụng'),
  };
}

function programList(page) {
  const root = main(page);
  return {
    root,
    path: paths.doing,
    title: title(page, 'Danh sách chương trình triển khai'),
    tabs: tabs(root, ['Đang diễn ra', 'Đã kết thúc']),
    groups: {
      unacknowledged: withCount(root, 'Chưa xác nhận'),
      acknowledged: withCount(root, 'Đã xác nhận'),
    },
    search: programSearch(root),
    empty: empty(root),
    filters: {
      releaseDate: root.locator('.filter-grand-periods-content .hrv-date-time-picker-container'),
      channel: text(root, 'Chọn kênh áp dụng'),
      type: text(root, 'Chọn loại'),
      option: option => text(page.locator('.hrv-popover:visible'), option),
    },
    card: id => link(root, paths.program(id)),
    cardName: name => text(root, name),
    deploymentTasks: labels(root, ['Các công việc triển khai', 'Công việc hôm nay', 'Công việc sắp tới']),
    task: (programId, taskId) => link(root, paths.task(programId, taskId)),
  };
}

function taskList(page, store) {
  const root = main(page);
  const path = store ? paths.myStores : paths.myTasks;
  return {
    root,
    path,
    title: title(page, store ? 'Công việc thuộc cửa hàng của tôi' : 'Danh sách công việc của tôi'),
    tabs: tabs(root, ['Cần thực hiện', 'Đã thực hiện', 'Tất cả']),
    filters: filters(root, ['Chương trình', 'Trạng thái', 'Thời gian tạo', 'Tình trạng trễ hạn',
      'Thời gian bắt đầu', 'Hạn hoàn thành']),
    search: taskSearch(root),
    empty: empty(root),
    pagination: pagination(root),
    columns: labels(root.locator('.deploy-mytask-header'), ['Công việc', 'Chương trình', 'Thời gian thực hiện',
      ...(store ? ['Cửa hàng'] : []), 'Người thực hiện', 'Trạng thái']),
    taskName: name => root.locator('.deploy-mytask--task')
      .filter({ hasText: new RegExp(`^${escapeRegex(name)}$`) }),
  };
}

function managedList(page, approval) {
  const root = main(page);
  return {
    root,
    path: approval ? paths.approvedByMe : paths.createdByMe,
    title: title(page, approval ? /^(?:Danh sách )?Chương trình tôi duyệt$/i : 'Danh sách chương trình đã tạo'),
    search: programSearch(root),
    empty: empty(root),
    pagination: pagination(root),
    columns: labels(root.locator('.deployment-table-department-header'), [
      'Tên chương trình', 'Độ ưu tiên', 'Người tạo', 'Thời gian tạo', 'Trạng thái',
    ]),
    program: id => link(root, paths.program(id)).or(link(root, paths.draft(id))),
    programName: name => text(root.locator('.program-table__row'), name),
    ...(approval
      ? { tabs: tabs(root, ['Chờ duyệt', 'Đã duyệt']) }
      : { create: button(root, 'Tạo mới').or(link(root, paths.create)) }),
  };
}

function approvalTasks(page) {
  const root = main(page);
  const { approve, rework } = taskDialogs(page);
  return {
    root,
    path: paths.approvalTasks,
    title: title(page, 'Danh sách công việc cần duyệt của tôi'),
    tabs: tabs(root, ['Chờ duyệt', 'Đã hoàn thành', 'Tất cả']),
    search: taskSearch(root),
    filters: filters(root, ['Trạng thái', 'Hạn hoàn thành']),
    columns: Object.fromEntries(
      ['Công việc', 'Cửa hàng', 'Kết quả', 'Ghi chú', 'Người thực hiện', 'Trạng thái']
        .map(name => [name, root.getByRole('columnheader', { name, exact: true })]),
    ),
    empty: empty(root),
    pagination: pagination(root),
    taskName: name => text(root, name),
    row: (task, store) => root.locator('tr.deployment-result')
      .filter({ has: page.getByRole('cell', { name: task, exact: true }) })
      .filter({ has: page.getByRole('cell', { name: store, exact: true }) }),
    rowActions: row => {
      const more = row.locator('.icon-table-deploy-actionmore');
      return { approve: more.nth(0), rework: more.nth(1) };
    },
    unopenedResult: root.getByText(/^Công việc chưa được đính kèm kết quả và đánh dấu hoàn thành$/),
    dialogs: { approve, rework },
  };
}

const myTasks = page => taskList(page, false);
const myStores = page => taskList(page, true);
const createdByMe = page => managedList(page, false);
const approvedByMe = page => managedList(page, true);

module.exports = {
  programList, myTasks, myStores, createdByMe, approvedByMe, approvalTasks,
  programSearch, taskSearch, tabs, filters, pagination, empty,
};
