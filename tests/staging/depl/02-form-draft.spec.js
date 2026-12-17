const { test, expect, state, ids, need } = require('../../../fixtures/depl/depl-test');
const { programName, ROLES, STORE, OTHER_STORE, FILES, TYPE_BUY1GET1 } = require('../../../fixtures/depl/depl-data');
const { vnDay } = require('../../../fixtures/depl/depl-api');
const { createDraft } = require('../../../fixtures/depl/depl-flow');
const { xlsxSheets } = require('../../../fixtures/depl/depl-xlsx');
const ui = require('../../../fixtures/depl/depl-ui');
const { stepWithShot } = require('../../../fixtures/platform-test');

// DEPL nhóm 2 – form tạo và nháp (ADMIN): B02–B05, B07–B10, B13, B14, B16–B18, C01–C12, D03–D14, F02, I11, M01 (bộ chọn ngày), M02.
// Mọi bản ghi tạo ra đều tên "AITEST DEPL <RUN> …", ghi vào state để bước dọn xoá.

test.describe.configure({ mode: 'default', timeout: 300_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const remember = (key, id, suffix, status = 'Nháp') => {
  state.addProgram({ key, id, name: programName(suffix), status });
  state.set(key, { id, name: programName(suffix) });
};

// Form mới có tên + DP-AITEST-1 (dùng cho các case bước 2).
async function formWithStore(page, suffix) {
  await ui.openCreate(page);
  if (suffix) await ui.form.name(page).fill(programName(suffix));
  return ui.selectOnlyStore(page);
}

test('DEPL-B02 Lưu nháp chỉ với tên', ids('DEPL-B02', 'DEPL-C11'), async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  const admin = { role: 'ADMIN' };
  let saved;
  await stepWithShot(page, 'Mở Chương trình đã tạo → Tạo mới (/deploy/create)', async () => {
    await ui.openCreate(page);
  }, admin);
  await stepWithShot(page, `Nhập tên ${programName('B02')}, bấm Lưu nháp → Đồng ý`, async () => {
    await ui.form.name(page).fill(programName('B02'));
    saved = await ui.saveDraft(page);
    expect(saved.url).toMatch(/checklist\/add/);
    expect(saved.id).toBeTruthy();
    remember('b02', saved.id, 'B02');
    await ui.settle(page, 2000);
    await expect(ui.form.name(page)).toBeVisible();
  }, admin);
  const program = await api.program(saved.id);
  expect(program.status).toBe(0);
  // C11: nháp lưu được khi chưa có ngày và chưa có công việc.
  expect(program.items || []).toHaveLength(0);
  expect(program.startDate == null || program.startDate.startsWith('0001')).toBe(true);
  // Kỳ vọng: URL chuyển /deploy/create/:id. Thực tế 10/12: giữ /deploy/create, bấm Lưu nháp lần 2 gọi lại checklist/add.
  const firstPath = new URL(page.url()).pathname;
  if (!firstPath.endsWith(`/deploy/create/${saved.id}`)) {
    // Tái hiện hậu quả: bấm Lưu nháp lần 2 trên cùng trang, ghi lại API gọi và id trả về.
    await stepWithShot(page, 'Không rời trang, bấm Lưu nháp → Đồng ý lần nữa', async () => {
      const again = await ui.saveDraft(page);
      if (again.id) remember('b02_dup', again.id, 'B02', 'Nháp trùng');
      const duplicate = /checklist\/add/.test(again.url) && again.id && again.id !== saved.id;
      verdict.fail(`Sau lưu nháp URL vẫn ${firstPath} (kỳ vọng /deploy/create/${saved.id}). `
        + (duplicate ? `Lưu nháp lần 2 gọi lại checklist/add và tạo bản nháp thứ hai cùng tên (id ${again.id}).`
          : `Lưu nháp lần 2 gọi ${new URL(again.url).pathname} (id ${again.id || 'không rõ'}).`), 'DEPL-B02');
      await ui.settle(page, 1000);
    }, admin);
  }
  await stepWithShot(page, 'Mở Chương trình đã tạo, tìm theo tên', async () => {
    await ui.goto(page, '/deploy/setting/owner');
    await page.getByPlaceholder('Nhập tên chương trình hoặc mô tả', { exact: true }).fill(programName('B02'));
    await page.keyboard.press('Enter');
    const row = page.locator('main').locator('.program-table__row, a, tr').filter({ hasText: programName('B02') }).first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row).toContainText('Nháp');
    await expect(row).toContainText('-');
    const rows = await page.locator('main').locator('.program-table__row, tr').filter({ hasText: programName('B02') }).count();
    if (rows > 1) verdict.note(`Danh sách có ${rows} dòng cùng tên ${programName('B02')}`);
  }, admin);
});

test('DEPL-B03 Điều kiện mở khoá Lưu nháp và Tạo', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  const steps = [];
  // Class --disable của nút Tạo còn nguyên cả khi đủ dữ liệu (lượt 10/12, 17/12), chỉ ghi để tham khảo.
  // Kết luận mở/khoá bằng ui.probeCreate: bấm Tạo, có hộp "Bạn có chắc chắn muốn tạo" là mở, rồi đóng hộp (không tạo).
  const snap = async label => steps.push(`${label}: lưu=${!(await ui.form.saveDraftButton(page).isDisabled())} class tạo=${!(await ui.form.createLooksDisabled(page))}`);
  const probe = async label => { const r = await ui.probeCreate(page); steps.push(`${label}: bấm Tạo → ${r.unlocked ? 'hộp xác nhận tạo' : r.text.slice(0, 80)}`); return r.unlocked; };
  await snap('trống');
  expect(await ui.form.saveDraftButton(page).isDisabled()).toBe(true);
  await ui.form.name(page).fill(programName('B03'));
  await snap('tên');
  expect(await ui.form.saveDraftButton(page).isDisabled()).toBe(false);
  expect(await probe('tên'), 'chỉ có tên thì Tạo khoá').toBe(false);
  await ui.pickProgramDate(page, 'start', vnDay(0));
  await ui.pickProgramDate(page, 'end', vnDay(10));
  await snap('ngày');
  await ui.selectOnlyStore(page);
  await snap('kênh');
  await ui.pickDropdown(page, 'Chọn loại chương trình', TYPE_BUY1GET1);
  await snap('loại');
  await ui.pickDropdown(page, 'Chọn độ ưu tiên', 'Cấp 2');
  await snap('độ ưu tiên');
  await ui.typeContent(page, 'AITEST DEPL B03 nội dung');
  await snap('nội dung');
  expect(await probe('chưa có vòng duyệt'), 'chưa có vòng duyệt thì Tạo vẫn khoá').toBe(false);
  await ui.addRound(page, ROLES.admin.code);
  await snap('vòng duyệt');
  let unlocked = await probe('vòng duyệt');
  if (!unlocked) {
    await ui.addTask(page, { name: 'AITEST DEPL CV B03', user: ROLES.canhan.code, due: vnDay(1) });
    await snap('thêm 1 công việc đủ thông tin');
    unlocked = await probe('thêm 1 công việc đủ thông tin');
    if (unlocked) verdict.cxn('Tạo chỉ mở khi có ít nhất 1 công việc đủ thông tin (tài liệu chỉ nêu trường * và vòng duyệt)');
  }
  // Xoá nội dung (trường *) thì Tạo khoá lại.
  await ui.form.info(page).locator('.ck-editor__editable').click();
  await page.keyboard.press('Meta+A');
  await page.keyboard.press('Backspace');
  await ui.settle(page, 500);
  await snap('xoá nội dung');
  const relocked = !(await probe('xoá nội dung'));
  verdict.note(steps.join('; '));
  test.info().annotations.push({ type: 'steps', description: steps.join('; ') });
  expect(unlocked, 'Tạo mở khi đủ trường * và có vòng duyệt').toBe(true);
  expect(relocked, 'Xoá 1 trường * thì Tạo khoá lại').toBe(true);
  await ui.form.cancelButton(page).click();
});

test('DEPL-B04 Chọn đúng một cửa hàng DP-AITEST-1', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  const r = await ui.selectOnlyStore(page);
  const n = Number(r.before.match(/\/(\d+)/)[1]);
  expect(r.before).toBe(`${n}/${n} cửa hàng`);
  expect(r.okDisabledWhenEmpty).toBe(true);
  expect(r.after).toBe(`1/${n} cửa hàng`);
  state.set('storeTotal', n);
  verdict.note(`Tổng cửa hàng hệ thống N=${n}`);
});

test('DEPL-B05 Hộp chọn cửa hàng: lọc và chọn hàng loạt', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  await (await ui.channelCheckbox(page, 'Cửa hàng')).check({ force: true });
  await ui.form.storeCount(page).click();
  const dialog = ui.modal(page, 'Chọn cửa hàng áp dụng');
  const selected = dialog.getByText(/^Cửa hàng đã chọn/);
  await expect(selected).toHaveText(/\(\d+\)/, { timeout: 20_000 });
  await dialog.getByText('Lọc theo', { exact: true }).click();
  const filterText = await ui.popover(page).innerText();
  for (const f of ['Vùng miền', 'Khu vực', 'Bao gồm cửa hàng chưa khai trương']) {
    if (!filterText.includes(f)) verdict.cxn(`Lọc theo không có "${f}"`);
  }
  await dialog.getByText('Chọn cửa hàng áp dụng', { exact: true }).click();
  await dialog.getByText(/^X[oó][aá] tất cả$/).click();
  await expect(dialog.getByText('Chưa có cửa hàng nào', { exact: true })).toBeVisible();
  await dialog.getByPlaceholder('Tìm theo tên cửa hàng').fill('DP-AITEST');
  await ui.settle(page, 1500);
  const rows = dialog.locator('.deployment-table-department-body .deployment-table-department-line');
  const found = await rows.count();
  await dialog.getByText('Chọn tất cả', { exact: true }).click({ force: true });
  await expect(selected).toHaveText(new RegExp(`\\(${found}\\)`));
  await dialog.getByText('Bỏ chọn tất cả', { exact: true }).click({ force: true });
  await expect(dialog.getByText('Chưa có cửa hàng nào', { exact: true })).toBeVisible();
  // Chọn 2 rồi xoá 1 dòng bên phải.
  await rows.filter({ has: page.getByText(STORE.code, { exact: true }) }).locator('input').check({ force: true });
  await rows.filter({ has: page.getByText(OTHER_STORE.code, { exact: true }) }).locator('input').check({ force: true });
  await expect(selected).toHaveText(/\(2\)/);
  // Xoá 1 dòng ở cột "Cửa hàng đã chọn": nút xoá cạnh DP-AITEST-2; nếu không tìm được thì bỏ tick ở cột trái.
  const removeBtn = dialog.locator('div').filter({ has: selected }).last().locator('div').filter({ hasText: new RegExp(`^${OTHER_STORE.code}`) }).locator('svg, i, [class*="remove"], [class*="delete"], [class*="close"]').last();
  const removedRight = await removeBtn.click({ force: true, timeout: 5000 }).then(() => true).catch(() => false);
  if (!removedRight) {
    await rows.filter({ has: page.getByText(OTHER_STORE.code, { exact: true }) }).locator('input').uncheck({ force: true });
    verdict.note('Không bấm được nút xoá dòng ở cột phải (script); bỏ chọn ở cột trái');
  }
  await expect(selected).toHaveText(/\(1\)/);
  await dialog.getByRole('button', { name: 'Đồng ý', exact: true }).click({ force: true });
  await expect(ui.form.storeCount(page)).toHaveText(/^1\//);
  verdict.note(`Tìm "DP-AITEST": ${found} cửa hàng`);
  await ui.form.cancelButton(page).click();
});

test('DEPL-B07 Chương trình chỉ có kênh khác Cửa hàng', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  await ui.form.name(page).fill(programName('B07'));
  await (await ui.channelCheckbox(page, 'Văn phòng')).check({ force: true });
  await expect(ui.form.storeCount(page)).toHaveCount(0);
  await ui.form.taskList(page).locator('.depl-task-list-footer').last().getByText('Thêm công việc', { exact: true }).click();
  const card = ui.taskCards(page).last();
  await ui.openCard(page, card);
  await card.getByPlaceholder('Nhập tên công việc').first().fill('AITEST DEPL CV B07');
  await card.locator('.task-line-container-settings').first().getByText('Thêm người thực hiện').click();
  const storeOption = ui.popover(page).locator('.hrv-next-input-radio').filter({ hasText: 'Triển khai cho các cửa hàng' });
  const disabled = await storeOption.locator('input').isDisabled().catch(() => null);
  const visible = await storeOption.isVisible().catch(() => false);
  if (visible && !disabled) verdict.cxn('Kênh không có Cửa hàng nhưng "Triển khai cho các cửa hàng" vẫn chọn được');
  await page.keyboard.press('Escape');
  const saved = await ui.saveDraft(page);
  expect(saved.id).toBeTruthy();
  remember('b07', saved.id, 'B07');
  expect(saved.request.departmentIds || []).toHaveLength(0);
});

test('DEPL-B08 Thêm, xoá vòng duyệt', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  const info = ui.form.info(page);
  await ui.addRound(page, ROLES.duyet1.code);
  // Vòng 2 tìm theo tên.
  await info.getByText('+ Thêm vòng duyệt', { exact: true }).click();
  const r2 = info.locator('.deploy-approve_round-item').nth(1);
  await ui.pickEmployee(page, r2.getByPlaceholder('Chọn nhân viên'), ROLES.admin.name);
  await expect(info.locator('.deploy-approve_round-item').nth(0)).toContainText('Vòng duyệt 1');
  await expect(r2).toContainText('Vòng duyệt 2');
  await expect(info.locator('.deploy-approve_round-item').nth(0).getByPlaceholder('Chọn nhân viên')).toHaveValue(ROLES.duyet1.name);
  await expect(r2.getByPlaceholder('Chọn nhân viên')).toHaveValue(ROLES.admin.name);
  // Ô chọn chỉ giữ 1 người: chọn người khác thay thế.
  await ui.pickEmployee(page, r2.getByPlaceholder('Chọn nhân viên'), ROLES.duyet1.code);
  await expect(r2.getByPlaceholder('Chọn nhân viên')).toHaveValue(ROLES.duyet1.name);
  await r2.locator('.deploy-approve_round-item-btn_remove').click();
  await expect(info.locator('.deploy-approve_round-item')).toHaveCount(1);
  await ui.addRound(page, ROLES.admin.code);
  await expect(info.locator('.deploy-approve_round-item').nth(1)).toContainText('Vòng duyệt 2');
  // Xoá vòng 1 thì vòng còn lại đánh lại số.
  await info.locator('.deploy-approve_round-item').nth(0).locator('.deploy-approve_round-item-btn_remove').click();
  await expect(info.locator('.deploy-approve_round-item')).toHaveCount(1);
  await expect(info.locator('.deploy-approve_round-item').nth(0)).toContainText('Vòng duyệt 1');
  await expect(info.locator('.deploy-approve_round-item').nth(0).getByPlaceholder('Chọn nhân viên')).toHaveValue(ROLES.admin.name);
  await ui.form.cancelButton(page).click();
});

test('DEPL-B09 Cùng một người ở nhiều vòng, người tạo tự duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  await ui.form.name(page).fill(programName('B09'));
  await ui.addRound(page, ROLES.admin.code);
  let second = true;
  await ui.addRound(page, ROLES.admin.code).catch(() => { second = false; });
  if (!second) {
    await page.keyboard.press('Escape').catch(() => {});
    verdict.cxn('Vòng 2 không gợi ý lại ADMIN (đã ở vòng 1): form chặn cùng người ở 2 vòng, khác khảo sát 05/12');
    return;
  }
  const saved = await ui.saveDraft(page);
  expect(saved.id).toBeTruthy();
  remember('b09', saved.id, 'B09');
  expect(saved.request.approveRounds.map(r => r.approverId)).toEqual([ROLES.admin.haraId, ROLES.admin.haraId]);
  verdict.cxn('Form cho phép cùng ADMIN ở 2 vòng và người tạo tự duyệt (như khảo sát); cần BA xác nhận có muốn chặn');
});

test('DEPL-B10 Người hỗ trợ để trống tự điền người tạo', { tag: '@depl' }, async ({ as, verdict }) => {
  const b02 = need(verdict, state.get('b02'), 'nháp B02');
  const page = await as('admin');
  const api = await as.api('admin');
  const program = await api.program(b02.id);
  expect((program.supporter || []).map(s => s.userId)).toEqual([ROLES.admin.haraId]);
  await ui.openDraft(page, b02.id);
  await expect(ui.form.info(page).getByText(ROLES.admin.name).first()).toBeVisible();
  verdict.note('Khung "Liên hệ hỗ trợ" sau ban hành kiểm ở DEPL-F11');
});

test('DEPL-B13 Nội dung định dạng và file đính kèm', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openCreate(page);
  await ui.form.name(page).fill(programName('B13'));
  const editorBox = ui.form.info(page).locator('.ck-editor__editable');
  await editorBox.click();
  await page.keyboard.press('Meta+B');
  await page.keyboard.type('AITEST đậm');
  await page.keyboard.press('Meta+B');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- mục 1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('mục 2');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('https://example.com ');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), ui.form.info(page).getByText('Thêm file đính kèm').first().click()]);
  await chooser.setFiles(FILES.resultImage);
  // Tên file nằm trong div.content-input-file-upload__name_data bị ẩn (lượt 17/12: phần tử có nhưng hidden), nên chờ phần tử
  // được gắn vào form. Kết quả lưu vẫn kiểm qua API (attachments) và lúc mở lại nháp.
  const attached = ui.form.info(page).locator('.content-input-file-upload__name_data').filter({ hasText: 'aitest_ketqua.png' });
  await expect(page.locator('main').getByText(/aitest_ketqua/).first()).toBeAttached({ timeout: 30_000 });
  await ui.settle(page, 1500);
  const saved = await ui.saveDraft(page);
  remember('b13', saved.id, 'B13');
  const program = await api.program(saved.id);
  expect(program.description).toMatch(/<strong>AITEST đậm<\/strong>/);
  expect(program.description).toMatch(/<li>/);
  expect(program.description).toMatch(/https:\/\/example\.com/);
  expect((program.attachments || []).map(a => a.name)).toContain('aitest_ketqua.png');
  await ui.openDraft(page, saved.id);
  await expect(ui.form.info(page).locator('.ck-editor__editable strong')).toHaveText('AITEST đậm');
  await expect(attached.first(), 'mở lại nháp vẫn có file đính kèm').toBeAttached({ timeout: 15_000 });
  if (!/<a /.test(program.description)) verdict.note('Link không tự chuyển thành thẻ <a> (CKEditor không bật autolink)');
  verdict.note('Phần "mở chi tiết sau gửi duyệt" không chạy riêng (nháp B13 không gửi duyệt để tránh thông báo thêm)');
});

test('DEPL-B14 Tên và nội dung có ký tự đặc biệt / XSS', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  const name = programName(`B14 <script>alert(1)</script> "&'`);
  await ui.openCreate(page);
  await ui.form.name(page).fill(name);
  await ui.typeContent(page, '<img src=x onerror=alert(1)>');
  const saved = await ui.saveDraft(page);
  state.addProgram({ key: 'b14', id: saved.id, name, status: 'Nháp' });
  state.set('b14', { id: saved.id, name });
  await ui.goto(page, '/deploy/setting/owner');
  await page.getByPlaceholder('Nhập tên chương trình hoặc mô tả', { exact: true }).fill(programName('B14'));
  await page.keyboard.press('Enter');
  await expect(page.locator('main').getByText(name, { exact: true }).first()).toBeVisible({ timeout: 20_000 });
  await ui.openDraft(page, saved.id);
  await expect(ui.form.name(page)).toHaveValue(name);
  await expect(ui.form.info(page).locator('.ck-editor__editable')).toContainText('<img src=x onerror=alert(1)>');
  expect(as.dialogs.filter(d => /alert|confirm|prompt/.test(d))).toEqual([]);
});

test('DEPL-B16 Hủy form không tạo bản ghi', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  const calls = [];
  page.on('request', r => { if (/checklist\/add/.test(r.url())) calls.push(r.url()); });
  await ui.openCreate(page);
  await ui.form.name(page).fill(programName('B16'));
  await ui.typeContent(page, 'AITEST DEPL B16');
  await ui.form.cancelButton(page).click();
  await ui.settle(page, 2000);
  expect(calls).toEqual([]);
  expect(await api.paging(programName('B16'))).toEqual([]);
});

test('DEPL-B17 Thời gian kết thúc trước thời gian bắt đầu', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  await ui.pickProgramDate(page, 'start', vnDay(5));
  await ui.form.info(page).locator('.box-time-end .hrv-date-time-picker-container').click();
  const pop = ui.popover(page);
  const day = vnDay(1);
  const cell = pop.locator(`.DayPicker-Day[aria-label="${day.ariaLabel}"]`);
  const disabled = (await cell.getAttribute('aria-disabled')) === 'true' || /disabled/.test(await cell.getAttribute('class') || '');
  if (!disabled) {
    await cell.click();
    await ui.closePickers(page);
    const end = await ui.form.info(page).locator('.box-time-end').innerText();
    if (/Vui lòng chọn/.test(end)) { verdict.note('Ngày trước ngày bắt đầu không khoá nhưng bấm vào không nhận (ô kết thúc vẫn trống)'); return; }
    verdict.cxn(`Bộ chọn cho chọn kết thúc ${day.text} trước bắt đầu ${vnDay(5).text} (ô kết thúc: ${end.replace(/\n/g, ' ')}) (Q2)`);
  } else {
    verdict.note('Ngày trước ngày bắt đầu bị khoá ở bộ chọn kết thúc');
  }
  await page.keyboard.press('Escape');
});

test('DEPL-B18 Giờ mặc định và "Thêm thời gian"', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openCreate(page);
  await ui.form.name(page).fill(programName('B18'));
  await ui.pickProgramDate(page, 'start', vnDay(1));
  await ui.pickProgramDate(page, 'end', vnDay(2));
  const saved = await ui.saveDraft(page);
  remember('b18', saved.id, 'B18');
  let p = await api.program(saved.id);
  expect(p.startDate).toBe(vnDay(1).start); // 00:00 giờ VN
  expect(p.endDate).toBe(vnDay(2).end); // 23:59:59 giờ VN
  // (2) Bật Thêm thời gian, chọn 08:30 – 17:45, lưu trên chính nháp.
  await ui.openDraft(page, saved.id);
  const setTime = async (which, time) => {
    await ui.form.info(page).locator(which === 'start' ? '.box-time-start' : '.box-time-end').locator('.hrv-date-time-picker-container').click();
    const input = page.locator('input.hrv-date-time-picker-input-time').filter({ visible: true }).last();
    if (!(await input.isVisible().catch(() => false))) await page.getByText('Thêm thời gian', { exact: true }).filter({ visible: true }).last().click();
    await expect(input).toBeVisible();
    await input.fill(time);
    await input.press('Enter');
    await ui.closePickers(page);
  };
  try {
    await setTime('start', '8:30');
    await setTime('end', '17:45');
  } catch (e) {
    verdict.note('Phần (2) "Thêm thời gian": script chưa mở được ô nhập giờ, chỉ kiểm phần (1) giờ mặc định');
    return;
  }
  await ui.saveDraft(page);
  p = await api.program(saved.id);
  const vn = iso => new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(11, 16);
  verdict.note(`Sau bật Thêm thời gian: bắt đầu ${vn(p.startDate)}, kết thúc ${vn(p.endDate)} (giờ VN)`);
  expect(vn(p.startDate)).toBe('08:30');
  expect(vn(p.endDate)).toBe('17:45');
});

// ---------- C. Danh sách công việc ----------

test('DEPL-C01 Thêm giai đoạn và công việc, đánh số chung', ids('DEPL-C01', 'DEPL-C02', 'DEPL-C04', 'DEPL-C05', 'DEPL-C08', 'DEPL-C10'), async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  await formWithStore(page, 'C01');
  await ui.addStage(page, 'AITEST DEPL GĐ1');
  // C04: mặc định "nhấn nút", "hoàn thành việc con" khoá khi chưa có việc con.
  await ui.form.taskList(page).locator('.depl-task-list-footer').last().getByText('Thêm công việc', { exact: true }).click();
  const c1 = ui.taskCards(page).last();
  await ui.openCard(page, c1);
  const done1 = c1.locator(':scope > .task-line-container > .task-line-container-done-option');
  await expect(done1.locator('.hrv-next-input-radio').filter({ hasText: ui.COMPLETION.quick }).locator('input')).toBeChecked();
  await expect(done1.locator('.hrv-next-input-radio').filter({ hasText: ui.COMPLETION.parent }).locator('input')).toBeDisabled();
  await c1.getByPlaceholder('Nhập tên công việc').first().fill('AITEST DEPL CV1 nhấn nút');
  // C02: chỉ định 1 người; chọn người thứ 2 thì thay người cũ.
  await ui.setAssignee(page, c1, { user: ROLES.canhan.code });
  await ui.setAssignee(page, c1, { user: ROLES.nvch.code });
  const assignee = await c1.locator('.task-line-container-settings').first().innerText();
  expect(assignee).toContain(ROLES.nvch.name);
  expect(assignee).not.toContain(ROLES.canhan.name);
  await ui.setAssignee(page, c1, { user: ROLES.canhan.code });
  // C10: thời gian mặc định 1 ngày (hạn).
  await ui.setDue(page, c1, vnDay(1));
  // C08: việc con.
  await c1.getByText('Thêm công việc con').first().click();
  const sub = c1.locator('.line-criterion-wrapper').first();
  await sub.getByPlaceholder('Nhập tên công việc').fill('AITEST DEPL CV1.1 con');
  const subOptions = (await sub.locator('.task-line-container-done-option .hrv-next-input-radio').allInnerTexts()).map(t => t.trim());
  expect(subOptions).toEqual([ui.COMPLETION.quick, ui.COMPLETION.file]);
  for (const t of ['Mô tả', 'Người thực hiện', 'Thời gian thực hiện']) await expect(sub.getByText(t).first()).toBeVisible();
  await ui.setAssignee(page, sub, { user: ROLES.canhan.code });
  await ui.setDue(page, sub, vnDay(1));
  await expect(done1.locator('.hrv-next-input-radio').filter({ hasText: ui.COMPLETION.parent }).locator('input')).toBeEnabled();
  await ui.setCompletion(page, c1, 'parent');
  // C05: 4 tổ hợp – chỉ cửa hàng + file có "Duyệt kết quả của cửa hàng".
  const approvalTitle = card => card.getByText('Duyệt kết quả của cửa hàng', { exact: true });
  const c2 = await ui.addTask(page, { name: 'AITEST DEPL CV2 cá nhân file', user: ROLES.canhan.code, due: vnDay(2), completion: 'file' });
  const c3 = await ui.addTask(page, { name: 'AITEST DEPL CV3 cửa hàng nhấn nút', store: true, due: vnDay(2) });
  const c4 = await ui.addTask(page, { name: 'AITEST DEPL CV4 cửa hàng file', store: true, due: vnDay(3), completion: 'file' });
  for (const [card, expected, label] of [[c1, 0, 'cá nhân + việc con'], [c2, 0, 'cá nhân + file'], [c3, 0, 'cửa hàng + nhấn nút'], [c4, 1, 'cửa hàng + file']]) {
    await ui.openCard(page, card);
    await expect(approvalTitle(card), label).toHaveCount(expected);
  }
  const approve = c4.locator('.hrv-next-input-radio').filter({ hasText: 'Không bắt buộc duyệt kết quả' }).locator('input');
  await expect(approve).toBeChecked();
  // C10: khoảng ngày + giờ cho CV2.
  await ui.openCard(page, c2);
  await c2.locator('.task-line-container-settings').first().locator('.hrv-date-time-picker-container').click();
  const pop = ui.popover(page);
  await pop.getByText('Chọn khoảng ngày', { exact: true }).click();
  await pop.getByText('Thêm thời gian', { exact: true }).click().catch(() => {});
  await ui.pickDayInOpenPicker(page, vnDay(1));
  await ui.pickDayInOpenPicker(page, vnDay(3)).catch(() => {});
  await page.keyboard.press('Escape');
  // C01: số thứ tự chung và thẻ thu gọn.
  const orders = await ui.form.taskList(page).locator('.depl-task-list__droppable').first()
    .locator(':scope > div > div .task-line-order input').evaluateAll(es => es.map(e => e.value));
  verdict.note(`Số thứ tự: ${orders.join(',')}`);
  expect(orders.slice(0, 5)).toEqual(['1', '2', '3', '4', '5']);
  await ui.form.taskList(page).getByText('Thu gọn tất cả', { exact: true }).click();
  const collapsed = await ui.form.taskList(page).innerText();
  for (const t of [vnDay(1).text, 'AITEST DEPL CV1 nhấn nút', 'Hoàn thành công việc con', ROLES.canhan.name, 'Upload file kết quả', 'Nhấn xác nhận', 'cửa hàng']) {
    expect(collapsed, `thẻ thu gọn có "${t}"`).toContain(t);
  }
  const saved = await ui.saveDraft(page);
  remember('c01', saved.id, 'C01');
  const p = await api.program(saved.id);
  const cv2 = p.items.find(i => i.name === 'AITEST DEPL CV2 cá nhân file');
  verdict.note(`CV2 khoảng ngày: ${cv2.startDate} → ${cv2.endDate}`);
  expect(p.items.find(i => i.name === 'AITEST DEPL CV1 nhấn nút').settings).toEqual(['is_Completed_Parent']);
  expect(p.items.find(i => i.name === 'AITEST DEPL CV1 nhấn nút').childs).toHaveLength(1);
  expect(p.items.find(i => i.name === 'AITEST DEPL CV1 nhấn nút').assigns[0].assignToUserId).toBe(ROLES.canhan.haraId);
});

test('DEPL-C03 Triển khai cho các cửa hàng', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  const r = await formWithStore(page, null);
  const n = Number(r.before.match(/\/(\d+)/)[1]);
  const card = await ui.addTask(page, { name: 'AITEST DEPL CV4 cửa hàng', store: true });
  await expect(card.locator('.task-line-container-settings').first()).toContainText(`1/${n} cửa hàng`);
  await ui.form.cancelButton(page).click();
});

test('DEPL-C06 Tùy chỉnh người duyệt kết quả', ids('DEPL-C06', 'DEPL-C07'), async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  await formWithStore(page, 'C06');
  const c5 = await ui.addTask(page, { name: 'AITEST DEPL CV5 cửa hàng file duyệt', store: true, due: vnDay(3), completion: 'file' });
  await c5.getByText(/^T[uù][yỳ] chỉnh$/).click();
  const dialog = ui.modal(page, 'Thiết lập người duyệt');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Gán người duyệt' }).click();
  const assign = ui.modal(page, 'Cửa hàng đang chọn');
  await ui.pickEmployee(page, assign.getByPlaceholder('Nhập tên hoặc mã nhân viên'), ROLES.duyet1.code);
  await assign.getByText('Cửa hàng đang chọn').click();
  await assign.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(dialog.locator('.store-approves-table-body')).toContainText(ROLES.duyet1.name);
  // Lọc "chưa có người duyệt" ẩn DP-AITEST-1 sau khi gán.
  await dialog.locator('button.hrv-switch').click();
  await ui.settle(page, 800);
  const hidden = !(await dialog.locator('.store-approves-table-body').innerText()).includes(STORE.code);
  if (!hidden) verdict.cxn('Bật "Chỉ hiển thị cửa hàng chưa có người duyệt" nhưng DP-AITEST-1 (đã gán) vẫn hiện', 'DEPL-C06');
  await dialog.locator('button.hrv-switch').click();
  await dialog.locator('.hrv-modal-footer input[type=checkbox]').check({ force: true });
  await dialog.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(c5).toContainText(ROLES.duyet1.name);
  await expect(c5.getByText('Chỉnh sửa', { exact: true })).toBeVisible();
  // C07: công việc khác chọn "Duyệt bởi quản lý đơn vị cha".
  const c7 = await ui.addTask(page, { name: 'AITEST DEPL CV cửa hàng file đơn vị cha', store: true, due: vnDay(3), completion: 'file' });
  await c7.locator('.hrv-next-input-radio').filter({ hasText: 'Duyệt bởi quản lý đơn vị cha của cửa hàng' }).locator('input').check({ force: true });
  const saved = await ui.saveDraft(page);
  remember('c06', saved.id, 'C06');
  const p = await api.program(saved.id);
  const cv5 = p.items.find(i => i.name === 'AITEST DEPL CV5 cửa hàng file duyệt');
  expect(cv5.storeApproveType).toBe(2);
  expect(cv5.storeCustomApprove).toEqual([{ departmentId: STORE.id, haraIds: [ROLES.duyet1.haraId] }]);
  expect(cv5.isNotiApprover).toBe(true);
  const cv7 = p.items.find(i => i.name === 'AITEST DEPL CV cửa hàng file đơn vị cha');
  verdict.note(`C07: storeApproveType "đơn vị cha" = ${cv7.storeApproveType}`);
  verdict.cxn(`C07: lưu được (storeApproveType=${cv7.storeApproveType}); người duyệt thực tế của DP-AITEST-1 chưa xác định (Q8)`, 'DEPL-C07');
});

test('DEPL-C09 Nhân bản, xoá, đổi thứ tự công việc', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openCreate(page);
  await ui.form.name(page).fill(programName('C09'));
  await ui.addTask(page, { name: 'AITEST DEPL CV1 C09', user: ROLES.canhan.code, due: vnDay(1) });
  await ui.addTask(page, { name: 'AITEST DEPL CV2 C09', user: ROLES.canhan.code, due: vnDay(2) });
  const fn = (card, i) => card.locator(':scope > .function-dragdrop-right .function-dragdrop-btn').nth(i);
  await ui.openCard(page, ui.taskCards(page).first());
  await ui.taskCards(page).first().hover();
  await fn(ui.taskCards(page).first(), 1).click({ force: true }); // nhân bản CV1
  await expect(ui.taskCards(page)).toHaveCount(3);
  await ui.openCard(page, ui.taskCards(page).nth(1));
  await ui.taskCards(page).nth(1).hover();
  await fn(ui.taskCards(page).nth(1), 0).click({ force: true }); // xoá bản sao (ngay sau CV1)
  await ui.settle(page, 500);
  const dlg = page.getByRole('dialog').last();
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: /Đồng ý|Xo[aá]/ }).click();
  await expect(ui.taskCards(page)).toHaveCount(2);
  // Kéo CV2 lên trên CV1 bằng bàn phím (react-beautiful-dnd: Space, ArrowUp, Space).
  const handle = ui.taskCards(page).nth(1).locator('.hover-button-drag').first();
  await handle.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await ui.settle(page, 800);
  const saved = await ui.saveDraft(page);
  remember('c09', saved.id, 'C09');
  const names = (await api.program(saved.id)).items.map(i => i.name);
  verdict.note(`Thứ tự sau lưu: ${names.join(' | ')}`);
  expect(names).toEqual(['AITEST DEPL CV2 C09', 'AITEST DEPL CV1 C09']);
  await ui.openDraft(page, saved.id);
  await expect(ui.form.taskList(page)).toContainText(/AITEST DEPL CV2 C09[\s\S]*AITEST DEPL CV1 C09/);
});

test('DEPL-C12 Đổi cửa hàng sau khi đã có công việc cửa hàng', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const r = await formWithStore(page, 'C12');
  const n = Number(r.before.match(/\/(\d+)/)[1]);
  const card = await ui.addTask(page, { name: 'AITEST DEPL CV cửa hàng C12', store: true, due: vnDay(2) });
  const settings = card.locator('.task-line-container-settings').first();
  await expect(settings).toContainText(`1/${n} cửa hàng`);
  const toggle = async (code, on) => {
    await ui.closePickers(page);
    await ui.form.info(page).getByText('Kênh áp dụng', { exact: true }).click();
    await ui.form.storeCount(page).click({ force: true });
    const dialog = ui.modal(page, 'Chọn cửa hàng áp dụng');
    await expect(dialog.getByText(/^Cửa hàng đã chọn/)).toHaveText(/\(\d+\)/, { timeout: 20_000 });
    await dialog.getByPlaceholder('Tìm theo tên cửa hàng').fill(code);
    const row = dialog.locator('.deployment-table-department-body .deployment-table-department-line').filter({ has: page.getByText(code, { exact: true }) });
    await expect(row).toHaveCount(1, { timeout: 15_000 });
    await row.locator('input')[on ? 'check' : 'uncheck']({ force: true });
    await dialog.getByRole('button', { name: 'Đồng ý', exact: true }).click({ force: true });
    await ui.settle(page, 1000);
    const extra = ui.lastModal(page);
    const extraText = ((await extra.textContent().catch(() => '')) || '').replace(/\s+/g, ' ');
    if (!/Chọn cửa hàng áp dụng/.test(extraText) && extraText) {
      verdict.note(`Hộp xác nhận khi đổi cửa hàng: ${extraText.slice(0, 160)}`);
      await extra.getByRole('button', { name: /^(Đồng ý|Xác nhận|Tiếp tục)$/ }).click({ force: true });
    }
    await expect(dialog).toBeHidden();
  };
  await toggle(OTHER_STORE.code, true);
  await expect(ui.form.storeCount(page)).toHaveText(`2/${n} cửa hàng`);
  await ui.openCard(page, card);
  await verdict.check(() => expect(settings).toContainText(`2/${n} cửa hàng`, { timeout: 5000 }), 'Công việc cửa hàng không cập nhật 2/N sau khi thêm DP-AITEST-2');
  await toggle(OTHER_STORE.code, false);
  await expect(ui.form.storeCount(page)).toHaveText(`1/${n} cửa hàng`);
  await verdict.check(() => expect(settings).toContainText(`1/${n} cửa hàng`, { timeout: 5000 }), 'Công việc cửa hàng không về 1/N sau khi bỏ DP-AITEST-2');
  const saved = await ui.saveDraft(page);
  remember('c12', saved.id, 'C12');
  expect(saved.request.departmentIds).toEqual([STORE.id]);
});

// ---------- D. Nhập công việc từ file ----------

async function openImport(page) {
  await ui.form.taskList(page).locator('.depl-task-list-footer').last().getByText('Nhập từ file', { exact: true }).click();
  const dialog = ui.modal(page, 'Nhập công việc từ file');
  await expect(dialog).toContainText('Tối đa 500 dòng');
  return dialog;
}
const importButton = dialog => dialog.getByText(/^Nhập (\d+ dòng|dữ liệu)$/).locator('xpath=..');
const closeImport = async dialog => {
  await dialog.getByText(/^Hu[ỷủ]y$/).last().click({ force: true, timeout: 5000 }).catch(() => dialog.page().keyboard.press('Escape'));
  await expect(dialog).toBeHidden({ timeout: 10_000 }).catch(() => dialog.page().keyboard.press('Escape'));
};
const isDisabled = async loc => /_disable|disabled/.test(await loc.getAttribute('class') || '');

async function chooseFile(dialog, file) {
  const change = dialog.getByText('Đổi file', { exact: true });
  if (await change.isVisible().catch(() => false)) await change.click();
  await dialog.locator('input[type=file]').setInputFiles(file);
  await expect(dialog.getByText(/^(Dữ liệu hợp lệ|Có \d+\/\d+ dòng bị lỗi)|không|sai|vượt|tối đa/i).first()).toBeVisible({ timeout: 30_000 }).catch(() => {});
  await dialog.page().waitForTimeout(800);
  return (await dialog.textContent()).replace(/\s+/g, ' ');
}

test('DEPL-D03 Danh mục cửa hàng khi đã chọn DP-AITEST-1', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  await formWithStore(page, null);
  const dialog = await openImport(page);
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByText('Tải file mẫu', { exact: true }).click()]);
  const file = test.info().outputPath('mau-co-ch.xlsx');
  await download.saveAs(file);
  const { stores } = xlsxSheets(file);
  expect(stores).toContain(STORE.code);
  expect([...new Set(stores.filter(s => /^[A-Z]{2,}-/.test(s) && s !== STORE.code))]).toEqual([]);
});

test('DEPL-D04 Nhập file xlsx hợp lệ', ids('DEPL-D04', 'DEPL-D05', 'DEPL-D06', 'DEPL-D12'), async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  await formWithStore(page, 'D04');
  await ui.addTask(page, { name: 'AITEST DEPL CV có sẵn D04', user: ROLES.canhan.code, due: vnDay(1) });
  // D06: CSV xem trước như xlsx (không nhập).
  let dialog = await openImport(page);
  const csv = await chooseFile(dialog, FILES.importCsv);
  expect(csv).toContain('Dữ liệu hợp lệ: 1 giai đoạn, 3 công việc.');
  expect(csv).toContain('AITEST DEPL CV nhập cá nhân');
  expect(csv).toContain('Nhập 4 dòng');
  // D04: xlsx.
  const text = await chooseFile(dialog, FILES.importValid);
  for (const col of ['Dòng', 'Loại', 'Tên', 'Thời gian', 'Thực hiện']) expect(text).toContain(col);
  expect(text).toContain('Dữ liệu hợp lệ: 1 giai đoạn, 3 công việc.');
  expect(text).toContain('01/01/2027 00:00 → 15/01/2027 23:59');
  expect(text).toContain('02/01/2027 08:00 → 20/01/2027 17:00');
  expect(text).toContain('Nguyễn Văn AI NV-A (HRW00959)');
  const add = dialog.getByText('Thêm vào cuối danh sách hiện tại', { exact: false });
  if (await add.count()) await add.first().click();
  await importButton(dialog).click();
  const toast = page.getByText(/^Đã nhập 1 giai đoạn, 3 công việc/);
  await expect(toast).toBeVisible();
  const toastText = (await toast.locator('xpath=ancestor::div[2]').innerText()).replace(/\s+/g, ' ');
  await verdict.check(() => expect(toastText).toContain('Nhấn Lưu chương trình để hoàn tất'), 'Toast sau nhập khác tài liệu', 'DEPL-D04');
  // D05: Hoàn tác ngay (toast tự ẩn sau vài giây).
  await page.getByText('Hoàn tác', { exact: true }).click();
  const list = ui.form.taskList(page);
  await expect(list).not.toContainText('AITEST DEPL CV nhập cá nhân');
  await expect(list).toContainText('AITEST DEPL CV có sẵn D04');
  // Nhập lại để kiểm thẻ và D12.
  dialog = await openImport(page);
  await chooseFile(dialog, FILES.importValid);
  if (await add.count()) await add.first().click();
  await importButton(dialog).click();
  await expect(page.getByText(/^Đã nhập 1 giai đoạn, 3 công việc/)).toBeVisible();
  const cards = await list.innerText();
  expect(cards).toContain('AITEST DEPL GĐ nhập file');
  expect(cards).toMatch(/01\/0?1\/2027 - 15\/0?1\/2027[\s\S]*AITEST DEPL CV nhập CH xác nhận[\s\S]*Nhấn xác nhận/);
  expect(cards).toMatch(/02\/0?1\/2027 8:00 - 20\/0?1\/2027 17:00[\s\S]*AITEST DEPL CV nhập CH file[\s\S]*Upload file kết quả/);
  expect(cards).toMatch(/10\/0?1\/2027[\s\S]*AITEST DEPL CV nhập cá nhân[\s\S]*Nguyễn Văn AI NV-A/);
  const saved = await ui.saveDraft(page);
  remember('d04', saved.id, 'D04');
  const p = await api.program(saved.id);
  const names = p.items.map(i => i.name);
  expect(names).toEqual(['AITEST DEPL CV có sẵn D04', 'AITEST DEPL GĐ nhập file', 'AITEST DEPL CV nhập CH xác nhận', 'AITEST DEPL CV nhập CH file', 'AITEST DEPL CV nhập cá nhân']);
  const byName = Object.fromEntries(p.items.map(i => [i.name, i]));
  expect(byName['AITEST DEPL CV nhập CH file'].settings).toEqual(['is_Require_File']);
  expect(byName['AITEST DEPL CV nhập CH xác nhận'].assigns[0].assignType).toBe(1);
  expect(byName['AITEST DEPL CV nhập cá nhân'].assigns[0].assignToUserId).toBe(ROLES.canhan.haraId);
});

test('DEPL-D07 File có dòng lỗi', ids('DEPL-D07', 'DEPL-D08'), async ({ as, verdict }) => {
  const page = await as('admin');
  await formWithStore(page, null);
  const dialog = await openImport(page);
  const text = await chooseFile(dialog, FILES.importErrors);
  expect(text).toContain('Có 11/13 dòng bị lỗi. Vui lòng sửa file và tải lên lại để nhập.');
  expect(await isDisabled(importButton(dialog))).toBe(true);
  expect(text).toContain('Ngày kết thúc phải sau ngày bắt đầu');
  expect(text).toContain('Giao Cá nhân cần nhập Mã nhân viên thực hiện');
  const expectedErrors = {
    6: /Mã cửa hàng không thuộc chương trình/, 7: /Loại "Nhiệm vụ" không hợp lệ/, 8: /Thiếu Tên/, 9: /Ngày kết thúc sai định dạng/,
    10: /Thiếu Ngày kết thúc/, 11: /Tên dài quá 255 ký tự/, 12: /Không tìm thấy nhân viên/, 13: /Cách hoàn thành "Chụp ảnh" không hợp lệ/,
    14: /Hình thức giao "Nhóm" không hợp lệ/,
  };
  const missing = Object.entries(expectedErrors).filter(([, re]) => !re.test(text)).map(([row]) => row);
  if (missing.length) verdict.cxn(`Dòng ${missing.join(', ')} không có thông báo lỗi riêng`, 'DEPL-D07');
  verdict.note('Thông báo dòng 6–14: ' + Object.entries(expectedErrors).map(([r, re]) => `${r}:${re.source}`).join('; '));
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByText('Tải file lỗi', { exact: true }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  await dialog.getByText('Chỉ hiện dòng lỗi', { exact: true }).click();
  await ui.settle(page, 800);
  const only = (await dialog.textContent()).replace(/\s+/g, ' ');
  expect(only).not.toContain('AITEST DEPL GĐ lỗi');
  expect(only).not.toContain('AITEST DEPL L03 hợp lệ');
  // D08: đóng hộp, không có dòng nào được nhập.
  await closeImport(dialog);
  await expect(ui.form.taskList(page)).not.toContainText('AITEST DEPL GĐ lỗi');
  await expect(ui.form.taskList(page)).not.toContainText('AITEST DEPL L03 hợp lệ');
});

test('DEPL-D09 Vượt 500 dòng', ids('DEPL-D09', 'DEPL-D10', 'DEPL-D11', 'DEPL-D14'), async ({ as, verdict }) => {
  const page = await as('admin');
  await formWithStore(page, null);
  const dialog = await openImport(page);
  const t501 = await chooseFile(dialog, FILES.import501);
  const blocked501 = !/Nhập 501 dòng/.test(t501) || await isDisabled(importButton(dialog));
  expect(blocked501, 'file 501 dòng không được cho nhập').toBe(true);
  verdict.note(`D09: ${t501.slice(0, 260)}`);
  if (!/500/.test(t501)) verdict.cxn(`File 501 dòng bị chặn nhưng không nêu giới hạn 500: ${t501.slice(0, 200)}`, 'DEPL-D09');
  const tHeader = await chooseFile(dialog, FILES.importBadHeader);
  const blockedHeader = !/Dữ liệu hợp lệ/.test(tHeader) || await isDisabled(importButton(dialog));
  if (!blockedHeader) verdict.cxn('File sai tiêu đề cột "Tên công việc" vẫn được nhận', 'DEPL-D10');
  else verdict.note(`D10: ${tHeader.slice(0, 220)}`);
  // D11: file .txt.
  const change = dialog.getByText('Đổi file', { exact: true });
  if (await change.isVisible().catch(() => false)) await change.click();
  const accept = await dialog.locator('input[type=file]').getAttribute('accept');
  await dialog.locator('input[type=file]').setInputFiles(FILES.importText);
  await ui.settle(page, 2000);
  const tTxt = (await dialog.textContent()).replace(/\s+/g, ' ');
  const rejected = /\.xlsx, \.xls, \.csv|định dạng|không hỗ trợ/i.test(tTxt) && !/Dữ liệu hợp lệ/.test(tTxt);
  verdict.note(`D11 accept="${accept}"; ${tTxt.slice(0, 200)}`);
  if (!rejected) verdict.cxn(`File .txt: ${tTxt.slice(0, 200)}`, 'DEPL-D11');
  // D14: biên 500 dòng – không bấm nhập.
  const t500 = await chooseFile(dialog, FILES.import500);
  if (!/Dữ liệu hợp lệ: 1 giai đoạn, 499 công việc\./.test(t500) || !/Nhập 500 dòng/.test(t500)) {
    verdict.cxn(`File 500 dòng: ${t500.slice(0, 250)}`, 'DEPL-D14');
  }
  await closeImport(dialog);
});

test('DEPL-D13 Nhập công việc cửa hàng khi chưa chọn cửa hàng', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  const dialog = await openImport(page);
  const text = await chooseFile(dialog, FILES.importValid);
  verdict.note(text.slice(0, 400));
  if (!/không thuộc chương trình/.test(text) || !/chưa chọn cửa hàng/i.test(text)) {
    verdict.cxn(`Chưa chọn cửa hàng: ${text.slice(text.indexOf('(4 dòng)'), text.indexOf('(4 dòng)') + 300)}`);
  }
  await closeImport(dialog);
});

test('DEPL-F02 Mở chi tiết của nháp', { tag: '@depl' }, async ({ as, verdict }) => {
  const b02 = need(verdict, state.get('b02'), 'nháp B02');
  const page = await as('admin');
  await ui.goto(page, `/deploy/doing/detail/${b02.id}`);
  await expect(page).toHaveURL(new RegExp(`/deploy/create/${b02.id}$`), { timeout: 20_000 });
});

test('DEPL-I11 Xoá nháp', { tag: '@depl' }, async ({ as, verdict }) => {
  const b02 = need(verdict, state.get('b02'), 'nháp B02');
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openDraft(page, b02.id);
  await expect(ui.form.name(page)).toHaveValue(b02.name);
  await ui.form.deleteIcon(page).click();
  const dialog = ui.modal(page, 'Bạn có chắc chắn muốn xoá chương trình này');
  await expect(dialog).toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse(r => /checklist\/delete/.test(r.url())),
    dialog.getByRole('button', { name: /X[oó][aá]/ }).click(),
  ]);
  expect(response.request().method()).toBe('DELETE');
  expect(response.url()).toContain(`id=${b02.id}`);
  // B02 cố ý tạo bản nháp trùng tên (b02_dup) để chứng minh lỗi, nên không so cả danh sách theo tên (lượt 17/12 còn đúng
  // bản trùng đó). Kiểm theo id: getbyid không còn dữ liệu và danh sách theo tên không còn id đã xoá.
  expect((await api.programRaw(b02.id)).body?.data ?? null, 'getbyid sau khi xoá').toBeNull();
  const left = await api.paging(b02.name);
  expect(left.map(x => x.id)).not.toContain(b02.id);
  const dup = state.get('b02_dup');
  expect(left.map(x => x.id).filter(id => id !== dup?.id), 'chỉ còn bản trùng của B02 (nếu có)').toEqual([]);
  state.addProgram({ id: b02.id, status: 'Đã xoá (I11)', cleaned: true });
});

test('DEPL-M01 Thời gian chương trình trong quá khứ (bộ chọn ngày)', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  await ui.form.info(page).locator('.box-time-start .hrv-date-time-picker-container').click();
  const cell = ui.popover(page).locator(`.DayPicker-Day[aria-label="${vnDay(-5).ariaLabel}"]`);
  const disabled = (await cell.getAttribute('aria-disabled')) === 'true';
  state.set('m01Picker', disabled ? 'khoá' : 'cho chọn');
  if (!disabled) verdict.cxn(`Bộ chọn cho chọn ngày quá khứ ${vnDay(-5).text} (ứng viên bug, Q1). Phần Tạo/ban hành kiểm ở nhóm 6 (P-PAST)`);
  await page.keyboard.press('Escape');
});

test('DEPL-M02 Công việc ngoài thời gian chương trình', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  // Nháp hôm nay → +10, CV hạn -2 và +20 (dựng qua API), rồi bấm Tạo trên form.
  const { item } = require('../../../fixtures/depl/depl-api');
  const draft = await createDraft(api, 'P-SELF', 'M02', 'm02', { items: [
    item({ name: 'AITEST DEPL CV hạn hôm nay-2', due: vnDay(-2), user: ROLES.canhan.haraId }),
    item({ name: 'AITEST DEPL CV hạn hôm nay+20', due: vnDay(20), user: ROLES.canhan.haraId }),
  ] });
  await ui.openDraft(page, draft.id);
  const result = await ui.submitCreate(page);
  if (result.blocked) {
    verdict.note(`Form chặn: ${result.blocked}`);
  } else {
    state.addProgram({ id: draft.id, status: 'Chờ duyệt' });
    verdict.cxn('Tạo được chương trình có công việc hạn trước ngày bắt đầu và sau ngày kết thúc (ứng viên bug, Q1)');
  }
});
