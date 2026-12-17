const { test, expect, state, ids, need } = require('../../../fixtures/depl/depl-test');
const { ROLES } = require('../../../fixtures/depl/depl-data');
const { createDraft } = require('../../../fixtures/depl/depl-flow');
const ui = require('../../../fixtures/depl/depl-ui');
const { stepWithShot } = require('../../../fixtures/platform-test');

// DEPL nhóm 3 – vòng đời P-STD (2 vòng: DUYET1 → ADMIN). Chạy tuần tự đúng thứ tự file:
// E01, E03, G02, E04/F06, E05, E10, E07, E06, E08, E09, E11, E17, E12, E18, F12.

test.describe.configure({ mode: 'default', timeout: 300_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const std = verdict => need(verdict, state.get('std'), 'P-STD');
const mainText = async page => (await page.locator('main').innerText()).replace(/[ \t]+/g, ' ');
const statusOf = async (api, id) => (await api.program(id)).status;

test('DEPL-E01 Gửi duyệt từ nháp', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const draftAt = Date.now();
  const draft = await createDraft(api, 'P-STD', 'STD', 'std');
  const page = await as('admin');
  await ui.openDraft(page, draft.id);
  await expect(ui.form.name(page)).toHaveValue(draft.name);
  const r = await ui.submitCreate(page);
  expect(r.blocked, `Form chặn: ${r.blocked}`).toBeUndefined();
  expect(r.url).toMatch(/checklist\/update\?isSendNoti=true/);
  state.set('stdTimes', { draft: draftAt, submit: Date.now() });
  await expect(page).toHaveURL(/\/deploy\/setting\/owner/, { timeout: 20_000 });
  expect(await statusOf(api, draft.id)).toBe(1);
  state.addProgram({ id: draft.id, status: 'Chờ duyệt' });
  await ui.openProgram(page, draft.id);
  expect(await mainText(page)).toContain('đã tạo chương trình');
});

test('DEPL-E03 Chương trình chờ duyệt chưa tới nhân viên', ids('DEPL-E03', 'DEPL-G02'), async ({ as, verdict }) => {
  const p = std(verdict);
  for (const role of ['cht', 'canhan']) {
    const page = await as(role);
    await ui.goto(page, '/deploy/doing');
    await ui.settle(page, 3000);
    expect(await mainText(page), `${role} /deploy/doing`).not.toContain(p.name);
    const rows = await ui.searchTasks(page, '/deploy/mytask', 'AITEST DEPL CV', 'Tất cả');
    expect(await rows.filter({ hasText: p.name }).count(), `${role} Công việc của tôi`).toBe(0);
    if (role === 'cht') {
      const storeRows = await ui.searchTasks(page, '/deploy/mydepartmenttask?is_my_dept_task_menu=true', 'AITEST DEPL CV', 'Tất cả');
      expect(await storeRows.filter({ hasText: p.name }).count(), 'CHT Cửa hàng của tôi').toBe(0);
    }
  }
});

test('DEPL-E04 Người duyệt vòng 1 thấy nút đúng', ids('DEPL-E04', 'DEPL-F06'), async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('duyet1');
  await ui.openProgram(page, p.id);
  const text = await mainText(page);
  expect(text).toContain('Chương trình đang chờ duyệt bởi');
  await expect(ui.detail.button(page, 'Từ chối')).toBeVisible();
  await expect(ui.detail.button(page, 'Duyệt')).toBeVisible();
  await expect(ui.detail.button(page, 'Ban hành chương trình')).toHaveCount(0);
  expect(text).not.toMatch(/hiểu rõ/);
});

test('DEPL-E05 Người duyệt vòng 2 chưa tới lượt', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await ui.openProgram(page, p.id);
  const text = await mainText(page);
  const buttons = [];
  for (const b of ['Duyệt', 'Ban hành chương trình']) if (await ui.detail.button(page, b).count()) buttons.push(b);
  if (buttons.length) verdict.cxn(`ADMIN (vòng 2) thấy nút ${buttons.join(', ')} khi vòng 1 chưa duyệt`);
  const waiting = (text.match(/Chương trình đang chờ duyệt bởi[\s\S]{0,80}/)?.[0] || '').replace(/\s+/g, ' ');
  verdict.note(waiting || 'Không có dòng "đang chờ duyệt bởi"');
  if (!waiting.includes(ROLES.duyet1.name)) verdict.cxn(`Không ghi đang chờ ${ROLES.duyet1.name}: "${waiting}"`);
});

test('DEPL-E10 Người duyệt không phải admin tìm chương trình cần duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('duyet1');
  await ui.goto(page, '/deploy/doing');
  await ui.settle(page, 2500);
  const links = await page.locator('a[href^="/deploy"]').evaluateAll(as => [...new Set(as.map(a => a.getAttribute('href').split('?')[0]))]);
  const hasApprovalPage = links.some(h => h.startsWith('/deploy/setting/approval'));
  // Chuông thông báo của hệ thống (góc phải trên).
  const bell = page.locator('[class*="notification"], [class*="notify"], [class*="bell"]').first();
  let notiText = '';
  if (await bell.count()) {
    await bell.click().catch(() => {});
    await ui.settle(page, 2500);
    notiText = (await page.locator('body').innerText()).includes(p.name) ? 'có thông báo nhắc tên chương trình' : 'không thấy tên chương trình trong danh sách thông báo';
    await page.keyboard.press('Escape');
  }
  verdict.cxn(`DUYET1 ${hasApprovalPage ? 'có' : 'không có'} trang Chương trình tôi duyệt; chuông: ${notiText || 'không tìm được biểu tượng chuông'}; cách vào duyệt: link chi tiết /deploy/doing/detail/<id> (Q6)`);
});

test('DEPL-E07 Lý do từ chối vượt 300 ký tự', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('duyet1');
  const role = { role: 'DUYET1' };
  let dialog;
  await stepWithShot(page, 'DUYET1 mở chương trình đang chờ duyệt, bấm Từ chối', async () => {
    await ui.openProgram(page, p.id);
    await ui.detail.button(page, 'Từ chối').click();
    dialog = ui.lastModal(page);
    await expect(dialog).toBeVisible();
  }, role);
  let len, max, text;
  await stepWithShot(page, 'Nhập 301 ký tự vào ô Lý do từ chối', async () => {
    const box = dialog.locator('textarea');
    await box.fill('A'.repeat(301));
    len = (await box.inputValue()).length;
    max = await box.getAttribute('maxlength');
    text = (await dialog.innerText()).replace(/\s+/g, ' ');
  }, role);
  verdict.note(`Nhận ${len} ký tự (maxlength=${max}); ${text.slice(0, 160)}`);
  if (len > 300 && !/300/.test(text.replace(/\(Tối đa 300 ký tự\)/g, ''))) verdict.fail(`Ô Lý do từ chối nhận ${len} ký tự (maxlength=${max}), không chặn, không báo lỗi`);
  await dialog.getByRole('button', { name: /^(Hủy|Huỷ|Đóng)$/ }).first().click().catch(() => page.keyboard.press('Escape'));
  await expect(dialog).toBeHidden();
});

test('DEPL-E06 Từ chối ở vòng 1', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('duyet1');
  const api = await as.api('admin');
  await ui.openProgram(page, p.id);
  const r = await ui.rejectProgram(page, 'AITEST Sai thời gian triển khai');
  expect(r.disabledWhenEmpty, 'nút Từ chối khoá khi chưa có lý do').toBe(true);
  expect(r.url).toMatch(/changestatus\?.*status=2/);
  expect(await statusOf(api, p.id)).toBe(2);
  state.addProgram({ id: p.id, status: 'Bị từ chối' });
  await ui.openProgram(page, p.id);
  // Khung đỏ thực tế (lượt 10/12): "Chương trình bị từ chối vào lúc: 10/12/2026 23:10 bởi Nguyễn Văn AI Vy, Lý do: …"
  // (có dấu ":" sau "lúc", có thể xuống dòng). Lịch sử: đã từ chối chương trình. Lý do: "AITEST …" (lý do trong ngoặc kép).
  const rejectedBanner = /Chương trình bị từ chối vào lúc:?\s*[\s\S]{0,40}?\d{1,2}:\d{2}[\s\S]{0,40}?bởi\s+\S/;
  await expect(page.locator('main')).toContainText(rejectedBanner, { timeout: 20_000 }).catch(() => {});
  const text = await mainText(page);
  expect(text).toMatch(rejectedBanner);
  expect(text).toMatch(new RegExp(`từ chối vào lúc[\\s\\S]{0,80}bởi\\s+${ROLES.duyet1.name}`));
  expect(text).toContain('AITEST Sai thời gian triển khai');
  const admin = await as('admin');
  await ui.openProgram(admin, p.id);
  const history = /đã từ chối chương trình\.?\s*Lý do:?\s*["“]?AITEST Sai thời gian triển khai/;
  await expect(admin.locator('main')).toContainText(history, { timeout: 20_000 }).catch(() => {});
  expect(await mainText(admin)).toMatch(history);
  await ui.goto(admin, '/deploy/setting/owner');
  await ui.settle(admin, 2500);
  const row = admin.locator('main').locator('tr, a, .program-table__row').filter({ hasText: p.name }).first();
  if (await row.count()) await expect(row).toContainText('Bị từ chối');
  else verdict.note('Không thấy dòng ở trang đầu Chương trình đã tạo (danh sách dài)');
});

test('DEPL-E08 Chương trình bị từ chối ở Chương trình tôi duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await ui.goto(page, '/deploy/setting/approval');
  await ui.settle(page, 2500);
  const seen = [];
  const tabs = await page.locator('main .hrv-tabs-tab, main [role=tab]').allInnerTexts().catch(() => []);
  for (const tab of tabs.length ? tabs : ['']) {
    if (tab) { await page.locator('main').getByText(tab.trim(), { exact: true }).first().click(); await ui.settle(page, 2000); }
    if ((await mainText(page)).includes(p.name)) seen.push(tab.trim() || 'mặc định');
  }
  verdict.note(`Tab: ${tabs.map(t => t.trim()).join(', ') || '(không đọc được tab)'}`);
  if (seen.length) verdict.cxn(`Chương trình bị từ chối hiện ở tab ${seen.join(', ')} (khảo sát: không hiện)`);
  else verdict.cxn('Không hiện ở tab nào như khảo sát; cần BA xác nhận có nên hiện');
});

test('DEPL-E09 Sửa chương trình bị từ chối và gửi lại', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openProgram(page, p.id);
  await ui.chooseMenu(page, 'Chỉnh sửa');
  await expect(page).toHaveURL(new RegExp(`/deploy/update/${p.id}`), { timeout: 20_000 });
  await ui.waitForm(page);
  await expect(ui.form.updateButton(page)).toBeVisible();
  await expect(ui.form.saveDraftButton(page)).toHaveCount(0);
  await expect(ui.form.createButton(page)).toHaveCount(0);
  await ui.form.info(page).locator('.ck-editor__editable').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' AITEST sửa sau từ chối');
  await ui.form.updateButton(page).click();
  const dialog = ui.lastModal(page);
  await expect(dialog).toBeVisible();
  const text = ((await dialog.textContent()) || '').replace(/\s+/g, ' ');
  verdict.note(`Hộp xác nhận: ${text.slice(0, 200)}`);
  expect(text).toContain('chờ duyệt');
  await Promise.all([
    page.waitForResponse(r => /checklist\/update/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }),
    dialog.getByRole('button', { name: /^(Đồng ý|Cập nhật)$/ }).click(),
  ]);
  await ui.settle(page, 1500);
  expect(await statusOf(api, p.id)).toBe(1);
  state.addProgram({ id: p.id, status: 'Chờ duyệt' });
  expect((await api.program(p.id)).description).toContain('AITEST sửa sau từ chối');
  const d = await as('duyet1');
  await ui.openProgram(d, p.id);
  await expect(ui.detail.button(d, 'Duyệt')).toBeVisible();
  await ui.openProgram(page, p.id);
  expect(await mainText(page)).toContain('đã chỉnh sửa chương trình');
});

test('DEPL-E11 Duyệt vòng 1', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('duyet1');
  const api = await as.api('admin');
  await ui.openProgram(page, p.id);
  const r = await ui.approveProgram(page, 'Duyệt');
  expect(r.url).toMatch(/checklist\/approve\?id=.*&roundId=/);
  state.set('stdApproveUrl', r.url);
  expect(await statusOf(api, p.id)).toBe(1);
  await ui.openProgram(page, p.id);
  await expect(ui.detail.button(page, 'Duyệt')).toHaveCount(0);
  await expect(ui.detail.button(page, 'Từ chối')).toHaveCount(0);
  const program = await api.program(p.id);
  const r1 = (program.approveRounds || [])[0] || {};
  verdict.note(`Vòng 1: ${JSON.stringify(r1).slice(0, 200)}`);
  const admin = await as('admin');
  await ui.openProgram(admin, p.id);
  await expect(ui.detail.button(admin, 'Ban hành chương trình')).toBeVisible();
});

test('DEPL-E17 Chương trình tôi duyệt (admin)', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  await ui.goto(page, '/deploy/setting/approval');
  await ui.settle(page, 2500);
  await page.locator('main').getByText('Chờ duyệt', { exact: true }).first().click().catch(() => {});
  await ui.settle(page, 2000);
  const row = page.locator('main').getByText(p.name, { exact: true }).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/deploy/doing/detail/${p.id}`), { timeout: 20_000 });
  await ui.settle(page, 2500);
  await expect(ui.detail.button(page, 'Từ chối')).toBeVisible();
  await expect(ui.detail.button(page, 'Ban hành chương trình')).toBeVisible();
});

test('DEPL-E12 Ban hành ở vòng cuối', ids('DEPL-E12', 'DEPL-E18', 'DEPL-F12'), async ({ as, verdict }) => {
  const p = std(verdict);
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openProgram(page, p.id);
  const r = await ui.approveProgram(page, 'Ban hành chương trình');
  verdict.note(`Ban hành gọi ${new URL(r.url).pathname.split('/').pop()}`);
  expect(await statusOf(api, p.id)).toBe(3);
  state.addProgram({ id: p.id, status: 'Đã ban hành' });
  state.set('stdPublishedAt', Date.now());
  await ui.openProgram(page, p.id);
  const text = await mainText(page);
  const approved = (text.match(/đã duyệt chương trình/g) || []).length;
  const published = (text.match(/đã ban hành chương trình/g) || []).length;
  verdict.note(`Lịch sử: ${approved} "đã duyệt", ${published} "đã ban hành"`);
  expect(published).toBe(1);
  // Lượt đầu bị từ chối rồi gửi lại nên DUYET1 duyệt 1 lần (lượt 2).
  expect(approved).toBe(1);
  // E18: không ghi tên vòng.
  if (/Vòng duyệt \d[^\n]*đã (duyệt|ban hành)|đã (duyệt|ban hành)[^\n]*Vòng duyệt/.test(text)) verdict.note('Lịch sử có ghi tên vòng');
  else verdict.cxn('Lịch sử không ghi tên vòng (đúng khảo sát); cần BA xác nhận có cần ghi', 'DEPL-E18');
  // F12: Thông tin chương trình.
  const info = text.slice(text.indexOf('Thông tin chương trình'));
  const block = info.slice(0, 1200);
  verdict.note(`F12: ${block.replace(/\n/g, ' | ').slice(0, 400)}`);
  for (const t of [ROLES.admin.name, ROLES.duyet1.name, 'Vòng duyệt 1', 'Vòng duyệt 2']) {
    await verdict.check(() => expect(block).toContain(t), `Thông tin chương trình thiếu "${t}"`, 'DEPL-F12');
  }
  const times = (block.match(/\d{1,2}:\d{2}/g) || []).length;
  if (times < 3) verdict.cxn(`Thông tin chương trình chỉ có ${times} mốc giờ (kỳ vọng tạo + 2 vòng)`, 'DEPL-F12');
  // E12 [CXN]: Chương trình tôi duyệt chuyển tab Đã duyệt.
  await ui.goto(page, '/deploy/setting/approval');
  await ui.settle(page, 2500);
  const tab = page.locator('main').getByText(/^Đã duyệt$/).first();
  if (await tab.count()) {
    await tab.click();
    await ui.settle(page, 2000);
    if (!(await mainText(page)).includes(p.name)) verdict.cxn('Chương trình đã ban hành không hiện ở tab Đã duyệt của Chương trình tôi duyệt', 'DEPL-E12');
  } else {
    verdict.cxn('Chương trình tôi duyệt không có tab "Đã duyệt"', 'DEPL-E12');
  }
});
