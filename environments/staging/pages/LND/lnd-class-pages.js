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
const classEditDrawer = (page, title) => page.locator('.class-edit-drawer').filter({
  has: exactText(page.locator('.hrv-drawer-header'), title),
}).filter({ visible: true });
const lessonTimePicker = (page, drawer, label) => drawer.locator('.input-autofill').filter({
  has: exactText(page, label),
});
const timeInput = picker => picker.getByPlaceholder('00:00', { exact: true });
const subjectCombobox = drawer => drawer.getByRole('combobox', { name: /^Môn học(?:\s*\*)?$/ });

async function selectMoreAction(page, scope, actionName) {
  await scope.locator('.header-action-more').click({ timeout: 8_000 });
  const items = page.locator('.lnd-action-popover:visible .action-popover__item');
  await items.and(exactText(page, actionName)).click({ timeout: 8_000 });
}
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
    return this.content.locator('.class-status').and(exactText(this.page, status));
  }

  responsiblePerson(name) {
    return exactText(this.content.locator('.class-lecturer-info'), name);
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
      await selectMoreAction(this.page, this.content, EDIT_SCHEDULE_TITLE);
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

  // Unused by the staging specs. The create-wizard form is unverified.
  async addSession(session) {
    await addClassSession(this.page, this.content, session);
  }

  async create() {
    await button(this.content, 'Tạo lớp học').click();
    return new DuplicateScheduleDialog(this.page);
  }
}

// Unused create-wizard helper. Its dialog and controls still need staging verification.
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

async function selectLessonDate(page, drawer, date) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date);
  const display = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  if (!iso && !display) throw new Error(`Ngày học không hợp lệ: ${date}`);
  const [year, month, day] = (iso ? iso.slice(1) : display.slice(1).reverse()).map(Number);
  const target = new Date(year, month - 1, day);
  if (target.getFullYear() !== year || target.getMonth() !== month - 1 || target.getDate() !== day) {
    throw new Error(`Ngày học không hợp lệ: ${date}`);
  }
  await drawer.locator('.date__Time__Picker__Custom__V2__viewDate').click();
  const calendar = page.getByRole('tooltip').filter({ has: page.getByRole('grid') });
  const heading = calendar.getByRole('heading');
  const currentLabel = /^Tháng (\d+)\s*\/\s*(\d+)$/.exec(await heading.innerText());
  if (!currentLabel) throw new Error('Không đọc được tháng hiển thị trong lịch chọn ngày học');
  const [, currentMonth, currentYear] = currentLabel;
  const current = Number(currentYear) * 12 + Number(currentMonth) - 1;
  const destination = year * 12 + month - 1;
  const step = Math.sign(destination - current);
  const monthLabel = index => `Tháng ${index % 12 + 1} / ${Math.floor(index / 12)}`;
  for (let index = current; index !== destination; index += step) {
    await button(calendar, step > 0 ? 'Next Month' : 'Previous Month').click();
    await expect(heading).toHaveText(monthLabel(index + step));
  }
  // Verified on staging on 13/12/2026: the E2 date gridcell has aria-label "Tue Dec 15 2026".
  await calendar.getByRole('gridcell', { name: target.toDateString(), exact: true }).click();
}

async function enterClockTime(input, value) {
  await input.click();
  await input.fill(value);
  await input.press('Enter');
  await input.press('Tab');
  await expect(input).toHaveValue(value);
}

class EditScheduleDrawer {
  constructor(page) {
    this.page = page;
    this.root = classEditDrawer(page, EDIT_SCHEDULE_TITLE);
    this.rows = this.root.locator('.schedule-item-students__table-row');
  }

  session(text) {
    return this.rows.filter({ has: exactText(this.page, text) });
  }

  lesson({ start, end }) {
    return this.session(`${start} - ${end}`);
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
    await button(this.root, 'Thêm tiết học').click();
    const form = classEditDrawer(this.page, 'Thêm tiết học');
    await subjectCombobox(form).click();
    await this.page.getByRole('option', { name: session.subject, exact: true }).click();
    await selectLessonDate(this.page, form, session.date);
    await enterClockTime(timeInput(lessonTimePicker(this.page, form, 'Thời gian bắt đầu')), session.start);
    await enterClockTime(timeInput(lessonTimePicker(this.page, form, 'Thời gian kết thúc')), session.end);
    await button(form, 'Thêm tiết học').click();
    await expect(form).toBeHidden();
    await expect(this.session(session.drawerTime)).toBeVisible();
  }

  async update() {
    await button(this.root, 'Cập nhật').click();
    return new DuplicateScheduleDialog(this.page);
  }
}

class EditLessonDrawer {
  constructor(page) {
    this.root = classEditDrawer(page, EDIT_LESSON_TITLE);
    this.startPicker = lessonTimePicker(page, this.root, 'Thời gian bắt đầu');
    this.endPicker = lessonTimePicker(page, this.root, 'Thời gian kết thúc');
    this.start = timeInput(this.startPicker);
    this.end = timeInput(this.endPicker);
  }

  async expectTime({ start, end }) {
    await expect(this.start).toHaveValue(start);
    await expect(this.end).toHaveValue(end);
  }

  async setDate(date) {
    await selectLessonDate(this.root.page(), this.root, date);
    await expect(this.root.locator('.date__Time__Picker__Custom__V2__item--stringDate')).toHaveText(date);
  }

  async setTime(session) {
    await enterClockTime(this.start, session.start);
    await enterClockTime(this.end, session.end);
    await this.expectTime(session);
  }

  async expectLesson({ date, subject }) {
    await expect(this.root.locator('.date__Time__Picker__Custom__V2__item--stringDate')).toHaveText(date);
    await expect(subjectCombobox(this.root)).toHaveValue(subject);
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
    return row.locator('.lnd-schedule-conflict__more');
  }

  async close() {
    await this.root.locator('.hrv-modal-header .hrv-close').click();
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
