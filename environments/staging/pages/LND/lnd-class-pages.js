const { expect } = require('@playwright/test');
const { LND_BASE_URL } = require('../../../../fixtures/lnd-data');
const { gotoLnd, main, pickEmployee } = require('./lnd-pages');

const CLASS_MANAGER_PATH = '/lnd/class/manager';
const CLASS_CREATE_PATH = '/lnd/class/create';
const DUPLICATE_SCHEDULE_TITLE = 'Phát hiện trùng lịch của học viên';
const EDIT_SCHEDULE_TITLE = 'Chỉnh sửa lịch học';
const EDIT_LESSON_TITLE = 'Chỉnh sửa tiết học';
const CREATE_STEPS = [
  'Thiết lập chung',
  'Thiết lập danh sách học viên',
  'Thiết lập danh sách tiết học',
];

const exactText = (scope, text) => scope.getByText(text, { exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const namedDialog = (page, name) => page.getByRole('dialog', { name, exact: true })
  .or(page.getByRole('dialog').filter({ has: exactText(page, name) }));
const moreIcon = '[data-icon*="ellipsis"], [data-icon*="more"], svg[class*="ellipsis"], [class*="icon-more"], svg:has(circle:nth-of-type(3))';

async function selectMoreAction(page, scope, actionName) {
  const more = scope.getByRole('button', { name: /^(?:…|⋯|⋮|\.\.\.|thao tác(?: khác)?|tùy chọn|thêm tùy chọn|more(?: actions| options)?)$/i })
    .or(scope.locator(moreIcon).locator('xpath=ancestor::*[self::button or @role="button" or @tabindex="0"][1]'));
  await more.click({ timeout: 8_000 });
  await exactText(page, actionName).click({ timeout: 8_000 });
}
const rowWithCell = (page, scope, name) => scope.getByRole('row').filter({
  has: page.getByRole('cell', { name, exact: true }),
});
const learnerRow = (page, scope, { name, employeeCode }) => {
  const code = employeeCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return scope.getByRole('row')
    .filter({ has: exactText(page, name) })
    .filter({ has: page.getByText(new RegExp(`^${code}(?=$|\\s)`)) });
};

class ClassManagementPage {
  constructor(page) {
    this.page = page;
    this.content = main(page);
  }

  async open() {
    await gotoLnd(this.page, CLASS_MANAGER_PATH);
    await expect(this.page).toHaveURL(url => url.origin === LND_BASE_URL && url.pathname === CLASS_MANAGER_PATH);
  }

  async openClass({ id, name }) {
    const path = this.classPath(id);
    await gotoLnd(this.page, path);
    await expect(this.page).toHaveURL(url => url.origin === LND_BASE_URL && url.pathname === path);
    await expect(exactText(this.content, name).first()).toBeVisible();
  }

  classPath(id) {
    return `${CLASS_MANAGER_PATH}/${encodeURIComponent(id)}`;
  }

  async observeClass(id) {
    await gotoLnd(this.page, this.classPath(id));
    return this.content.innerText();
  }

  classStatus(status) {
    return exactText(this.content, status);
  }

  responsiblePerson(name) {
    return exactText(this.content, 'Người phụ trách').locator('xpath=..')
      .filter({ has: exactText(this.page, name) });
  }

  learnerTabCount(count) {
    return exactText(this.content, `Học viên (${count})`);
  }

  async showGeneralInfo() {
    await exactText(this.content, 'Thông tin chung').click();
    await expect(exactText(this.content, 'Lịch học')).toBeVisible();
  }

  async showLearners() {
    await this.content.getByText(/^Học viên(?:\s*\(\d+\))?$/).click();
  }

  // The class learner list shows names and job/department labels. It does not expose employee codes.
  learnerByName(name) {
    return this.content.getByRole('list').getByRole('listitem').filter({ has: exactText(this.page, name) });
  }

  async openScheduleEditor({ viaMenu = false } = {}) {
    if (viaMenu) {
      // The saved E2 snapshot shows an unnamed image immediately after the tab group.
      const afterTabs = exactText(this.content, 'Thảo luận/Câu hỏi')
        .locator('xpath=../following-sibling::*[1]');
      const menuTrigger = this.content.getByRole('img', { name: '', exact: true })
        .and(afterTabs.or(afterTabs.locator('*')));
      await menuTrigger.click({ timeout: 8_000 });
      await exactText(this.page, EDIT_SCHEDULE_TITLE).click({ timeout: 8_000 });
    } else await button(this.content, EDIT_SCHEDULE_TITLE).click();
    const editor = new EditScheduleDrawer(this.page);
    await expect(editor.root).toBeVisible();
    return editor;
  }

  publishedLesson(dayLabel, timeLabel) {
    // The published timetable renders day and time as siblings in a generic container.
    return exactText(this.content, dayLabel).locator('xpath=..')
      .filter({ has: exactText(this.page, timeLabel) });
  }

}

// E1 helpers. Labels come from §7.2 and the design. The form controls still need a live DOM check.
class ClassCreationPage {
  constructor(page) {
    this.page = page;
    this.content = main(page);
  }

  async open() {
    await gotoLnd(this.page, CLASS_CREATE_PATH);
    await expect(this.page).toHaveURL(url => url.origin === LND_BASE_URL && url.pathname === CLASS_CREATE_PATH);
    await expect(exactText(this.content, CREATE_STEPS[0])).toBeVisible();
    await expect(this.content.getByRole('textbox', { name: 'Tên lớp', exact: true })).toBeVisible();
  }

  async fillGeneralInfo({ name, ownerCode, subject, lecturer }) {
    await this.content.getByRole('textbox', { name: 'Tên lớp', exact: true }).fill(name);
    await pickEmployee(this.page, exactText(this.content, 'Người phụ trách'), ownerCode);
    await button(this.content, 'Thêm môn học').click();
    await this.selectOption('Môn học', subject);
    await this.selectOption('Giảng viên', lecturer);
  }

  async selectOption(label, option) {
    await this.content.getByRole('combobox', { name: label, exact: true }).click();
    await this.page.getByRole('option', { name: option, exact: true }).click();
  }

  async continueToLearners() {
    await this.continueToStep(CREATE_STEPS[1], 'Thêm học viên');
  }

  async addLearner(learner) {
    await pickEmployee(this.page, button(this.content, 'Thêm học viên'), learner.employeeCode);
    await expect(learnerRow(this.page, this.content, learner)).toBeVisible();
  }

  async continueToSchedule() {
    await this.continueToStep(CREATE_STEPS[2], 'Thêm tiết học');
  }

  async continueToStep(title, action) {
    await button(this.content, 'Tiếp tục').click();
    await expect(exactText(this.content, title)).toBeVisible();
    await expect(button(this.content, action)).toBeVisible();
  }

  async addSession(session) {
    await addClassSession(this.page, this.content, session);
  }

  async create() {
    await button(this.content, 'Tạo lớp học').click();
    return new DuplicateScheduleDialog(this.page);
  }
}

// The designs show the Add action but omit its form. Recheck the accessible field labels on handoff.
async function addClassSession(page, scope, { subject, date, start, end }) {
  await button(scope, 'Thêm tiết học').click();
  const form = namedDialog(page, 'Thêm tiết học');
  await form.getByRole('combobox', { name: 'Môn học', exact: true }).click();
  await page.getByRole('option', { name: subject, exact: true }).click();
  await form.getByLabel('Ngày học', { exact: true }).fill(date);
  await form.getByLabel('Giờ bắt đầu', { exact: true }).fill(start);
  await form.getByLabel('Giờ kết thúc', { exact: true }).fill(end);
  await button(form, 'Thêm tiết học').click();
  await expect(form).toBeHidden();
}

class EditScheduleDrawer {
  constructor(page) {
    this.page = page;
    this.root = namedDialog(page, EDIT_SCHEDULE_TITLE);
  }

  session(text) {
    return rowWithCell(this.page, this.root, text);
  }

  lesson({ start, end }) {
    const range = `${start} - ${end}`;
    const rangeText = exactText(this.page, range);
    const separateTimes = this.page.getByRole('cell')
      .filter({ has: exactText(this.page, start) }).filter({ has: exactText(this.page, end) });
    return this.root.getByRole('row').filter({ has: rangeText.or(separateTimes) });
  }

  async openLessonEditor(times, actionName) {
    await selectMoreAction(this.page, this.lesson(times), actionName);
    const lesson = new EditLessonDrawer(this.page);
    await expect(lesson.root).toBeVisible();
    return lesson;
  }

  async cancel() {
    await button(this.root, 'Hủy').click();
    await expect(this.root).toBeHidden();
  }

  async addSession(session) {
    await addClassSession(this.page, this.root, session);
    await expect(this.session(session.drawerTime)).toBeVisible();
  }

  async update() {
    await button(this.root, 'Cập nhật').click();
    return new DuplicateScheduleDialog(this.page);
  }
}

class EditLessonDrawer {
  constructor(page) {
    this.page = page;
    this.root = namedDialog(page, EDIT_LESSON_TITLE);
    this.start = this.root.getByRole('textbox', { name: /^Thời gian bắt đầu(?:\s*\*)?$/ });
    this.end = this.root.getByRole('textbox', { name: /^Thời gian kết thúc(?:\s*\*)?$/ });
  }

  async expectTime({ start, end }) {
    await expect(this.start).toHaveValue(start);
    await expect(this.end).toHaveValue(end);
  }

  async setTime(session) {
    for (const [field, value] of [[this.start, session.start], [this.end, session.end]]) {
      await field.click();
      await exactText(this.page, value).filter({ visible: true }).click();
    }
    await this.expectTime(session);
  }

  async expectLesson({ date, subject }) {
    await expect(this.root.getByLabel(/^Ngày học(?:\s*\*)?$/)).toHaveValue(date);
    const subjectField = this.root.getByRole('combobox', { name: /^Môn học(?:\s*\*)?$/ });
    await expect(subjectField).toBeVisible();
    await expect(exactText(this.root, subject)).toBeVisible();
  }

  async apply() {
    await button(this.root, 'Cập nhật').click();
    await expect(this.root).toBeHidden();
  }
}

class DuplicateScheduleDialog {
  constructor(page) {
    this.page = page;
    this.root = namedDialog(page, DUPLICATE_SCHEDULE_TITLE);
    // Tooltip content can render in a portal outside the dialog.
    this.details = page.getByRole('tooltip').filter({ hasText: /Chi tiết \d+ buổi trùng/ });
  }

  learner(learner) {
    return learnerRow(this.page, this.root, learner);
  }

  learnerRows() {
    return this.root.getByRole('row').filter({ has: this.page.getByRole('cell') });
  }

  otherSessions(learner) {
    return this.otherSessionLink(this.learner(learner));
  }

  otherSessionLink(row) {
    return row.getByText(/^(?:và )?\d+ buổi khác$/);
  }

  async close() {
    await button(this.root, 'Đóng').click();
    await expect(this.root).toBeHidden();
  }

  async escape() {
    await this.page.keyboard.press('Escape');
    await expect(this.root).toBeHidden();
  }

  async returnToEditing() {
    await button(this.root, 'Quay lại chỉnh sửa').click();
    await expect(this.root).toBeHidden();
  }

  async continue() {
    await button(this.root, 'Tiếp tục').click();
    await expect(this.root).toBeHidden();
  }
}

class ScheduleNotificationFeed {
  constructor(page, { trigger, root, entries }) {
    // Item 29 shows the inbox contents but does not identify its DOM controls.
    this.page = page;
    this.trigger = page.locator(trigger);
    this.root = page.locator(root);
    this.entries = this.root.locator(entries);
  }

  async snapshot() {
    await this.page.reload({ waitUntil: 'domcontentloaded' });
    await this.trigger.click();
    await expect(this.root).toBeVisible();
    await expect(this.entries.first()).toBeVisible();
    return this.entries.allInnerTexts();
  }
}

module.exports = {
  ClassManagementPage,
  ClassCreationPage,
  EditScheduleDrawer,
  DuplicateScheduleDialog,
  ScheduleNotificationFeed,
};
