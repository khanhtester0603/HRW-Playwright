const { test, expect } = require('../../../fixtures/announcement-test');
const { priority, stepWithShot } = require('./priority');
const F = require('../../../fixtures/announcement-flow');
const D = require('../../../fixtures/announcement-data');

const { A } = F;
const { TYPES, PEOPLE, RUN, ISSUER } = D;
const TAG = { tag: ['@announcement', '@ann-types'] };
const TEMP_TYPE = `AITEST Loại tạm ${RUN}`;

// A. Loại thông báo. A05 tạo loại tạm, A10 dùng lại (tìm theo tên nếu chạy riêng) rồi để ở Ngưng hoạt động.
test.describe.configure({ timeout: 600_000 });

// API tìm loại của form tạo (bắt từ network khi chọn đơn vị): GET im_api/settings/announcement_type/search.
async function typeSearchApi(page) {
  const res = await F.callApi(page, 'GET', `im_api/settings/announcement_type/search?departmentId=${ISSUER.id}&status=1`);
  return { status: res.status, names: F.arrayOf(res.json).map(t => t.name) };
}

// Mở form tạo bằng URL; trả false nếu form không hiện trong 25 giây (tài khoản không có quyền tạo).
async function openCreateIfAllowed(page) {
  await page.goto(`${D.ANN_BASE_URL}/announcements/manager/create`, { waitUntil: 'domcontentloaded' });
  const form = A.createForm(page);
  const shown = await form.requestApproval.waitFor({ timeout: 25_000 }).then(() => true).catch(() => false);
  if (shown) await expect(form.issuer.value).toBeVisible({ timeout: 15_000 });
  return shown;
}

// Đọc danh sách loại trong dropdown "Loại" của form tạo (sau khi chọn HRW_QC, nếu có).
// Trả { access:false } nếu không mở được form tạo; types=null nếu không có HRW_QC.
async function typeOptionsInCreateForm(page) {
  if (!await openCreateIfAllowed(page)) return { access: false, types: null };
  const form = A.createForm(page);
  await form.issuer.trigger.click();
  await form.issuer.search.fill(ISSUER.name);
  // Chờ danh sách đơn vị lọc xong có HRW_QC (tối đa 10 giây; tài khoản không được ban hành HRW_QC thì hết giờ rồi đi tiếp).
  await expect.poll(async () => (await form.issuer.options.allInnerTexts()).map(t => t.trim()).includes(ISSUER.name), { timeout: 10_000 }).toBe(true).catch(() => {});
  const units = (await form.issuer.options.allInnerTexts()).map(t => t.trim());
  if (!units.includes(ISSUER.name)) {
    await A.closeUiSelect(form.issuer);
    return { access: true, units, types: null };
  }
  // Chọn đơn vị thì form gọi lại API tìm loại theo đơn vị: chờ đúng response của HRW_QC trước khi đọc dropdown
  // (đọc sớm sẽ thấy danh sách loại cũ).
  const typesLoaded = page.waitForResponse(r => r.url().includes('announcement_type/search') && r.url().includes(`departmentId=${ISSUER.id}`), { timeout: 15_000 }).catch(() => null);
  await form.issuer.option(ISSUER.name).first().click();
  await typesLoaded;
  await form.type.trigger.click();
  await expect(form.type.menu).toBeVisible();
  // Menu Loại hiện vòng tải (.loading-box) tới khi API tìm loại trả về.
  await expect(form.type.menu.locator('.loading-box')).toHaveCount(0, { timeout: 15_000 });
  const types = (await form.type.options.allInnerTexts()).map(t => t.trim());
  await A.closeUiSelect(form.type);
  return { access: true, units, types };
}

// Tìm đúng tên loại trên trang danh sách (href của dòng chứa /edit/<id>).
async function findTypeId(page, name) {
  await A.gotoTypeList(page);
  await A.searchTypes(page, name);
  const link = A.typeList(page).rows.filter({ has: page.getByText(name, { exact: true }) });
  await link.first().waitFor({ timeout: 10_000 }).catch(() => {});
  if (await link.count() !== 1) return null;
  return (await link.getAttribute('href'))?.match(/[0-9a-f]{24}/)?.[0] || null;
}

// Chạy fn (đổi bộ lọc) và chờ API danh sách loại tải lại.
async function reloadTypes(page, fn) {
  const loaded = page.waitForResponse(r => r.url().includes('/im_api/settings/announcementtypes') && r.request().method() === 'GET', { timeout: 30_000 });
  await fn();
  await loaded;
}

async function typeDetail(page, id) {
  return (await F.callApi(page, 'GET', `im_api/announcement/types/${id}`)).json?.data || null;
}

let tempTypeId;

test('ANN-A01 Danh sách loại hiển thị đủ cột và loại AITEST', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const list = await A.gotoTypeList(page);
  for (const col of Object.values(list.columns)) await expect(col).toBeVisible();
  await reloadTypes(page, () => A.chooseUiSelect(list.issuer, ISSUER.name, { search: ISSUER.name }));
  for (const [key, status] of [['T1', 'Đang hoạt động'], ['T2', 'Đang hoạt động'], ['T3', 'Ngưng hoạt động']]) {
    const row = A.typeRow(list.rowById(TYPES[key].id));
    await expect(row.root, `${key} có trong danh sách`).toBeVisible();
    await expect(row.status).toHaveText(status);
    await expect(row.issuer).toHaveText(ISSUER.name);
  }
});

test('ANN-A02 Lọc loại theo trạng thái', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const list = await A.gotoTypeList(page);
  await reloadTypes(page, () => A.chooseUiSelect(list.status, 'Ngưng hoạt động'));
  await A.searchTypes(page, 'AITEST TB');
  await expect(list.rowById(TYPES.T3.id)).toBeVisible();
  await expect(list.rowById(TYPES.T1.id)).toHaveCount(0);
  await expect(list.rowById(TYPES.T2.id)).toHaveCount(0);
  await reloadTypes(page, () => A.chooseUiSelect(list.status, 'Đang hoạt động'));
  await expect(list.rowById(TYPES.T1.id)).toBeVisible();
  await expect(list.rowById(TYPES.T2.id)).toBeVisible();
  await expect(list.rowById(TYPES.T3.id)).toHaveCount(0);
});

test('ANN-A03 Mở trang sửa loại T1 hiển thị đúng cấu hình', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const list = await A.gotoTypeList(page);
  await A.searchTypes(page, TYPES.T1.name);
  await A.typeRow(list.rowById(TYPES.T1.id)).name.click();
  await expect(page).toHaveURL(new RegExp(`/settings/announcementtypes/edit/${TYPES.T1.id}$`));
  const form = A.typeForm(page);
  await expect(form.name).toHaveValue(TYPES.T1.name);
  await expect(form.heading).toHaveText(TYPES.T1.name);
  await expect(form.statusBadge).toHaveText('Đang hoạt động');
  await expect(form.issuer.value).toHaveText(ISSUER.name);
  await expect(form.rounds.round(1).selected).toHaveText('Cửa hàng trưởng tại DP-AITEST-1');
  await expect(form.rounds.round(2).selected).toHaveText('JOB-AITEST-2 tại DP-AITEST-2');
  await expect(form.to.badge(PEOPLE.nhan.name)).toBeVisible();
  await expect(form.cc.badge(PEOPLE.cc.name)).toBeVisible();
  await expect(form.allowAddTo).toBeChecked();
  await expect(form.allowAddCc).toBeChecked();
  const creators = (await form.creators.root.innerText()).replace(/\s+/g, ' ');
  expect(creators).toContain(PEOPLE.admin.name);
  F.cxn(/1\+/.test(creators), `Đối tượng tạo hiển thị: "${creators}" (kỳ vọng "Lâm Ngô Khánh" + "1+")`);
  await expect(form.cancel).toBeVisible();
  await expect(form.update).toBeVisible();
});

test('ANN-A04 Trang sửa loại "Tất cả X" (T2)', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const form = await A.openTypeEdit(page, TYPES.T2.id);
  await expect(form.rounds.round(1).selected).toHaveText('Tất cả JOB-AITEST-2');
});

test('ANN-A05 Tạo loại mới 1 vòng, lưu thành công', F.caseDetails(TAG, { persistent: true }), async ({ as }) => {
  const { page } = await as('admin');
  const form = await A.openTypeCreate(page);
  await form.name.fill(TEMP_TYPE);
  await A.chooseTypeIssuer(page, ISSUER.name);
  await form.rounds.add.click();
  await expect(form.rounds.round(1).selected).toBeVisible();
  const firstRound = await form.rounds.round(1).selected.innerText();
  // Lần bấm đầu đôi khi thêm sẵn vòng #2 trống: xoá để còn 1 vòng.
  if (await form.rounds.items.count() > 1) await form.rounds.round(2).removeRound.click();
  await A.pickTarget(form.to, PEOPLE.nhan.code, PEOPLE.nhan.code);
  await expect(form.to.badge(PEOPLE.nhan.name)).toBeVisible();
  await expect(form.status.active).toBeChecked();
  const saved = page.waitForResponse(r => F.WRITE_PATHS.type.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 });
  await form.save.click();
  const json = await (await saved).json();
  expect(json?.error, `Tạo loại: ${json?.message || ''}`).toBeFalsy();
  tempTypeId = json?.data?.id;
  if (tempTypeId) F.track({ kind: 'type', caseId: 'A05', id: tempTypeId, name: TEMP_TYPE });
  const toast = await A.feedback(page).toast.first().innerText({ timeout: 5_000 }).catch(() => '(không bắt được toast)');
  await expect(page).toHaveURL(/\/settings\/announcementtypes\/?$/, { timeout: 15_000 });
  if (!tempTypeId) {
    tempTypeId = await findTypeId(page, TEMP_TYPE);
    F.track({ kind: 'type', caseId: 'A05', id: tempTypeId, name: TEMP_TYPE });
  }
  expect(tempTypeId, 'Tìm thấy loại mới trong danh sách').toBeTruthy();
  F.saveState({ tempTypeId, tempTypeName: TEMP_TYPE });
  const detail = await typeDetail(page, tempTypeId);
  expect(detail?.name).toBe(TEMP_TYPE);
  expect(detail.departmentId).toBe(ISSUER.id);
  expect(detail.approveds).toHaveLength(1);
  expect(JSON.stringify(detail.tos)).toContain(String(PEOPLE.nhan.haraId));
  expect(detail.status).toBe(1);
  F.note('Quan sát', `Toast sau khi lưu: "${toast}"`);
  F.note('Quan sát', `Vòng #1 tự thêm: "${firstRound}" (tài liệu: vị trí quản lý của đơn vị)`);
});

// Request tạo loại bị chặn (abort) ở trình duyệt: ca chỉ kiểm form có chặn hay không, không tạo loại trên staging.
test('ANN-A06 Validation form loại: thiếu tên / đơn vị / vòng duyệt', F.caseDetails(TAG, { cxn: 'Q16 — Trường bắt buộc khi tạo loại thông báo' }), async ({ as }) => {
  const { page } = await as('admin');
  const outcomes = [];
  for (const missing of ['tên', 'đơn vị', 'vòng duyệt']) {
    const form = await A.openTypeCreate(page);
    const name = `AITEST Loại lỗi ${RUN} thiếu ${missing}`;
    if (missing !== 'tên') await form.name.fill(name);
    if (missing !== 'đơn vị') {
      await A.chooseTypeIssuer(page, ISSUER.name);
      if (missing !== 'vòng duyệt') await form.rounds.add.click();
    }
    await A.pickTarget(form.to, PEOPLE.nhan.code, PEOPLE.nhan.code);
    const outcome = await F.withWritesBlocked(page, F.WRITE_PATHS.type, async () => {
      await form.save.click();
      return F.waitForOutcome(page, { write: F.WRITE_PATHS.type, ui: [A.feedback(page).toast, form.root.locator('.text-danger, .error-message, .has-error')] });
    });
    const toasts = (await A.feedback(page).toast.allInnerTexts()).join(' | ');
    outcomes.push({ missing, request: outcome === 'write', message: toasts });
  }
  const summary = outcomes.map(o => `thiếu ${o.missing}: ${o.request ? 'form VẪN gửi request tạo (đã chặn, server không nhận)' : `chặn ở form "${o.message}"`}`).join('; ');
  // [CXN]: danh sách trường bắt buộc chưa được tài liệu xác nhận → chỉ ghi lại, không fail cứng.
  F.cxn(outcomes.every(o => !o.request), summary);
});

test('ANN-A07 Form tạo loại: chọn đơn vị rồi "Thêm vòng duyệt", Hủy không tạo', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const form = await A.openTypeCreate(page);
  await expect(form.rounds.add).toHaveClass(/isDisabled/);
  await A.chooseTypeIssuer(page, ISSUER.name);
  await form.rounds.add.click();
  await expect(form.rounds.round(1).selected).toBeVisible();
  await expect(form.rounds.round(1).change).toBeVisible();
  // Vòng #2 (nếu có) được thêm cùng lúc với vòng #1: chờ khối vòng duyệt ổn định số lượng.
  await expect.poll(() => form.rounds.items.count(), { timeout: 3_000 }).toBeGreaterThan(1).catch(() => {});
  const count = await form.rounds.items.count();
  F.cxn(count === 2, `Sau lần bấm đầu có ${count} vòng; vòng #1 = "${await form.rounds.round(1).selected.innerText()}" (tài liệu: thêm #1 + #2 trống)`);
  const rec = F.recordWrites(page);
  await form.cancel.click();
  await expect(page).toHaveURL(url => !url.pathname.endsWith('/create'), { timeout: 15_000 }).catch(() => {});
  await F.waitForOutcome(page, { write: F.WRITE_PATHS.type, timeout: 2_000 });
  rec.stop();
  expect(rec.writes.filter(w => F.WRITE_PATHS.type.test(w.url)), 'Hủy không gửi request tạo loại').toHaveLength(0);
});

test('ANN-A08 Giới hạn "Đối tượng tạo thông báo" của T1', priority(F.caseDetails(TAG, { issue: 'ANN-A08 — Q13 — T1 xuất hiện cho D1 và NHAN ngoài đối tượng tạo đã cấu hình' }), {
  case: 'ANN-A08', severity: 'High',
  expected: 'Chỉ TAO trong năm vai trò được thấy T1. API tìm loại không trả T1 cho D1, NHAN, D2 hoặc NGOAI.',
  data: 'HRW_QC, T1 cho ADMIN và TAO tạo thông báo.',
}), async ({ as }) => {
  const expectations = { tao: true, d1: false, nhan: false, d2: false, ngoai: false };
  as.requireAccounts(...Object.keys(expectations));
  const rows = [];
  for (const [role, shouldSee] of Object.entries(expectations)) {
    const { page } = await as(role);
    await stepWithShot(page, `${role.toUpperCase()} kiểm tra T1 qua API và form tạo`, async () => {
      const api = await typeSearchApi(page);
      const ui = await typeOptionsInCreateForm(page);
      rows.push({
        role, shouldSee, access: ui.access, hasIssuer: ui.types !== null,
        ui: Boolean(ui.types?.includes(TYPES.T1.name)), api: api.names.includes(TYPES.T1.name),
      });
    }, { role: role.toUpperCase() });
    await page.context().close();
  }
  const summary = rows.map(r => `${r.role}: menu QLTB=${r.access}, HRW_QC=${r.hasIssuer}, UI thấy T1=${r.ui}, API search thấy T1=${r.api}`).join('; ');
  F.note('Quan sát', summary);
  if (rows.some(r => ['d1', 'nhan'].includes(r.role) && (r.ui || r.api))) {
    F.note('Bug', 'Đối tượng tạo của T1 là ADMIN + TAO nhưng D1/NHAN (cùng đơn vị với TAO) vẫn được trả T1 (Q13)');
  }
  const tao = rows.find(r => r.role === 'tao');
  if (!tao.access) F.note('Cần xác nhận', 'TAO thuộc "Đối tượng tạo" của T1 nhưng không có menu Quản lý thông báo / không mở được form tạo');
  const wrong = rows.filter(r => (r.access ? r.ui : r.api) !== r.shouldSee || (!r.shouldSee && r.api));
  expect(wrong.map(r => r.role), `Vai trò thấy/không thấy T1 sai kỳ vọng: ${summary}`).toEqual([]);
});

test('ANN-A09 Loại Ngưng hoạt động (T3) không hiện trong form tạo', TAG, async ({ as }) => {
  as.requireAccounts('admin', 'tao');
  const seen = [];
  for (const role of ['admin', 'tao']) {
    const { page } = await as(role);
    const api = await typeSearchApi(page);
    const ui = await typeOptionsInCreateForm(page);
    seen.push(`${role}: UI=${ui.access ? JSON.stringify(ui.types) : 'không vào được form tạo'}; API=${JSON.stringify(api.names.filter(n => n.startsWith('AITEST')))}`);
    expect(api.names, `${role}: API tìm loại không trả T3`).not.toContain(TYPES.T3.name);
    if (ui.types) expect(ui.types, `${role}: dropdown Loại không có T3`).not.toContain(TYPES.T3.name);
    if (role === 'admin') expect(ui.types, 'ADMIN thấy T1 trong form tạo').toContain(TYPES.T1.name);
  }
  F.note('Quan sát', seen.join(' | '));
});

test('ANN-A10 Loại tạm: Ngưng thì biến mất khỏi form tạo, bật lại thì xuất hiện', F.caseDetails(TAG, { persistent: true }), async ({ as }) => {
  const { page } = await as('admin');
  tempTypeId = tempTypeId || await findTypeId(page, TEMP_TYPE);
  test.skip(!tempTypeId, 'Không có loại tạm AITEST (A05 lỗi)');
  const tempName = (await typeDetail(page, tempTypeId))?.name;
  expect(tempName, 'Chỉ cập nhật loại tạm AITEST đúng RUN').toBe(TEMP_TYPE);
  const setStatus = async active => {
    const form = await A.openTypeEdit(page, tempTypeId);
    await (active ? form.status.active : form.status.inactive).check({ force: true });
    const saved = page.waitForResponse(r => F.WRITE_PATHS.type.test(r.url()) && r.request().method() !== 'GET', { timeout: 30_000 });
    await form.update.click();
    const response = await saved;
    const json = await response.json().catch(() => ({}));
    expect(json?.error, `Cập nhật loại: ${json?.message || ''}`).toBeFalsy();
    F.note('Quan sát', `Endpoint cập nhật loại: ${response.request().method()} ${response.url().replace(/_hid=[^&]+/, '_hid=…')}`);
    F.saveState({ typeUpdate: { method: response.request().method(), url: response.url().replace(/_hid=[^&]+/, '_hid=') } });
    const detail = await typeDetail(page, tempTypeId);
    expect(detail?.status).toBe(active ? 1 : 2);
  };
  await setStatus(false);
  expect((await typeOptionsInCreateForm(page)).types).not.toContain(tempName);
  await setStatus(true);
  expect((await typeOptionsInCreateForm(page)).types).toContain(tempName);
  await setStatus(false);
  F.track({ kind: 'type', caseId: 'A10', id: tempTypeId, name: tempName, status: 'Ngưng hoạt động' });
});

test('ANN-A11 Loại không cho thêm người nhận/CC (T2)', priority(F.caseDetails(TAG, { issue: 'ANN-A11 — T2 cho thêm người nhận dù đã tắt quyền thêm' }), {
  case: 'ANN-A11', severity: 'High',
  expected: 'Không thêm được NGOAI vào Gửi đến hoặc CC.',
  data: 'ADMIN, T2 tắt quyền thêm người nhận và CC, người nhận mặc định DP-AITEST-1.',
}), async ({ as }) => {
  const { page } = await as('admin');
  await stepWithShot(page, 'Chọn T2 và thử thêm NGOAI vào Gửi đến và CC', async () => {
    await A.openCreateForm(page);
    const form = await A.chooseIssuerAndType(page, { issuer: ISSUER.name, type: TYPES.T2.name });
    await expect(form.to.badge('DP-AITEST-1')).toBeVisible();
    const star = await form.to.defaultBadges.count();
    const removable = await form.to.removeBadge('DP-AITEST-1').isVisible().catch(() => false);
    const ccVisible = await form.field('CC').isVisible();
    // Thử thêm NGOAI vào Gửi đến (không lưu, rời trang sau đó).
    const added = await A.pickTarget(form.to, PEOPLE.ngoai.code, PEOPLE.ngoai.code)
      .then(async () => form.to.badge(PEOPLE.ngoai.name).isVisible())
      .catch(() => false);
    // Tài liệu cho phép "khóa hoặc ẩn": CC ẩn thì coi như không thêm được; hiện thì thử thêm NGOAI.
    const addedCc = ccVisible
      ? await A.pickTarget(form.cc, PEOPLE.ngoai.code, PEOPLE.ngoai.code).then(async () => form.cc.badge(PEOPLE.ngoai.name).isVisible()).catch(() => false)
      : false;
    F.cxn(star === 1 && !removable, `Badge DP-AITEST-1: ★=${star}, có nút ×=${removable}; CC hiển thị=${ccVisible}`);
    if (added) F.note('Bug', 'Loại T2 tắt "Cho phép người viết thêm" nhưng form tạo vẫn thêm được NGOAI vào Gửi đến');
    if (addedCc) F.note('Bug', 'Loại T2 tắt "Cho phép người viết thêm CC" nhưng form tạo vẫn thêm được NGOAI vào CC');
    expect.soft(added, 'Không thêm được đối tượng mới vào Gửi đến của T2').toBe(false);
    expect(addedCc, 'Không thêm được NGOAI vào CC của T2 (khóa hoặc ẩn)').toBe(false);
  }, { role: 'ADMIN' });
});

test('ANN-A12 Loại cho thêm người nhận/CC (T1): thêm NGOAI và D2B, lưu nháp', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const { id } = await F.createAnnouncement(page, {
    caseId: 'A12',
    action: 'Lưu nháp',
    prepare: async form => {
      // Sau khi rời ô, Gửi đến thu gọn thành "NV-A 1+": kiểm bằng API chi tiết sau khi lưu.
      await A.pickTarget(form.to, PEOPLE.ngoai.code, PEOPLE.ngoai.code);
      await A.pickTarget(form.cc, PEOPLE.d2b.code, PEOPLE.d2b.code);
    },
  });
  try {
    const { data } = await F.readDetail(page, id);
    const tos = JSON.stringify(data.tos);
    const ccs = JSON.stringify(data.cCs);
    expect(tos).toContain(String(PEOPLE.nhan.haraId));
    expect(tos).toContain(String(PEOPLE.ngoai.haraId));
    expect(ccs).toContain(String(PEOPLE.cc.haraId));
    expect(ccs).toContain(String(PEOPLE.d2b.haraId));
    expect(data.isCanAddTo).toBe(true);
    expect(data.isCanAddCC).toBe(true);
  } finally {
    F.note('Quan sát', `Dọn: xóa nháp bằng nút Xóa trong form sửa nháp: ${await F.cleanup(page, id, { draft: true }) ? 'thành công' : 'không xóa được'}`);
  }
});

// Lỗi đã biết (13/12/2026): API trả isTypeUsed=false dù T1 đã có thông báo dùng → ca đỏ có chủ đích, giữ assert đúng kỳ vọng.
test('ANN-A13 Sửa loại đã được dùng (isTypeUsed)', priority(F.caseDetails(TAG, {
  issue: 'Q15 — API chi tiết loại trả isTypeUsed=false dù loại T1 đã được dùng (các trường không bị khóa khi sửa)',
  cxn: 'Q15 — Các trường được sửa trên loại đã dùng',
}), {
  case: 'ANN-A13', severity: 'Major',
  expected: 'API chi tiết loại trả isTypeUsed=true cho T1 đã có thông báo.',
  data: 'ADMIN mở trang sửa loại T1 đã được sử dụng.',
}), async ({ as }) => {
  const { page } = await as('admin');
  await stepWithShot(page, 'Đối chiếu trang sửa T1 và cờ isTypeUsed của API', async () => {
    const form = await A.openTypeEdit(page, TYPES.T1.id);
    const detail = await typeDetail(page, TYPES.T1.id);
    const locked = {
      name: await form.name.isDisabled(),
      issuer: !(await form.issuer.trigger.count()) || await form.root.locator('.ui-select-wrapper.disabled, .ui-select.disabled').count() > 0,
      addRound: await form.rounds.add.evaluate(e => e.classList.contains('isDisabled')),
      status: await form.status.inactive.isDisabled(),
    };
    F.note('Quan sát', `API isTypeUsed=${detail?.isTypeUsed}, isNameChange=${detail?.isNameChange}; khóa: ${JSON.stringify(locked)} (Q15: trường nào được sửa)`);
    expect(detail, 'API chi tiết loại trả dữ liệu').toBeTruthy();
    // T1 đã có thông báo dùng nó (mọi lượt chạy ANN đều tạo TB loại T1).
    expect(detail.isTypeUsed, 'T1 đã được dùng → isTypeUsed=true').toBe(true);
  }, { role: 'ADMIN' });
});

test('ANN-A14 Chính tả ghi chú "Vị trí công việc duyệt" ở trang sửa', priority(F.caseDetails(TAG, { issue: 'ANN-A14 — Ghi chú vị trí công việc duyệt viết sai chính tả' }), {
  case: 'ANN-A14', severity: 'Minor',
  expected: 'Ghi chú duyệt dùng đúng cụm “vị trí công việc”.',
  data: 'ADMIN mở trang sửa loại T1.',
}), async ({ as }) => {
  const { page } = await as('admin');
  await stepWithShot(page, 'Đọc ghi chú vị trí công việc duyệt trên trang sửa T1', async () => {
    const form = await A.openTypeEdit(page, TYPES.T1.id);
    const text = await form.approvalNote.innerText();
    if (text.includes('trị trí')) F.note('Bug', `Ghi chú trang sửa viết "trị trí": "${text}"`);
    expect(text, 'Ghi chú dùng đúng chữ "vị trí"').not.toContain('trị trí');
  }, { role: 'ADMIN' });
});
