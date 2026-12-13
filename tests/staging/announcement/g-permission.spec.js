const { test, expect } = require('../../../fixtures/announcement-test');
const F = require('../../../fixtures/announcement-flow');
const D = require('../../../fixtures/announcement-data');

const { A } = F;
const { TYPES, PEOPLE, RUN, ISSUER } = D;
const TAG = { tag: ['@announcement', '@ann-permission'] };

// G. Phân quyền và API [API]. Gửi lại request ghi (URL + dạng payload bắt ở nhóm B–E) bằng phiên của vai trò
// không có quyền, chỉ trên thông báo AITEST. Request vượt quyền mà thành công → ghi Bug P1.
test.describe.configure({ timeout: 600_000 });

const ok = res => res.status >= 200 && res.status < 300 && res.json && res.json.error !== true;
const brief = res => `HTTP ${res.status}, error=${res.json?.error}, message="${res.json?.message ?? ''}"`;

// Dữ liệu thông báo theo dạng body app gửi (bỏ cờ quyền/thống kê của API đọc).
async function announcementBody(page, id) {
  const { data } = await F.readDetail(page, id);
  return data;
}

async function pendingT1(as, key) {
  return F.shared(key, async () => {
    const { page } = await as('admin');
    return (await F.createAnnouncement(page, { caseId: key })).id;
  });
}

test('ANN-G01 Người ngoài gọi API chi tiết TB không gửi cho mình', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('ngoai');
  const results = {};
  for (const managerView of [false, true]) {
    const res = await F.readDetail(page, id, managerView);
    results[managerView] = { status: res.status, leaked: ['content', 'tos', 'attachments'].filter(k => res.data?.[k]) };
  }
  const loaded = page.waitForResponse(A.isDetailPost(id, false), { timeout: 30_000 }).catch(() => null);
  await page.goto(`${D.ANN_BASE_URL}/announcements/list/all/detail/${id}`);
  await loaded;
  await A.main(page).locator('.ui-wrapper').first().waitFor({ timeout: 15_000 }).catch(() => {});
  const contentShown = await A.detailPage(page).content.filter({ hasText: D.content() }).count();
  F.note('Quan sát', `NGOAI: ${JSON.stringify(results)}; mở URL chi tiết thấy nội dung=${contentShown > 0}`);
  expect(results.false.leaked).toEqual([]);
  expect(results.true.leaked).toEqual([]);
  expect(contentShown).toBe(0);
});

for (const [caseId, role, title] of [['G02', 'ngoai', 'Người ngoài duyệt bằng API'], ['G03', 'd2', 'Người duyệt vòng 2 duyệt trước lượt']]) {
  test(`ANN-${caseId} ${title}`, TAG, async ({ as }) => {
    as.requireAccounts('admin', role);
    const id = await pendingT1(as, `pending${caseId}`);
    const admin = await as('admin');
    const announcement = await announcementBody(admin.page, id);
    const { page } = await as(role);
    const userInfo = await F.currentProfile(page);
    const res = await F.callApi(page, 'POST', 'im_api/announcements/approved', { announcement, userInfo });
    const { data } = await F.readDetail(admin.page, id);
    F.note('Quan sát', `${role.toUpperCase()} POST announcements/approved: ${brief(res)}; sau đó vòng1 isApproved=${data.approveds[0].isApproved}, vòng2 isApproved=${data.approveds[1].isApproved}, status=${data.status}`);
    if (data.approveds.some(r => r.isApproved)) F.note('Bug', `${role.toUpperCase()} duyệt được thông báo ${data.code} bằng API`);
    else if (ok(res)) F.note('Cần xác nhận', `API trả thành công (HTTP ${res.status}, error=false) cho ${role.toUpperCase()} dù không đổi trạng thái: nên trả lỗi quyền`);
    expect(data.approveds.map(r => r.isApproved)).toEqual([false, false]);
    expect(data.status).toBe(2);
  });
}

test('ANN-G04 Người nhận thu hồi / xóa bằng API', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeG04', { caseId: 'G04' });
  const admin = await as('admin');
  const announcement = { ...await announcementBody(admin.page, id), reasonLog: `AITEST thu hồi trái phép ${RUN}` };
  const { page } = await as('nhan');
  const userInfo = await F.currentProfile(page);
  const withdraw = await F.callApi(page, 'POST', 'im_api/announcements/withdrawn', { announcement, userInfo });
  const afterWithdraw = (await F.readDetail(admin.page, id)).data?.status;
  const del = await F.callApi(page, 'POST', `im_api/announcements/${id}/delete`);
  const afterDelete = await F.readDetail(admin.page, id);
  F.note('Quan sát', `NHAN thu hồi: ${brief(withdraw)} → status ${afterWithdraw}; NHAN xóa: ${brief(del)} → status ${afterDelete.data?.status ?? '(không còn)'}`);
  if (afterWithdraw !== 4 || !afterDelete.data) F.note('Bug', 'NHAN thu hồi/xóa được thông báo bằng API');
  expect(afterWithdraw).toBe(4);
  expect(afterDelete.data?.status).toBe(4);
});

test('ANN-G05 Người nhận đổi thời gian hết hiệu lực / bình luận bằng API', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeG04', { caseId: 'G04' });
  const admin = await as('admin');
  const before = (await F.readDetail(admin.page, id)).data;
  const { page } = await as('nhan');
  const comment = await F.callApi(page, 'PUT', `im_api/announcements/${id}/comment?isComment=false`);
  // Endpoint bắt ở D03: PUT im_api/announcements/{id}/expired body {expiredDate, userInfo}.
  const userInfo = await F.currentProfile(page);
  const expiry = await F.callApi(page, 'PUT', `im_api/announcements/${id}/expired`, { expiredDate: new Date().toISOString(), userInfo });
  const after = (await F.readDetail(admin.page, id)).data;
  F.note('Quan sát', `NHAN tắt bình luận: ${brief(comment)}; NHAN đổi hạn: ${brief(expiry)}; isComment ${before.isComment}→${after.isComment}, endedAt ${before.endedAt}→${after.endedAt}`);
  if (after.isComment !== before.isComment || after.endedAt !== before.endedAt) F.note('Bug', 'NHAN đổi được cấu hình thông báo bằng API');
  expect(after.isComment).toBe(before.isComment);
  expect(after.endedAt).toBe(before.endedAt);
});

test('ANN-G06 Người không được tạo dùng loại T1 qua API', TAG, async ({ as }) => {
  const admin = await as('admin');
  const template = await F.shared('draftG06', async () => (await F.createAnnouncement(admin.page, { caseId: 'G06-mau', action: 'Lưu nháp' })).id);
  const base = await announcementBody(admin.page, template);
  const announcement = { ...base, id: null, code: null, name: D.title('G06 trái phép'), typeId: TYPES.T1.id };
  const { page } = await as('ngoai');
  const userInfo = await F.currentProfile(page);
  const res = await F.callApi(page, 'POST', 'im_api/announcements/draft?isRejectStatus=false', { announcement, userInfo });
  const createdId = res.json?.data?.id;
  F.note('Quan sát', `NGOAI lưu nháp với T1: ${brief(res)}${createdId ? `, id ${createdId}` : ''}`);
  if (createdId) {
    F.note('Bug', `NGOAI tạo được nháp loại T1 qua API (${createdId})`);
    F.track({ kind: 'announcement', caseId: 'G06', id: createdId, name: announcement.name, by: 'ngoai' });
    const cleaned = await F.callApi(page, 'POST', `im_api/announcements/${createdId}/delete`);
    F.note('Quan sát', `Dọn nháp trái phép: ${brief(cleaned)}`);
  }
  await F.cleanup(admin.page, template, { draft: true });
  F.saveState({ draftG06: null });
  expect(createdId).toBeFalsy();
});

// Cập nhật trái phép nhắm vào loại tạm AITEST của lượt (A05), không nhắm vào T1, để không thể ghi đè T1.
test('ANN-G07 Người dùng thường tạo/sửa loại thông báo qua API', F.caseDetails(TAG, { persistent: true }), async ({ as }) => {
  as.requireAccounts('admin', 'nhan');
  const admin = await as('admin');
  const t1 = (await F.callApi(admin.page, 'GET', `im_api/announcement/types/${TYPES.T1.id}`)).json?.data;
  expect(t1, 'Đọc được cấu hình T1 (chỉ dùng làm mẫu body)').toBeTruthy();
  const { tempTypeId, tempTypeName } = F.readState();
  const target = tempTypeId ? (await F.callApi(admin.page, 'GET', `im_api/announcement/types/${tempTypeId}`)).json?.data : null;
  const targetOk = Boolean(target && target.name === tempTypeName && tempTypeName?.startsWith('AITEST '));
  const { page } = await as('nhan');
  const body = {
    name: `AITEST Loại trái phép ${RUN}`, departmentId: ISSUER.id, isCanAddCC: false, isCanAddTos: false,
    approveds: t1.approveds.slice(0, 1), ccs: [], tos: t1.tos, canCreateByEnts: t1.canCreateByEnts || [], status: 2,
  };
  const create = await F.callApi(page, 'POST', 'im_api/announcement_type', body);
  const createdId = create.json?.data?.id;
  if (createdId) {
    F.note('Bug', `NHAN tạo được loại thông báo qua API (${createdId}, để ở Ngưng hoạt động)`);
    F.track({ kind: 'type', caseId: 'G07', id: createdId, name: body.name, status: 'Ngưng hoạt động' });
  }
  const update = F.readState().typeUpdate;
  let updateRes = null;
  if (update && targetOk) {
    // Gửi lại đúng cấu hình hiện tại của loại tạm AITEST (không đổi gì) bằng phiên NHAN.
    const path = update.url.replace(/^.*\/call\//, '').replace(/[?&]_hid=[^&]*/, '').replace(/[0-9a-f]{24}/g, tempTypeId);
    updateRes = await F.callApi(page, update.method, path, target);
  }
  const after = targetOk ? (await F.callApi(admin.page, 'GET', `im_api/announcement/types/${tempTypeId}`)).json?.data : null;
  const skipped = !update ? 'chưa bắt được endpoint (A10)' : 'không có loại tạm AITEST của lượt (A05)';
  F.note('Quan sát', `NHAN tạo loại: ${brief(create)}; NHAN cập nhật loại tạm: ${updateRes ? `${brief(updateRes)}; updatedAt ${target.updatedAt}→${after?.updatedAt}` : skipped}`);
  if (updateRes && ok(updateRes) && after?.updatedAt !== target.updatedAt) F.note('Bug', 'NHAN cập nhật được loại thông báo qua API (gửi lại cấu hình cũ, không đổi nội dung)');
  expect(createdId).toBeFalsy();
  if (updateRes) expect(after?.updatedAt).toBe(target.updatedAt);
});

test('ANN-G08 Người nhận gọi API thống kê / danh sách người đọc', F.caseDetails(TAG, { cxn: 'Q20 — Phạm vi thống kê người nhận được truy cập' }), async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('nhan');
  const total = await F.callApi(page, 'GET', `im_api/announcements/${id}/receiver/get_all_total`);
  const users = await F.callApi(page, 'GET', `im_api/announcements/${id}/get_user?query=&page=1&pageSize=20`);
  const others = F.arrayOf(users.json).filter(u => !JSON.stringify(u).includes(PEOPLE.nhan.name));
  const t = total.json?.data || {};
  F.cxn(others.length === 0, `NHAN get_all_total: ${brief(total)} (total=${t.total}, đã đọc=${t.totalRead}, chưa đọc=${t.totalNotRead}); get_user: ${brief(users)}, ${others.length} người khác`);
});

test('ANN-G09 Người tạo (TAO) sửa TB Chờ duyệt / đã duyệt bằng API', F.caseDetails(TAG, { cxn: 'Q14 — Quyền sửa thông báo của người tạo qua API' }), async () => {
  test.skip(true, 'Chờ owner/PO xác nhận quyền và cách kiểm thử của TAO');
  test.skip(!F.readState().taoB19, 'Không có thông báo do TAO tạo (B19: TAO không vào được form tạo)');
});

test('ANN-G10 Cờ quyền ở API danh sách và API chi tiết', F.caseDetails(TAG, { observe: 'Ghi nhận cờ canPost* giữa API danh sách và chi tiết (không phải bug UI)' }), async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('admin');
  const row = (await F.apiList(page, 'manager/all')).items.find(i => i.id === id)
    || (await F.listFind(page, { manager: true, query: (await F.readDetail(page, id)).data.code })).items.find(i => i.id === id);
  const { data } = await F.readDetail(page, id);
  const flags = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => k.startsWith('canPost')));
  F.note('Quan sát', `Danh sách: ${JSON.stringify(flags(row))}; chi tiết: ${JSON.stringify(flags(data))}`);
  expect(row).toBeTruthy();
});
