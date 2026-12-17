const { test, expect, state, results, need } = require('../../../fixtures/depl/depl-test');
const { ROLES, FILES } = require('../../../fixtures/depl/depl-data');
const { TASKS, item, vnDay, FILE } = require('../../../fixtures/depl/depl-api');
const { createPublished } = require('../../../fixtures/depl/depl-flow');
const ui = require('../../../fixtures/depl/depl-ui');
const { stepWithShot } = require('../../../fixtures/platform-test');

// DEPL nhóm 6b – làm lại H11 (người ngoài gửi request duyệt kết quả) và H04 (DUYET1 duyệt) trên chương trình riêng
// "AITEST DEPL <RUN> APPROVE" (1 vòng ADMIN, CV5 cửa hàng + file, người duyệt tùy chỉnh DUYET1). Kiểm trạng thái sau từng bước.

test.describe.configure({ mode: 'default', timeout: 300_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const MY_STORE = '/deploy/mydepartmenttask?is_my_dept_task_menu=true';

test('chuẩn bị: CHT nộp CV5 chờ DUYET1 duyệt', { tag: '@depl' }, async ({ as }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  const p = await createPublished(api, admin.context().request, 'P-SELF', 'APPROVE', 'approve', {
    items: [item({ name: TASKS.cv5, due: vnDay(3), store: true, settings: FILE, approve: 2, customApprover: ROLES.duyet1.haraId })],
  });
  const cht = await as('cht');
  await ui.searchTasks(cht, MY_STORE, TASKS.cv5, 'Tất cả');
  const row = cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await ui.goto(cht, await row.getAttribute('href'));
  await expect(ui.drawer(cht)).toBeVisible({ timeout: 30_000 });
  await ui.settle(cht, 1500);
  const r = await ui.completeTask(cht, { file: FILES.resultImage, note: 'AITEST nộp CV5 (H11)' });
  expect(r.url).toMatch(/waiting_approve/);
  state.set('approveReady', true);
});

test('DEPL-H11 [API] Người không phải người duyệt không duyệt được', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = need(verdict, state.get('approve'), 'chương trình APPROVE');
  if (!state.get('approveReady')) verdict.skip('CV5 chưa nộp');
  const d = await as('duyet1');
  const duyet1 = { role: 'DUYET1' };
  const pending = async () => { await ui.openApprovalList(d, 'Chờ duyệt'); return ui.approvalRow(d, TASKS.cv5, p.name).count(); };
  await stepWithShot(d, `DUYET1 mở Công việc cần duyệt → Chờ duyệt: ${TASKS.cv5} của DP-AITEST-1 đang chờ`, async () => {
    expect(await pending(), 'CV5 đang chờ duyệt').toBe(1);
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
  const endpoint = `${new URL(captured.url).pathname}${new URL(captured.url).search}`;
  const steps = [`mẫu ${endpoint}`];
  const afterAbort = await pending();
  steps.push(`sau khi chặn request DUYET1: còn chờ duyệt ${afterAbort}`);
  if (!afterAbort) {
    verdict.cxn(`Không làm được: request của DUYET1 vẫn tới server. ${steps.join(' | ')}`);
    return;
  }
  for (const role of ['canhan', 'ngoai']) {
    const pg = await as(role);
    await ui.openApprovalList(pg, 'Chờ duyệt');
    const sees = await ui.approvalRow(pg, TASKS.cv5, p.name).count();
    const r = await pg.context().request.post(captured.url, { data: captured.body, headers: { 'content-type': 'application/json' } });
    let still;
    await stepWithShot(d, `Từ phiên ${role.toUpperCase()} gửi lại POST ${endpoint}; DUYET1 mở lại tab Chờ duyệt`, async () => {
      still = await pending();
    }, duyet1);
    steps.push(`${role.toUpperCase()}: thấy dòng ${sees}; gửi → ${r.status()} ${(await r.text()).slice(0, 120)}; còn chờ duyệt ${still}`);
    if (!still) {
      state.set('approveBreach', role);
      verdict.fail(`${role.toUpperCase()} (không phải người duyệt) duyệt được kết quả ${TASKS.cv5} qua API: ${TASKS.cv5} rời tab Chờ duyệt của DUYET1. ${steps.join(' | ')}`);
      return;
    }
  }
  verdict.note(steps.join(' | '));
});

test('DEPL-H04 Duyệt hoàn thành kết quả', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = need(verdict, state.get('approve'), 'chương trình APPROVE');
  if (state.get('approveBreach')) verdict.skip(`CV5 đã bị ${state.get('approveBreach')} duyệt ở H11`);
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
  await ui.searchTasks(cht, MY_STORE, TASKS.cv5, 'Đã thực hiện');
  await expect(cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`)).toHaveCount(1);
  const admin = await as('admin');
  await ui.openProgram(admin, p.id);
  await admin.locator('main').getByText(TASKS.cv5, { exact: true }).first().click();
  await expect(ui.drawer(admin)).toContainText(/1\/1 cửa hàng đã hoàn thành/, { timeout: 20_000 });
  await ui.drawer(admin).getByText('Xem chi tiết', { exact: true }).first().click();
  await ui.settle(admin, 2500);
  const t = (await admin.locator('body').innerText()).replace(/\s+/g, ' ');
  await verdict.check(() => expect(t).toMatch(new RegExp(`${ROLES.duyet1.name}[\\s\\S]{0,40}Đã hoàn thành`)), 'Bảng Xem chi tiết không ghi Người duyệt DUYET1');
});
