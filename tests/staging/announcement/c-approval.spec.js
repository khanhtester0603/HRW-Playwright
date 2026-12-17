const { test, expect } = require('../../../fixtures/announcement-test');
const { priority, stepWithShot } = require('./priority');
const F = require('../../../fixtures/announcement-flow');
const D = require('../../../fixtures/announcement-data');

const { A } = F;
const { PEOPLE, RUN } = D;
const TAG = { tag: ['@announcement', '@ann-approval'] };
const REJECT_REASON = 'AITEST lý do từ chối';

// C. Duyệt nhiều vòng [ĐTK]. Các luồng chạy tuần tự (mỗi describe một thông báo AITEST); dữ liệu cho nhóm D/E/F
// lưu ở .aitest-logs/announcement-state-<RUN>.json (gitignore, không bị Playwright xoá đầu lượt như test-results).
test.describe.configure({ timeout: 600_000 });

const waiting = 'manager/approve/waiting';
const done = 'manager/approve/done';
const recipientDefault = 'list/all/is_or_not_yet_activateds';

// Mở chi tiết quản lý với vai trò và trả các thông tin hiển thị của vòng duyệt.
async function roundsShown(page, id) {
  await A.gotoManagerDetail(page, id);
  const r1 = A.approvalRound(page, 1);
  const r2 = A.approvalRound(page, 2);
  return {
    r1: (await r1.status.innerText()).trim(),
    r1Approver: (await r1.approver.innerText().catch(() => '')).trim(),
    r1At: (await r1.approvedAt.innerText().catch(() => '')).trim(),
    r2: (await r2.status.innerText().catch(() => '')).trim(),
  };
}

// Luồng chính: C01 tạo và lưu id vào state; các case sau đọc lại (lỗi một bước không chặn case sau).
const flow = () => ({ id: F.readState().flowT1, name: F.readState().flowT1Name });

test.describe('Luồng T1 ADMIN tạo → D1 → D2', () => {

  test('ANN-C01 Vòng 1 chỉ hiện cho người giữ vị trí vòng 1', TAG, async ({ as }) => {
    as.requireAccounts('admin', 'd1', 'd2', 'ngoai', 'nhan');
    const { page } = await as('admin');
    const { id, name } = await F.createAnnouncement(page, { caseId: 'C01' });
    F.saveState({ flowT1: id, flowT1Name: name });
    const seen = {};
    for (const role of ['d1', 'd2', 'ngoai']) {
      const { page: p } = await as(role);
      seen[role] = await F.apiListHas(p, waiting, id);
    }
    // Trước C02: D2 không thấy (C03 bước 1), NHAN chưa thấy (C05 bước 1).
    const { page: nhan } = await as('nhan');
    F.saveState({ c03Before: seen.d2, c05Before: await F.apiListHas(nhan, 'list/all', id) });
    F.note('Quan sát', `Chưa xử lý: ${JSON.stringify(seen)}`);
    // soft: case vẫn fail nếu sai, nhưng bước chuẩn bị bên dưới vẫn chạy để C02–C05 có dữ liệu.
    expect.soft(seen).toEqual({ d1: true, d2: false, ngoai: false });
    // Bước chuẩn bị cho C02–C05 (đặt ở đây để C02 có tag @bug không gánh bước nền): D1 duyệt vòng 1 và kiểm kết quả
    // duyệt. C03 so "trước" (đã đo ở trên) với "sau" bước này.
    await test.step('Chuẩn bị C02–C05: D1 duyệt vòng 1', async () => {
      const { page: d1 } = await as('d1');
      await F.decide(d1, id, 'approve');
      await expect(A.feedback(d1).toast.filter({ hasText: 'Duyệt thông báo thành công' }).first()).toBeVisible({ timeout: 15_000 });
      F.saveState({ flowT1Round1: true });
      const { data } = await F.readDetail(d1, id);
      expect(data.status).toBe(2);
      expect(data.approveds[0].isApproved).toBe(true);
      F.note('Quan sát', `approveds[0]: approvedByName="${data.approveds[0].approvedByName}" (tên vị trí), approvedByUserName="${data.approveds[0].approvedByUserName}"`);
      expect(F.approverName(data.approveds[0]) || JSON.stringify(data.approveds[0])).toContain(PEOPLE.d1.name);
      expect(data.approveds[0].approvedAt).toBeTruthy();
      expect(data.approveds[1].isApproved).toBe(false);
      const shown = await roundsShown(d1, id);
      expect(shown.r1).toContain('Đã duyệt');
      expect(shown.r1Approver).toContain(PEOPLE.d1.name);
      expect(shown.r1At).not.toBe('');
      expect(shown.r2).toContain('Đang chờ duyệt');
      await expect(A.detailPage(d1).history.item('Đã duyệt').first()).toBeVisible();
      expect(await F.apiListHas(d1, waiting, id), 'Rời tab Chưa xử lý của D1').toBe(false);
    });
  });

  // Bước duyệt nằm ở C01; C02 chỉ còn kiểm tab Đã xử lý của D1 (bug đã biết: HTTP 403).
  test('ANN-C02 D1 duyệt vòng 1', priority(F.caseDetails(TAG, { issue: 'ANN-C02 — Tab Đã xử lý của D1 trả HTTP 403' }), {
    case: 'ANN-C02', severity: 'Major',
    expected: 'Danh sách Đã xử lý của D1 trả về thông báo vừa duyệt vòng 1.',
    data: 'Thông báo AITEST loại T1 từ ANN-C01, D1 đã duyệt vòng 1.',
  }), async ({ as }) => {
    const { id } = flow();
    test.skip(!id || !F.readState().flowT1Round1, 'C01 không tạo/duyệt được vòng 1');
    const { page } = await as('d1');
    await stepWithShot(page, 'Kiểm tra API Đã xử lý sau khi duyệt vòng 1', async () => {
      const doneList = await F.apiList(page, done);
      if (doneList.status !== 200) F.note('Bug', `D1 mở tab "Đã xử lý": API manager/approve/done trả HTTP ${doneList.status} (danh sách không tải)`);
      expect(doneList.items.some(i => i.id === id), `Có ở tab Đã xử lý của D1 (HTTP ${doneList.status})`).toBe(true);
    }, { role: 'D1', apiPath: `/call/im_api/announcements/${done}` });
  });

  test('ANN-C03 Vòng 2 chỉ hiện sau khi vòng 1 duyệt', TAG, async ({ as }) => {
    const { id } = flow();
    test.skip(!id || !F.readState().flowT1Round1, 'C01 không tạo/duyệt được vòng 1');
    const before = F.readState().c03Before;
    const { page } = await as('d2');
    const after = await F.apiListHas(page, waiting, id);
    F.note('Quan sát', `D2 Chưa xử lý trước C02=${before}, sau C02=${after}`);
    expect(before).toBe(false);
    expect(after).toBe(true);
  });

  test('ANN-C04 D2 duyệt vòng cuối', F.caseDetails(TAG, { cxn: 'Q8 — Badge hiệu lực trên chi tiết quản lý' }), async ({ as }) => {
    as.requireAccounts('d2', 'admin');
    const { id, name } = flow();
    test.skip(!id || !F.readState().flowT1Round1, 'C01 không tạo/duyệt được vòng 1');
    const d2 = await as('d2');
    await F.decide(d2.page, id, 'approve');
    const { page } = await as('admin');
    const { data } = await F.readDetail(page, id);
    expect(data.status).toBe(4);
    F.saveState({ approvedT1: id, approvedT1Name: name });
    await F.listFind(page, { manager: true, query: name });
    await expect(A.listRow(A.listPage(page).rowByTitle(name)).status).toHaveText('Đang hiệu lực');
    await A.gotoManagerDetail(page, id);
    const detail = A.detailPage(page);
    const badge = (await detail.header.badge.innerText()).trim();
    F.cxn(badge === 'Đang hiệu lực', `Badge trang chi tiết quản lý: "${badge}" (danh sách: Đang hiệu lực) — Q8`);
    await expect(detail.history.item('Đã duyệt')).toHaveCount(2);
    await expect(detail.stats.root).toBeVisible();
  });

  test('ANN-C05 Người nhận thấy TB sau khi duyệt xong, không thấy trước đó', TAG, async ({ as }) => {
    const { id, name } = flow();
    test.skip(!id, 'C01 không tạo được thông báo');
    const before = F.readState().c05Before;
    const { page } = await as('nhan');
    const row = await F.findInList(page, { query: name }, id);
    expect(before, 'Trước khi duyệt xong NHAN không thấy').toBe(false);
    expect(row, 'Sau C04 NHAN thấy ở tab mặc định').toBeTruthy();
    const ui = A.listPage(page).rowByTitle(name);
    await expect(ui).toHaveClass(/announcement-row--not-read/);
    await expect(A.listRow(ui).status).toHaveText('Đang hiệu lực');
    expect(row.isReaded).toBe(false);
  });
});

test.describe.serial('Từ chối, sửa và gửi lại (T1)', () => {
  let id;

  test('ANN-C06 Từ chối có lý do', TAG, async ({ as }) => {
    as.requireAccounts('admin', 'd1', 'd2');
    const { page: admin } = await as('admin');
    ({ id } = await F.createAnnouncement(admin, { caseId: 'C06' }));
    const d1 = await as('d1');
    await F.decide(d1.page, id, 'reject', REJECT_REASON);
    await expect(A.feedback(d1.page).toast.filter({ hasText: 'Từ chối thông báo thành công' }).first()).toBeVisible({ timeout: 15_000 });
    const { data } = await F.readDetail(admin, id);
    expect(data.status).toBe(3);
    expect(data.approveds[0].isRejected).toBe(true);
    expect(data.approveds[0].rejectedAt).toBeTruthy();
    const row = (await F.apiList(admin, 'manager/created/sent')).items.find(i => i.id === id);
    expect(row?.status).toBe(3);
    await A.gotoManagerDetail(admin, id);
    await expect(A.detailPage(admin).header.badge).toHaveText('Đã từ chối');
    const history = A.detailPage(admin).history;
    await expect(history.item('Đã từ chối').first()).toBeVisible();
    await expect(history.root).toContainText(REJECT_REASON);
    const d2 = await as('d2');
    expect(await F.apiListHas(d2.page, waiting, id), 'D2 không nhận TB đã bị từ chối').toBe(false);
  });

  test('ANN-C07 Từ chối không nhập lý do', F.caseDetails(TAG, { cxn: 'Q4 — Lý do từ chối bắt buộc' }), async ({ as }) => {
    as.requireAccounts('admin', 'd1');
    const { page: admin } = await as('admin');
    const { id: other } = await F.createAnnouncement(admin, { caseId: 'C07' });
    F.saveState({ pendingC07: other });
    const { page } = await as('d1');
    await A.gotoManagerDetail(page, other);
    await A.detailPage(page).header.reject.click();
    const m = A.rejectModal(page);
    await expect(m.root).toBeVisible();
    const rec = F.recordWrites(page);
    await m.confirm.click();
    await F.waitForOutcome(page, { write: F.WRITE_PATHS.reject, ui: [A.feedback(page).toast, m.root.locator('.text-danger, .error-message, .has-error')] });
    rec.stop();
    const rejected = rec.writes.filter(w => F.WRITE_PATHS.reject.test(w.url));
    const messages = `${(await A.feedback(page).toast.allInnerTexts()).join(' | ')} ${await m.root.isVisible() ? (await m.root.innerText()).replace(/\s+/g, ' ') : ''}`;
    F.cxn(rejected.length === 0, `Từ chối với lý do trống: ${rejected.length} request; hiển thị "${messages.trim()}"`);
    const { data } = await F.readDetail(admin, other);
    F.note('Quan sát', `Trạng thái sau thao tác: ${data.status}`);
  });

  test('ANN-C08 Sửa sau khi bị từ chối và gửi lại', F.caseDetails(TAG, { cxn: 'Q3 — Vòng duyệt và lịch sử sau khi gửi lại' }), async ({ as }) => {
    as.requireAccounts('admin', 'd1');
    test.skip(!id, 'C06 không tạo được thông báo');
    const { page } = await as('admin');
    await A.gotoManagerDetail(page, id);
    await A.detailPage(page).header.edit.click();
    const form = A.createForm(page);
    await expect(form.requestApproval).toBeVisible({ timeout: 15_000 });
    await A.fillTitleAndContent(page, { content: `AITEST nội dung sửa ${RUN}` });
    const response = await A.submitCreateForm(page, 'Yêu cầu duyệt');
    expect((await response.json())?.error).toBeFalsy();
    const { data } = await F.readDetail(page, id);
    expect(data.status).toBe(2);
    expect(data.content).toContain(`AITEST nội dung sửa ${RUN}`);
    await A.gotoManagerDetail(page, id);
    const history = await A.detailPage(page).history.root.innerText();
    F.cxn(/chỉnh sửa/i.test(history) && /yêu cầu duyệt/i.test(history), `Lịch sử sau gửi lại: ${history.replace(/\s+/g, ' ').slice(0, 300)}`);
    const d1 = await as('d1');
    const backToRound1 = await F.apiListHas(d1.page, waiting, id);
    F.cxn(backToRound1, `Sau gửi lại D1 thấy lại ở Chưa xử lý=${backToRound1}; approveds[0].isApproved=${data.approveds[0].isApproved}, isRejected=${data.approveds[0].isRejected} (Q3)`);
    F.saveState({ pendingC08: id });
  });
});

test('ANN-C09 Từ chối ở vòng 2 sau khi vòng 1 đã duyệt', F.caseDetails(TAG, { cxn: 'Q3 — Vòng duyệt sau khi gửi lại từ vòng hai' }), async ({ as }) => {
  as.requireAccounts('admin', 'd1', 'd2');
  const { page: admin } = await as('admin');
  const { id } = await F.createAnnouncement(admin, { caseId: 'C09' });
  const d1 = await as('d1');
  await F.decide(d1.page, id, 'approve');
  const d2 = await as('d2');
  await F.decide(d2.page, id, 'reject', `${REJECT_REASON} vòng 2`);
  expect((await F.readDetail(admin, id)).data.status).toBe(3);
  F.saveState({ rejectedC09: id });
  await A.gotoManagerDetail(admin, id);
  await A.detailPage(admin).header.edit.click();
  await expect(A.createForm(admin).requestApproval).toBeVisible({ timeout: 15_000 });
  await A.fillTitleAndContent(admin, { content: `AITEST nội dung sửa C09 ${RUN}` });
  const resent = await A.submitCreateForm(admin, 'Yêu cầu duyệt');
  expect((await resent.json())?.error, 'Gửi lại yêu cầu duyệt thành công').toBeFalsy();
  const { data } = await F.readDetail(admin, id);
  const d1Sees = await F.apiListHas(d1.page, waiting, id);
  const d2Sees = await F.apiListHas(d2.page, waiting, id);
  F.cxn(d1Sees && !d2Sees, `Sau gửi lại: status=${data.status}; D1 Chưa xử lý=${d1Sees}, D2 Chưa xử lý=${d2Sees}; vòng1 isApproved=${data.approveds[0].isApproved}, vòng2 isRejected=${data.approveds[1].isRejected} (Q3)`);
  expect(data.status).toBe(2);
  F.saveState({ rejectedC09: null, pendingC09: id });
});

test.describe.serial('T2: "Tất cả X" và người nhận theo đơn vị', () => {
  let id;
  let name;

  test('ANN-C10 "Tất cả X": 1 người duyệt là đủ', TAG, async ({ as }) => {
    as.requireAccounts('admin', 'd2');
    const { page: admin } = await as('admin');
    ({ id, name } = await F.createAnnouncement(admin, { caseId: 'C10', type: 'T2' }));
    const d2 = await as('d2');
    expect(await F.apiListHas(d2.page, waiting, id), 'D2 thấy ở Chưa xử lý').toBe(true);
    await F.decide(d2.page, id, 'approve');
    const { data } = await F.readDetail(admin, id);
    expect(data.status).toBe(4);
    expect(data.approveds).toHaveLength(1);
    expect(F.approverName(data.approveds[0]) || JSON.stringify(data.approveds[0])).toContain(PEOPLE.d2.name);
    F.saveState({ approvedT2: id, approvedT2Name: name });
    F.note('Quan sát', 'D2B chưa có mật khẩu: không kiểm phía D2B');
  });

  test('ANN-C11 Người nhận theo đơn vị nhận được TB', TAG, async ({ as }) => {
    test.skip(!id, 'C10 không tạo được thông báo');
    const seen = {};
    for (const role of ['nhan', 'd1', 'tao', 'ngoai']) {
      const { page } = await as(role);
      seen[role] = await F.apiListHas(page, 'list/all', id);
    }
    F.note('Quan sát', `Thấy TB ở danh sách người nhận: ${JSON.stringify(seen)}`);
    const { page } = await as('admin');
    await A.gotoManagerDetail(page, id);
    const stats = await A.readStats(page);
    const total = await F.callApi(page, 'GET', `im_api/announcements/${id}/receiver/get_all_total`);
    F.note('Quan sát', `Thống kê: ${JSON.stringify(stats)}; get_all_total: ${JSON.stringify(total.json?.data).slice(0, 200)}`);
    expect(seen.nhan).toBe(true);
    expect(seen.d1).toBe(true);
    expect(seen.ngoai).toBe(false);
    expect(stats.receivers).toBeGreaterThan(0);
  });
});

test('ANN-C12 Người tạo (TAO) không tự duyệt được khi không giữ vị trí', TAG, async ({ as }) => {
  test.skip(true, 'Chờ owner/PO xác nhận quyền và cách kiểm thử của TAO');
  const taoId = F.readState().taoB19;
  test.skip(!taoId, 'Không có thông báo do TAO tạo (B19: TAO không vào được form tạo)');
  const { page } = await as('tao');
  const { data } = await F.readDetail(page, taoId);
  await A.gotoManagerDetail(page, taoId);
  await expect(A.detailPage(page).header.approve).toHaveCount(0);
  await expect(A.detailPage(page).header.reject).toHaveCount(0);
  expect(data.canPostApproved).toBe(false);
  expect(data.isMeInApproveRound).toBe(false);
});

test('ANN-C13 Admin duyệt thay ở vòng không phải của mình', F.caseDetails(TAG, { cxn: 'Q19 — Quyền duyệt thay của ADMIN' }), async ({ as }) => {
  const { page } = await as('admin');
  const id = await F.shared('pendingC13', async () => (await F.createAnnouncement(page, { caseId: 'C13' })).id);
  const { data } = await F.readDetail(page, id);
  await A.gotoManagerDetail(page, id);
  const header = A.detailPage(page).header;
  const buttons = { approve: await header.approve.isVisible(), reject: await header.reject.isVisible() };
  F.cxn(!buttons.approve && !data.canPostApproved, `ADMIN (không giữ vị trí vòng 1): nút ${JSON.stringify(buttons)}, canPostApproved=${data.canPostApproved}, isMeInApproveRound=${data.isMeInApproveRound}. Không bấm duyệt.`);
});

test('ANN-C14 Menu ⋯ ở trạng thái Chờ duyệt', F.caseDetails(TAG, { observe: 'Tài liệu chưa mở menu ⋯ ở Chờ duyệt: chỉ ghi lại các mục' }), async ({ as }) => {
  const { page } = await as('admin');
  const id = await F.shared('pendingC13', async () => (await F.createAnnouncement(page, { caseId: 'C13' })).id);
  const result = {};
  for (const role of ['admin', 'd1']) {
    const { page: p } = await as(role);
    await A.gotoManagerDetail(p, id);
    const more = A.detailPage(p).header.more;
    result[role] = await more.isVisible() ? await A.moreMenuItemNames(p) : '(không có nút ⋯)';
  }
  F.note('Quan sát', `Menu ⋯ khi Chờ duyệt: ${JSON.stringify(result)}`);
});
