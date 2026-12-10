const paths = {
  checklist: '/servicepoint/checklist',
  violations: '/servicepoint/violate',
  gradingPeriod: '/servicepoint/setting/gradingperiod',
  templates: '/servicepoint/setting/templates',
  schedules: '/servicepoint/setting/schedule/list',
  overview: '/servicepoint/dashboard/overall',
  quality: '/servicepoint/dashboard/quality',
  performance: '/servicepoint/dashboard/qc',
  criteria: '/servicepoint/dashboard/criteria',
  myUnit: '/servicepoint/dashboard/store',
  employeeViolations: '/servicepoint/dashboard/violator',
  config: '/servicepoint/config',
  permissions: '/servicepoint/permission',
};

const text = (scope, label) => scope.getByText(label, { exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const placeholder = (scope, label) => scope.getByPlaceholder(label, { exact: true });
const field = (scope, label) => scope.getByLabel(label, { exact: true });
const labels = (scope, names) => Object.fromEntries(names.map(name => [name, text(scope, name)]));
const buttons = (scope, names) => Object.fromEntries(names.map(name => [name, button(scope, name)]));
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const withCount = (scope, label) => scope.getByText(new RegExp(`^${escapeRegex(label)}(?:\\s+\\(?\\d+\\+?\\)?)?$`));
const dateRange = scope => scope.getByText(/^\d{1,2}\/\d{1,2}\/\d{4}\s*-\s*\d{1,2}\/\d{1,2}\/\d{4}$/);
const visibleOption = (page, name) => page.getByRole('option', { name, exact: true });
const pickerResult = (page, name, code) => page.locator('.hrv-popover:visible .t-s-menu__comboBox li.t-s-item')
  .filter({ has: text(page, name) })
  .filter({ has: page.getByText(new RegExp(`•\\s*${escapeRegex(code)}$`)) });
const fileInput = scope => scope.locator('input[type="file"]');
const filterToggle = page => page.locator('main .icon__filter:visible');

// Some panels use a custom drawer and others expose a dialog. The body marker
// keeps drawer headers and footer buttons out of the candidate set.
function drawer(page, title, bodyMarker) {
  const candidates = page.locator(':is([role="dialog"], [class*="drawer" i], [class*="modal" i], [class*="popover" i]):visible');
  const panel = candidates.filter({ has: text(page, title), hasText: bodyMarker });
  return panel.filter({ hasNot: panel });
}

function dialog(page, title) {
  return page.getByRole('dialog').filter({ has: text(page, title) });
}

// The captured action menus are portaled; scope each to its visible popover
// and to an action specific to the current screen.
function menu(page, anchor) {
  return page.locator('.hrv-popover:visible').filter({ has: text(page, anchor) });
}

function menuItem(menuScope, name) {
  return menuScope.locator('.hrv-dropdown-menu-item').filter({
    hasText: new RegExp(`^${escapeRegex(name)}$`),
  });
}

function xpathString(value) {
  return `concat('', ${value.split("'").map(part => `'${part}'`).join(`, "'", `)})`;
}

const normalizedText = 'normalize-space(translate(., "\u00a0", " "))';

function ancestorWithText(anchor, marker) {
  const match = `${normalizedText}=${xpathString(marker)}`;
  return anchor.locator(`xpath=ancestor-or-self::*[.//*[${match} or text()[${match}]]][1]`);
}

function pageTitle(page, label) {
  return text(page, label).and(page.locator('.hrv-header-page-title'));
}

const ownText = (scope, label) => scope.locator(`xpath=.//*[text()[${normalizedText}=${xpathString(label)}]]`);

// Smallest ancestor containing both labels. These sections are rendered as
// generic elements in the captured UI and have no accessible region names.
function region(scope, label, marker) {
  const container = ancestorWithText(text(scope, label).or(ownText(scope, label)), marker);
  return typeof scope.page === 'function' ? container.and(scope.locator('xpath=descendant-or-self::*')) : container;
}

// Resolve the control from the label's local wrapper, avoiding duplicate IDs.
function localControl(scope, label, selector, xpathControl) {
  return text(scope, label)
    .locator(`xpath=ancestor-or-self::*[.//${xpathControl}][1]`)
    .locator(selector);
}

// Most lists in this module are custom tables. Name-only lists expose their
// clickable name cell as text; ID-addressable grids expose detail links.
function detailLink(scope, listPath, id) {
  return scope.locator(`a[href="${listPath}/detail/${encodeURIComponent(id)}"]`);
}

function sidebar(page) {
  const root = page.locator('.hrv-menu-container');
  const group = name => root.locator('.hrv-collapse-header').filter({ has: text(page, name) });
  return {
    root,
    management: group('Quản lý'),
    reports: group('Báo Cáo'),
    links: Object.fromEntries(Object.entries(paths).map(([name, path]) => [
      name, root.locator(`a[href="${path}"]`),
    ])),
  };
}

function feedback(page) {
  return {
    contribute: text(page, 'Đóng góp ý kiến'),
    gradingFinished: text(page, 'Hoàn tất phiếu chấm điểm thành công.'),
    requiredFields: text(page, 'Vui lòng nhập đủ các thông tin bắt buộc.'),
    genericError: text(page, 'Xin lỗi, đã có lỗi khi thực hiện'),
  };
}

module.exports = {
  paths, sidebar, feedback, text, button, placeholder, field, labels, buttons, withCount, pageTitle,
  dateRange, visibleOption, pickerResult, fileInput, filterToggle, drawer, dialog, menu, menuItem, ownText, region,
  localControl, detailLink,
};
