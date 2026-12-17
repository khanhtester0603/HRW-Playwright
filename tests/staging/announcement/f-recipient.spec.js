const { writeFileSync, mkdirSync } = require('node:fs');
const { test, expect } = require('../../../fixtures/announcement-test');
const { priority, stepWithShot } = require('./priority');
const F = require('../../../fixtures/announcement-flow');
const D = require('../../../fixtures/announcement-data');

const { A } = F;
const { TYPES, PEOPLE, RUN, ISSUER } = D;
const TAG = { tag: ['@announcement', '@ann-recipient'] };

// F. Phía người nhận. "unreadF" là TB AITEST đã duyệt mà NHAN chưa mở (F02 → F03 theo thứ tự).
test.describe.configure({ timeout: 600_000 });

const recipientTabs = Object.keys(A.recipientTabs);

test('ANN-F01 Trang mặc định và dropdown tab', TAG, async ({ as }) => {
  const { page } = await as('nhan');
  await page.goto(`${D.ANN_BASE_URL}/announcements/list`);
  await expect(page).toHaveURL(/\/announcements\/list\/all\/is_or_not_yet_activateds$/, { timeout: 30_000 });
  await A.waitForList(page);
  for (const tab of recipientTabs) await A.selectListTab(page, tab);
});

test.describe.serial('Đọc thông báo (NHAN)', () => {
  let id;
  let data;

  test('ANN-F02 Danh sách: cột và dòng chưa đọc in đậm', TAG, async ({ as }) => {
    id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
    const { page } = await as('nhan');
    data = (await F.readDetail((await as('admin')).page, id)).data;
    const row = await F.findInList(page, { query: data.name }, id);
    expect(row, 'NHAN thấy TB').toBeTruthy();
    expect(row.isReaded).toBe(false);
    const list = A.listPage(page);
    for (const col of Object.values(list.columns)) await expect(col).toBeVisible();
    const ui = list.rowByTitle(data.name);
    await expect(ui).toHaveClass(/announcement-row--not-read/);
    const r = A.listRow(ui);
    await r.expectColumns();
    await expect(r.code).toHaveText(data.code);
    await expect(r.issuer).toHaveText(ISSUER.name);
    await expect(r.type).toHaveText(TYPES.T1.name);
    // TB trong ngày hiện giờ ("02:30 CH"), ngày khác hiện dd/MM.
    await expect(r.time).toHaveText(/^(\d{2}\/\d{2}|\d{2}:\d{2} (SA|CH))/);
    F.note('Quan sát', `Cột Thời gian của TB hôm nay: "${await r.time.innerText()}" (tài liệu ghi dd/MM)`);
  });

  test('ANN-F03 Mở chi tiết thì thành đã đọc', TAG, async ({ as }) => {
    test.skip(!id, 'F02 không có TB');
    const admin = await as('admin');
    await A.gotoManagerDetail(admin.page, id);
    const before = await A.readStats(admin.page);
    const { page } = await as('nhan');
    await A.listPage(page);
    await F.listFind(page, { query: data.name });
    await A.listRow(A.listPage(page).rowByTitle(data.name)).link.click();
    await expect(A.detailPage(page).header.title).toContainText(data.code, { timeout: 30_000 });
    await page.goBack();
    await A.waitForList(page);
    await F.listFind(page, { query: data.name });
    await expect(A.listPage(page).rowByTitle(data.name)).not.toHaveClass(/announcement-row--not-read/);
    expect(await F.apiListHas(page, 'list/all/readed', id), 'Có ở Đã đọc').toBe(true);
    expect(await F.apiListHas(page, 'list/all/not_yet_readed', id), 'Không ở Chưa đọc').toBe(false);
    const listed = (await F.apiList(page, 'list/all/readed')).items.find(i => i.id === id);
    const detailFlag = (await F.readDetail(page, id, false)).data.isReaded;
    if (detailFlag !== true) F.note('Cần xác nhận', `API chi tiết người nhận trả isReaded=${detailFlag} dù danh sách Đã đọc có TB (isReaded=${listed?.isReaded})`);
    expect(listed?.isReaded, 'API danh sách: isReaded=true').toBe(true);
    // Thống kê cập nhật sau đồng bộ: chờ tối đa 3 phút.
    const startedAt = Date.now();
    let after = before;
    await expect.poll(async () => {
      await A.gotoManagerDetail(admin.page, id);
      after = await A.readStats(admin.page);
      return after.read;
    }, { timeout: 180_000, intervals: [20_000] }).toBe(before.read + 1).catch(() => {});
    const waited = Math.round((Date.now() - startedAt) / 1000);
    const synced = after.read === before.read + 1 && after.unread === before.unread - 1;
    F.cxn(synced, `Thống kê trước ${JSON.stringify(before)}, sau ${JSON.stringify(after)}; chờ ${waited}s`);
  });
});

test('ANN-F04 Chi tiết người nhận', TAG, async ({ as }, testInfo) => {
  mkdirSync(testInfo.outputDir, { recursive: true });
  const file = testInfo.outputPath('aitest.pdf');
  writeFileSync(file, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const id = await F.ensureApproved(as, 'attachF04', {
    caseId: 'F04',
    prepare: async form => {
      await A.attachFiles(form.root.page(), file);
      await expect(form.root.getByText('aitest.pdf').first()).toBeVisible({ timeout: 20_000 });
    },
  });
  const { page } = await as('nhan');
  await A.gotoRecipientDetail(page, id);
  const detail = A.detailPage(page);
  const { data } = await F.readDetail(page, id, false);
  await expect(detail.header.heading).toContainText(`${data.code} - ${data.name}`);
  await expect(detail.header.badge).toHaveText('Đang hiệu lực');
  await expect(detail.info.issuer).toHaveText(ISSUER.name);
  await expect(detail.info.period).not.toHaveText('');
  await expect(detail.content).toContainText(D.content());
  await expect(detail.root.getByText('aitest.pdf').first()).toBeVisible();
  await expect(detail.interaction.like).toBeVisible();
  await expect(detail.interaction.comment).toBeVisible();
  const more = await detail.showMore.isVisible();
  if (more) {
    await detail.showMore.click();
    F.note('Quan sát', `Sau "Xem chi tiết": ${(await detail.info.recipients.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)}`);
  }
  F.cxn(more, `Link "Xem chi tiết" hiển thị=${more}`);
});

test('ANN-F05 Đánh dấu sao', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  // Đọc tên/mã bằng ADMIN để không đánh dấu đã đọc cho NHAN.
  const { data } = await F.readDetail((await as('admin')).page, id);
  const { page } = await as('nhan');
  await F.listFind(page, { query: data.name });
  const row = A.listRow(A.listPage(page).rowByTitle(data.name));
  const starred = page.waitForResponse(r => F.WRITE_PATHS.star.test(r.url()), { timeout: 15_000 });
  await row.star.click();
  expect((await starred).url()).toContain('isStarred=true');
  expect(await F.apiListHas(page, 'list/starreds', id), 'Có ở tab Đánh dấu sao').toBe(true);
  expect((await F.readDetail(page, id, false)).data.isStarred).toBe(true);
  const admin = await as('admin');
  expect(await F.apiListHas(admin.page, 'manager/starreds', id), 'Không ảnh hưởng sao của ADMIN').toBe(false);
  await F.listFind(page, { query: data.name });
  const unstarred = page.waitForResponse(r => F.WRITE_PATHS.star.test(r.url()), { timeout: 15_000 });
  await A.listRow(A.listPage(page).rowByTitle(data.name)).star.click();
  expect((await unstarred).url()).toContain('isStarred=false');
  expect(await F.apiListHas(page, 'list/starreds', id), 'Rời tab Đánh dấu sao').toBe(false);
});

test('ANN-F06 Tìm kiếm theo tiêu đề / mã', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  // Đọc tên/mã bằng ADMIN để không đánh dấu đã đọc cho NHAN.
  const { data } = await F.readDetail((await as('admin')).page, id);
  const { page } = await as('nhan');
  const byTitle = await F.listFind(page, { tab: 'Tất cả', query: `AITEST TB ${RUN}` });
  expect(byTitle.items.some(i => i.id === id), 'Tìm theo tiêu đề').toBe(true);
  const byCode = await F.listFind(page, { tab: 'Tất cả', query: data.code });
  expect(byCode.items.some(i => i.id === id), 'Tìm theo mã').toBe(true);
  const lower = await F.listFind(page, { tab: 'Tất cả', query: `aitest tb ${RUN}` });
  const noAccent = await F.listFind(page, { tab: 'Tất cả', query: 'AITEST noi dung' });
  F.note('Quan sát', `Chữ thường: ${lower.items.some(i => i.id === id)}; tìm "AITEST noi dung" (không dấu, theo nội dung): ${noAccent.items.some(i => i.id === id)}`);
});

test('ANN-F07 Bộ lọc 5 trường', priority(F.caseDetails(TAG, { issue: 'ANN-F07 — Đặt lại bộ lọc không khôi phục trạng thái mặc định' }), {
  case: 'ANN-F07', severity: 'Major',
  expected: 'Lọc theo đơn vị và loại T1 chỉ trả thông báo phù hợp. Đặt lại khôi phục Trạng thái mặc định.',
  data: 'NHAN, thông báo AITEST F02 đã duyệt, đơn vị HRW_QC và loại T1.',
}), async ({ as }) => {
  as.requireAccounts('nhan');
  await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('nhan');
  const { panel, defaultStatus } = await stepWithShot(page, 'Áp dụng bộ lọc và đối chiếu kết quả', async () => {
    await A.gotoRecipientList(page);
    await A.openFilter(page);
    const panel = A.filterPanel(page);
    for (const field of Object.values(panel.fields)) await expect(field).toBeVisible();
    const defaultStatus = (await panel.status.value.innerText()).replace(/\s+/g, ' ');
    await panel.issuer.trigger.click();
    await panel.issuer.search.fill(ISSUER.name).catch(() => {});
    await panel.issuer.option(ISSUER.name).first().click();
    // Đóng menu đơn vị (Escape không đóng): bấm ra vùng trống.
    await page.mouse.click(5, 300);
    await expect(panel.issuer.search).toBeHidden().catch(() => {});
    // Loại: dropdown nạp theo đơn vị đã chọn; nếu không chọn được thì chỉ lọc theo đơn vị và ghi lại.
    let typeChosen = false;
    try {
      await panel.field('Loại').getByText('Chọn loại').click({ timeout: 10_000 });
      const option = panel.field('Loại').locator('li.list-item').filter({ hasText: TYPES.T1.name }).first();
      await option.click({ timeout: 10_000 });
      typeChosen = true;
    } catch (error) {
      F.note('Cần xác nhận', `Không chọn được Loại = T1 trong bộ lọc: ${error.message.split('\n')[0]}`);
      // Đóng menu Loại đang mở (lớp .backdrop-control phủ cả nút Áp dụng).
      for (const backdrop of await page.locator('.backdrop-control').all()) await backdrop.dispatchEvent('click').catch(() => {});
    }
    const loaded = page.waitForResponse(r => /\/im_api\/announcements\/list\//.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 });
    await panel.apply.click();
    const items = F.arrayOf(await (await loaded).json());
    F.note('Quan sát', `Áp dụng lọc: ${items.length} dòng; đã chọn loại T1=${typeChosen}`);
    // Không chọn được Loại thì case không kiểm đủ 5 trường: fail (soft) nhưng vẫn chạy tiếp phần Đặt lại.
    expect.soft(typeChosen, 'Chọn được Loại = T1 trong bộ lọc').toBe(true);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every(i => i.fromDepartmentId === ISSUER.id && (!typeChosen || i.typeId === TYPES.T1.id))).toBe(true);
    await expect(A.listPage(page).chips.first()).toBeVisible();
    return { panel, defaultStatus };
  }, { role: 'NHAN' });
  await stepWithShot(page, 'Mở lại bộ lọc sau khi áp dụng', async () => {
    await A.openFilter(page).catch(() => {});
  }, { role: 'NHAN' });
  await stepWithShot(page, 'Đặt lại bộ lọc và so sánh Trạng thái với mặc định', async () => {
    const reloaded = page.waitForResponse(r => /\/im_api\/announcements\/list\//.test(r.url()) && r.request().method() === 'POST', { timeout: 10_000 }).catch(() => null);
    await panel.reset.click();
    await reloaded;
    const afterReset = (await panel.status.value.innerText().catch(() => '')).replace(/\s+/g, ' ');
    F.note('Quan sát', `Trạng thái mặc định: "${defaultStatus}", sau Đặt lại: "${afterReset}"`);
    if (afterReset !== defaultStatus) F.note('Bug', `"Đặt lại bộ lọc" đưa Trạng thái về "${afterReset}" thay vì mặc định "${defaultStatus}"`);
    expect(afterReset).toBe(defaultStatus);
  }, { role: 'NHAN' });
});

test('ANN-F08 Bộ lọc Trạng thái khi đổi dropdown tab', F.caseDetails(TAG, { cxn: 'Q12 — Đặt lại trạng thái khi đổi tab' }), async ({ as }) => {
  const { page } = await as('nhan');
  await A.gotoRecipientList(page);
  await A.openFilter(page);
  const panel = A.filterPanel(page);
  const before = (await panel.status.value.innerText()).replace(/\s+/g, ' ');
  await A.selectListTab(page, 'Hết hiệu lực');
  const chips = (await A.listPage(page).chips.allInnerTexts()).join(' | ');
  const panelVisible = await panel.root.isVisible();
  const after = panelVisible ? (await panel.status.value.innerText()).replace(/\s+/g, ' ') : '(bộ lọc đóng)';
  F.cxn(!/Đang hiệu lực|Chưa hiệu lực/.test(chips), `Trạng thái trước "${before}", sau khi đổi tab Hết hiệu lực: "${after}", chip "${chips}" (Q12)`);
});

test('ANN-F09 Phân trang', TAG, async ({ as }) => {
  const { page } = await as('admin');
  await A.gotoManagerList(page);
  const list = A.listPage(page);
  const totalText = await list.pagination.total.innerText();
  const api = await F.apiList(page, 'manager/all');
  F.note('Quan sát', `"${totalText}" ; API totalCount=${api.total}`);
  expect(totalText.replace(/\D+/g, '')).toBe(String(api.total));
  await expect(list.rows).toHaveCount(Math.min(20, api.total));
  test.skip(api.total <= 20, `Chỉ có ${api.total} thông báo (≤ 20): không có trang 2 để kiểm phân trang`);
  await list.pagination.pageSizeButton.click();
  const option = page.locator('.hrv-pagination-dropdown--item, .hrv-pagination-dropdown li').filter({ hasText: /^\s*50\s*$/ }).first();
  if (await option.count()) {
    await option.click();
    await A.waitForList(page);
    await expect(list.rows).toHaveCount(Math.min(50, api.total));
  } else F.note('Cần xác nhận', 'Không tìm thấy lựa chọn 50 trong "Hiển thị"');
  await list.pagination.page(2).click();
  await expect(list.pagination.activePage).toHaveText('2');
});

test('ANN-F10 So tổng các tab người nhận', F.caseDetails(TAG, { cxn: 'Q11 — Tổng số thông báo đã đọc và chưa đọc' }), async ({ as }) => {
  const { page } = await as('nhan');
  const totals = {};
  for (const [name, path] of [['Tất cả', 'list/all'], ['Đã đọc', 'list/all/readed'], ['Chưa đọc', 'list/all/not_yet_readed']]) {
    totals[name] = (await F.apiList(page, path)).total;
  }
  F.cxn(totals['Đã đọc'] + totals['Chưa đọc'] === totals['Tất cả'], `NHAN totalCount: ${JSON.stringify(totals)} (Q11)`);
});

test('ANN-F11 Người không phải người nhận không thấy TB', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('ngoai');
  const seen = {};
  for (const path of ['list/all', 'list/all/is_or_not_yet_activateds', 'list/all/readed', 'list/all/not_yet_readed']) seen[path] = await F.apiListHas(page, path, id);
  const search = await F.listFind(page, { tab: 'Tất cả', query: `AITEST TB ${RUN}` });
  seen.search = search.items.some(i => i.id === id);
  expect(seen).toEqual(Object.fromEntries(Object.keys(seen).map(k => [k, false])));
});

test('ANN-F12 CC nhận được TB', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('admin');
  const res = await F.callApi(page, 'GET', `im_api/announcements/${id}/get_user?query=${encodeURIComponent('Thảo')}&page=1&pageSize=20`);
  const users = F.arrayOf(res.json);
  F.note('Quan sát', `get_user?query=Thảo → ${users.length} người`);
  const matches = users.filter(u => JSON.stringify(u).includes(PEOPLE.cc.name) || JSON.stringify(u).includes(String(PEOPLE.cc.haraId)));
  expect(matches).toHaveLength(1);
});

test('ANN-F13 Người vừa ở Gửi đến vừa ở CC không bị đếm trùng', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'dupF13', {
    caseId: 'F13',
    prepare: async form => { await A.pickTarget(form.cc, PEOPLE.nhan.code, PEOPLE.nhan.code); },
  });
  const { page } = await as('admin');
  const { data } = await F.readDetail(page, id);
  expect(JSON.stringify(data.cCs)).toContain(String(PEOPLE.nhan.haraId));
  // Danh sách người nhận có sau khi đồng bộ thống kê: chờ tối đa 3 phút.
  let users = [];
  const startedAt = Date.now();
  await expect.poll(async () => {
    const res = await F.callApi(page, 'GET', `im_api/announcements/${id}/get_user?query=${encodeURIComponent('NV-A')}&page=1&pageSize=20`);
    users = F.arrayOf(res.json).filter(u => JSON.stringify(u).includes(PEOPLE.nhan.name));
    return users.length;
  }, { timeout: 180_000, intervals: [15_000] }).toBeGreaterThan(0).catch(() => {});
  F.note('Quan sát', `Chờ đồng bộ danh sách người nhận: ${Math.round((Date.now() - startedAt) / 1000)}s`);
  await A.gotoManagerDetail(page, id);
  const stats = await A.readStats(page);
  const total = await F.callApi(page, 'GET', `im_api/announcements/${id}/receiver/get_all_total`);
  F.note('Quan sát', `NHAN xuất hiện ${users.length} lần; thống kê ${JSON.stringify(stats)}; get_all_total ${JSON.stringify(total.json?.data).slice(0, 200)}`);
  expect(users).toHaveLength(1);
  expect(stats.receivers, 'Gửi đến NHAN + CC (Thảo, NHAN) = 2 người').toBe(2);
});

test('ANN-F14 "Xem chi tiết người đã đọc"', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('admin');
  const button = A.detailPage(page).stats.readersButton;
  // Nút hiện khi thống kê đã đồng bộ: tải lại tối đa 3 phút.
  await expect.poll(async () => {
    await A.gotoManagerDetail(page, id);
    return button.isVisible();
  }, { timeout: 180_000, intervals: [20_000] }).toBe(true);
  const popup = page.waitForEvent('popup', { timeout: 5_000 }).catch(() => null);
  await button.click();
  const opened = await popup;
  const dialog = page.locator('.modal.show[role=dialog], .hrv-popover:visible').last();
  const shown = Boolean(opened) || await dialog.waitFor({ timeout: 8_000 }).then(() => true).catch(() => false);
  if (!shown) F.note('Bug', 'Bấm "Xem chi tiết người đã đọc" không mở popup/trang danh sách');
  else F.note('Quan sát', `Mở: ${opened ? `trang mới ${new URL(opened.url()).pathname.replace(/\d{3,}|[0-9a-f]{24}/g, ':id')}` : `hộp thoại, ${await dialog.locator('tbody tr, li').count()} dòng`}`);
  expect(shown).toBe(true);
});

test('ANN-F15 Nhắc tự động (chỉ kiểm cờ autoRemind)', TAG, async ({ as }) => {
  test.skip(true, 'Case thủ công: cần chờ 8:00 sáng hôm sau. Cờ autoRemind được kiểm ở ANN-B21');
});
