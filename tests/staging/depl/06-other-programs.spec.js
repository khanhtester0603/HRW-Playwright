const { test, expect, state, results, ids, need } = require('../../../fixtures/depl/depl-test');
const { API, ROLES, STORE, FILES, programName, TYPE_BUY1GET1 } = require('../../../fixtures/depl/depl-data');
const { TASKS, vnDay } = require('../../../fixtures/depl/depl-api');
const { createDraft, submitDraft, createPublished, approveRound, publish } = require('../../../fixtures/depl/depl-flow');
const ui = require('../../../fixtures/depl/depl-ui');
const { stepWithShot } = require('../../../fixtures/platform-test');

// DEPL nhóm 6 – chương trình riêng ngoài P-STD: E02/E14 (P-SELF tạo bằng UI), E15 (P-2SAME), E16 → E13 → H05/H06 (P-STD thứ 2),
// H12/F14/M01 (P-PAST), H13/J01 (P-ENDED cách A), J06 (P-LONG).
// API ghi bằng tài khoản nhân viên chỉ ở E16 (và G09/H11 ở nhóm 4), chỉ trên chương trình AITEST DEPL.

test.describe.configure({ mode: 'default', timeout: 300_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const clean = s => s.replace(/[ \t]+/g, ' ');
const mainText = async page => clean(await page.locator('main').innerText());
const MY_STORE = '/deploy/mydepartmenttask?is_my_dept_task_menu=true';

test('DEPL-E02 Tạo thẳng không qua nháp', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openCreate(page);
  await ui.form.name(page).fill(programName('E02'));
  await ui.pickProgramDate(page, 'start', vnDay(0));
  await ui.pickProgramDate(page, 'end', vnDay(10));
  await ui.selectOnlyStore(page);
  await ui.pickDropdown(page, 'Chọn loại chương trình', TYPE_BUY1GET1);
  await ui.pickDropdown(page, 'Chọn độ ưu tiên', 'Cấp 2').catch(() => verdict.note('Không chọn được độ ưu tiên'));
  await ui.typeContent(page, 'AITEST DEPL E02 nội dung');
  await ui.addRound(page, ROLES.admin.code);
  await ui.addTask(page, { name: TASKS.cv1, user: ROLES.canhan.code, due: vnDay(0) });
  const r = await ui.submitCreate(page);
  expect(r.blocked, `Form chặn: ${r.blocked}`).toBeUndefined();
  expect(r.url).toMatch(/checklist\/add/);
  const id = r.body?.data?.id;
  expect(id).toBeTruthy();
  state.addProgram({ key: 'e02', id, name: programName('E02'), status: 'Chờ duyệt' });
  state.set('e02', { id, name: programName('E02') });
  await expect(page).toHaveURL(/\/deploy\/setting\/owner/, { timeout: 20_000 });
  expect((await api.program(id)).status).toBe(1);
});

test('DEPL-E14 Tự duyệt một vòng', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = need(verdict, state.get('e02'), 'P-SELF từ E02');
  const page = await as('admin');
  const api = await as.api('admin');
  await ui.openProgram(page, p.id);
  await expect(ui.detail.button(page, 'Duyệt')).toHaveCount(0);
  await ui.approveProgram(page, 'Ban hành chương trình');
  expect((await api.program(p.id)).status).toBe(3);
  state.addProgram({ id: p.id, status: 'Đã ban hành' });
});

test('DEPL-E15 Cùng người ở 2 vòng', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const page = await as('admin');
  const d = await createDraft(api, 'P-2SAME', '2SAME', 'same2');
  const s = await submitDraft(page.context().request, d.id);
  expect(s.status).toBe(200);
  state.addProgram({ id: d.id, status: 'Chờ duyệt' });
  await ui.openProgram(page, d.id);
  await ui.approveProgram(page, 'Duyệt');
  expect((await api.program(d.id)).status).toBe(1);
  await ui.openProgram(page, d.id);
  await ui.approveProgram(page, 'Ban hành chương trình');
  expect((await api.program(d.id)).status).toBe(3);
  state.addProgram({ id: d.id, status: 'Đã ban hành' });
});

test('DEPL-E16 [API] Duyệt sai lượt hoặc không phải người duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  let d, round1;
  await stepWithShot(admin, 'ADMIN tạo chương trình P-STD 2 vòng duyệt (vòng 1 DUYET1, vòng 2 ADMIN) và gửi duyệt', async () => {
    d = await createDraft(api, 'P-STD', 'STD2', 'std2');
    const s = await submitDraft(admin.context().request, d.id);
    expect(s.status).toBe(200);
    state.addProgram({ id: d.id, status: 'Chờ duyệt' });
    round1 = (await api.program(d.id)).approveRounds[0].id;
    await ui.openProgram(admin, d.id);
  }, { role: 'ADMIN' });
  const ngoai = await as('ngoai');
  const duyet1 = await as('duyet1');
  await stepWithShot(duyet1, 'DUYET1 mở chương trình: giao diện chỉ có nút Duyệt, không có Ban hành', async () => {
    await ui.openProgram(duyet1, d.id);
  }, { role: 'DUYET1' });
  // Đối chứng: NGOAI (không phải người duyệt) gọi checklist/approve.
  const r1 = await approveRound(ngoai.context().request, d.id, round1);
  let r2;
  await stepWithShot(duyet1, 'Từ phiên DUYET1 gửi POST /call/ta_api/deployment/checklist/changestatus?status=3, rồi mở lại chương trình', async () => {
    r2 = await publish(duyet1.context().request, d.id);
    await ui.openProgram(duyet1, d.id);
  }, { role: 'DUYET1' });
  let after;
  await stepWithShot(admin, 'ADMIN mở lại chi tiết chương trình', async () => {
    after = await api.program(d.id);
    await ui.openProgram(admin, d.id);
  }, { role: 'ADMIN' });
  verdict.note(`NGOAI approve → ${r1.status} ${JSON.stringify(r1.body).slice(0, 120)}; DUYET1 changestatus=3 → ${r2.status} ${JSON.stringify(r2.body).slice(0, 120)}; trạng thái sau: ${after.status}`);
  const r1ok = r1.status === 200 && !r1.body?.error;
  const r2ok = r2.status === 200 && !r2.body?.error;
  if (after.status !== 1) {
    state.set('std2Breach', true);
    verdict.fail(`DUYET1 (người duyệt vòng 1) gửi changestatus?status=3 → ${r2.status} ${JSON.stringify(r2.body).slice(0, 120)}; chương trình chuyển trạng thái ${after.status} (3 = Đã ban hành), bỏ qua vòng 2 ADMIN. Đối chứng NGOAI approve → ${r1.status} ${JSON.stringify(r1.body).slice(0, 120)}.`);
    await api.remove(d.id); // ném lỗi nếu chưa xác nhận đã xoá
    state.addProgram({ id: d.id, status: 'Đã xoá ngay (E16)', cleaned: true });
    return;
  }
  if (r1ok || r2ok) verdict.cxn(`API trả 200 không lỗi (${r1ok ? 'NGOAI approve' : ''}${r1ok && r2ok ? ', ' : ''}${r2ok ? 'DUYET1 ban hành' : ''}) nhưng trạng thái không đổi`);
});

test('DEPL-E13 Từ chối ở vòng 2 sau khi vòng 1 đã duyệt', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = need(verdict, state.get('std2'), 'P-STD thứ 2');
  if (state.get('std2Breach')) verdict.skip('Dừng chuỗi do E16');
  const api = await as.api('admin');
  const duyet1 = await as('duyet1');
  const admin = await as('admin');
  await ui.openProgram(duyet1, p.id);
  await ui.approveProgram(duyet1, 'Duyệt');
  await ui.openProgram(admin, p.id);
  await ui.rejectProgram(admin, 'AITEST từ chối vòng 2');
  expect((await api.program(p.id)).status).toBe(2);
  await ui.openProgram(admin, p.id);
  await ui.chooseMenu(admin, 'Chỉnh sửa');
  await ui.waitForm(admin);
  await ui.form.info(admin).locator('.ck-editor__editable').click();
  await admin.keyboard.press('End');
  await admin.keyboard.type(' AITEST E13');
  await ui.form.updateButton(admin).click();
  await Promise.all([
    admin.waitForResponse(r => /checklist\/update/.test(r.url()) && r.request().method() === 'POST'),
    ui.lastModal(admin).getByRole('button', { name: /^(Đồng ý|Cập nhật)$/ }).click(),
  ]);
  expect((await api.program(p.id)).status).toBe(1);
  await ui.openProgram(duyet1, p.id);
  const restart = await ui.detail.button(duyet1, 'Duyệt').count();
  if (restart) verdict.cxn('Gửi lại sau từ chối ở vòng 2 bắt đầu lại từ vòng 1 (DUYET1 có nút Duyệt) (Q7)');
  else verdict.cxn('Gửi lại sau từ chối ở vòng 2 không quay về vòng 1 (DUYET1 không có nút Duyệt) (Q7)');
  // Đưa về Đã ban hành cho H05/H06.
  if (restart) await ui.approveProgram(duyet1, 'Duyệt');
  await ui.openProgram(admin, p.id);
  await ui.approveProgram(admin, 'Ban hành chương trình');
  expect((await api.program(p.id)).status).toBe(3);
  state.addProgram({ id: p.id, status: 'Đã ban hành' });
  state.set('std2Published', true);
});

async function submitCv5(as, pid, note, file = FILES.resultImage) {
  const cht = await as('cht');
  await ui.searchTasks(cht, MY_STORE, TASKS.cv5, 'Tất cả');
  const row = cht.locator(`a.deploy-mytask-body-item[href*="/${pid}/"]`).filter({ hasText: TASKS.cv5 }).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await ui.goto(cht, await row.getAttribute('href'));
  await expect(ui.drawer(cht)).toBeVisible({ timeout: 30_000 });
  await ui.settle(cht, 1500);
  const r = await ui.completeTask(cht, { file, note });
  return { cht, r };
}

test('DEPL-H05 Từ chối kết quả và nộp lại', ids('DEPL-H05', 'DEPL-H06'), async ({ as, verdict }) => {
  const p = need(verdict, state.get('std2'), 'P-STD thứ 2');
  if (!state.get('std2Published')) verdict.skip('P-STD thứ 2 chưa ban hành');
  await submitCv5(as, p.id, 'AITEST nộp CV5 lần 1');
  const d = await as('duyet1');
  await ui.openApprovalList(d, 'Chờ duyệt');
  const row = ui.approvalRow(d, TASKS.cv5, p.name).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  // H11 (làm lại, có kiểm từng bước): lấy mẫu request duyệt của DUYET1 nhưng chặn không gửi.
  let captured;
  await d.route(/deployment\/task\//, async route => {
    if (route.request().method() === 'POST' && !captured) { captured = { url: route.request().url(), body: route.request().postData() }; return route.abort(); }
    return route.continue();
  });
  await row.locator('.icon-table-deploy-actionmore').nth(0).click();
  const ad = ui.modal(d, 'Duyệt kết quả');
  await ad.locator('textarea').fill('AITEST H11 mẫu');
  await ad.locator('button.depl_drawer_task-btn-success').click();
  await expect.poll(() => !!captured, { timeout: 15_000 }).toBe(true);
  await d.unroute(/deployment\/task\//);
  await d.keyboard.press('Escape').catch(() => {});
  const pendingNow = async () => { await ui.openApprovalList(d, 'Chờ duyệt'); return ui.approvalRow(d, TASKS.cv5, p.name).count(); };
  const h11 = [`mẫu ${new URL(captured.url).pathname}${new URL(captured.url).search}`];
  if (!(await pendingNow())) {
    verdict.cxn('Request duyệt của DUYET1 vẫn tới server dù đã chặn (route.abort); không làm được H11', 'DEPL-H11');
  } else {
    let breach = '';
    for (const role of ['canhan', 'ngoai']) {
      const pg = await as(role);
      await ui.openApprovalList(pg, 'Chờ duyệt');
      const sees = await ui.approvalRow(pg, TASKS.cv5, p.name).count();
      const r = await pg.context().request.post(captured.url, { data: captured.body, headers: { 'content-type': 'application/json' } });
      const still = await pendingNow();
      h11.push(`${role}: thấy dòng ${sees}; gửi → ${r.status()} ${(await r.text()).slice(0, 100)}; còn chờ duyệt ${still}`);
      if (!still) { breach = role; break; }
    }
    verdict.note(`H11: ${h11.join(' | ')}`);
    if (breach) {
      results.set('DEPL-H11', 'Fail', `ỨNG VIÊN BUG: ${breach} gửi lại request duyệt của DUYET1 và CV5 rời tab Chờ duyệt. ${h11.join(' | ')}`);
      verdict.skip(`Dừng chuỗi H04/H05/H06 vì ${breach} duyệt được kết quả`);
    }
    results.set('DEPL-H11', 'Pass', h11.join(' | '));
  }
  const row2 = ui.approvalRow(d, TASKS.cv5, p.name).first();
  const icons = await row2.locator('.icon-table-deploy-actionmore').count();
  verdict.fail(`Dòng chờ duyệt chỉ có ${icons} thao tác (Duyệt, Yêu cầu xử lý lại); không có "Từ chối" kết quả`, 'DEPL-H05');
  // H06: Yêu cầu xử lý lại.
  const r = await ui.actOnResult(d, row2, 'rework', 'AITEST yêu cầu làm lại');
  expect(r.disabledWhenEmpty, 'Gửi yêu cầu khoá khi trống lý do').toBe(true);
  verdict.note(`Yêu cầu xử lý lại gọi ${new URL(r.url).pathname}`);
  const cht = await as('cht');
  await ui.searchTasks(cht, MY_STORE, TASKS.cv5, 'Cần thực hiện');
  const todo = cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).filter({ hasText: TASKS.cv5 }).first();
  await expect(todo, 'CHT thấy CV5 ở Cần thực hiện').toBeVisible({ timeout: 20_000 });
  const status = clean(await todo.innerText());
  verdict.note(`Dòng CHT: ${status.slice(0, 160)}`);
  await ui.goto(cht, await todo.getAttribute('href'));
  await expect(ui.drawer(cht)).toBeVisible({ timeout: 30_000 });
  await ui.settle(cht, 1500);
  const dtext = clean(await ui.drawer(cht).innerText());
  await verdict.check(() => expect(dtext).toContain('AITEST yêu cầu làm lại'), 'CHT không thấy lý do yêu cầu xử lý lại', 'DEPL-H06');
  const edit = ui.drawer(cht).getByText('Chỉnh sửa kết quả', { exact: true });
  if (await edit.isVisible().catch(() => false)) await edit.click();
  await ui.completeTask(cht, { file: FILES.resultText, note: 'AITEST nộp lại CV5' });
  await ui.openApprovalList(d, 'Chờ duyệt');
  await expect(ui.approvalRow(d, TASKS.cv5, p.name).first(), 'DUYET1 thấy lại CV5').toBeVisible({ timeout: 20_000 });
  verdict.cxn('Loại yêu cầu xử lý lại trong cấu hình rỗng: hộp chỉ có ô "Mô tả lý do" (Q9)', 'DEPL-H06');
  // H04 (làm lại trên P-STD thứ 2): DUYET1 duyệt Hoàn thành.
  const again = ui.approvalRow(d, TASKS.cv5, p.name).first();
  const ap = await ui.actOnResult(d, again, 'approve', 'AITEST duyệt CV5');
  const h04 = [`duyệt → ${ap.status} ${new URL(ap.url).pathname}${new URL(ap.url).search}`];
  await ui.openApprovalList(d, 'Đã hoàn thành');
  h04.push(`tab Đã hoàn thành: ${await ui.approvalRow(d, TASKS.cv5, p.name).count()}`);
  await ui.searchTasks(cht, MY_STORE, TASKS.cv5, 'Đã thực hiện');
  h04.push(`CHT Đã thực hiện: ${await cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).count()}`);
  const ok = ap.status === 200 && !h04[1].endsWith(': 0') && !h04[2].endsWith(': 0');
  results.set('DEPL-H04', ok ? 'Pass' : 'Fail', `Chạy lại trên P-STD thứ 2 (${p.id}): ${h04.join(' | ')}`);
});

test('DEPL-H12 Nộp trễ hạn', ids('DEPL-H12', 'DEPL-M01', 'DEPL-F14'), async ({ as, verdict }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  // F14: P-PAST chờ duyệt có nhãn "hết hạn"?
  const pending = await createDraft(api, 'P-PAST', 'PAST-PENDING', 'pastPending');
  await submitDraft(admin.context().request, pending.id);
  state.addProgram({ id: pending.id, status: 'Chờ duyệt' });
  await ui.openProgram(admin, pending.id);
  const ptext = await mainText(admin);
  if (/hết hạn/i.test(ptext)) verdict.cxn('Công việc hạn quá khứ có nhãn "hết hạn" khi chương trình còn chờ duyệt; nghiệp vụ nên chặn tạo công việc hạn quá khứ', 'DEPL-F14');
  else verdict.note('F14: không có nhãn hết hạn khi chờ duyệt');
  // M01: P-PAST (bắt đầu hôm nay-5) gửi duyệt và ban hành được.
  const p = await createPublished(api, admin.context().request, 'P-PAST', 'PAST', 'past');
  verdict.cxn(`Chương trình bắt đầu ${vnDay(-5).text} gửi duyệt và ban hành được; bộ chọn ngày: ${state.get('m01Picker') || 'chưa kiểm'} (Q1)`, 'DEPL-M01');
  // H12: CHT hoàn thành công việc cửa hàng quá hạn.
  const cht = await as('cht');
  await ui.searchTasks(cht, MY_STORE, TASKS.pastStore, 'Tất cả');
  const row = cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  verdict.note(`Dòng: ${clean(await row.innerText()).slice(0, 160)}`);
  await ui.goto(cht, await row.getAttribute('href'));
  await expect(ui.drawer(cht)).toBeVisible({ timeout: 30_000 });
  await ui.completeTask(cht);
  await ui.settle(cht, 1500);
  const dtext = clean(await ui.drawer(cht).innerText());
  await ui.searchTasks(cht, MY_STORE, TASKS.pastStore, 'Đã thực hiện');
  const doneRow = clean(await cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).first().innerText().catch(() => ''));
  const late = /trễ hạn/i.test(dtext) || /trễ hạn/i.test(doneRow);
  await verdict.check(() => expect(late).toBe(true), 'Không thấy nhãn Trễ hạn sau khi hoàn thành công việc quá hạn', 'DEPL-H12');
  verdict.note(`Báo cáo theo cửa hàng (DP-AITEST-1) kiểm bằng mắt: cột Đã hoàn thành – Trễ hạn`);
});

test('DEPL-H13 Không cập nhật kết quả khi chương trình đã kết thúc', ids('DEPL-H13', 'DEPL-J01'), async ({ as, verdict }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  // Cách A: bắt đầu hôm nay-5, kết thúc hôm nay-1. Cách B cần chờ qua nửa đêm nên không chạy trong lượt này.
  const p = await createPublished(api, admin.context().request, 'P-ENDED', 'ENDED', 'ended');
  const cht = await as('cht');
  await ui.searchTasks(cht, MY_STORE, TASKS.ended, 'Tất cả');
  const row = cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).first();
  if (await row.count()) {
    await ui.goto(cht, await row.getAttribute('href'));
  } else {
    verdict.note('Công việc đã kết thúc không có ở Cửa hàng của tôi (lọc hạn); mở qua chi tiết chương trình');
    await ui.openProgram(cht, p.id);
    await cht.locator('main').getByText(TASKS.ended, { exact: true }).first().click();
  }
  await expect(ui.drawer(cht)).toBeVisible({ timeout: 30_000 });
  await ui.settle(cht, 1500);
  const btn = await ui.drawer(cht).locator('.task-drawer-body__completed-btn').count();
  const file = await ui.drawer(cht).getByText('Thêm file kết quả').count();
  if (btn || file) verdict.fail(`Chương trình đã kết thúc nhưng còn ${btn ? 'nút Đánh dấu hoàn thành' : ''}${btn && file ? ', ' : ''}${file ? 'Thêm file kết quả' : ''}`, 'DEPL-H13');
  // J01: tab Đã kết thúc.
  await ui.goto(cht, '/deploy/doing');
  await ui.settle(cht, 2500);
  const std = state.get('std');
  if (std && state.get('stdPublishedAt')) {
    await verdict.check(() => expect(cht.locator(`main a[href="/deploy/doing/detail/${std.id}"]`).first()).toBeVisible(), 'P-STD không ở tab Đang diễn ra', 'DEPL-J01');
  }
  await cht.locator('main').getByText('Đã kết thúc', { exact: true }).first().click();
  await ui.settle(cht, 2500);
  const card = cht.locator(`main a[href="/deploy/doing/detail/${p.id}"]`).first();
  await expect(card, 'P-ENDED ở tab Đã kết thúc').toBeVisible({ timeout: 20_000 });
  const ctext = clean(await card.innerText());
  for (const t of ['Đã kết thúc', 'Đã ban hành']) await verdict.check(() => expect(ctext).toContain(t), `Thẻ thiếu nhãn "${t}"`, 'DEPL-J01');
  verdict.note('J01/H13 dùng P-ENDED cách A (đã hết hạn ngay khi ban hành); chưa kiểm việc chuyển trạng thái qua nửa đêm (cách B)');
});

test('DEPL-J06 Công việc ngoài khoảng hạn mặc định', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  const p = await createPublished(api, admin.context().request, 'P-LONG', 'LONG', 'long');
  const page = await as('canhan');
  await ui.searchTasks(page, '/deploy/mytask', TASKS.long);
  const rows = () => page.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`);
  expect(await rows().count(), 'không hiện với lọc mặc định').toBe(0);
  const url = new URL(page.url());
  const cur = url.searchParams.get('to_end');
  const n = Number(cur);
  const target = vnDay(30);
  let next;
  if (Number.isFinite(n) && n > 1e12) next = String(new Date(target.end).getTime());
  else if (Number.isFinite(n) && n > 1e9) next = String(Math.floor(new Date(target.end).getTime() / 1000));
  else if (/^\d{4}-\d{2}-\d{2}/.test(cur || '')) next = cur.length > 10 ? target.end : target.end.slice(0, 10);
  else next = target.text;
  url.searchParams.set('to_end', next);
  await ui.goto(page, url.pathname + url.search);
  await ui.settle(page, 2500);
  await page.getByPlaceholder('Nhập tên công việc để tìm kiếm', { exact: true }).fill(TASKS.long);
  await page.keyboard.press('Enter');
  await ui.settle(page, 2500);
  verdict.note(`to_end ${cur} → ${next}`);
  await expect(rows().first(), 'hiện sau khi mở rộng hạn tới +30').toBeVisible({ timeout: 20_000 });
});
