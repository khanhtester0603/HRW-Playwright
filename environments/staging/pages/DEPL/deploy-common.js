const origin = 'https://tasks.zuizui.io';
const paths = {
  doing: '/deploy/doing',
  myTasks: '/deploy/mytask',
  myStores: '/deploy/mydepartmenttask',
  createdByMe: '/deploy/setting/owner',
  approvedByMe: '/deploy/setting/approval',
  approvalTasks: '/deploy/program/approvaltaskslist',
  reportByProgram: '/deploy/report/implemented-deploy',
  reportByTask: '/deploy/report/implemented-task',
  reportByStore: '/deploy/report/implemented-store',
  config: '/deploy/config',
  create: '/deploy/create',
  draft: id => `/deploy/create/${encodeURIComponent(id)}`,
  update: id => `/deploy/update/${encodeURIComponent(id)}`,
  program: id => `/deploy/doing/detail/${encodeURIComponent(id)}`,
  task: (programId, taskId, subtaskId) => [
    paths.program(programId), encodeURIComponent(taskId),
    ...(subtaskId === undefined ? [] : [encodeURIComponent(subtaskId)]),
  ].join('/'),
};

const main = page => page.locator('main');
const text = (scope, label) => scope.getByText(label, { exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const placeholder = (scope, label) => scope.getByPlaceholder(label, { exact: true });
const labels = (scope, names) => Object.fromEntries(names.map(name => [name, text(scope, name)]));
const buttons = (scope, names) => Object.fromEntries(names.map(name => [name, button(scope, name)]));
const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const withCount = (scope, label) => scope.getByText(new RegExp(`^${escapeRegex(label)}(?:\\s*\\(?\\d+\\+?\\)?)?$`));
const fileInput = scope => scope.locator('input[type="file"]');
const editor = scope => scope.locator('[contenteditable="true"][role="textbox"], .ck-editor__editable[contenteditable="true"]');
const title = (page, label) => text(page, label)
  .and(page.locator('.hrv-header-page-title, .hrv-breadcrumb-text.active'));
const link = (scope, path) => scope.locator(`a[href="${path}"]`);

function sidebar(page) {
  const root = page.locator('.hrv-menu-container');
  return {
    root,
    management: root.locator('.hrv-collapse-header').filter({ hasText: /^Quản lý chương trình$/i }),
    reports: root.locator('.hrv-collapse-header').filter({ hasText: /^Báo cáo$/i }),
    links: Object.fromEntries(Object.entries(paths)
      .filter(([, path]) => typeof path === 'string' && path !== paths.create)
      .map(([name, path]) => [name, link(root, path)])),
    feedback: text(page, 'Đóng góp ý kiến'),
  };
}

module.exports = {
  origin, paths, main, text, button, placeholder, labels, buttons, withCount,
  fileInput, editor, title, link, sidebar, escapeRegex,
};
