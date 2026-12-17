const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { test, expect, state, results, need, RUN_DIR } = require('../../../fixtures/depl/depl-test');
const { RUN, DELETE_REASON, TEST_DATA_DOC, TEST_CASES_DOC } = require('../../../fixtures/depl/depl-data');
const { TASKS, runNamePattern } = require('../../../fixtures/depl/depl-api');
const ui = require('../../../fixtures/depl/depl-ui');

// DEPL nhóm 8 – K06 (xuất báo cáo, trước khi xoá), I12 (xoá P-STD đã ban hành), K05, rồi dọn dữ liệu (test data mục 5),
// ghi mục 6 và bảng kết quả .depl-run/<RUN>/ket-qua.md.

test.describe.configure({ mode: 'default', timeout: 600_000 });
test.use({ actionTimeout: 20_000, navigationTimeout: 45_000 });

const clean = s => s.replace(/[ \t]+/g, ' ');
const mainText = async page => clean(await page.locator('main').innerText());

test('DEPL-K06 Xuất dữ liệu báo cáo', { tag: '@depl' }, async ({ as, verdict }) => {
  const page = await as('admin');
  const out = [];
  for (const path of ['/deploy/report/implemented-deploy', '/deploy/report/implemented-task']) {
    await ui.goto(page, path);
    await ui.settle(page, 3000);
    const btn = page.locator('main').getByRole('button', { name: 'Xuất dữ liệu', exact: true });
    if (!(await btn.count())) { out.push(`${path}: không có nút`); continue; }
    try {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), btn.click()]);
      const file = test.info().outputPath(download.suggestedFilename());
      await download.saveAs(file);
      const { execFileSync } = require('node:child_process');
      let hasRun = false;
      try { hasRun = execFileSync('unzip', ['-p', file, 'xl/sharedStrings.xml'], { encoding: 'utf8', maxBuffer: 64 << 20 }).includes(`AITEST DEPL ${RUN}`); } catch { hasRun = readFileSync(file, 'utf8').includes(`AITEST DEPL ${RUN}`); }
      out.push(`${path}: ${download.suggestedFilename()}${hasRun ? ' có dòng của lượt' : ' không thấy dòng của lượt'}`);
      if (!hasRun) verdict.cxn(`${path}: file xuất không có dòng AITEST DEPL ${RUN}`);
    } catch (e) {
      const dialog = await ui.lastModal(page).innerText().catch(() => '');
      out.push(`${path}: không tải trực tiếp (${clean(dialog).slice(0, 120) || String(e.message).split('\n')[0].slice(0, 80)})`);
      verdict.cxn(`${path}: không tải được file trực tiếp`);
    }
  }
  verdict.note(out.join(' | '));
});

test('DEPL-I12 Xoá chương trình đã ban hành', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = need(verdict, state.get('std'), 'P-STD');
  const api = await as.api('admin');
  const page = await as('admin');
  if (!(await api.programRaw(p.id)).body?.data) verdict.skip('P-STD không còn');
  await ui.openProgram(page, p.id);
  await ui.chooseMenu(page, 'Xoá');
  const dialog = ui.lastModal(page);
  await expect(dialog).toContainText('Bạn có chắc chắn muốn xóa chương trình triển khai này?');
  const ok = dialog.locator('.hrv-btn-danger');
  expect(await ok.isDisabled(), 'Đồng ý khoá khi lý do trống').toBe(true);
  await dialog.getByPlaceholder('Nhập lý do xoá chương trình').fill(DELETE_REASON);
  const [response] = await Promise.all([page.waitForResponse(r => /checklist\/delete/.test(r.url())), ok.click()]);
  expect(response.request().method()).toBe('DELETE');
  state.addProgram({ id: p.id, status: 'Đã xoá (I12)', cleaned: true });
  expect(await api.paging(p.name)).toEqual([]);
  const checks = [
    ['canhan', '/deploy/doing'], ['canhan', '/deploy/mytask'], ['cht', '/deploy/mydepartmenttask?is_my_dept_task_menu=true'],
    ['duyet1', '/deploy/program/approvaltaskslist'],
  ];
  for (const [role, path] of checks) {
    const pg = await as(role);
    await ui.goto(pg, path);
    await ui.settle(pg, 3000);
    if (/approvaltaskslist/.test(path)) { await pg.locator('main').getByText('Tất cả', { exact: true }).first().click().catch(() => {}); await ui.settle(pg, 2000); }
    const text = await mainText(pg);
    const links = await pg.locator(`main a[href*="/${p.id}"]`).count();
    if (text.includes(p.name) || links) verdict.fail(`${role} ${path} vẫn còn chương trình/công việc của P-STD`);
  }
});

test('DEPL-K05 Báo cáo sau khi xoá chương trình', { tag: '@depl' }, async ({ as, verdict }) => {
  const p = need(verdict, state.get('std'), 'P-STD');
  const page = await as('admin');
  await ui.goto(page, '/deploy/report/implemented-deploy');
  await ui.settle(page, 2500);
  await page.getByPlaceholder('Nhập tên chương trình hoặc mô tả', { exact: true }).fill(p.name);
  await page.keyboard.press('Enter');
  await ui.settle(page, 3000);
  expect(await mainText(page), 'báo cáo theo chương trình').not.toContain(p.name);
  await ui.goto(page, '/deploy/report/implemented-task');
  await ui.settle(page, 2500);
  await page.getByPlaceholder('Nhập tên công việc để tìm kiếm', { exact: true }).fill(TASKS.cv5);
  await page.keyboard.press('Enter');
  await ui.settle(page, 3000);
  expect(await mainText(page), 'báo cáo theo công việc').not.toContain(p.name);
  verdict.note('Báo cáo theo cửa hàng là số tổng hợp, không có dòng theo chương trình');
});

test('dọn dữ liệu lượt (test data mục 5) và ghi mục 6', { tag: '@depl' }, async ({ as }) => {
  const api = await as.api('admin');
  const log = [];
  const s = state.get('programs') || [];
  for (const p of s) {
    if (p.cleaned || !p.id) continue;
    try {
      // Chương trình của lượt này: đọc lại tên ngay trước khi xoá, phải đúng mã lượt (QA1 không khớp QA12).
      // Bản nháp không tên và chương trình của lượt cũ (run khác) giữ quy tắc riêng.
      const ownRun = !p.run || p.run === RUN;
      const r = await api.remove(p.id, { allowUnnamed: !!p.unnamed || /không tên/.test(p.name || ''), ...(ownRun && { run: RUN }) });
      const gone = !(await api.programRaw(p.id)).body?.data;
      state.addProgram({ id: p.id, cleaned: gone, status: gone ? `${p.status || ''} → đã xoá khi dọn` : p.status });
      log.push(`${p.id} ${r.status ?? r.skipped} ${gone ? 'đã xoá' : 'CÒN'}`);
    } catch (e) {
      log.push(`${p.id} lỗi: ${String(e.message).slice(0, 120)}`);
    }
  }
  // Còn sót theo tên của lượt (ví dụ bản nháp trùng do lưu nháp 2 lần ở B02).
  for (const p of await api.runPrograms(RUN, 200)) {
    const r = await api.remove(p.id, { run: RUN });
    state.addProgram({ id: p.id, name: p.name, status: 'Sót theo tên → đã xoá khi dọn', cleaned: true });
    log.push(`sót ${p.id} → ${r.status}`);
  }
  test.info().annotations.push({ type: 'dọn', description: log.join('; ') });
  expect(await api.runPrograms(RUN, 200), 'pagingsetting trả rỗng').toEqual([]);
  const d = await as('duyet1');
  await ui.openApprovalList(d, 'Tất cả');
  expect(await mainText(d), 'Công việc cần duyệt không còn dòng của lượt').not.toMatch(runNamePattern(RUN));
  writeSection6();
  writeResults();
});

function writeSection6() {
  if (!existsSync(TEST_DATA_DOC)) return;
  const programs = state.get('programs') || [];
  const rows = programs.map(p => `| ${p.run || RUN} | ${(p.name || '').replace(/\|/g, '\\|')} | ${p.id} | ${p.status || ''} | ${p.cleaned ? 'Đã xoá' : 'CHƯA'} |`);
  const doc = readFileSync(TEST_DATA_DOC, 'utf8');
  const start = doc.indexOf('## 6. Data phát sinh khi chạy');
  if (start < 0) return;
  const before = doc.slice(0, start);
  let section = doc.slice(start).split('\n').filter(l => !l.startsWith(`| ${RUN} |`) && l.trim() !== '| | | | | |' && !l.startsWith(`- Lượt ${RUN}:`));
  const tableEnd = section.reduce((last, l, i) => (l.startsWith('|') ? i : last), -1);
  section.splice(tableEnd + 1, 0, ...rows,
    '', `- Lượt ${RUN}: file aitest_ketqua.png/.txt đã tải lên CDN khi nộp kết quả và thông báo đã gửi tới các tài khoản AITEST: không thu hồi được.`);
  writeFileSync(TEST_DATA_DOC, before + section.join('\n').replace(/\n{3,}/g, '\n\n'));
}

function writeResults() {
  const r = results.all();
  const tcDoc = TEST_CASES_DOC;
  const all = existsSync(tcDoc) ? [...readFileSync(tcDoc, 'utf8').matchAll(/^\| ?(DEPL-[A-Z]\d{2}) \| ([^|]+)\|/gm)].map(m => [m[1], m[2].trim()]) : Object.keys(r).map(k => [k, '']);
  const lines = ['| ID | Tên | Kết quả | Ghi chú |', '|---|---|---|---|'];
  for (const [id, name] of all) {
    const x = r[id];
    lines.push(`| ${id} | ${name} | ${x ? x.status : 'Chưa chạy'} | ${(x?.note || '').replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 300)} |`);
  }
  writeFileSync(join(RUN_DIR, 'ket-qua.md'), lines.join('\n') + '\n');
}
