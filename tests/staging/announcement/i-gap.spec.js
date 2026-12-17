const { test, expect } = require('../../../fixtures/announcement-test');
const { priority, stepWithShot } = require('./priority');
const F = require('../../../fixtures/announcement-flow');
const D = require('../../../fixtures/announcement-data');
const X = require('../../../environments/staging/pages/ANNOUNCEMENT/announcement-extra');

const { A } = F;
const { TYPES, PEOPLE, ISSUER } = D;
const TAG = { tag: ['@announcement', '@ann-gap'] };
// I01–I08 chỉ đọc: chạy được khi không đặt ANN_ALLOW_WRITE=1 (xem fixtures/announcement-test.js).
const TAG_RO = { tag: [...TAG.tag, '@ann-readonly'] };

// I. Phần bổ sung so với docs/ANNOUNCEMENT/thong-bao.md (lượt announcement-gap, 13/12/2026): các màn / quy tắc
// tài liệu khảo sát mô tả mà bộ ANN-A01..H04 chưa kiểm. Bảng khoảng trống: docs/announcement-gap.md.
// I01–I08 chỉ đọc (form mở rồi Hủy, có kiểm không phát sinh request ghi); I04, I06, I07 thao tác UI nên chạy trong
// F.withAllWritesBlocked (abort mọi request ghi của trang, trừ truy vấn đọc và hạ tầng đăng nhập).
// I09, I10 tạo thông báo AITEST rồi xóa.
test.describe.configure({ timeout: 600_000 });

const managerTabNames = Object.keys(A.managerTabs);
const noCreateWrites = writes => writes.filter(w => F.WRITE_PATHS.draft.test(w.url) || F.WRITE_PATHS.request.test(w.url) || F.WRITE_PATHS.type.test(w.url));

// Hủy form tạo (có thể hiện hộp xác nhận "Các thiết lập sẽ không được lưu lại" với link Đồng ý).
async function cancelForm(page, cancelButton) {
  await cancelButton.click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Các thiết lập sẽ không được lưu lại' });
  if (await confirm.waitFor({ timeout: 1_500 }).then(() => true).catch(() => false)) {
    await confirm.getByRole('link', { name: 'Đồng ý', exact: true }).or(confirm.getByRole('button', { name: 'Đồng ý', exact: true })).first().click();
  }
}

test('ANN-I01 Sidebar 3 mục và breadcrumb theo trang', TAG_RO, async ({ as }) => {
  const { page } = await as('admin');
  await A.gotoManagerList(page);
  const menu = A.sidebar(page);
  const expected = [
    { link: menu.recipient, path: /^\/announcements\/list\/all\/is_or_not_yet_activateds$/, crumb: /^thông báo$/i },
    { link: menu.manager, path: /^\/announcements\/manager\/all$/, crumb: /^quản lý thông báo$/i },
    { link: menu.types, path: /^\/settings\/announcementtypes\/?$/, crumb: /^loại thông báo$/i },
  ];
  for (const { link, path, crumb } of expected) {
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(url => path.test(url.pathname), { timeout: 30_000 });
    await expect.poll(async () => (await X.breadcrumb(page).texts()).join(' / '), { timeout: 20_000 }).toMatch(crumb);
  }
  // Form tạo: breadcrumb "Danh sách thông báo / Tạo thông báo", mục đầu dẫn về Quản lý thông báo.
  await A.openCreateForm(page);
  await expect.poll(async () => (await X.breadcrumb(page).texts()).join(' / ')).toBe('Danh sách thông báo / Tạo thông báo');
  await expect(X.breadcrumb(page).root.getByRole('link', { name: 'Danh sách thông báo', exact: true })).toHaveAttribute('href', '/announcements/manager/all');
});

test('ANN-I02 Dropdown tab Quản lý thông báo: 8 lựa chọn và route', TAG_RO, async ({ as }) => {
  const { page } = await as('admin');
  await A.gotoManagerList(page);
  const list = A.listPage(page);
  await list.tab.trigger.click();
  await expect(list.tab.menu).toBeVisible();
  expect((await list.tab.options.allInnerTexts()).map(t => t.trim())).toEqual(managerTabNames);
  await A.closeUiSelect(list.tab);
  for (const tab of [...managerTabNames.slice(1), 'Tất cả']) {
    await A.selectListTab(page, tab, { manager: true });
    await expect(list.tab.value).toContainText(tab);
    await expect(list.createLink, `Nút Tạo thông báo vẫn có ở tab ${tab}`).toBeVisible();
  }
});

test('ANN-I03 Quản lý: Đã đọc + Chưa đọc = Tất cả (API danh sách)', F.caseDetails(TAG_RO, { cxn: 'Q11 — Tổng tab Đã đọc/Chưa đọc so với Tất cả (phía quản lý)' }), async ({ as }) => {
  const { page } = await as('admin');
  await A.gotoManagerList(page);
  const [all, read, unread] = [
    await F.apiList(page, 'manager/all'),
    await F.apiList(page, 'manager/all/readed'),
    await F.apiList(page, 'manager/all/not_yet_readed'),
  ];
  for (const r of [all, read, unread]) expect(r.status, 'API danh sách quản lý trả 200').toBe(200);
  F.note('Quan sát', `Tất cả=${all.total}, Đã đọc=${read.total}, Chưa đọc=${unread.total}`);
  // Khảo sát 06/12: 241 + 238 = 479. Phía người nhận thì không bằng (F10). Q11 chưa chốt: ghi Cần xác nhận, không fail cứng.
  F.cxn(read.total + unread.total === all.total, `Đã đọc + Chưa đọc = ${read.total + unread.total}, Tất cả = ${all.total}`);
});

test('ANN-I04 Quản lý: nút Tạo thông báo và bộ lọc Trạng thái mặc định trống', priority(TAG_RO, {
  case: 'ANN-I04', severity: 'Major',
  expected: 'Bộ lọc Trạng thái chưa chọn giá trị. Nút Tạo thông báo mở đúng form và không phát sinh yêu cầu ghi.',
  data: 'ADMIN, trang Quản lý thông báo, bộ lọc mặc định.',
}), async ({ as }) => {
  const { page } = await as('admin');
  const guard = await F.withAllWritesBlocked(page, async () => {
    await stepWithShot(page, 'Kiểm tra các lựa chọn và giá trị mặc định của bộ lọc Trạng thái', async () => {
      await A.gotoManagerList(page);
      const list = A.listPage(page);
      await expect(list.chips, 'Không có chip bộ lọc mặc định').toHaveCount(0);
      await A.openFilter(page);
      const filter = A.filterPanel(page);
      for (const field of Object.values(filter.fields)) await expect(field).toBeVisible();
      await expect(filter.status.value).toHaveText('Chọn trạng thái');
      await expect(filter.status.selected).toHaveCount(0);
      const statuses = (await X.filterOptions(page, 'Trạng thái').allInnerTexts()).map(t => t.trim());
      F.note('Quan sát', `Lựa chọn Trạng thái (quản lý): ${statuses.join(', ')}`);
      for (const s of ['Nháp', 'Chờ duyệt', 'Đã từ chối', 'Đã thu hồi']) expect(statuses, `Có trạng thái ${s}`).toContain(s);
    }, { role: 'ADMIN' });
    await stepWithShot(page, 'Mở form Tạo thông báo từ trang quản lý', async () => {
      const list = A.listPage(page);
      await expect(list.createLink).toHaveAttribute('href', '/announcements/manager/create');
      await list.createLink.click();
      await expect(page).toHaveURL(url => url.pathname === '/announcements/manager/create');
      await expect(A.createForm(page).requestApproval).toBeVisible({ timeout: 20_000 });
    }, { role: 'ADMIN' });
  });
  expect(guard.blocked, 'Ca chỉ đọc không gửi request ghi nào (đã chặn ở trình duyệt)').toEqual([]);
});

test('ANN-I05 Người nhận: bộ lọc Tình trạng = Chưa đọc', F.caseDetails(TAG_RO, { cxn: 'Q23 — Lựa chọn của bộ lọc Tình trạng' }), async ({ as }) => {
  const { page } = await as('nhan');
  await A.gotoRecipientList(page, 'Tất cả');
  await A.openFilter(page);
  const filter = A.filterPanel(page);
  const options = (await X.filterOptions(page, 'Tình trạng').allInnerTexts()).map(t => t.trim());
  F.cxn(['Chưa đọc', 'Đã đọc', 'Đánh dấu sao'].every(o => options.includes(o)), `Lựa chọn Tình trạng: ${options.join(', ')}`);
  await filter.readState.trigger.click();
  await filter.readState.option('Chưa đọc').click();
  await expect(filter.readState.selected.filter({ hasText: 'Chưa đọc' })).toHaveCount(1);
  // Menu multi-select để mở kèm lớp .backdrop-control phủ bộ lọc: bấm lớp này để đóng.
  await filter.root.locator('.backdrop-control').first().dispatchEvent('click');
  const loaded = page.waitForResponse(r => /\/im_api\/announcements\/list\//.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 });
  await filter.apply.click();
  const response = await loaded;
  const items = F.arrayOf(await response.json());
  F.note('Quan sát', `Request lọc: ${response.url().replace(/_hid=[^&]+/, '_hid=…')}; ${items.length} dòng`);
  await expect(A.listPage(page).chip('Tình trạng')).toBeVisible();
  expect(items.filter(i => i.isReaded === true).map(i => i.code), 'Không có thông báo đã đọc trong kết quả').toEqual([]);
  if (items.length) await expect(A.listPage(page).readRows).toHaveCount(0);
});

test('ANN-I06 Bộ chọn đối tượng: cây 3 chế độ, gốc "Tất cả nhân viên"', TAG_RO, async ({ as }) => {
  const { page } = await as('admin');
  const guard = await F.withAllWritesBlocked(page, async () => {
    await A.openCreateForm(page);
    const form = await A.chooseIssuerAndType(page, { issuer: ISSUER.name, type: TYPES.T1.name });
    const rec = F.recordWrites(page);
    await form.to.treeIcon.click();
    const tree = X.targetTree(page);
    await expect(tree.root).toBeVisible({ timeout: 20_000 });
    await expect(tree.mode).toContainText('Theo đơn vị');
    await expect(tree.search).toHaveAttribute('placeholder', 'Nhập mã NV, tên NV, đơn vị để tìm...');
    // Gốc "Tất cả nhân viên" kèm số NV, rồi tới công ty "Tiên Học Lễ" kèm số NV.
    await expect(tree.item('Tất cả nhân viên').first()).toContainText(/Tất cả nhân viên\s*\d+/);
    await expect(tree.item('Tiên Học Lễ').first()).toContainText(/\d+/);
    await tree.mode.click();
    await expect(tree.modeMenu).toBeVisible();
    expect((await tree.modeOptions.allInnerTexts()).map(t => t.trim())).toEqual(['Theo đơn vị', 'Theo vị trí công việc', 'Theo nơi làm việc']);
    await tree.mode.click();
    for (const mode of ['Theo vị trí công việc', 'Theo nơi làm việc']) {
      await X.switchTreeMode(page, mode);
      F.note('Quan sát', `Cây "${mode}": ${await tree.items.count()} mục`);
    }
    // Tìm theo mã NV trong cây (chế độ Theo đơn vị).
    await X.switchTreeMode(page, 'Theo đơn vị');
    await tree.search.fill(PEOPLE.ngoai.code);
    await tree.search.press('Enter');
    const found = await tree.item(new RegExp(`${PEOPLE.ngoai.code}|${PEOPLE.ngoai.name}`)).first()
      .waitFor({ timeout: 15_000 }).then(() => true).catch(() => false);
    F.cxn(found, `Tìm "${PEOPLE.ngoai.code}" trong cây: ${found ? 'có dòng khớp' : 'cây không lọc theo mã NV'}`);
    await page.keyboard.press('Escape');
    await cancelForm(page, A.createForm(page).cancel);
    await expect(page).toHaveURL(url => url.pathname.startsWith('/announcements/manager') && !url.pathname.endsWith('/create'), { timeout: 15_000 });
    await F.waitForOutcome(page, { write: F.WRITE_PATHS.draft, timeout: 2_000 });
    rec.stop();
    expect(noCreateWrites(rec.writes), 'Mở cây rồi Hủy không gửi request tạo').toHaveLength(0);
  });
  expect(guard.blocked, 'Ca chỉ đọc không gửi request ghi nào (đã chặn ở trình duyệt)').toEqual([]);
});

test('ANN-I07 Form tạo loại: mặc định Đối tượng tạo, Trạng thái và popover chọn vị trí duyệt', TAG_RO, async ({ as }) => {
  const { page } = await as('admin');
  const guard = await F.withAllWritesBlocked(page, async () => {
    const form = await A.openTypeCreate(page);
    const rec = F.recordWrites(page);
    await expect(form.heading).toContainText('Tạo loại thông báo');
    // §7.2: Đối tượng tạo thông báo mặc định là user hiện tại.
    await expect(form.creators.badges).toHaveCount(1);
    await expect(form.creators.badge(PEOPLE.admin.name)).toBeVisible();
    await expect(form.status.active).toBeChecked();
    await expect(form.status.inactive).not.toBeChecked();
    await expect(form.status.root).toContainText('User có thể tạo loại thông báo này');
    await expect(form.status.root).toContainText('Loại thông báo ngưng hoạt động sẽ không hiển thị khi tạo thông báo');
    await expect(form.allowAddTo).not.toBeChecked();
    await expect(form.allowAddCc).not.toBeChecked();
    // §9.3 chưa khảo sát: popover "Thay đổi" vị trí duyệt.
    await A.chooseTypeIssuer(page, ISSUER.name);
    await form.rounds.add.click();
    const round = form.rounds.round(1);
    await expect(round.change).toBeVisible();
    await round.change.click();
    await expect(round.popover.root).toBeVisible();
    for (const tab of ['Gần đây', 'Theo cây công ty', 'Theo vị trí công việc']) await expect(round.popover.tab(tab)).toBeVisible();
    await round.popover.tab('Theo vị trí công việc').click();
    await expect(round.popover.tab('Theo vị trí công việc')).toHaveClass(/active/);
    await expect(round.popover.root.locator('li.combobox-user-group-list-item').first()).toBeVisible({ timeout: 15_000 }).catch(() => {});
    F.note('Quan sát', `Tab Theo vị trí công việc: ${await round.popover.root.locator('li.combobox-user-group-list-item').count()} vị trí`);
    await round.popover.close.click();
    await cancelForm(page, form.cancel);
    await expect(page).toHaveURL(url => !url.pathname.endsWith('/create'), { timeout: 15_000 });
    await F.waitForOutcome(page, { write: F.WRITE_PATHS.type, timeout: 2_000 });
    rec.stop();
    expect(noCreateWrites(rec.writes), 'Hủy không gửi request tạo loại').toHaveLength(0);
  });
  expect(guard.blocked, 'Ca chỉ đọc không gửi request ghi nào (đã chặn ở trình duyệt)').toEqual([]);
});

test('ANN-I08 API đơn vị được ban hành (announcement_type/departments)', F.caseDetails(TAG_RO, { cxn: 'Q24 — Người dùng thường lấy đơn vị ban hành từ endpoint nào' }), async ({ as }) => {
  const admin = await as('admin');
  const res = await F.callApi(admin.page, 'GET', 'im_api/announcement_type/departments');
  expect(res.status).toBe(200);
  const list = F.arrayOf(res.json);
  const ids = list.map(d => d.id ?? d.departmentId ?? d.haraId);
  expect(ids.map(Number), 'ADMIN được ban hành HRW_QC').toContain(ISSUER.id);
  const nhan = await as('nhan');
  const other = await F.callApi(nhan.page, 'GET', 'im_api/announcement_type/departments');
  F.cxn(other.status === 403 || F.arrayOf(other.json).length === 0, `NHAN gọi departments: HTTP ${other.status}, ${F.arrayOf(other.json).length} đơn vị (test data: 403)`);
});

// I09 và I10 độc lập (mỗi ca tự tạo và tự dọn thông báo riêng): không cần serial.
test.describe('Chi tiết quản lý theo trạng thái (T1 AITEST)', () => {
  test('ANN-I09 Chờ duyệt → Đã duyệt: nút header, Người liên quan, Thống kê', TAG, async ({ as }) => {
    as.requireAccounts('admin', 'd1', 'd2');
    const { page } = await as('admin');
    // id lấy từ response tạo (onCreated) trước khi chờ toast: toast lỗi thì finally vẫn dọn được.
    let id;
    try {
      await F.createAnnouncement(page, { caseId: 'I09', onCreated: value => { id = value; } });
      await A.gotoManagerDetail(page, id);
      const detail = A.detailPage(page);
      // §5.2: Chờ duyệt (ADMIN) có Chỉnh sửa, Từ chối, Duyệt; Thống kê chỉ có khi đã duyệt.
      for (const b of [detail.header.edit, detail.header.reject, detail.header.approve]) await expect(b).toBeVisible();
      await expect(detail.stats.root).toHaveCount(0);
      await expect(detail.info.issuer).toContainText(ISSUER.name);
      await expect(detail.info.type).toContainText(TYPES.T1.name);
      await expect(detail.info.creator).toContainText(PEOPLE.admin.name);
      await expect(detail.info.recipients).toContainText(PEOPLE.nhan.name);
      await expect(detail.info.cc).toContainText(PEOPLE.cc.name);
      await expect(detail.history.item(/yêu cầu duyệt/i).first()).toContainText(PEOPLE.admin.name);

      await F.approveAll(as, id, 'T1');
      await A.gotoManagerDetail(page, id);
      // §5.2: Đã duyệt không còn nút trên header, thao tác nằm trong menu ⋯.
      for (const b of [detail.header.edit, detail.header.reject, detail.header.approve]) await expect(b).toHaveCount(0);
      await expect(detail.header.more).toBeVisible();
      await expect(detail.stats.root).toBeVisible();
      await expect(detail.stats.readersButton).toBeVisible();
      await expect(detail.info.creator).toContainText(PEOPLE.admin.name);
      await expect(A.approvalRound(page, 1).approver).toContainText(PEOPLE.d1.name);
      await expect(A.approvalRound(page, 2).approver).toContainText(PEOPLE.d2.name);
    } finally {
      if (id) F.note('Quan sát', `Dọn ${id}: ${await F.cleanup(page, id) ? 'đã xóa' : 'không xóa được'}`);
    }
  });

  test('ANN-I10 Nháp: chi tiết quản lý không có Duyệt/Từ chối, không có Thống kê', F.caseDetails(TAG, { cxn: 'Q9 — Route chi tiết của nháp' }), async ({ as }) => {
    const { page } = await as('admin');
    let id;
    try {
      await F.createAnnouncement(page, { caseId: 'I10', action: 'Lưu nháp', onCreated: value => { id = value; } });
      await A.gotoAnnouncement(page, A.paths.managerDetail(id));
      const detail = A.detailPage(page);
      // Route này mở trang chi tiết (nút Chỉnh sửa) hoặc form sửa nháp (nút Yêu cầu duyệt): chờ một trong hai.
      await expect(detail.header.edit.or(A.createForm(page).requestApproval).first()).toBeVisible({ timeout: 20_000 });
      const isForm = await A.createForm(page).requestApproval.isVisible();
      const buttons = (await detail.header.root.getByRole('button').allInnerTexts()).map(t => t.trim()).filter(Boolean);
      F.cxn(!isForm && buttons.includes('Chỉnh sửa'), `Nháp mở ${A.paths.managerDetail(id)}: ${isForm ? 'form sửa' : 'trang chi tiết'}, nút header: ${buttons.join(', ')} (tài liệu: Chỉnh sửa)`);
      await expect(detail.header.approve).toHaveCount(0);
      await expect(detail.header.reject).toHaveCount(0);
      await expect(detail.stats.root).toHaveCount(0);
      const { data } = await F.readDetail(page, id);
      expect(data.status).toBe(1);
    } finally {
      if (id) F.note('Quan sát', `Dọn nháp ${id}: ${await F.cleanup(page, id, { draft: true }) ? 'đã xóa' : 'không xóa được'}`);
    }
  });
});
