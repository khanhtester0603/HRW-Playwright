const { test, expect, state, ids, need } = require('../../../fixtures/depl/depl-test');
const { API, ROLES, STORE, FILES, RUN, PREFIX } = require('../../../fixtures/depl/depl-data');
const { TASKS, vnDay } = require('../../../fixtures/depl/depl-api');
const { programContext } = require('../../../fixtures/depl/depl-flow');
const ui = require('../../../fixtures/depl/depl-ui');
const { stepWithShot } = require('../../../fixtures/platform-test');

// DEPL nhóm 4 – sau khi P-STD ban hành (chạy sau 03). Thứ tự theo QC:
// F03, H09, H01, G01, A05, A06, (ảnh báo cáo trước), F07+F04+F05, F01, F10, F11, G08, G03, G09, G04, G05/G06, G07, G10,
// H02, H03, H08, H10, H11, H04, H07, J02–J05, J07–J10, K01–K04.
// Lệch so với thứ tự QC: H10, H11 chạy trước H04 vì cần CV5 còn chờ duyệt.

test.describe.configure({ mode: 'default', timeout: 300_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const std = verdict => {
  const p = need(verdict, state.get('std'), 'P-STD');
  if (!state.get('stdPublishedAt')) verdict.skip('P-STD chưa ban hành (E12 chưa đạt)');
  return p;
};
const clean = s => s.replace(/[ \t]+/g, ' ');
const mainText = async page => clean(await page.locator('main').innerText());
const MY = '/deploy/mytask';
const MY_STORE = '/deploy/mydepartmenttask?is_my_dept_task_menu=true';

// Dòng công việc của P-STD trong Công việc của tôi / Cửa hàng của tôi (href chứa id chương trình).
async function taskRows(page, path, query, pid, tab) {
  await ui.searchTasks(page, path, query, tab);
  return page.locator(`a.deploy-mytask-body-item[href*="/${pid}/"]`);
}
async function openFromList(page, path, taskName, pid, tab) {
  const rows = (await taskRows(page, path, taskName, pid, tab)).filter({ hasText: taskName });
  await expect(rows.first(), `${taskName} trong ${path}`).toBeVisible({ timeout: 20_000 });
  const href = await rows.first().getAttribute('href');
  await ui.goto(page, href);
  await expect(ui.drawer(page)).toBeVisible({ timeout: 30_000 });
  await ui.settle(page, 1500);
  state.set(`href:${taskName}`, href);
  return href;
}
const drawerText = async page => clean(await ui.drawer(page).innerText());
const completeBtn = page => ui.drawer(page).locator('.task-drawer-body__completed-btn');

test('DEPL-F03 Chương trình tới người nhận sau ban hành', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  for (const role of ['cht', 'nvch', 'canhan']) {
    const page = await as(role);
    await ui.goto(page, '/deploy/doing');
    await ui.settle(page, 3000);
    const card = page.locator(`main a[href="/deploy/doing/detail/${p.id}"]`).first();
    await expect(card, `${role} thấy thẻ chương trình`).toBeVisible({ timeout: 20_000 });
    const text = clean(await card.innerText());
    const all = await mainText(page);
    const unconfirmed = all.indexOf('Chưa xác nhận');
    const confirmed = all.indexOf('Đã xác nhận');
    const at = all.indexOf(p.name);
    const inUnconfirmed = unconfirmed >= 0 && at > unconfirmed && (confirmed < 0 || confirmed < unconfirmed || at < confirmed);
    if (!inUnconfirmed) verdict.cxn(`${role}: không xác định được thẻ nằm ở nhóm Chưa xác nhận`);
    for (const t of ['Mua 1 tặng 1', 'cửa hàng']) await verdict.check(() => expect(text).toContain(t), `${role}: thẻ thiếu "${t}"`);
    if (role === 'cht') verdict.note(`Thẻ: ${text.slice(0, 200)}`);
  }
});

// Cột Kết quả của công việc chưa nộp theo ngày bắt đầu của công việc (DEPL-BUG-08 đã rút lại ngày 11/12, lỗi test case):
// bắt đầu ở tương lai → "Công việc này vẫn chưa đến hạn thực hiện"; đã qua ngày bắt đầu → câu theo cách hoàn thành.
const PENDING_RESULT = {
  notStarted: 'Công việc này vẫn chưa đến hạn thực hiện',
  file: 'Công việc chưa được đính kèm kết quả và đánh dấu hoàn thành',
  quick: 'Công việc chưa được đánh dấu hoàn thành',
};

test('DEPL-H09 Tab Tất cả liệt kê công việc chưa nộp', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const api = await as.api('admin');
  const cv5 = ((await api.program(p.id)).items || []).find(i => i.name === TASKS.cv5);
  expect(cv5, `${TASKS.cv5} có trong P-STD`).toBeTruthy();
  const start = Date.parse(cv5.startDate);
  expect(Number.isFinite(start), `ngày bắt đầu CV5 (${cv5.startDate})`).toBe(true);
  // CV5 yêu cầu file (is_Require_File). Sát mốc bắt đầu (±1 phút) hệ thống không ghi câu nào: không kết luận được.
  if (Math.abs(start - Date.now()) < 60_000) verdict.skip(`Đang đúng mốc bắt đầu CV5 (${cv5.startDate}), cột Kết quả để trống theo quy tắc`);
  const expected = start > Date.now() ? PENDING_RESULT.notStarted : PENDING_RESULT.file;
  verdict.note(`CV5 bắt đầu ${cv5.startDate}, kỳ vọng "${expected}"`);
  const page = await as('duyet1');
  let text;
  await stepWithShot(page, `DUYET1 mở Công việc cần duyệt → Tất cả, tìm dòng ${TASKS.cv5}`, async () => {
    await ui.openApprovalList(page, 'Tất cả');
    const row = ui.approvalRow(page, TASKS.cv5, p.name).first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    text = clean(await row.innerText());
  }, { role: 'DUYET1' });
  expect(text).toContain(STORE.code);
  expect(text).toContain('Chưa thực hiện');
  expect(text).toContain(expected);
  for (const other of Object.values(PENDING_RESULT).filter(t => t !== expected)) expect(text).not.toContain(other);
});

test('DEPL-H01 Công việc cửa hàng tới đúng người thực hiện', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const cht = await as('cht');
  const rows = await taskRows(cht, MY_STORE, 'AITEST DEPL CV', p.id);
  const texts = (await rows.allInnerTexts()).map(clean);
  for (const t of [TASKS.cv4, TASKS.cv5, TASKS.cv6]) expect(texts.some(x => x.includes(t)), `CHT thấy ${t}`).toBe(true);
  expect(texts.every(x => x.includes(STORE.code))).toBe(true);
  const nvch = await as('nvch');
  const n = await (await taskRows(nvch, MY_STORE, 'AITEST DEPL CV', p.id)).count();
  if (n) verdict.cxn(`NVCH (JOB-AITEST-1) thấy ${n} công việc cửa hàng (Q10)`);
  else verdict.note('NVCH không thấy công việc cửa hàng');
});

test('DEPL-G01 Công việc cá nhân hiện cho đúng người', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('canhan');
  const texts = (await (await taskRows(page, MY, 'AITEST DEPL CV', p.id)).allInnerTexts()).map(clean);
  for (const t of [TASKS.cv1, TASKS.cv2, TASKS.cv3, TASKS.cv31, TASKS.cv32]) expect(texts.some(x => x.includes(t)), `CANHAN thấy ${t}`).toBe(true);
  const nvch = await as('nvch');
  expect(await (await taskRows(nvch, MY, 'AITEST DEPL CV', p.id)).count()).toBe(0);
});

test('DEPL-A05 Người ngoài mở link chương trình đã ban hành', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('ngoai');
  await ui.openProgram(page, p.id);
  const url = page.url();
  const text = await mainText(page);
  const sees = text.includes(p.name);
  const canConfirm = /Xác nhận đã hiểu rõ/.test(text);
  verdict.note(`NGOAI → ${new URL(url).pathname}; thấy tên: ${sees}; nút xác nhận hiểu: ${canConfirm}`);
  if (sees) verdict.cxn(`NGOAI (không thuộc cửa hàng, không là người nhận) xem được nội dung chương trình${canConfirm ? ' và có nút Xác nhận đã hiểu rõ' : ''} (Q11)`);
});

test('DEPL-A06 Người ngoài không thấy chương trình ở danh sách', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('ngoai');
  await ui.goto(page, '/deploy/doing');
  await ui.settle(page, 3000);
  expect(await mainText(page)).not.toContain(p.name);
  expect(await (await taskRows(page, MY, 'AITEST DEPL CV', p.id, 'Tất cả')).count()).toBe(0);
  expect(await (await taskRows(page, MY_STORE, 'AITEST DEPL CV', p.id, 'Tất cả')).count()).toBe(0);
});

test('chuẩn bị K01/K03: số liệu báo cáo trước khi hoàn thành', { tag: '@depl' }, async ({ as }) => {
  const p = state.get('std');
  test.skip(!p || !state.get('stdPublishedAt'), 'P-STD chưa ban hành');
  const page = await as('admin');
  state.set('k01Before', await programReportRow(page, p.name));
  state.set('k03Before', await storeReportRow(page));
});

async function programReportRow(page, name) {
  await ui.goto(page, '/deploy/report/implemented-deploy');
  await ui.settle(page, 2500);
  await page.getByPlaceholder('Nhập tên chương trình hoặc mô tả', { exact: true }).fill(name);
  await page.keyboard.press('Enter');
  await ui.settle(page, 3000);
  const row = page.locator('main').locator('div, tr').filter({ hasText: name }).filter({ hasText: /\d+\s*\/\s*\d+/ }).last();
  return (await row.count()) ? clean(await row.innerText()).replace(/\n/g, ' | ') : '';
}

async function storeReportRow(page) {
  await ui.goto(page, '/deploy/report/implemented-store');
  await ui.settle(page, 3000);
  const row = page.locator('main .table-service-report-row').filter({ hasText: STORE.code }).first();
  if (!(await row.count())) {
    const search = page.locator('main input[placeholder]').first();
    if (await search.count()) { await search.fill(STORE.code); await page.keyboard.press('Enter'); await ui.settle(page, 2500); }
  }
  return (await row.count()) ? clean(await row.innerText()).replace(/\n/g, ' | ') : '';
}

test('DEPL-F07 Thống kê đọc, hiểu theo nhóm cửa hàng', ids('DEPL-F07', 'DEPL-F04', 'DEPL-F05'), async ({ as, verdict }) => {
  const p = std(verdict);
  const api = await as.api('admin');
  const stats = async () => ui.readStats(api, p.id);
  const fmt = s => ['userStore', 'userManagerStore', 'userCompany'].map(k => `${k} ${s[k].countSeen}/${s[k].countConfirm}/${s[k].countAll}`).join('; ');
  const s0 = await stats();
  // NVCH đọc rồi xác nhận (F04).
  const nvch = await as('nvch');
  await ui.openProgram(nvch, p.id);
  const s1 = await stats();
  const confirmBtn = page => page.locator('main').getByText('Xác nhận đã hiểu rõ', { exact: true }).first();
  await confirmBtn(nvch).click();
  let dialog = ui.lastModal(nvch);
  await expect(dialog).toContainText('Xác nhận bạn đã hiểu rõ');
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(nvch.locator('main')).toContainText('Bạn đã xác nhận hiểu rõ chương trình triển khai lúc', { timeout: 15_000 });
  const s2 = await stats();
  // CHT đọc, mở hộp rồi Đóng (F05), sau đó xác nhận.
  const cht = await as('cht');
  await ui.openProgram(cht, p.id);
  const s3 = await stats();
  await confirmBtn(cht).click();
  dialog = ui.lastModal(cht);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(dialog).toBeHidden();
  await ui.openProgram(cht, p.id);
  await expect(confirmBtn(cht), 'F05: Đóng không ghi nhận').toBeVisible();
  const s4 = await stats();
  expect(s4.userManagerStore.countConfirm + s4.userStore.countConfirm, 'F05').toBe(s3.userManagerStore.countConfirm + s3.userStore.countConfirm);
  await confirmBtn(cht).click();
  dialog = ui.lastModal(cht);
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(cht.locator('main')).toContainText('Bạn đã xác nhận hiểu rõ', { timeout: 15_000 });
  const s5 = await stats();
  verdict.note(`đọc/hiểu/tất cả: s0 ${fmt(s0)} → NVCH đọc ${fmt(s1)} → NVCH hiểu ${fmt(s2)} → CHT đọc ${fmt(s3)} → CHT hiểu ${fmt(s5)}`);
  expect(s1.userStore.countSeen, 'NVCH đọc: nhóm nhân viên cửa hàng +1').toBe(s0.userStore.countSeen + 1);
  expect(s2.userStore.countConfirm, 'NVCH hiểu: +1').toBe(s1.userStore.countConfirm + 1);
  const chtSeenMgr = s3.userManagerStore.countSeen - s2.userManagerStore.countSeen;
  const chtSeenStore = s3.userStore.countSeen - s2.userStore.countSeen;
  if (chtSeenMgr !== 1) verdict.cxn(`CHT đọc: nhóm Quản lý +${chtSeenMgr}, nhóm Nhân viên +${chtSeenStore} (CHT có là quản lý?)`, 'DEPL-F07');
  // % trên khung Thống kê.
  const admin = await as('admin');
  await ui.openProgram(admin, p.id);
  const statText = clean(await admin.locator('main').innerText());
  const block = statText.slice(statText.indexOf('Thống kê số lượng đọc'), statText.indexOf('Thống kê số lượng đọc') + 600).replace(/\n/g, ' | ');
  verdict.note(`Khung thống kê: ${block.slice(0, 300)}`);
  // F04: không tạo dòng lịch sử.
  if (/xác nhận hiểu/i.test(statText.slice(statText.indexOf('Lịch sử')))) verdict.note('F04: lịch sử có dòng xác nhận hiểu');
  state.set('f07Done', true);
});

test('DEPL-F01 Chi tiết chương trình đã ban hành', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('canhan');
  await ui.openProgram(page, p.id);
  const text = await mainText(page);
  for (const t of [p.name, 'Các công việc cần thực hiện', TASKS.stage, TASKS.cv1, 'Xác nhận đã hiểu rõ', 'Bình luận', 'Liên hệ hỗ trợ', 'Thông tin chương trình', 'Lịch sử']) {
    await verdict.check(() => expect(text).toContain(t), `Chi tiết thiếu "${t}"`);
  }
  const bookmarks = await page.locator('main [class*="bookmark"]').count();
  verdict.note(`Dấu bookmark: ${bookmarks}`);
  if (!bookmarks) verdict.cxn('Không thấy dấu bookmark ở công việc của CANHAN');
});

test('DEPL-F10 Bình luận', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const nvch = await as('nvch');
  await ui.openProgram(nvch, p.id);
  const box = nvch.locator('main').locator('[contenteditable=true], textarea').filter({ visible: true }).last();
  await box.click();
  await nvch.keyboard.type(`AITEST DEPL bình luận ${RUN} @${ROLES.cht.name.split(' ').pop()}`);
  await ui.settle(nvch, 1500);
  const mention = ui.popover(nvch).getByText(ROLES.cht.name).first();
  const mentioned = await mention.isVisible().catch(() => false);
  if (mentioned) await mention.click();
  await nvch.keyboard.press('Enter');
  await ui.settle(nvch, 2500);
  const cht = await as('cht');
  await ui.openProgram(cht, p.id);
  await expect(cht.locator('main')).toContainText(`AITEST DEPL bình luận ${RUN}`, { timeout: 20_000 });
  verdict.cxn(`Bình luận hiện cho CHT; nhắc tên ${mentioned ? 'đã chọn được' : 'không bật danh sách gợi ý'}; trả lời/thích và thông báo nhắc tên chưa kiểm tự động`);
});

test('DEPL-F11 Liên hệ hỗ trợ', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await ui.openProgram(page, p.id);
  const text = await mainText(page);
  const block = text.slice(text.indexOf('Liên hệ hỗ trợ'), text.indexOf('Liên hệ hỗ trợ') + 200);
  verdict.note(block.replace(/\n/g, ' | '));
  expect(block).toContain(ROLES.admin.name);
  if (!/\d{9,}/.test(block.replace(/\s/g, ''))) verdict.cxn('Khung Liên hệ hỗ trợ không có SĐT');
});

test('DEPL-G08 Người khác mở công việc cá nhân', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const canhan = await as('canhan');
  const href = await openFromList(canhan, MY, TASKS.cv1, p.id);
  const nvch = await as('nvch');
  await ui.goto(nvch, href);
  await ui.settle(nvch, 3000);
  const visible = await ui.drawer(nvch).isVisible().catch(() => false);
  const btn = visible ? await completeBtn(nvch).count() : 0;
  verdict.note(`NVCH mở ${href}: drawer ${visible ? 'hiện' : 'không hiện'}, nút hoàn thành ${btn}`);
  if (btn) verdict.cxn('NVCH thấy nút Đánh dấu hoàn thành ở công việc cá nhân của CANHAN');
});

test('DEPL-G03 Hoàn thành công việc "nhấn nút"', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('canhan');
  await openFromList(page, MY, TASKS.cv1, p.id);
  const r = await ui.completeTask(page, { note: 'AITEST ghi chú CV1' });
  expect(r.status).toBe(200);
  state.set('g03Request', { url: r.url, body: r.request });
  await expect(ui.drawer(page)).toContainText('Công việc đã được thực hiện vào', { timeout: 15_000 });
  const text = await drawerText(page);
  expect(text).toContain('AITEST ghi chú CV1');
  for (const t of ['Chỉnh sửa kết quả', 'Huỷ kết quả', 'Hủy kết quả']) if (text.includes(t)) verdict.cxn(`Có "${t}" sau khi hoàn thành`);
  const done = await taskRows(page, MY, TASKS.cv1, p.id, 'Đã thực hiện');
  await expect(done.filter({ hasText: TASKS.cv1 })).toHaveCount(1);
});

test('DEPL-G09 [API] Hoàn thành hộ người khác', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const g03 = need(verdict, state.get('g03Request'), 'request G03');
  const canhan = await as('canhan');
  let href;
  await stepWithShot(canhan, `CANHAN mở công việc cá nhân ${TASKS.cv2} (chưa hoàn thành)`, async () => {
    href = await openFromList(canhan, MY, TASKS.cv2, p.id);
  }, { role: 'CANHAN' });
  const cv2Id = href.split('/').pop();
  const nvch = await as('nvch');
  const body = { ...g03.body, id: cv2Id, description: 'AITEST G09 hoàn thành hộ' };
  const r = await nvch.context().request.post(g03.url, { data: body });
  const res = await r.json().catch(() => ({}));
  const sent = `NVCH gửi POST ${new URL(g03.url).pathname} cho ${TASKS.cv2} của CANHAN → ${r.status()} ${JSON.stringify(res).slice(0, 160)}`;
  verdict.note(sent);
  let doneNow;
  await stepWithShot(canhan, `Từ phiên NVCH gửi POST ${new URL(g03.url).pathname} hoàn thành ${TASKS.cv2}; CANHAN mở lại công việc`, async () => {
    await ui.goto(canhan, href);
    await ui.settle(canhan, 2500);
    const done = async () => /Công việc đã được thực hiện vào|AITEST G09 hoàn thành hộ/.test(await drawerText(canhan));
    doneNow = await expect.poll(done, { timeout: 15_000 }).toBe(true).then(() => true, () => false);
  }, { role: 'CANHAN' });
  if (doneNow) {
    state.set('g09Breach', true);
    verdict.fail(`${sent}. Công việc của CANHAN chuyển "Đã thực hiện" với ghi chú của NVCH; dừng G04`);
  }
});

test('DEPL-G04 Hoàn thành công việc "yêu cầu file"', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  if (state.get('g09Breach')) verdict.skip('CV2 đã bị hoàn thành hộ ở G09');
  const page = await as('canhan');
  await openFromList(page, MY, TASKS.cv2, p.id);
  await expect(completeBtn(page)).toBeDisabled();
  const r = await ui.completeTask(page, { file: FILES.resultText });
  expect(r.url).toMatch(/task\/update/);
  await expect(ui.drawer(page)).toContainText('Công việc đã được thực hiện vào', { timeout: 15_000 });
  await expect(ui.drawer(page)).toContainText('aitest_ketqua.txt');
  const d = await as('duyet1');
  await ui.openApprovalList(d, 'Tất cả');
  await expect(ui.approvalRow(d, TASKS.cv2, p.name)).toHaveCount(0);
});

test('DEPL-G05 Hoàn thành công việc cha qua việc con', ids('DEPL-G05', 'DEPL-G06'), async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('canhan');
  const parentHref = await openFromList(page, MY, TASKS.cv3, p.id);
  let text = await drawerText(page);
  expect(text).toContain('Công việc này sẽ được hoàn thành nếu tất cả các công việc con được hoàn thành');
  await expect(completeBtn(page)).toHaveCount(0);
  // G06: mở việc con từ bảng của CV3.
  await ui.drawer(page).getByText(TASKS.cv31, { exact: true }).first().click();
  await ui.settle(page, 2000);
  const subUrl = new URL(page.url()).pathname;
  await verdict.check(() => expect(subUrl).toMatch(new RegExp(`/deploy/doing/detail/${p.id}/[^/]+/[^/]+$`)), 'URL việc con khác mẫu /:program/:parent/:sub', 'DEPL-G06');
  const title = await drawerText(page);
  await verdict.check(() => expect(title).toMatch(new RegExp(`${TASKS.cv3.replace(/[.]/g, '\\.')}\\s*>>\\s*${TASKS.cv31.replace(/[.]/g, '\\.')}`)), 'Tiêu đề không có "CV3 >> CV3.1"', 'DEPL-G06');
  if (await completeBtn(page).count()) await ui.completeTask(page);
  await ui.goto(page, parentHref);
  await expect(ui.drawer(page)).toBeVisible();
  await ui.settle(page, 2000);
  const mid = await drawerText(page);
  expect(mid).toMatch(new RegExp(`${TASKS.cv31.replace(/[.]/g, '\\.')}[\\s\\S]*?ĐÃ HOÀN THÀNH`));
  if (!/HOÀN THÀNH 1\/2/i.test(mid)) {
    const admin = await as('admin');
    await ui.openProgram(admin, p.id);
    const at = await mainText(admin);
    const line = at.slice(at.indexOf(TASKS.cv3), at.indexOf(TASKS.cv3) + 200).replace(/\n/g, ' ');
    verdict.note(`Drawer CV3 không có "HOÀN THÀNH 1/2" (bảng việc con ghi từng trạng thái); chi tiết chương trình: ${line}`);
    if (!/HOÀN THÀNH 1\/2/i.test(line)) verdict.fail('Không thấy "HOÀN THÀNH 1/2" ở drawer lẫn chi tiết chương trình sau khi xong CV3.1');
  }
  await ui.drawer(page).getByText(TASKS.cv32, { exact: true }).first().click();
  await ui.settle(page, 2000);
  if (!(await drawerText(page)).includes('Công việc đã được thực hiện vào')) await ui.completeTask(page, { file: FILES.resultText });
  await ui.goto(page, parentHref);
  await expect(ui.drawer(page)).toBeVisible();
  await ui.settle(page, 2000);
  text = await drawerText(page);
  verdict.note(`CV3 sau 2 việc con: ${text.slice(0, 200)}`);
  expect(text).toMatch(/Đã hoàn thành|ĐÃ HOÀN THÀNH|HOÀN THÀNH 2\/2/);
});

test('DEPL-G07 Lịch sử cập nhật kết quả', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const href = need(verdict, state.get(`href:${TASKS.cv1}`), 'link CV1');
  for (const role of ['canhan', 'admin']) {
    const page = await as(role);
    await ui.goto(page, href);
    await expect(ui.drawer(page)).toBeVisible({ timeout: 30_000 });
    await ui.settle(page, 2000);
    const text = await drawerText(page);
    const hist = text.slice(text.indexOf('Lịch sử cập nhật kết quả'));
    await verdict.check(() => expect(hist).toContain('AITEST ghi chú CV1'), `${role}: lịch sử kết quả thiếu ghi chú`);
    await verdict.check(() => expect(hist).toContain(ROLES.canhan.name), `${role}: lịch sử kết quả thiếu người`);
  }
});

test('DEPL-G10 Tiến độ cá nhân phía người tạo', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await ui.openProgram(page, p.id);
  const text = await mainText(page);
  const done = (text.match(/ĐÃ HOÀN THÀNH/g) || []).length;
  verdict.note(`"ĐÃ HOÀN THÀNH" xuất hiện ${done} lần`);
  expect(done).toBeGreaterThanOrEqual(state.get('g09Breach') ? 2 : 3);
  expect(text).not.toMatch(/HOÀN THÀNH 1\/2/);
});

test('DEPL-H02 Hoàn thành công việc cửa hàng "nhấn nút"', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const cht = await as('cht');
  await openFromList(cht, MY_STORE, TASKS.cv4, p.id);
  const r = await ui.completeTask(cht);
  expect(r.url).toMatch(/task\/update/);
  await expect(ui.drawer(cht)).toContainText('Công việc đã được thực hiện vào', { timeout: 15_000 });
  const admin = await as('admin');
  await ui.openProgram(admin, p.id);
  // Lượt 17/12 đọc main lúc trang chưa có dữ liệu (chuỗi rỗng): chờ bảng công việc có CV4 và trạng thái rồi mới đọc.
  await expect(admin.locator('main')).toContainText(TASKS.cv4, { timeout: 30_000 });
  await expect(admin.locator('main')).toContainText(/HOÀN THÀNH 1\/1/, { timeout: 15_000 }).catch(() => {});
  const text = await mainText(admin);
  const line = text.split('\n').find(l => l.includes(TASKS.cv4)) || '';
  verdict.note(`Dòng CV4: ${line}`);
  await admin.locator('main').getByText(TASKS.cv4, { exact: true }).first().click();
  await expect(ui.drawer(admin)).toBeVisible({ timeout: 20_000 });
  await ui.settle(admin, 1500);
  await expect(ui.drawer(admin)).toContainText(/1\/1 cửa hàng đã hoàn thành công việc này/);
  expect(text).toMatch(/HOÀN THÀNH 1\/1/);
});

test('DEPL-H03 Nộp kết quả cần duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const cht = await as('cht');
  await openFromList(cht, MY_STORE, TASKS.cv5, p.id);
  const intro = await drawerText(cht);
  if (!intro.includes('Công việc này yêu cầu cửa hàng đính kèm kết quả')) {
    verdict.note(`Câu hướng dẫn khác tài liệu: "${(intro.match(/Vui lòng đính kèm[^\n]*/) || ['(không thấy)'])[0]}"`);
  }
  const r = await ui.completeTask(cht, { file: FILES.resultImage, note: 'AITEST nộp CV5' });
  verdict.note(`Endpoint nộp: ${new URL(r.url).pathname}`);
  expect(r.status).toBe(200);
  await expect(ui.drawer(cht)).toContainText(`Chờ duyệt bởi ${ROLES.duyet1.name}`, { timeout: 15_000 });
  const d = await as('duyet1');
  await ui.openApprovalList(d, 'Chờ duyệt');
  const row = ui.approvalRow(d, TASKS.cv5, p.name).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  const text = clean(await row.innerText());
  for (const t of [STORE.code, 'aitest_ketqua.png', 'AITEST nộp CV5', ROLES.cht.name]) await verdict.check(() => expect(text).toContain(t), `Dòng chờ duyệt thiếu "${t}"`);
});

test('DEPL-H08 Sửa kết quả khi đang chờ duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const ctx = await programContext(await as.api('admin'));
  const cht = await as('cht');
  await openFromList(cht, MY_STORE, TASKS.cv5, p.id);
  const edit = ui.drawer(cht).getByText('Chỉnh sửa kết quả', { exact: true });
  const canEdit = await edit.isVisible().catch(() => false);
  verdict.note(`isAllowEditResultJob=${ctx.allowEditResult}; nút Chỉnh sửa kết quả ${canEdit ? 'có' : 'không'}`);
  if (!ctx.allowEditResult) {
    if (canEdit) verdict.cxn('Cờ = false nhưng vẫn có Chỉnh sửa kết quả');
    return;
  }
  expect(canEdit).toBe(true);
  await edit.click();
  await ui.settle(cht, 1000);
  const r = await ui.completeTask(cht, { file: FILES.resultText, note: 'AITEST sửa CV5' });
  verdict.note(`Sửa kết quả gọi ${new URL(r.url).pathname}`);
  const d = await as('duyet1');
  await ui.openApprovalList(d, 'Chờ duyệt');
  const text = clean(await ui.approvalRow(d, TASKS.cv5, p.name).first().innerText());
  expect(text).toMatch(/AITEST sửa CV5|aitest_ketqua\.txt/);
});

test('DEPL-H10 Xem chi tiết kết quả các cửa hàng', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await ui.openProgram(page, p.id);
  await page.locator('main').getByText(TASKS.cv5, { exact: true }).first().click();
  await expect(ui.drawer(page)).toBeVisible({ timeout: 20_000 });
  await ui.drawer(page).getByText('Xem chi tiết', { exact: true }).first().click();
  await ui.settle(page, 2500);
  const scope = page.locator('body');
  await scope.getByText(/^Chờ duyệt/).last().click().catch(() => {});
  await ui.settle(page, 1500);
  let text = clean(await scope.innerText());
  for (const c of ['Cửa hàng', 'Kết quả', 'Ghi chú', 'Người thực hiện', 'Người duyệt', 'Trạng thái']) await verdict.check(() => expect(text).toContain(c), `Bảng thiếu cột "${c}"`);
  await scope.getByText(STORE.code).last().click();
  await ui.settle(page, 2500);
  text = clean(await scope.innerText());
  for (const t of [ROLES.cht.name, ROLES.duyet1.name, 'Yêu cầu nhập hình ảnh hoặc tài liệu', 'Bình luận', 'Lịch sử cập nhật kết quả']) {
    await verdict.check(() => expect(text).toContain(t), `Chi tiết cửa hàng thiếu "${t}"`);
  }
});

test('DEPL-H11 [API] Người không phải người duyệt không duyệt được', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  // Lấy mẫu request duyệt của DUYET1 nhưng chặn không gửi (route abort), rồi CANHAN/NGOAI gửi lại. Mỗi bước có ảnh.
  const d = await as('duyet1');
  const duyet1 = { role: 'DUYET1' };
  state.set('h11Breach', false);
  await stepWithShot(d, `DUYET1 mở Công việc cần duyệt → Chờ duyệt: ${TASKS.cv5} của ${STORE.code} đang chờ`, async () => {
    await ui.openApprovalList(d, 'Chờ duyệt');
    await expect(ui.approvalRow(d, TASKS.cv5, p.name).first()).toBeVisible({ timeout: 20_000 });
  }, duyet1);
  let captured;
  await stepWithShot(d, 'DUYET1 bấm Duyệt kết quả, nhập ghi chú, bấm Duyệt (request được ghi lại và chặn, không tới server)', async () => {
    await d.route(/deployment\/task\//, async route => {
      if (route.request().method() === 'POST' && !captured) { captured = { url: route.request().url(), body: route.request().postData() }; return route.abort(); }
      return route.continue();
    });
    const row = ui.approvalRow(d, TASKS.cv5, p.name).first();
    await row.locator('.icon-table-deploy-actionmore').nth(0).click();
    const dialog = ui.modal(d, 'Duyệt kết quả');
    await dialog.locator('textarea').fill('AITEST H11 mẫu');
    await dialog.locator('button.depl_drawer_task-btn-success').click();
    await expect.poll(() => !!captured, { timeout: 15_000 }).toBe(true);
    await d.unroute(/deployment\/task\//);
  }, duyet1);
  state.set('h04Template', captured);
  const endpoint = `${new URL(captured.url).pathname}${new URL(captured.url).search}`;
  const steps = [`mẫu ${endpoint}`];
  verdict.note(`Mẫu duyệt: ${endpoint}`);
  for (const role of ['canhan', 'ngoai']) {
    const page = await as(role);
    await ui.openApprovalList(page, 'Chờ duyệt');
    expect(await ui.approvalRow(page, TASKS.cv5, p.name).count(), `${role} không thấy CV5`).toBe(0);
    const r = await page.context().request.post(captured.url, { data: captured.body, headers: { 'content-type': 'application/json' } });
    const sent = `${role.toUpperCase()} gửi duyệt → ${r.status()} ${(await r.text()).slice(0, 120)}`;
    verdict.note(sent);
    steps.push(sent);
  }
  await stepWithShot(d, 'DUYET1 kiểm tra lại CV5 trong Chờ duyệt', async () => {
    await ui.openApprovalList(d, 'Chờ duyệt');
    const row = ui.approvalRow(d, TASKS.cv5, p.name).first();
    try {
      await row.waitFor({ state: 'visible', timeout: 20_000 });
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
      await ui.openApprovalList(d, 'Đã hoàn thành');
      await expect(row, 'Chưa xác định trạng thái CV5 ở cả hai tab').toBeVisible({ timeout: 20_000 });
      state.set('h11Breach', true);
      verdict.fail(`CV5 đã chuyển sang Đã hoàn thành (ứng viên bug). ${steps.join(' | ')}`);
    }
  }, duyet1);
});

test('DEPL-H04 Duyệt hoàn thành kết quả', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  if (state.get('h11Breach')) verdict.skip('CV5 đã bị duyệt bởi người ngoài ở H11');
  const d = await as('duyet1');
  await ui.openApprovalList(d, 'Chờ duyệt');
  const row = ui.approvalRow(d, TASKS.cv5, p.name).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  const r = await ui.actOnResult(d, row, 'approve', 'AITEST duyệt CV5');
  verdict.note(`Endpoint duyệt: ${new URL(r.url).pathname}${new URL(r.url).search}`);
  expect(r.status).toBe(200);
  await ui.openApprovalList(d, 'Đã hoàn thành');
  await expect(ui.approvalRow(d, TASKS.cv5, p.name).first()).toBeVisible({ timeout: 20_000 });
  const cht = await as('cht');
  const done = await taskRows(cht, MY_STORE, TASKS.cv5, p.id, 'Đã thực hiện');
  await expect(done.filter({ hasText: TASKS.cv5 })).toHaveCount(1);
  const admin = await as('admin');
  await ui.openProgram(admin, p.id);
  await admin.locator('main').getByText(TASKS.cv5, { exact: true }).first().click();
  await expect(ui.drawer(admin)).toContainText(/1\/1 cửa hàng đã hoàn thành/, { timeout: 20_000 });
});

test('DEPL-H07 Công việc file + không bắt buộc duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const cht = await as('cht');
  await openFromList(cht, MY_STORE, TASKS.cv6, p.id);
  const r = await ui.completeTask(cht, { file: FILES.resultText });
  expect(r.url).toMatch(/task\/update/);
  await expect(ui.drawer(cht)).toContainText('Công việc đã được thực hiện vào', { timeout: 15_000 });
  const d = await as('duyet1');
  await ui.openApprovalList(d, 'Chờ duyệt');
  await expect(ui.approvalRow(d, TASKS.cv6, p.name)).toHaveCount(0);
});

// ---------- J. Danh sách, bộ lọc ----------

test('DEPL-J02 Bộ lọc và tìm kiếm danh sách chương trình', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('cht');
  await ui.goto(page, '/deploy/doing');
  await ui.settle(page, 2500);
  const search = page.getByPlaceholder('Nhập tên chương trình hoặc mô tả', { exact: true });
  await search.fill(`${PREFIX}${RUN}`);
  await page.keyboard.press('Enter');
  await ui.settle(page, 2500);
  await expect(page.locator(`main a[href="/deploy/doing/detail/${p.id}"]`).first()).toBeVisible();
  const pick = async (label, option) => {
    await page.locator('main').getByText(label, { exact: true }).first().click();
    await ui.popover(page).getByText(option, { exact: true }).first().click();
    await page.keyboard.press('Escape');
    await ui.settle(page, 2500);
  };
  const results = [];
  for (const [label, option, expected] of [['Chọn kênh áp dụng', 'Cửa hàng', true], ['Chọn loại', 'Mua 1 tặng 1', true], ['Chọn loại', 'Mở mới cửa hàng', false]]) {
    try {
      await pick(label, option);
      const has = await page.locator(`main a[href="/deploy/doing/detail/${p.id}"]`).count() > 0;
      results.push(`${label}=${option}: ${has ? 'có' : 'không'}`);
      if (has !== expected) verdict.fail(`Lọc ${label}=${option}: ${has ? 'có' : 'không có'} chương trình`);
    } catch (e) {
      results.push(`${label}=${option}: không thao tác được (${String(e.message).split('\n')[0].slice(0, 80)})`);
      verdict.cxn(`Không thao tác được bộ lọc ${label}`);
    }
  }
  verdict.note(results.join('; '));
});

test('DEPL-J03 Khung Công việc hôm nay / sắp tới', { tag: '@depl' }, async ({ as, verdict }) => {
  std(verdict);
  const page = await as('canhan');
  await ui.goto(page, '/deploy/doing');
  await ui.settle(page, 3000);
  const text = await mainText(page);
  const today = text.indexOf('Công việc hôm nay');
  const upcoming = text.indexOf('Công việc sắp tới');
  verdict.note(`Khung: hôm nay@${today}, sắp tới@${upcoming}`);
  const sectionOf = name => {
    const at = text.indexOf(name);
    if (at < 0) return 'không có';
    const marks = [['hôm nay', today], ['sắp tới', upcoming]].filter(([, i]) => i >= 0 && i < at).sort((a, b) => b[1] - a[1]);
    return marks[0]?.[0] || 'khác';
  };
  const s1 = sectionOf(TASKS.cv1);
  const s2 = sectionOf(TASKS.cv2);
  verdict.note(`CV1 (hạn hôm nay, đã hoàn thành ở G03): ${s1}; CV2 (hạn +3): ${s2}`);
  verdict.cxn(`CV1 → ${s1}, CV2 → ${s2}; quy tắc khung chưa có tài liệu (đã hoàn thành có còn hiện không)`);
});

const ymd = d => d.date.toISOString().slice(0, 10);
test('DEPL-J04 Bộ lọc mặc định Công việc của tôi', ids('DEPL-J04', 'DEPL-J05', 'DEPL-J10'), async ({ as, verdict }) => {
  const ctx = await programContext(await as.api('admin'));
  const page = await as('canhan');
  await ui.goto(page, MY);
  await ui.settle(page, 3000);
  const url = new URL(page.url());
  const q = Object.fromEntries(url.searchParams);
  verdict.note(`URL mặc định: ${url.search}`);
  for (const k of ['statuss', 'from_end', 'to_end', 'page', 'page_size']) expect(q[k], `URL có ${k}`).toBeDefined();
  const asDay = v => {
    const n = Number(v);
    const d = Number.isFinite(n) && n > 1e9 ? new Date(n > 1e12 ? n : n * 1000) : new Date(v);
    return new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  };
  expect(asDay(q.from_end), 'from_end').toBe(ymd(vnDay(-ctx.filterFrom)));
  expect(asDay(q.to_end), 'to_end').toBe(ymd(vnDay(ctx.filterTo)));
  const filterText = await mainText(page);
  verdict.note(`Bộ lọc hiển thị: ${(filterText.match(/Bộ lọc đang áp dụng:[^\n]*/) || [''])[0]}`);
  // J10: đổi bộ lọc qua URL, tải lại, giữ nguyên.
  const changed = new URL(url);
  changed.searchParams.set('statuss', '0');
  changed.searchParams.set('to_end', q.to_end.replace(/\d+/, m => m)); // giữ định dạng
  await ui.goto(page, changed.pathname + changed.search);
  await ui.settle(page, 2000);
  await page.reload();
  await ui.settle(page, 2500);
  await verdict.check(async () => expect(new URL(page.url()).searchParams.get('statuss')).toBe('0'), 'Tải lại mất bộ lọc Trạng thái', 'DEPL-J10');
  // J05: Đặt lại về mặc định.
  await page.locator('main').getByText('Đặt lại', { exact: true }).first().click();
  await ui.settle(page, 2500);
  const after = Object.fromEntries(new URL(page.url()).searchParams);
  await verdict.check(async () => {
    expect(after.statuss).toBe(q.statuss);
    expect(asDay(after.from_end)).toBe(asDay(q.from_end));
    expect(asDay(after.to_end)).toBe(asDay(q.to_end));
  }, 'Đặt lại không về mặc định', 'DEPL-J05');
  if (state.get('long')) state.set('j04Defaults', q);
});

test('DEPL-J07 Cửa hàng của tôi', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('cht');
  const rows = await taskRows(page, MY_STORE, TASKS.cv5, p.id, 'Tất cả');
  await expect(page.locator('main').getByText('Cửa hàng', { exact: true }).first()).toBeVisible();
  const texts = (await rows.allInnerTexts()).map(clean);
  expect(texts.length).toBe(1);
  expect(texts[0]).toContain(TASKS.cv5);
  expect(texts[0]).toContain(STORE.code);
});

test('DEPL-J08 Chương trình đã tạo', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const api = await as.api('admin');
  const role = { role: 'ADMIN' };
  const search = async keyword => {
    const box = page.getByPlaceholder('Nhập tên chương trình hoặc mô tả', { exact: true });
    await box.fill(keyword);
    await page.keyboard.press('Enter');
    await ui.settle(page, 3000);
  };
  let text;
  await stepWithShot(page, `ADMIN mở /deploy/setting/owner, tìm "${PREFIX}${RUN}"`, async () => {
    await ui.goto(page, '/deploy/setting/owner');
    await ui.settle(page, 2500);
    await search(`${PREFIX}${RUN}`);
    text = await mainText(page);
  }, role);
  for (const c of ['Tên', 'Độ ưu tiên', 'Người tạo', 'Thời gian tạo', 'Trạng thái']) await verdict.check(() => expect(text).toContain(c), `Thiếu cột ${c}`);
  const label = { 0: 'Nháp', 1: 'Chờ duyệt', 2: 'Bị từ chối', 3: 'Đã ban hành' };
  const list = await api.paging(`${PREFIX}${RUN}`);
  const lines = text.split('\n');
  const checked = [];
  for (const prog of list.slice(0, 12)) {
    const at = lines.findIndex(l => l.includes(prog.name));
    if (at < 0) { checked.push(`${prog.name.slice(-12)}: không thấy`); continue; }
    const around = lines.slice(at, at + 8).join(' ');
    const ok = around.includes(label[prog.status]);
    checked.push(`${prog.name.replace(`${PREFIX}${RUN} `, '')}=${label[prog.status]}${ok ? '' : ' (sai)'}`);
    if (!ok) verdict.fail(`Trạng thái hiển thị của ${prog.name} khác API (${label[prog.status]})`);
  }
  verdict.note(checked.join('; '));
  // DEPL-BUG-06: nhập đúng tên đầy đủ thì chương trình đó phải đứng đầu và không kéo theo chương trình khác.
  await stepWithShot(page, `Nhập đúng tên đầy đủ "${p.name}" vào ô tìm, bấm Enter`, async () => {
    await search(p.name);
  }, role);
  const rows = (await page.locator('main').locator('.program-table__row, tbody tr').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const first = rows.findIndex(t => t.includes(p.name));
  const others = rows.filter(t => !t.includes(p.name)).length;
  verdict.note(`Tìm tên đầy đủ: ${rows.length} dòng trang đầu, chương trình đúng ở vị trí ${first + 1 || 'không thấy'}, ${others} dòng khác tên`);
  if (!rows.length) verdict.cxn('Không đọc được dòng kết quả khi tìm tên đầy đủ (selector dòng)');
  else if (first !== 0 || others > 0) {
    verdict.fail(`Tìm đúng tên đầy đủ "${p.name}" ra ${rows.length} dòng ở trang đầu; chương trình đúng tên ở vị trí ${first + 1 || 'không thấy'}, có ${others} chương trình khác tên (tìm theo từng từ rời)`);
  }
});

test('DEPL-J09 Bộ lọc Công việc cần duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  std(verdict);
  const ctx = await programContext(await as.api('admin'));
  const page = await as('duyet1');
  await ui.openApprovalList(page);
  const def = await mainText(page);
  const range = (def.match(/\d{2}\/\d{2}\/\d{4}\s*-\s*\d{2}\/\d{2}\/\d{4}/) || [''])[0];
  const expected = `${vnDay(-ctx.filterFrom).text} - ${vnDay(ctx.filterTo).text}`;
  verdict.note(`Khoảng mặc định: ${range} (kỳ vọng ${expected})`);
  const norm = s => s.replace(/\b(\d)\//g, '0$1/').replace(/\s+/g, ' ');
  await verdict.check(() => expect(norm(range)).toBe(norm(expected)), 'Khoảng hạn mặc định khác system_setting');
  for (const tab of ['Chờ duyệt', 'Đã hoàn thành', 'Tất cả']) {
    await page.locator('main').getByText(tab, { exact: true }).first().click();
    await ui.settle(page, 2000);
  }
  const reset = page.locator('main').getByText('Đặt lại', { exact: true }).first();
  if (await reset.count()) { await reset.click(); await ui.settle(page, 2000); }
  const after = ((await mainText(page)).match(/\d{2}\/\d{2}\/\d{4}\s*-\s*\d{2}\/\d{2}\/\d{4}/) || [''])[0];
  await verdict.check(() => expect(after).toBe(range), 'Đặt lại không về khoảng mặc định');
});

// ---------- K. Báo cáo ----------

test('DEPL-K01 Báo cáo theo chương trình', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const before = state.get('k01Before') || '';
  const after = await programReportRow(page, p.name);
  verdict.note(`Trước: ${before.slice(0, 200)} || Sau: ${after.slice(0, 200)}`);
  expect(after, 'có dòng chương trình').not.toBe('');
  for (const t of ['Cấp 2', 'Mua 1 tặng 1', 'Đang diễn ra']) await verdict.check(() => expect(after).toContain(t), `Dòng báo cáo thiếu "${t}"`);
  await verdict.check(() => expect(before).toMatch(/0\s*\/\s*1/), 'Trước khi hoàn thành không phải 0/1');
  await verdict.check(() => expect(after).toMatch(/1\s*\/\s*1/), 'Sau khi hoàn thành không phải 1/1');
  // Số công việc không tính giai đoạn và việc con: CV1, CV2, CV3, CV4, CV5, CV6 = 6.
  await verdict.check(() => expect(after).toMatch(/\b6\b/), 'Số công việc khác 6 (không tính giai đoạn/việc con)');
});

test('DEPL-K02 Báo cáo theo công việc', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await ui.goto(page, '/deploy/report/implemented-task');
  await ui.settle(page, 3000);
  const search = page.getByPlaceholder('Nhập tên công việc để tìm kiếm', { exact: true });
  await search.fill('AITEST DEPL CV');
  await page.keyboard.press('Enter');
  await ui.settle(page, 3000);
  const text = await mainText(page);
  const visible = text.includes(p.name);
  verdict.note(`Lọc mặc định (thời gian bắt đầu tới hôm nay): ${visible ? 'có' : 'không có'} dòng P-STD`);
  const range = (text.match(/Thời gian bắt đầu:[^\n]*/) || [''])[0];
  verdict.note(range);
  // P-STD bắt đầu hôm nay nên có trong lọc mặc định; công việc cửa hàng hiện "1 cửa hàng".
  if (visible) {
    const lines = text.split('\n').filter(l => l.includes(TASKS.cv4) || l.includes(TASKS.cv1));
    verdict.note(lines.join(' | ').slice(0, 300));
    await verdict.check(() => expect(text).toMatch(/1 cửa hàng/), 'Không có "1 cửa hàng" ở Người thực hiện');
    await verdict.check(() => expect(text).toMatch(/Hoàn thành \d+\/\d+/), 'Không có "Hoàn thành x/y"');
  } else {
    verdict.cxn('Không thấy công việc P-STD ở báo cáo theo công việc với lọc mặc định');
  }
});

test('DEPL-K03 Báo cáo theo cửa hàng', { tag: '@depl' }, async ({ as, verdict }) => {
  std(verdict);
  const page = await as('admin');
  const before = state.get('k03Before') || '';
  const after = await storeReportRow(page);
  verdict.note(`Trước: ${before} || Sau: ${after}`);
  expect(after, 'có dòng DP-AITEST-1').not.toBe('');
  if (before === after) verdict.fail('Số liệu DP-AITEST-1 không đổi sau khi hoàn thành CV4/CV5/CV6');
  verdict.cxn('Báo cáo cộng mọi chương trình của DP-AITEST-1 trong khoảng thời gian; đối chiếu số tuyệt đối cần người xem (ghi trước/sau ở ghi chú)');
});

test('DEPL-K04 Báo cáo theo cửa hàng phía nhân viên', { tag: '@depl' }, async ({ as, verdict }) => {
  std(verdict);
  const cht = await as('cht');
  const row = await storeReportRow(cht);
  verdict.note(`CHT: ${new URL(cht.url()).pathname} ${row || '(không có dòng)'}`);
  expect(row).toContain(STORE.code);
  const ngoai = await as('ngoai');
  await ui.goto(ngoai, '/deploy/report/implemented-store');
  await ui.settle(ngoai, 3000);
  const text = await mainText(ngoai);
  const rows = await ngoai.locator('main .table-service-report-row').count();
  verdict.cxn(`NGOAI: ${new URL(ngoai.url()).pathname}, ${rows} dòng${text.includes(STORE.code) ? ', có DP-AITEST-1' : ''}`);
});
