const { expect } = require('@playwright/test');
const { DEPL_ORIGIN, STORE } = require('./depl-data');

// Thao tác giao diện DEPL đã kiểm trên staging ngày 10/12/2026 (bổ sung cho page object environments/staging/pages/DEPL).
// Ghi chú kỹ thuật: checkbox/radio hrv chỉ tick được bằng input.check({ force: true });
// ô chọn nhân viên dùng .t-s-item trong popover, luôn lọc :visible vì popover cũ còn ẩn trong DOM.

const popover = page => page.locator('.hrv-popover-inner:visible').last();
const visibleOption = (page, text) => page.locator('.t-s-item:visible').filter({ hasText: text }).first();
const modal = (page, text) => page.getByRole('dialog').filter({ hasText: text }).last();
const lastModal = page => page.getByRole('dialog').last();

async function goto(page, path) {
  await page.goto(`${DEPL_ORIGIN}${path}`);
  await page.waitForLoadState('domcontentloaded');
}

// Chờ dữ liệu SPA tải xong (không có networkidle ổn định vì có SignalR).
async function settle(page, ms = 1500) { await page.waitForTimeout(ms); }

// ---------- Form tạo / sửa chương trình ----------

const form = {
  name: page => page.getByPlaceholder('Nhập tên chương trình', { exact: true }),
  info: page => page.locator('.deployment-program-new__info'),
  taskList: page => page.locator('.deployment-program-new__task-list'),
  saveDraftButton: page => page.getByRole('button', { name: 'Lưu nháp', exact: true }),
  createButton: page => page.getByRole('button', { name: 'Tạo', exact: true }),
  updateButton: page => page.getByRole('button', { name: 'Cập nhật', exact: true }),
  cancelButton: page => page.getByRole('button', { name: 'Hủy', exact: true }),
  deleteIcon: page => page.locator('.footer-deployment-btn-icon'),
  // Nút Tạo khi thiếu dữ liệu không disabled mà mang class --disable.
  createLooksDisabled: async page => /--disable/.test(await form.createButton(page).getAttribute('class') || ''),
  storeCount: page => form.info(page).getByText(/^\d+\s*\/\s*\d+\s+cửa hàng$/),
};

// Chọn một ngày trong DayPicker đang mở (điều hướng tháng theo caption "Tháng m / yyyy").
async function pickDayInOpenPicker(page, day) {
  const pop = popover(page);
  await expect(pop.locator('.DayPicker')).toBeVisible();
  for (let i = 0; i < 24; i++) {
    const caption = (await pop.locator('.DayPicker-Caption').first().innerText()).trim();
    const m = caption.match(/Tháng (\d+) \/ (\d+)/);
    const diff = (day.date.getUTCFullYear() - Number(m[2])) * 12 + (day.date.getUTCMonth() + 1 - Number(m[1]));
    if (diff === 0) break;
    await pop.getByRole('button', { name: diff > 0 ? 'Next Month' : 'Previous Month' }).click();
  }
  // Có thể còn popover cũ đang ẩn dần: chỉ lấy ô đang hiển thị.
  const cell = page.locator(`.hrv-popover-inner .DayPicker-Day[aria-label="${day.ariaLabel}"]:not(.DayPicker-Day--outside)`).filter({ visible: true }).last();
  await cell.click();
}

async function closePickers(page) {
  await page.keyboard.press('Escape').catch(() => {});
  await expect(page.locator('.hrv-popover-inner .DayPicker').filter({ visible: true })).toHaveCount(0, { timeout: 5000 }).catch(async () => {
    await form.name(page).click().catch(() => {});
  });
}

async function pickProgramDate(page, which, day) {
  await closePickers(page);
  await form.info(page).locator(which === 'start' ? '.box-time-start' : '.box-time-end').locator('.hrv-date-time-picker-container').click();
  await pickDayInOpenPicker(page, day);
  await closePickers(page);
}

async function channelCheckbox(page, name) {
  return form.info(page).locator('.channels-checked-list .hrv-next-input-checkbox').filter({ has: page.getByText(name, { exact: true }) }).locator('input');
}

// Tick kênh Cửa hàng rồi chỉ chọn đúng DP-AITEST-1 (Xoá tất cả trước). Trả về { before, after } số cửa hàng hiển thị.
async function selectOnlyStore(page, code = STORE.code) {
  const box = await channelCheckbox(page, 'Cửa hàng');
  if (!(await box.isChecked())) await box.check({ force: true });
  const count = form.storeCount(page);
  const loaded = /\/\s*[1-9]\d*\s+cửa hàng$/;
  await expect(count).toBeVisible();
  // Tổng cửa hàng tải từ API; lượt 17/12 (C03, C12) có lúc dừng ở "0/0 cửa hàng" trong khi B04, C06 cùng lượt tải được.
  // Bỏ tick rồi tick lại kênh Cửa hàng (tối đa 2 lần) trước khi kết luận; vẫn yêu cầu tổng > 0.
  for (let i = 0; i < 2; i++) {
    if (await expect(count).toHaveText(loaded, { timeout: 20_000 }).then(() => true, () => false)) break;
    await box.uncheck({ force: true });
    await settle(page, 800);
    await box.check({ force: true });
    await expect(count).toBeVisible();
  }
  await expect(count).toHaveText(loaded, { timeout: 60_000 });
  const before = (await count.innerText()).trim();
  await count.click();
  const dialog = modal(page, 'Chọn cửa hàng áp dụng');
  await expect(dialog).toBeVisible();
  // Danh sách đã chọn tải không đồng bộ: chờ có số "(n)" rồi mới Xoá tất cả, sau đó chờ "Chưa có cửa hàng nào".
  await expect(dialog.getByText(/^Cửa hàng đã chọn/)).toHaveText(/\(\d+\)/, { timeout: 20_000 });
  await dialog.getByText(/^X[oó][aá] tất cả$/).click();
  await expect(dialog.getByText('Chưa có cửa hàng nào', { exact: true })).toBeVisible();
  const okDisabledWhenEmpty = await dialog.getByRole('button', { name: 'Đồng ý', exact: true }).isDisabled();
  await dialog.getByPlaceholder('Tìm theo tên cửa hàng').fill(code);
  const row = dialog.locator('.deployment-table-department-body .deployment-table-department-line')
    .filter({ has: page.getByText(code, { exact: true }) });
  await expect(row).toHaveCount(1, { timeout: 15_000 });
  await row.locator('input').check({ force: true });
  await expect(dialog.getByText(/^Cửa hàng đã chọn/)).toHaveText(/^Cửa hàng đã chọn\s*\(1\)$/);
  await dialog.getByRole('button', { name: 'Đồng ý', exact: true }).click({ force: true });
  await expect(dialog).toBeHidden();
  const after = (await count.innerText()).trim();
  return { before, after, okDisabledWhenEmpty };
}

async function pickDropdown(page, placeholderText, option) {
  await form.info(page).locator('.task-box-dropdown').filter({ hasText: placeholderText }).click();
  await popover(page).locator('.task-box-dropdown-line-item').filter({ hasText: new RegExp(`^${option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).click();
}

async function typeContent(page, text) {
  await form.info(page).locator('.ck-editor__editable').click();
  await page.keyboard.type(text);
}

async function pickEmployee(page, input, code) {
  await input.click();
  await input.fill('');
  await page.keyboard.type(code);
  const option = visibleOption(page, code);
  await expect(option).toBeVisible({ timeout: 15_000 });
  await option.click();
}

async function addRound(page, code) {
  await form.info(page).getByText('+ Thêm vòng duyệt', { exact: true }).click();
  const round = form.info(page).locator('.deploy-approve_round-item').last();
  await pickEmployee(page, round.getByPlaceholder('Chọn nhân viên'), code);
  return round;
}

// Thẻ công việc cấp 1 (không lồng). Trạng thái thu gọn/mở được bấm vào để mở.
const taskCards = page => form.taskList(page).locator('.depl-task-list__droppable').first().locator(':scope > div > .line-criterion-wrapper');
const taskFooter = page => form.taskList(page).locator('.depl-task-list-footer').last();

// Thẻ mới thêm tự mở; thẻ đã thu gọn (sau khi mở thẻ khác) không mở bằng một cú bấm ở (60,20) (C09 lượt 10/12 và 17/12).
// Thử lần lượt vài điểm bấm không trúng nút chức năng (xoá/nhân bản nằm ở .function-dragdrop-right), dừng khi có is-edit.
async function openCard(page, card) {
  const opened = timeout => expect(card).toHaveClass(/is-edit/, { timeout }).then(() => true, () => false);
  if (!(await opened(500))) {
    const attempts = [
      () => card.click({ position: { x: 60, y: 20 } }),
      () => card.locator(':scope > .task-line-container').first().click({ position: { x: 120, y: 12 } }),
      () => card.locator(':scope > .task-line-container').getByText(/\S/).first().click(),
      async () => { await card.focus(); await page.keyboard.press('Enter'); },
    ];
    for (const attempt of attempts) {
      await attempt().catch(() => {});
      if (await opened(3000)) break;
    }
  }
  await expect(card).toHaveClass(/is-edit/);
  return card;
}

async function addStage(page, name) {
  await taskFooter(page).getByText('Thêm giai đoạn', { exact: true }).click();
  const seg = form.taskList(page).locator('.line-segment-wrapper').last();
  await seg.click();
  await seg.locator('textarea[placeholder="Tên giai đoạn"]').fill(name);
  return seg;
}

// Popover chọn người thực hiện (có hai lựa chọn "Chỉ định 1 người thực hiện" / "Triển khai cho các cửa hàng").
const assigneePopover = page => page.locator('.hrv-popover-inner:visible')
  .filter({ hasText: /Chỉ định 1 người thực hiện|Triển khai cho các cửa hàng/ }).last();

// Mở popover người thực hiện của thẻ. Lần đầu ô ghi "Thêm người thực hiện"; khi đã có người, bấm vào tên có thể mở
// popover khác (C01/C02 lượt 10/12 và 17/12 không thấy ô "Chọn nhân viên thực hiện" ở lần mở thứ 2), nên thử thêm
// vùng giá trị cạnh nhãn "Người thực hiện" rồi chính nhãn đó.
async function openAssignee(page, card) {
  const settings = card.locator(':scope .task-line-container-settings').first();
  const label = settings.getByText('Người thực hiện', { exact: true }).first();
  const triggers = [
    settings.getByText(/Thêm người thực hiện|cửa hàng$|^Nguyễn/).first(),
    label.locator('xpath=following-sibling::*[1]'),
    label.locator('xpath=..'),
  ];
  for (const [i, trigger] of triggers.entries()) {
    if (i) await page.keyboard.press('Escape').catch(() => {});
    if (!(await trigger.click({ timeout: 5000 }).then(() => true, () => false))) continue;
    if (await assigneePopover(page).waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) break;
  }
  await expect(assigneePopover(page)).toBeVisible();
  return assigneePopover(page);
}

async function setAssignee(page, card, { user, store }) {
  const pop = await openAssignee(page, card);
  if (store) {
    await pop.getByText('Triển khai cho các cửa hàng', { exact: true }).click();
  } else {
    let input = pop.getByPlaceholder('Chọn nhân viên thực hiện');
    if (!(await input.isVisible().catch(() => false))) {
      await pop.getByText('Chỉ định 1 người thực hiện', { exact: true }).click({ force: true }).catch(() => {});
    }
    // Khi đã có người, ô tìm có thể mang placeholder khác (tên người đang chọn): dùng ô nhập chữ đang hiện trong popover.
    if (!(await input.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false))) {
      input = pop.locator('input:not([type=radio]):not([type=checkbox]):not([type=hidden])').filter({ visible: true }).first();
    }
    await pickEmployee(page, input, user);
  }
  await page.keyboard.press('Escape').catch(() => {});
}

async function setDue(page, card, day) {
  await card.locator(':scope .task-line-container-settings').first().locator('.hrv-date-time-picker-container').click();
  await pickDayInOpenPicker(page, day);
}

// Thêm công việc cấp 1. completion: 'quick' | 'file' | 'parent'. Trả về thẻ.
async function addTask(page, { name, user, store, due, completion = 'quick' }) {
  await taskFooter(page).getByText('Thêm công việc', { exact: true }).click();
  const card = taskCards(page).last();
  await openCard(page, card);
  await card.getByPlaceholder('Nhập tên công việc').first().fill(name);
  if (user || store) await setAssignee(page, card, { user, store });
  if (due) await setDue(page, card, due);
  await setCompletion(page, card, completion);
  return card;
}

const COMPLETION = {
  quick: 'Chỉ cần nhấn nút xác nhận đã hoàn thành công việc',
  file: 'Yêu cầu thêm file kết quả đính kèm',
  parent: 'Hoàn thành tất cả các công việc con',
};
async function setCompletion(page, card, completion) {
  const box = card.locator(':scope > .task-line-container > .task-line-container-done-option').first();
  await box.locator('.hrv-next-input-radio').filter({ hasText: COMPLETION[completion] }).locator('input').check({ force: true });
}

// Lưu nháp qua hộp xác nhận. Trả về { id, request, response } của checklist/add hoặc update.
async function saveDraft(page) {
  await form.saveDraftButton(page).click();
  const dialog = modal(page, 'Bạn có chắc chắn muốn lưu nháp');
  await expect(dialog).toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse(r => /deployment\/checklist\/(add|update)/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }),
    dialog.getByRole('button', { name: 'Đồng ý', exact: true }).click(),
  ]);
  const body = await response.json().catch(() => ({}));
  return { id: body?.data?.id, url: response.url(), request: JSON.parse(response.request().postData() || '{}'), body };
}

async function submitCreate(page) {
  await form.createButton(page).click();
  const dialog = lastModal(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/\S{3,}/, { timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(500);
  const text = ((await dialog.textContent()) || '').replace(/\s+/g, ' ').trim();
  if (!/Bạn có chắc chắn muốn tạo/i.test(text)) return { blocked: text || '(hộp trống)' };
  const [response] = await Promise.all([
    page.waitForResponse(r => /deployment\/checklist\/(add|update)/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }),
    dialog.getByRole('button', { name: 'Đồng ý', exact: true }).click(),
  ]);
  return { url: response.url(), status: response.status(), body: await response.json().catch(() => ({})) };
}

// Nút Tạo có thật sự mở không: class --disable vẫn còn cả khi đủ dữ liệu (lượt 10/12, E02 vẫn tạo được), nên bấm thử.
// Mở = hiện hộp "Bạn có chắc chắn muốn tạo". Luôn đóng hộp bằng Hủy/Đóng (hoặc Escape), không bấm Đồng ý.
async function probeCreate(page) {
  if (await form.createButton(page).isDisabled()) return { unlocked: false, text: '(nút disabled)' };
  await form.createButton(page).click();
  const dialog = lastModal(page);
  if (!(await dialog.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false))) return { unlocked: false, text: '(không có hộp)' };
  await expect(dialog).toContainText(/\S{3,}/, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const text = ((await dialog.textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
  await dialog.getByRole('button', { name: /^(Hủy|Huỷ|Đóng)$/ }).first().click({ timeout: 5000 })
    .catch(() => page.keyboard.press('Escape'));
  await expect(dialog).toBeHidden({ timeout: 5000 }).catch(() => page.keyboard.press('Escape'));
  return { unlocked: /Bạn có chắc chắn muốn tạo/i.test(text), text };
}

// Chờ form tạo tải xong (kênh áp dụng và vị trí thực hiện đến từ API).
async function waitForm(page) {
  await expect(form.name(page)).toBeVisible({ timeout: 30_000 });
  await expect(form.info(page).locator('.channels-checked-list label').first()).toBeVisible({ timeout: 30_000 });
  await settle(page, 1000);
}

async function openCreate(page) {
  await goto(page, '/deploy/create');
  await waitForm(page);
}

// Mở form nháp đã có trên server.
async function openDraft(page, id) {
  await goto(page, `/deploy/create/${id}`);
  await waitForm(page);
  await expect(form.name(page)).not.toHaveValue('', { timeout: 15_000 }).catch(() => {});
}

// ---------- Chi tiết chương trình ----------

const detail = {
  main: page => page.locator('main'),
  name: page => page.locator('.deployment-detail--name'),
  menuToggle: page => page.locator('.btn-more-detail'),
  menuItems: page => page.locator('.hrv-popover-inner:visible .hrv-dropdown-menu-item'),
  button: (page, name) => page.locator('main').getByRole('button', { name, exact: true }),
  statistics: page => page.locator('main').getByText('Thống kê số lượng đọc, hiểu', { exact: true }).locator('xpath=..'),
};

async function openProgram(page, id) {
  await goto(page, `/deploy/doing/detail/${id}`);
  await settle(page, 2500);
}

async function openMenu(page) {
  await detail.menuToggle(page).click();
  await expect(detail.menuItems(page).first()).toBeVisible();
  return (await detail.menuItems(page).allInnerTexts()).map(t => t.trim());
}

async function chooseMenu(page, item) {
  await openMenu(page);
  await detail.menuItems(page).filter({ hasText: new RegExp(`^${item}$`) }).click();
}

// Duyệt / Ban hành ở chi tiết: bấm nút rồi Đồng ý. Trả về request bắt được.
async function approveProgram(page, buttonName) {
  await detail.button(page, buttonName).click();
  const dialog = modal(page, 'Bạn có chắc chắn muốn duyệt chương trình triển khai này');
  await expect(dialog).toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse(r => /deployment\/checklist\/(approve|changestatus)/.test(r.url()), { timeout: 30_000 }),
    dialog.getByRole('button', { name: 'Đồng ý', exact: true }).click(),
  ]);
  return { url: response.url(), status: response.status() };
}

async function rejectProgram(page, reason) {
  await detail.button(page, 'Từ chối').click();
  const dialog = lastModal(page);
  await expect(dialog).toBeVisible();
  const confirm = dialog.getByRole('button', { name: 'Từ chối', exact: true });
  const disabledWhenEmpty = await confirm.isDisabled();
  await dialog.locator('textarea').fill(reason);
  const [response] = await Promise.all([
    page.waitForResponse(r => /deployment\/checklist\/changestatus/.test(r.url()), { timeout: 30_000 }),
    confirm.click(),
  ]);
  return { disabledWhenEmpty, url: response.url(), status: response.status() };
}

// Thống kê đọc/hiểu theo API (cùng số liệu khung "Thống kê số lượng đọc, hiểu").
async function readStats(api, id) {
  const r = await api.get(`useraccess/count?deploymentId=${encodeURIComponent(id)}`);
  return r.body.data;
}

// ---------- Drawer công việc ----------

const drawer = page => page.locator('.task-drawer-container');

async function openTask(page, programId, taskId) {
  await goto(page, `/deploy/doing/detail/${programId}/${taskId}`);
  await expect(drawer(page)).toBeVisible({ timeout: 30_000 });
  await settle(page, 1500);
  return drawer(page);
}

// Hoàn thành công việc trong drawer: thêm file (nếu có), bấm Đánh dấu hoàn thành, nhập ghi chú, Đồng ý.
async function completeTask(page, { file, note } = {}) {
  const d = drawer(page);
  if (file) {
    await d.locator('.task-drawer-body__result input[type=file]').first().setInputFiles(file);
    // Ô kết quả cửa hàng có thể chỉ hiện ảnh thu nhỏ: chờ tên file tối đa 15 giây rồi dựa vào nút hoàn thành.
    await expect(d.getByText(new RegExp(require('node:path').basename(file).replace('.', '\\.'))).first()).toBeVisible({ timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
  const button = d.locator('.task-drawer-body__completed-btn').first();
  await expect(button).toBeEnabled({ timeout: 15_000 });
  await button.click();
  const dialog = modal(page, 'Xác nhận hoàn thành công việc này');
  await expect(dialog).toBeVisible();
  if (note) await dialog.locator('textarea').fill(note);
  const [response] = await Promise.all([
    page.waitForResponse(r => /deployment\/task\/(update|waiting_approve)/.test(r.url()), { timeout: 30_000 }),
    dialog.getByRole('button', { name: 'Đồng ý', exact: true }).click(),
  ]);
  return { url: response.url(), status: response.status(), request: JSON.parse(response.request().postData() || '{}') };
}

// ---------- Danh sách công việc (Công việc của tôi / Cửa hàng của tôi) ----------

async function searchTasks(page, path, query, tab) {
  await goto(page, path);
  await settle(page, 2500);
  if (tab) { await page.locator('main').getByText(tab, { exact: true }).first().click(); await settle(page); }
  await page.getByPlaceholder('Nhập tên công việc để tìm kiếm', { exact: true }).fill(query);
  await page.keyboard.press('Enter');
  await settle(page, 2500);
  return page.locator('a.deploy-mytask-body-item');
}

// ---------- Công việc cần duyệt ----------

const approvalRow = (page, taskName, programName) => page.locator('tr.t-row-table')
  .filter({ hasText: taskName }).filter(programName ? { hasText: programName } : {});

async function openApprovalList(page, tab) {
  await goto(page, '/deploy/program/approvaltaskslist');
  await settle(page, 2500);
  if (tab) { await page.locator('main').getByText(tab, { exact: true }).first().click(); await settle(page, 2000); }
}

// action: 'approve' (icon 1, hộp "Duyệt kết quả") | 'rework' (icon 2, hộp "Yêu cầu xử lý lại").
async function actOnResult(page, row, action, note) {
  await row.locator('.icon-table-deploy-actionmore').nth(action === 'approve' ? 0 : 1).click();
  const dialog = modal(page, action === 'approve' ? 'Duyệt kết quả' : 'Yêu cầu xử lý lại');
  await expect(dialog).toBeVisible();
  const confirm = action === 'approve' ? dialog.locator('button.depl_drawer_task-btn-success') : dialog.getByRole('button', { name: 'Gửi yêu cầu' });
  const disabledWhenEmpty = await confirm.isDisabled();
  if (note) await dialog.locator('textarea').fill(note);
  const [response] = await Promise.all([
    page.waitForResponse(r => /deployment\/task\//.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }),
    confirm.click(),
  ]);
  return { disabledWhenEmpty, url: response.url(), status: response.status(), request: response.request().postData() };
}

module.exports = {
  popover, visibleOption, modal, closePickers, lastModal, goto, settle, form, pickDayInOpenPicker, pickProgramDate, channelCheckbox,
  selectOnlyStore, pickDropdown, typeContent, pickEmployee, addRound, taskCards, openCard, addStage, assigneePopover, openAssignee,
  setAssignee, setDue, addTask, setCompletion, saveDraft, submitCreate, probeCreate, openDraft, waitForm, openCreate, detail, openProgram, openMenu, chooseMenu,
  approveProgram, rejectProgram, readStats, drawer, openTask, completeTask, searchTasks, approvalRow,
  openApprovalList, actOnResult, COMPLETION,
};
