const { test, expect, state, ids, need } = require('../../../fixtures/depl/depl-test');
const { ROLES, programName } = require('../../../fixtures/depl/depl-data');
const { TASKS, vnDay } = require('../../../fixtures/depl/depl-api');
const { createDraft, submitDraft } = require('../../../fixtures/depl/depl-flow');
const ui = require('../../../fixtures/depl/depl-ui');
const { stepWithShot } = require('../../../fixtures/platform-test');

// DEPL nhóm 7 – sau ban hành trên P-STD (chạy sau 04): I01, I04, I02, I03, I05, I06, I07, I08, I09, I10, I13, I14, I15, F13.
// Bản nháp do Nhân bản tạo không có tên: ghi id từ URL vào state ngay (bước dọn đọc state để xoá, test data mục 6).

test.describe.configure({ mode: 'default', timeout: 300_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const std = verdict => {
  const p = need(verdict, state.get('std'), 'P-STD');
  if (!state.get('stdPublishedAt')) verdict.skip('P-STD chưa ban hành');
  return p;
};
const clean = s => s.replace(/[ \t]+/g, ' ');
const mainText = async page => clean(await page.locator('main').innerText());

async function openEdit(page, id) {
  await ui.openProgram(page, id);
  await ui.chooseMenu(page, 'Chỉnh sửa');
  await expect(page).toHaveURL(new RegExp(`/deploy/update/${id}`), { timeout: 20_000 });
  await ui.waitForm(page);
}
async function appendContent(page, text) {
  await ui.form.info(page).locator('.ck-editor__editable').click();
  await page.keyboard.press('Meta+ArrowDown');
  await page.keyboard.type(text);
}
// Hộp Cập nhật sau ban hành: 2 ô tick + nội dung thông báo.
async function openUpdateDialog(page) {
  await ui.form.updateButton(page).click();
  const dialog = ui.lastModal(page);
  await expect(dialog).toBeVisible();
  return {
    dialog,
    markUnread: dialog.locator('.hrv-next-input-checkbox').filter({ hasText: /Đánh dấu lại là chưa đọc/ }).locator('input'),
    sendNoti: dialog.locator('.hrv-next-input-checkbox').filter({ hasText: /thông báo/i }).filter({ hasNotText: /Đánh dấu/ }).locator('input'),
    content: dialog.locator('textarea'),
    ok: dialog.getByRole('button', { name: /^(Đồng ý|Cập nhật)$/ }),
  };
}
async function confirmUpdate(page, d) {
  const [response] = await Promise.all([
    page.waitForResponse(r => /checklist\/update/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }),
    d.ok.click(),
  ]);
  await ui.settle(page, 1500);
  return response;
}

test('DEPL-I01 Form sửa sau ban hành', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await openEdit(page, p.id);
  await expect(page.getByText('Chỉnh sửa chương trình triển khai', { exact: true }).first()).toBeVisible();
  await expect(ui.form.updateButton(page)).toBeVisible();
  await expect(ui.form.saveDraftButton(page)).toHaveCount(0);
  await expect(ui.form.createButton(page)).toHaveCount(0);
  const btn = ui.form.updateButton(page);
  const lockedBefore = (await btn.isDisabled()) || /disable/.test(await btn.getAttribute('class') || '');
  if (!lockedBefore) verdict.cxn('Nút Cập nhật không khoá khi chưa đổi gì');
  const roundInputs = ui.form.info(page).locator('.deploy-approve_round-item input');
  const n = await roundInputs.count();
  const disabled = await roundInputs.evaluateAll(es => es.filter(e => e.disabled || e.readOnly).length);
  const addRound = await ui.form.info(page).getByText('+ Thêm vòng duyệt', { exact: true }).count();
  verdict.note(`Ô người duyệt: ${disabled}/${n} khoá; nút thêm vòng: ${addRound}`);
  if (disabled < n || addRound) verdict.fail('Người duyệt còn sửa được sau ban hành');
});

test('DEPL-I04 Nội dung thông báo bắt buộc khi tick gửi', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const role = { role: 'ADMIN' };
  let d;
  await stepWithShot(page, 'ADMIN mở sửa chương trình đã ban hành, thêm nội dung, bấm Cập nhật', async () => {
    await openEdit(page, p.id);
    await appendContent(page, ' AITEST I04');
    d = await openUpdateDialog(page);
  }, role);
  verdict.note(clean(await d.dialog.innerText()).replace(/\n/g, ' | ').slice(0, 300));
  let len;
  await stepWithShot(page, 'Tick Gửi thông báo, để trống nội dung (Đồng ý bị khoá), rồi nhập 301 ký tự', async () => {
    if (!(await d.sendNoti.isChecked())) await d.sendNoti.check({ force: true });
    await d.content.fill('');
    expect(await d.ok.isDisabled(), 'Đồng ý khoá khi nội dung trống').toBe(true);
    await d.content.fill('B'.repeat(301));
    len = (await d.content.inputValue()).length;
  }, role);
  verdict.note(`Nhận ${len} ký tự`);
  if (len > 300 && !/300/.test((await d.dialog.innerText()).replace(/\(Tối đa 300 ký tự\)/g, ''))) verdict.fail(`Ô Nội dung thông báo nhận ${len} ký tự, không chặn, không báo lỗi`);
  await d.dialog.getByRole('button', { name: /^(Hủy|Huỷ|Đóng)$/ }).first().click();
  await ui.form.cancelButton(page).click().catch(() => {});
});

test('DEPL-I02 Sửa và đánh dấu lại chưa đọc/hiểu', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  if (!state.get('f07Done')) verdict.skip('NVCH chưa xác nhận hiểu (F04/F07)');
  const page = await as('admin');
  const api = await as.api('admin');
  await openEdit(page, p.id);
  await appendContent(page, ' AITEST I02');
  const d = await openUpdateDialog(page);
  await d.markUnread.check({ force: true });
  if (!(await d.sendNoti.isChecked())) await d.sendNoti.check({ force: true });
  await d.content.fill('AITEST cập nhật');
  const r = await confirmUpdate(page, d);
  verdict.note(`Request: ${new URL(r.url()).search}`);
  const prog = await api.program(p.id);
  expect(prog.status).toBe(3);
  const s = await ui.readStats(api, p.id);
  verdict.note(`Sau I02: hiểu nhân viên ${s.userStore.countConfirm}, quản lý ${s.userManagerStore.countConfirm}, người nhận ${s.userCompany.countConfirm}`);
  expect(s.userStore.countConfirm + s.userManagerStore.countConfirm).toBe(0);
  const nvch = await as('nvch');
  await ui.openProgram(nvch, p.id);
  await expect(nvch.locator('main').getByText('Xác nhận đã hiểu rõ', { exact: true }).first()).toBeVisible();
  await ui.openProgram(page, p.id);
  expect(await mainText(page)).toContain('đã chỉnh sửa và đánh dấu lại là chưa đọc/hiểu với tất cả mọi người');
});

test('DEPL-I03 Sửa không đánh dấu lại, không gửi thông báo', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const cht = await as('cht');
  await ui.openProgram(cht, p.id);
  // Sau I02 mọi người về "chưa hiểu": chờ khung xác nhận tải xong (nút hoặc câu đã xác nhận) rồi mới quyết định bấm,
  // tránh đọc lúc trang chưa có dữ liệu như lượt 17/12.
  const understood = /Bạn đã xác nhận hiểu rõ/;
  await expect(cht.locator('main')).toContainText(/Xác nhận đã hiểu rõ|Bạn đã xác nhận hiểu rõ/, { timeout: 20_000 });
  const btn = cht.locator('main').getByText('Xác nhận đã hiểu rõ', { exact: true }).first();
  if (!understood.test(await cht.locator('main').innerText()) && await btn.isVisible().catch(() => false)) {
    await btn.click();
    await ui.lastModal(cht).getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(cht.locator('main')).toContainText('Bạn đã xác nhận hiểu rõ', { timeout: 15_000 });
  }
  const page = await as('admin');
  await openEdit(page, p.id);
  await appendContent(page, ' AITEST I03');
  const d = await openUpdateDialog(page);
  if (await d.markUnread.isChecked()) await d.markUnread.uncheck({ force: true });
  if (await d.sendNoti.isChecked()) await d.sendNoti.uncheck({ force: true });
  const r = await confirmUpdate(page, d);
  expect(r.url()).toMatch(/isSendNoti=false/);
  await ui.openProgram(cht, p.id);
  await expect(cht.locator('main')).toContainText(/Xác nhận đã hiểu rõ|Bạn đã xác nhận hiểu rõ/, { timeout: 20_000 });
  await expect(cht.locator('main'), 'CHT vẫn ở trạng thái đã hiểu sau khi sửa không đánh dấu lại').toContainText('Bạn đã xác nhận hiểu rõ');
});

test('DEPL-I05 Thêm công việc sau ban hành', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await openEdit(page, p.id);
  await ui.addTask(page, { name: TASKS.cv7, user: ROLES.canhan.code, due: vnDay(2) });
  const d = await openUpdateDialog(page);
  if (await d.markUnread.isChecked()) await d.markUnread.uncheck({ force: true });
  if (await d.sendNoti.isChecked()) await d.sendNoti.uncheck({ force: true });
  await confirmUpdate(page, d);
  const canhan = await as('canhan');
  await ui.searchTasks(canhan, '/deploy/mytask', TASKS.cv7);
  await expect(canhan.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).filter({ hasText: TASKS.cv7 })).toHaveCount(1, { timeout: 20_000 });
  const href = state.get(`href:${TASKS.cv1}`);
  if (href) {
    await ui.goto(canhan, href);
    await expect(ui.drawer(canhan)).toBeVisible({ timeout: 30_000 });
    const kept = (await ui.drawer(canhan).innerText()).includes('Công việc đã được thực hiện vào');
    if (!kept) verdict.cxn('CV1 (đã hoàn thành) mất trạng thái sau khi thêm CV7');
    else verdict.cxn('CV1 giữ trạng thái đã hoàn thành sau khi thêm CV7 (khảo sát chỉ kiểm sửa nội dung, cần BA xác nhận)');
  }
});

async function openEndDialog(page, id) {
  await ui.openProgram(page, id);
  await ui.chooseMenu(page, 'Điều chỉnh thời gian kết thúc');
  const dialog = ui.lastModal(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/\S{3,}/, { timeout: 10_000 });
  await page.waitForTimeout(500);
  return dialog;
}
async function pickInDialog(page, dialog, day) {
  await ui.closePickers(page);
  await dialog.locator('.hrv-date-time-picker-container').first().click();
  await ui.pickDayInOpenPicker(page, day);
  await ui.closePickers(page);
}

test('DEPL-I06 Điều chỉnh thời gian kết thúc', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const api = await as.api('admin');
  const histBefore = ((await mainText(page).catch(() => '')).match(/đã /g) || []).length;
  const dialog = await openEndDialog(page, p.id);
  const text = clean((await dialog.textContent()) || '');
  expect(text).toContain('Người thực hiện không thể cập nhật');
  const ok = dialog.getByRole('button', { name: 'Đồng ý', exact: true });
  // Trước ngày bắt đầu (bắt đầu = hôm nay).
  await dialog.locator('.hrv-date-time-picker-container').first().click();
  const cell = ui.popover(page).locator(`.DayPicker-Day[aria-label="${vnDay(-1).ariaLabel}"]`);
  const cellDisabled = (await cell.getAttribute('aria-disabled')) === 'true';
  if (!cellDisabled) {
    await cell.click();
    await ui.closePickers(page);
    expect(await ok.isDisabled(), 'Đồng ý khoá khi chọn trước ngày bắt đầu').toBe(true);
  } else {
    await ui.closePickers(page);
    verdict.note('Ngày trước ngày bắt đầu bị khoá trong bộ chọn');
  }
  await pickInDialog(page, dialog, vnDay(3));
  await ok.click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });
  const prog = await api.program(p.id);
  expect(prog.endDate.slice(0, 10)).toBe(vnDay(3).end.slice(0, 10));
  await ui.openProgram(page, p.id);
  const after = await mainText(page);
  expect(after).toContain(vnDay(3).text.slice(0, 5)); // hiển thị dd/MM
  verdict.note(`Số dòng lịch sử trước/sau: ${histBefore}/${(after.match(/đã /g) || []).length}`);
});

test('DEPL-I07 Kết thúc sớm hơn hạn công việc', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const api = await as.api('admin');
  const dialog = await openEndDialog(page, p.id);
  await pickInDialog(page, dialog, vnDay(0));
  const ok = dialog.getByRole('button', { name: 'Đồng ý', exact: true });
  const warn = clean(await dialog.innerText());
  if (await ok.isDisabled()) {
    verdict.note(`Chặn: ${warn.slice(0, 200)}`);
    await dialog.getByRole('button', { name: /^(Hủy|Huỷ)$/ }).click();
    return;
  }
  await ok.click();
  await ui.settle(page, 2000);
  const extra = ui.lastModal(page);
  const extraText = (await extra.isVisible().catch(() => false)) ? clean(await extra.innerText()) : '';
  const prog = await api.program(p.id);
  if (prog.endDate.slice(0, 10) === vnDay(0).end.slice(0, 10) && !/công việc|hạn/i.test(extraText)) {
    verdict.cxn('Cho đặt kết thúc về hôm nay khi còn công việc hạn +3/+6, không cảnh báo (ứng viên bug, Q3)');
  } else {
    verdict.note(`Cảnh báo: ${extraText.slice(0, 200)}`);
  }
  // Trả lại hạn +10 để các case sau không bị ảnh hưởng.
  const back = await openEndDialog(page, p.id);
  await pickInDialog(page, back, vnDay(10));
  await back.getByRole('button', { name: 'Đồng ý', exact: true }).click();
  await expect(back).toBeHidden({ timeout: 15_000 });
});

async function startClone(page, id, withTime) {
  await ui.openProgram(page, id);
  await ui.chooseMenu(page, 'Nhân bản');
  const dialog = ui.lastModal(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Nhân bản thời gian');
  const row = dialog.locator('.d-flex').filter({ hasText: 'Nhân bản thời gian' });
  const box = row.locator('input[type=checkbox]').first();
  // Lượt 17/12 (I09): check({ force }) bấm vào input ẩn nhưng trạng thái không đổi. Thử bấm khung checkbox hrv, rồi chữ.
  if ((await box.isChecked()) !== withTime) {
    const toggles = [
      () => box.setChecked(withTime, { force: true }),
      () => row.locator('.hrv-next-input-checkbox, label').first().click({ timeout: 5000 }),
      () => row.getByText('Nhân bản thời gian', { exact: true }).first().click({ timeout: 5000 }),
    ];
    for (const toggle of toggles) {
      await toggle().catch(() => {});
      if ((await box.isChecked()) === withTime) break;
    }
  }
  await expect(box, `Nhân bản thời gian = ${withTime}`).toBeChecked({ checked: withTime });
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page).toHaveURL(/\/deploy\/create\/[0-9a-f]{24}/, { timeout: 30_000 });
  const newId = page.url().match(/\/deploy\/create\/([0-9a-f]{24})/)[1];
  state.addProgram({ id: newId, name: '(không tên – Nhân bản)', status: 'Nháp (Nhân bản)', unnamed: true });
  await ui.waitForm(page);
  return newId;
}

test('DEPL-I08 Nhân bản không kèm thời gian', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const api = await as.api('admin');
  const id = await startClone(page, p.id, false);
  verdict.note(`Bản nháp nhân bản: ${id}`);
  await expect(ui.form.name(page)).toHaveValue('');
  const info = clean(await ui.form.info(page).innerText());
  expect(info).toMatch(/1\/\d+ cửa hàng/);
  expect(info).toContain('Mua 1 tặng 1');
  expect(info).toContain('Cấp 2');
  const rounds = await ui.form.info(page).locator('.deploy-approve_round-item input').evaluateAll(es => es.map(e => e.value));
  expect(rounds).toEqual([ROLES.duyet1.name, ROLES.admin.name]);
  const list = clean(await ui.form.taskList(page).innerText());
  for (const t of [TASKS.stage, TASKS.cv1, TASKS.cv5]) expect(list).toContain(t);
  {
    const api2 = await as.api('admin');
    const clone = await api2.program(id);
    const flat = [];
    const walk = l => (l || []).forEach(i => { flat.push(i); walk(i.childs); });
    walk(clone.items);
    const item = flat.find(i => i.name === TASKS.cv5) || {};
    verdict.note(`CV5 bản sao (API): storeApproveType=${item.storeApproveType}, storeCustomApprove=${JSON.stringify(item.storeCustomApprove)}`);
    await verdict.check(() => expect(JSON.stringify(item.storeCustomApprove || [])).toContain(String(ROLES.duyet1.haraId)), 'CV5 bản sao mất người duyệt tùy chỉnh');
  }
  const startText = clean(await ui.form.info(page).locator('.box-time-start').innerText());
  verdict.note(`Ô thời gian bắt đầu: "${startText}"`);
  if (/\d{1,2}\/\d{1,2}\/\d{4}/.test(startText)) verdict.fail('Bỏ tick Nhân bản thời gian nhưng thời gian chương trình vẫn có');
  if (/\d{1,2}\/\d{1,2}\/\d{4}/.test(list)) verdict.fail('Thời gian công việc vẫn có sau nhân bản không kèm thời gian');
  await ui.form.name(page).fill(programName('I08-clone'));
  const saved = await ui.saveDraft(page);
  verdict.note(`Lưu nháp gọi ${new URL(saved.url).pathname}`);
  state.addProgram({ id, name: programName('I08-clone'), status: 'Nháp (Nhân bản I08)' });
  expect((await api.program(id)).name).toBe(programName('I08-clone'));
});

test('DEPL-I09 Nhân bản kèm thời gian', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const id = await startClone(page, p.id, true);
  await ui.pickProgramDate(page, 'start', vnDay(2));
  await ui.settle(page, 1000);
  const list = clean(await ui.form.taskList(page).innerText());
  const dates = (list.match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || []).slice(0, 6);
  verdict.cxn(`Sau đổi ngày bắt đầu sang ${vnDay(2).text}: ngày công việc ${dates.join(', ')} (Q12)`);
  await ui.form.cancelButton(page).click().catch(() => {});
  verdict.note(`Bản nháp nhân bản (Hủy): ${id}`);
});

test('DEPL-I10 Nhân bản rồi thoát form', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const api = await as.api('admin');
  const id = await startClone(page, p.id, false);
  await ui.form.cancelButton(page).click();
  await ui.settle(page, 2000);
  const raw = await api.programRaw(id);
  const exists = !!raw.body?.data;
  verdict.note(`Bản nháp ${id} sau Hủy: ${exists ? `còn trên server (status ${raw.body.data.status}, tên "${raw.body.data.name || ''}")` : 'không còn'}`);
  if (exists) verdict.cxn(`Hủy sau Nhân bản để lại bản nháp không tên ${id} trên server (Q5); sẽ xoá ở bước dọn`);
});

test('DEPL-I13 Xoá chương trình chờ duyệt / bị từ chối', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const page = await as('admin');
  const draft = await createDraft(api, 'P-SELF', 'I13', 'i13');
  const s = await submitDraft(page.context().request, draft.id);
  expect(s.status).toBe(200);
  state.addProgram({ id: draft.id, status: 'Chờ duyệt' });
  await ui.openProgram(page, draft.id);
  const items = await ui.openMenu(page);
  const canDelete = items.some(i => /^X[oó][aá]$/.test(i));
  let reason = '';
  if (!canDelete) await page.keyboard.press('Escape');
  if (canDelete) {
    await ui.detail.menuItems(page).filter({ hasText: /^X[oó][aá]$/ }).click();
    const dialog = ui.lastModal(page);
    await expect(dialog).toBeVisible();
    const box = dialog.locator('textarea');
    const ok = dialog.locator('.hrv-btn-danger');
    reason = (await box.count()) ? `có ô lý do${(await ok.isDisabled()) ? ', Đồng ý khoá khi trống' : ''}` : 'không có ô lý do';
    if (await box.count()) await box.fill('AITEST dọn dữ liệu test');
    await ok.click();
    await ui.settle(page, 2000);
    const gone = !(await api.programRaw(draft.id)).body?.data;
    if (gone) state.addProgram({ id: draft.id, status: 'Đã xoá (I13)', cleaned: true });
    reason += gone ? '; đã xoá' : '; chưa xoá được';
  }
  verdict.cxn(`Menu chờ duyệt: ${items.join(', ')}; ${canDelete ? reason : 'không có Xoá'}`);
});

test('DEPL-I14 Menu "…" theo vai trò', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const forbidden = ['Chỉnh sửa', 'Nhân bản', 'Điều chỉnh thời gian kết thúc', 'Xoá', 'Tải kết quả công việc CH'];
  const seen = [];
  for (const role of ['canhan', 'cht', 'duyet1']) {
    const page = await as(role);
    await ui.openProgram(page, p.id);
    let items = [];
    if (await ui.detail.menuToggle(page).count()) {
      items = await ui.openMenu(page);
      await page.keyboard.press('Escape');
    }
    seen.push(`${role}: ${items.join(', ') || '(không có menu)'}`);
    const bad = items.filter(i => forbidden.includes(i));
    if (bad.length) verdict.fail(`${role} có ${bad.join(', ')}`);
  }
  verdict.note(seen.join(' | '));
  verdict.cxn(`Menu nhân viên: ${seen.join(' | ')}`);
});

test('DEPL-I15 Xuất dữ liệu công việc / Tải kết quả công việc CH', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const out = [];
  for (const item of ['Xuất dữ liệu công việc', 'Tải kết quả công việc CH']) {
    await ui.openProgram(page, p.id);
    try {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), ui.chooseMenu(page, item)]);
      const file = test.info().outputPath(download.suggestedFilename());
      await download.saveAs(file);
      out.push(`${item}: ${download.suggestedFilename()} (${require('node:fs').statSync(file).size} byte)`);
    } catch (e) {
      const dialogText = await ui.lastModal(page).innerText().catch(() => '');
      out.push(`${item}: không tải trực tiếp (${dialogText.replace(/\s+/g, ' ').slice(0, 120) || String(e.message).split('\n')[0].slice(0, 80)})`);
    }
  }
  verdict.cxn(out.join(' | '));
});

test('DEPL-F13 Thời điểm dòng "đã tạo chương trình"', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const times = need(verdict, state.get('stdTimes'), 'mốc thời gian E01');
  const page = await as('admin');
  await ui.openProgram(page, p.id);
  // Lượt 17/12 đọc lịch sử rỗng: chờ khung Lịch sử có dòng; dòng "đã tạo chương trình" là dòng cũ nhất, sau nhiều lần sửa
  // (I02–I07) có thể nằm sau nút xem thêm hoặc chỉ tải khi cuộn tới.
  const main = page.locator('main');
  await expect(main).toContainText(/đã (ban hành|duyệt|chỉnh sửa|từ chối|tạo) chương trình/, { timeout: 20_000 }).catch(() => {});
  for (let i = 0; i < 5 && !(await main.innerText()).includes('đã tạo chương trình'); i++) {
    const more = main.getByText(/^(Xem thêm|Tải thêm|Xem tất cả)/).filter({ visible: true }).last();
    if (await more.isVisible().catch(() => false)) await more.click().catch(() => {});
    else await page.mouse.wheel(0, 4000);
    await ui.settle(page, 1500);
  }
  const text = await mainText(page);
  const line = text.split('\n').find(l => l.includes('đã tạo chương trình')) || '';
  const at = text.indexOf('đã tạo chương trình');
  const around = text.slice(Math.max(0, at - 120), at + 120).replace(/\n/g, ' ');
  const fmt = t => new Date(t + 7 * 3600e3).toISOString().slice(11, 16);
  verdict.cxn(`Dòng lịch sử: "${around}"; lưu nháp ${fmt(times.draft)}, gửi duyệt ${fmt(times.submit)} (giờ VN)`);
  expect(line).toBeTruthy();
});
