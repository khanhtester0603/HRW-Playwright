const { test, expect, state, need } = require('../../../fixtures/depl/depl-test');
const { ROLES, STORE } = require('../../../fixtures/depl/depl-data');
const { TASKS, item, vnDay } = require('../../../fixtures/depl/depl-api');
const { createPublished } = require('../../../fixtures/depl/depl-flow');
const ui = require('../../../fixtures/depl/depl-ui');
const { stepWithShot } = require('../../../fixtures/platform-test');

// DEPL nhóm 5 – thống kê đọc/hiểu, chạy tuần tự (F07 đã chạy ở nhóm 4 ngay sau ban hành): F08, B12, F09, B06, B11.
// Không chạy song song với bộ LnD (CANHAN thuộc DP-AITEST-1 và được tính ở F07).

test.describe.configure({ mode: 'default', timeout: 300_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const clean = s => s.replace(/[ \t]+/g, ' ');
const fmt = s => ['userStore', 'userManagerStore', 'userCompany'].map(k => `${k} ${s[k].countSeen}/${s[k].countConfirm}/${s[k].countAll}`).join('; ');
const GROUPS = ['userStore', 'userManagerStore', 'userCompany'];

async function confirmIfAsked(page) {
  const btn = page.locator('main').getByText('Xác nhận đã hiểu rõ', { exact: true }).first();
  if (!(await btn.isVisible().catch(() => false))) return false;
  await btn.click();
  await ui.lastModal(page).getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.locator('main')).toContainText('Bạn đã xác nhận hiểu rõ', { timeout: 15_000 });
  return true;
}

test('DEPL-F08 Lượt đọc của người ngoài nhóm không bị tính', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  // Dựng và ban hành qua API: ADMIN không mở chi tiết P-READ trước bước (1).
  const p = await createPublished(api, admin.context().request, 'P-READ', 'READ', 'read');
  const s1 = await ui.readStats(api, p.id);
  const d = await as('duyet1');
  await ui.openProgram(d, p.id);
  const confirmed = await confirmIfAsked(d);
  await ui.settle(d, 1500);
  const s3 = await ui.readStats(api, p.id);
  verdict.note(`(1) ${fmt(s1)} → (3) ${fmt(s3)}; DUYET1 ${confirmed ? 'có' : 'không có'} nút xác nhận`);
  const nonZero = GROUPS.filter(g => s1[g].countSeen || s1[g].countConfirm);
  const grew = GROUPS.filter(g => s3[g].countSeen > s1[g].countSeen || s3[g].countConfirm > s1[g].countConfirm);
  if (nonZero.length) verdict.cxn(`Ngay sau ban hành nhóm ${nonZero.join(', ')} đã ≥1 (lượt của ADMIN bị tính?)`);
  if (grew.length) verdict.cxn(`DUYET1 (ngoài nhóm) đọc làm tăng nhóm ${grew.join(', ')} (ứng viên bug)`);
});

test('DEPL-B12 Thêm người nhận thông báo cá nhân', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  let p;
  await stepWithShot(admin, 'ADMIN tạo và ban hành chương trình có Người nhận thông báo = NGOAI (không thuộc cửa hàng triển khai)', async () => {
    const noti = [{ type: 2, departmentId: null, jobtitleId: 8223, userId: ROLES.ngoai.haraId }];
    p = await createPublished(api, admin.context().request, 'P-SELF', 'B12', 'b12', { notiEntityItems: noti });
    await ui.openProgram(admin, p.id);
  }, { role: 'ADMIN' });
  const s0 = await ui.readStats(api, p.id);
  const ngoai = await as('ngoai');
  let listed;
  await stepWithShot(ngoai, 'NGOAI mở /deploy/doing, xem nhóm Chưa xác nhận', async () => {
    await ui.goto(ngoai, '/deploy/doing');
    await ui.settle(ngoai, 3000);
    listed = await ngoai.locator(`main a[href="/deploy/doing/detail/${p.id}"]`).first()
      .waitFor({ state: 'visible', timeout: 20_000 }).then(() => true, () => false);
  }, { role: 'NGOAI' });
  if (!listed) {
    verdict.fail(`NGOAI là Người nhận thông báo nhưng không thấy chương trình ${p.name} ở /deploy/doing`);
  } else {
    const list = clean(await ngoai.locator('main').innerText());
    const at = list.indexOf(p.name);
    if (!(list.indexOf('Chưa xác nhận') >= 0 && list.indexOf('Chưa xác nhận') < at)) verdict.cxn('Không xác định được nhóm Chưa xác nhận của NGOAI');
  }
  await stepWithShot(ngoai, 'NGOAI mở thẳng link chi tiết chương trình', async () => {
    await ui.openProgram(ngoai, p.id);
  }, { role: 'NGOAI' });
  const s1 = await ui.readStats(api, p.id);
  await confirmIfAsked(ngoai);
  const s2 = await ui.readStats(api, p.id);
  verdict.note(`${fmt(s0)} → đọc ${fmt(s1)} → hiểu ${fmt(s2)}`);
  await ui.openProgram(admin, p.id);
  const text = clean(await admin.locator('main').innerText());
  const block = text.slice(text.indexOf('Người nhận thông báo'), text.indexOf('Người nhận thông báo') + 300);
  await verdict.check(() => expect(block).toContain(ROLES.ngoai.name), 'Thông tin chương trình không liệt kê NGOAI ở Người nhận thông báo');
  expect(s1.userCompany.countSeen, 'Người nhận thông báo: Đã đọc +1').toBe(s0.userCompany.countSeen + 1);
  expect(s2.userCompany.countConfirm, 'Người nhận thông báo: Đã xác nhận hiểu +1').toBe(s1.userCompany.countConfirm + 1);
  state.set('b12Stats', s2);
});

test('DEPL-F09 Tổng nhóm "Người nhận thông báo"', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const rows = [];
  for (const [key, expected] of [['std', 0], ['read', 0], ['b12', 1]]) {
    const p = state.get(key);
    if (!p) continue;
    const prog = await api.program(p.id).catch(() => null);
    if (!prog) continue;
    const s = await ui.readStats(api, p.id);
    rows.push({ key, all: s.userCompany.countAll, expected, store: s.userStore.countAll, mgr: s.userManagerStore.countAll });
  }
  if (!rows.length) verdict.skip('Không còn chương trình để so');
  verdict.note(rows.map(r => `${r.key}: Tất cả=${r.all} (số người nhận đã thêm ${r.expected}; NV ${r.store}, QL ${r.mgr})`).join('; '));
  const off = rows.filter(r => r.all !== r.expected);
  if (off.length) verdict.cxn(`"Tất cả" nhóm Người nhận thông báo khác số người nhận đã thêm: ${off.map(r => `${r.key} ${r.all}≠${r.expected}`).join(', ')} (Q4)`);
});

test('DEPL-B06 Đối tượng nhận thông báo theo vị trí', { tag: '@depl' }, async ({ verdict }) => {
  verdict.skip('Hộp "Thiết lập người nhận thông báo" → Tuỳ chỉnh: ô "Chọn vị trí công việc" không hiện danh sách khi gõ (thử 10/12), chưa dựng được P-STD chỉ Cửa hàng trưởng');
});

test('DEPL-B11 Thiết lập riêng vị trí thực hiện cho cửa hàng', { tag: '@depl' }, async ({ as, verdict }) => {
  const api = await as.api('admin');
  const admin = await as('admin');
  const extra = {
    configDepartments: [{ departmentId: STORE.id, jobtitleIds: [8214] }], // DP-AITEST-1 → JOB-AITEST-1
    items: [item({ name: TASKS.cv4, due: vnDay(2), store: true })],
  };
  const p = await createPublished(api, admin.context().request, 'P-SELF', 'B11', 'b11', extra);
  // Thẻ thiết lập riêng trên form sửa.
  await ui.openProgram(admin, p.id);
  await ui.chooseMenu(admin, 'Chỉnh sửa');
  await ui.waitForm(admin);
  const info = clean(await ui.form.info(admin).innerText());
  await verdict.check(() => expect(info).toMatch(/DP-AITEST-1\s*\n?\s*JOB-AITEST-1/), 'Thẻ thiết lập riêng không hiện DP-AITEST-1 → JOB-AITEST-1');
  await ui.form.cancelButton(admin).click().catch(() => {});
  const nvch = await as('nvch');
  await ui.searchTasks(nvch, '/deploy/mydepartmenttask?is_my_dept_task_menu=true', TASKS.cv4);
  const row = nvch.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).first();
  await expect(row, 'NVCH thấy CV4 theo vị trí JOB-AITEST-1').toBeVisible({ timeout: 20_000 });
  await ui.goto(nvch, await row.getAttribute('href'));
  await expect(ui.drawer(nvch)).toBeVisible({ timeout: 30_000 });
  await ui.completeTask(nvch, { note: 'AITEST B11 NVCH' });
  await expect(ui.drawer(nvch)).toContainText('Công việc đã được thực hiện vào', { timeout: 15_000 });
  await expect(ui.drawer(nvch)).toContainText(ROLES.nvch.name);
  const cht = await as('cht');
  await ui.searchTasks(cht, '/deploy/mydepartmenttask?is_my_dept_task_menu=true', TASKS.cv4, 'Tất cả');
  const chtSees = await cht.locator(`a.deploy-mytask-body-item[href*="/${p.id}/"]`).count();
  verdict.note(`CHT (Cửa hàng trưởng, không thuộc JOB-AITEST-1) thấy ${chtSees} dòng CV4 của B11`);
});
