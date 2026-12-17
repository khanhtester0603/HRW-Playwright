const { test, expect, state, ids } = require('../../../fixtures/depl/depl-test');
const { RUN, PREFIX, DELETE_REASON, FILES, STORE } = require('../../../fixtures/depl/depl-data');
const { programContext, createDraft } = require('../../../fixtures/depl/depl-flow');
const ui = require('../../../fixtures/depl/depl-ui');
const { xlsxSheets } = require('../../../fixtures/depl/depl-xlsx');
const { sidebar, paths } = require('../../../environments/staging/pages/DEPL');

// DEPL nhóm 1 – chỉ đọc: A01–A04, B01, B15, D01, D02, L01–L03 (+ bước dọn rác lượt cũ, test data mục 5.6).
// Chạy: DEPL_ALLOW_WRITE=1 npm run test:depl (xem README phần DEPL).

test.describe.configure({ mode: 'default', timeout: 240_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

test('DEPL-00 chuẩn bị: dọn lượt cũ > 1 ngày, đọc cấu hình', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const ctx = await programContext(api);
  verdict.note(`RUN ${RUN}; lọc hạn mặc định ${ctx.filterFrom} ngày trước → ${ctx.filterTo} ngày tới; isAllowEditResultJob=${ctx.allowEditResult}`);
  // Mục 5.6: lượt bị dừng giữa chừng → xoá mọi "AITEST DEPL <RUN cũ hơn 1 ngày>".
  // Quy tắc riêng của lượt cũ: mã lượt 12 chữ số (runStamp). Xoá với đúng mã đó để đọc lại tên ngay trước khi xoá.
  const old = (await api.paging(PREFIX)).map(p => {
    const m = String(p.name).match(/^AITEST DEPL (\d{12})(?: |$)/);
    if (!m || m[1] === RUN) return null;
    const t = Date.UTC(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6, 8), +m[1].slice(8, 10) - 7, +m[1].slice(10, 12));
    return Date.now() - t > 24 * 3600 * 1000 ? { ...p, oldRun: m[1] } : null;
  }).filter(Boolean);
  for (const p of old) {
    const r = await api.remove(p.id, { run: p.oldRun });
    verdict.note(`Dọn lượt cũ: ${p.name} (${p.id}) → ${r.status}`);
    state.addProgram({ run: 'cũ', name: p.name, id: p.id, status: `xoá khi dọn lượt cũ (${r.status})`, cleaned: true });
  }
});

test('DEPL-A01 Admin vào module và thấy đủ menu', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  await ui.goto(page, '/deploy');
  await expect(page).toHaveURL(/\/deploy\/doing/);
  const s = sidebar(page);
  for (const name of ['doing', 'myTasks', 'myStores', 'approvalTasks', 'config']) await expect(s.links[name]).toHaveCount(1);
  await expect(s.management).toBeVisible();
  await expect(s.reports).toBeVisible();
  for (const name of ['createdByMe', 'approvedByMe', 'reportByProgram', 'reportByTask', 'reportByStore']) {
    await expect(s.links[name], name).toHaveCount(1);
  }
});

const EMPLOYEES = ['cht', 'nvch', 'canhan', 'duyet1', 'ngoai'];

test('DEPL-A02 Nhân viên thường chỉ thấy menu giới hạn', { tag: '@depl' }, async ({ as }) => {
  for (const role of EMPLOYEES) {
    const page = await as(role);
    await ui.goto(page, '/deploy/doing');
    await ui.settle(page, 2000);
    const s = sidebar(page);
    if (await s.links.reportByStore.count() === 0) { await s.reports.click(); await page.waitForTimeout(800); }
    for (const name of ['doing', 'myTasks', 'myStores', 'approvalTasks', 'reportByStore']) await expect(s.links[name], `${role}: ${name}`).toHaveCount(1);
    for (const name of ['createdByMe', 'approvedByMe', 'config', 'reportByProgram', 'reportByTask']) await expect(s.links[name], `${role}: không có ${name}`).toHaveCount(0);
    await expect(s.management, `${role}: không có Quản lý chương trình`).toHaveCount(0);
  }
});

test('DEPL-A03 Nhân viên mở thẳng URL trang quản lý', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('cht');
  await ui.goto(page, '/deploy/create');
  await expect(page).toHaveURL(/\/deploy\/doing/, { timeout: 20_000 });
  for (const path of [paths.createdByMe, paths.approvedByMe, paths.config, paths.reportByProgram, paths.reportByTask]) {
    await ui.goto(page, path);
    await ui.settle(page, 3000);
    const url = new URL(page.url()).pathname;
    const text = await page.locator('main').innerText().catch(() => '');
    if (url === path && /Tên chương trình|Cấu hình chung|Cửa hàng đã hoàn thành|Thời gian thực hiện/.test(text)) {
      verdict.cxn(`${path}: nhân viên vẫn mở được và thấy dữ liệu quản lý`);
    } else {
      verdict.note(`${path} → ${url}`);
    }
  }
});

test('DEPL-A04 [API] Nhân viên không có quyền quản lý', { tag: '@depl' }, async ({ as, verdict }) => {
  const admin = await as.api('admin');
  const cht = await as.api('cht');
  expect((await admin.checkPermission()).success).toBe(true);
  expect((await cht.checkPermission()).success).toBe(false);
  const list = await cht.get('checklist/pagingsetting?page=1&page_size=20');
  const others = (list.body.data || []).filter(p => p.createdBy !== 2000001098396);
  if (others.length) verdict.cxn(`pagingsetting của CHT trả ${others.length} chương trình của người khác (ví dụ "${others[0].name}")`);
  else verdict.note(`pagingsetting CHT: ${list.status}, ${(list.body.data || []).length} dòng`);
});

test('DEPL-B01 Form tạo hiển thị đủ trường và mặc định', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  const setting = await api.setting();
  await ui.openCreate(page);
  const info = ui.form.info(page);
  for (const label of ['Thời gian bắt đầu', 'Thời gian kết thúc', 'Kênh áp dụng', 'Loại chương trình', 'Độ ưu tiên', 'Nội dung',
    'Người duyệt chương trình', '+ Thêm vòng duyệt', '+ Thêm người nhận thông báo']) {
    await expect(info.getByText(label, { exact: true }).first(), label).toBeVisible();
  }
  await expect(info.getByText(/^Người hỗ trợ giải đáp thông tin/)).toBeVisible();
  await expect(info.getByText(/^Vị trí công việc thực hiện công việc triển khai tại các cửa hàng/)).toBeVisible();
  await expect(info.locator('.deploy-approve_round-item')).toHaveCount(0);
  // Vị trí mặc định = deployment/setting.jobtitle_Ids (đọc tên từ chương trình tạm không lưu: so số lượng badge).
  await expect(info.locator('.deploy-config-jobtitle .hrv-badges')).toHaveCount(setting.jobtitle_Ids.length);
  for (const b of ['Hủy', 'Lưu nháp', 'Tạo']) await expect(page.getByRole('button', { name: b, exact: true })).toBeVisible();
  await expect(ui.form.saveDraftButton(page)).toBeDisabled();
  expect(await ui.form.createLooksDisabled(page)).toBe(true);
});

test('DEPL-B15 Tên loại chương trình nhất quán', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  const shown = (await api.types()).filter(t => String(t.isShow) === 'True').map(t => t.name);
  await ui.openCreate(page);
  await ui.form.info(page).locator('.task-box-dropdown').filter({ hasText: 'Chọn loại chương trình' }).click();
  await expect(ui.popover(page).locator('.task-box-dropdown-line-item').first()).toBeVisible();
  const formTypes = (await ui.popover(page).locator('.task-box-dropdown-list-data').innerText()).split('\n').map(t => t.trim()).filter(Boolean);
  expect(formTypes.sort()).toEqual([...shown].sort());
  await page.keyboard.press('Escape');
  await ui.goto(page, '/deploy/doing');
  await ui.settle(page, 2000);
  await page.locator('main').getByText('Chọn loại', { exact: true }).click();
  const filterText = await ui.popover(page).innerText();
  if (/Chương trình thu cũ - đổi mới/.test(filterText) || !/Thu cũ - đổi mới/.test(filterText)) verdict.note(`Bộ lọc: ${filterText.replace(/\n/g, ', ')}`);
  else verdict.cxn('Form ghi "Chương trình thu cũ - đổi mới", bộ lọc ở /deploy/doing ghi "Thu cũ - đổi mới" (Q13)');
});

test('DEPL-D01 Hộp nhập và file mẫu', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  await ui.form.taskList(page).getByText('Nhập từ file', { exact: true }).click();
  const dialog = ui.modal(page, 'Nhập công việc từ file');
  await expect(dialog).toContainText('Tối đa 500 dòng');
  const text = await dialog.textContent();
  expect(text).toMatch(/500/);
  expect(text).toMatch(/\.xlsx/);
  expect(text).toMatch(/5\s?MB/i);
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByText('Tải file mẫu', { exact: true }).click()]);
  expect(download.suggestedFilename()).toMatch(/Mau_nhap_cong_viec_trien_khai\.xlsx/);
  const file = test.info().outputPath('mau.xlsx');
  await download.saveAs(file);
  const sheets = xlsxSheets(file);
  expect(sheets.names).toEqual(['Danh sách công việc', 'Hướng dẫn', 'Danh mục cửa hàng']);
  expect(sheets.header).toEqual(['Loại (*)', 'Tên (*)', 'Mô tả', 'Ngày bắt đầu', 'Ngày kết thúc', 'Hình thức giao', 'Mã nhân viên thực hiện', 'Mã cửa hàng', 'Cách hoàn thành']);
  state.set('templateNoStore', sheets.stores);
  verdict.note(`Danh mục cửa hàng (form trống): ${sheets.stores.join(' | ').slice(0, 200)}`);
});

test('DEPL-D02 Danh mục cửa hàng khi chưa chọn cửa hàng', { tag: '@depl' }, async ({ verdict }) => {
  const stores = state.get('templateNoStore');
  if (!stores) verdict.skip('D01 chưa tải được file mẫu');
  expect(stores.join(' ')).toContain('Chương trình chưa chọn cửa hàng');
});

test('DEPL-L01 Trang cấu hình hiển thị khớp API', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  const [system, types, channels, priorities] = await Promise.all([api.systemSetting(), api.types(), api.channels(), api.priorities()]);
  await ui.goto(page, '/deploy/config');
  await ui.settle(page, 3000);
  const main = page.locator('main');
  const text = await main.innerText();
  for (const s of ['Cấu hình chung', 'Loại chương trình', 'Kênh áp dụng', 'Vị trí công việc thực hiện tại cửa hàng', 'Độ ưu tiên', 'Loại yêu cầu xử lý lại']) {
    expect(text, s).toContain(s);
  }
  // Không bấm lưu, không sửa: chỉ đối chiếu các mục API có trong trang (mục nằm ở tab khác thì mở tab rồi đọc).
  const missing = [];
  for (const [label, names] of [['Loại chương trình', types.filter(t => String(t.isShow) === 'True').map(t => t.name)],
    ['Kênh áp dụng', channels.filter(c => String(c.isShow) === 'True').map(c => c.name)], ['Độ ưu tiên', priorities.map(p => p.name)]]) {
    await main.getByText(label, { exact: true }).first().click().catch(() => {});
    await ui.settle(page, 1500);
    const t = await main.innerText();
    for (const n of names) if (!t.includes(n)) missing.push(`${label}: ${n}`);
  }
  verdict.note(`system_setting: sửa kết quả=${system.isAllowEditResultJob}, lọc ${system.defaultFilterTaskEndDateFrom}/${system.defaultFilterTaskEndDateTo}`);
  if (missing.length) verdict.cxn(`Trang cấu hình không hiện: ${missing.join('; ')}`);
});

test('DEPL-L02 Form tạo dùng vị trí thực hiện mặc định', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  await ui.openCreate(page);
  const badges = (await ui.form.info(page).locator('.deploy-config-jobtitle .hrv-badges').allInnerTexts()).map(t => t.trim()).sort();
  // Tên vị trí của jobtitle_Ids lấy từ nháp tạm ở D02? Không tạo dữ liệu: đối chiếu với tài liệu (10/12) khi id không đổi.
  const api = await as.api('admin');
  const ids = (await api.setting()).jobtitle_Ids;
  expect(badges.length).toBe(ids.length);
  if (JSON.stringify(ids) === JSON.stringify([8216, 7172, 7109])) {
    expect(badges).toEqual(['Cửa hàng trưởng', 'JOB-AITEST-N8-261112-J1', 'Nhân Viên IT']);
  }
});

test('DEPL-L03 Form tạo chỉ hiện loại và kênh đang bật', { tag: '@depl' }, async ({ as }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  const channels = await api.channels();
  await ui.openCreate(page);
  const labels = ui.form.info(page).locator('.channels-checked-list label');
  const expected = ['Cửa hàng', ...channels.filter(c => String(c.isShow) === 'True').map(c => c.name)];
  // "Cửa hàng" hiện trước, các kênh còn lại tải sau (lượt 17/12 đọc lúc mới có "Cửa hàng"): chờ danh sách ổn định rồi mới so.
  const read = async () => (await labels.allInnerTexts()).map(t => t.trim()).sort();
  await expect.poll(read, { timeout: 30_000 }).toEqual([...expected].sort());
  const shown = await read();
  expect(shown).toEqual([...expected].sort());
  for (const hidden of channels.filter(c => String(c.isShow) !== 'True')) expect(shown).not.toContain(hidden.name);
});
