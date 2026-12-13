const { test, expect } = require('../../../fixtures/announcement-test');
const F = require('../../../fixtures/announcement-flow');
const D = require('../../../fixtures/announcement-data');

const { A } = F;
const { PEOPLE, RUN } = D;
const TAG_D = { tag: ['@announcement', '@ann-time'] };
const TAG_E = { tag: ['@announcement', '@ann-actions'] };

// D. Hiệu lực và thời gian; E. Thu hồi, xóa, bình luận, menu ⋯.
// Mỗi case dùng thông báo AITEST riêng (F.ensureApproved: tạo → D1 → D2 duyệt, lưu id theo RUN).
test.describe.configure({ timeout: 600_000 });

const pad = v => String(v).padStart(2, '0');
const ddmmyyyy = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

// Trạng thái hiển thị ở danh sách quản lý (tìm theo mã TB).
async function managerListBadge(page, id) {
  const { data } = await F.readDetail(page, id);
  await F.listFind(page, { manager: true, query: data.code });
  return (await A.listRow(A.listPage(page).rowByCode(data.code)).status.innerText()).trim();
}

// Ghi lại request ghi trong khi chạy fn (dùng để bắt endpoint mới và kiểm "không có request ghi").
// Sau fn chờ tín hiệu request ghi tới thông báo (về sớm nếu có), tối đa 2 giây, thay vì ngủ cố định.
const ANNOUNCEMENT_WRITE = /\/im_api\/announcements\/([0-9a-f]{24}\/(comment|expired|delete|starred)|withdrawn|approved|reject)\b/;
async function withWrites(page, fn) {
  const rec = F.recordWrites(page);
  try {
    await fn();
    await F.waitForOutcome(page, { write: ANNOUNCEMENT_WRITE, timeout: 2_000 });
  } finally {
    rec.stop();
  }
  return rec.writes;
}

test('ANN-D01 Chưa hiệu lực: hiển thị theo từng màn', F.caseDetails(TAG_D, { cxn: 'Q6 — Người nhận thấy thông báo chưa hiệu lực. Q8 — Badge chi tiết.' }), async ({ as }) => {
  const start = F.dayAt(1, 8, 0);
  const id = F.readState().futureB13 || await F.ensureApproved(as, 'futureD01', {
    caseId: 'D01', type: 'T2',
    prepare: async form => {
      await form.time.startCustom.check({ force: true });
      await A.pickDateTime(form.time.startPicker, start);
    },
  });
  const { page } = await as('admin');
  expect(await managerListBadge(page, id)).toBe('Chưa hiệu lực');
  await A.gotoManagerDetail(page, id);
  const detail = A.detailPage(page);
  const badge = (await detail.header.badge.innerText()).trim();
  const period = (await detail.info.period.innerText()).replace(/\s+/g, ' ');
  F.cxn(badge === 'Chưa hiệu lực', `Badge chi tiết quản lý: "${badge}" (Q8)`);
  // Ngày gần hiển thị dạng tương đối ("Từ Ngày mai 08:00 SA").
  expect(period).toMatch(new RegExp(`(${ddmmyyyy(start)}|Ngày mai) 08:00`));
  const nhan = await as('nhan');
  const inDefault = await F.apiListHas(nhan.page, 'list/all/is_or_not_yet_activateds', id);
  const inNotYet = await F.apiListHas(nhan.page, 'list/all/not_yet_activateds', id);
  F.cxn(inDefault && inNotYet, `NHAN thấy TB chưa hiệu lực: tab mặc định=${inDefault}, tab Chưa hiệu lực=${inNotYet} (Q6). Thời gian hiệu lực: "${period}"`);
});

test('ANN-D02 Đang hiệu lực, chưa xác định thời hạn', TAG_D, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeD02', { caseId: 'D02' });
  const { page } = await as('nhan');
  await A.gotoRecipientDetail(page, id);
  const detail = A.detailPage(page);
  await expect(detail.header.badge).toHaveText('Đang hiệu lực');
  const period = (await detail.info.period.innerText()).replace(/\s+/g, ' ');
  F.note('Quan sát', `Thời gian hiệu lực (NHAN): "${period}"`);
  expect(period).not.toMatch(/đến\s+\d{2}\/\d{2}\/\d{4}/i);
  const { data } = await F.readDetail(page, id, false);
  expect(data.endedAt ?? null).toBeNull();
});

test('ANN-D03 Hết hiệu lực ngay bây giờ', TAG_D, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeD03', { caseId: 'D03' });
  const { page } = await as('admin');
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Chỉnh sửa thời gian hết hiệu lực');
  await expect(m.current).toContainText('Chưa xác định thời hạn');
  await m.root.getByText('Hết hiệu lực ngay bây giờ', { exact: true }).click();
  const writes = await withWrites(page, async () => {
    await m.save.click();
    await expect(A.feedback(page).toast.filter({ hasText: /thành công/ }).first()).toBeVisible({ timeout: 15_000 });
  });
  F.note('Quan sát', `Endpoint đổi thời gian hết hiệu lực: ${writes.map(w => `${w.method} ${w.url}`).join(', ')}`);
  // Chỉ lưu method + URL (body có thông tin cá nhân của người thao tác).
  F.saveState({ expiryWrite: writes[0] ? { method: writes[0].method, url: writes[0].url } : null, expiredD03: id });
  const { data } = await F.readDetail(page, id);
  expect(Math.abs(new Date(data.endedAt).getTime() - Date.now())).toBeLessThan(10 * 60_000);
  expect(await managerListBadge(page, id)).toBe('Hết hiệu lực');
  const nhan = await as('nhan');
  expect(await F.apiListHas(nhan.page, 'list/all/activatings', id), 'NHAN: rời tab Đang hiệu lực').toBe(false);
  expect(await F.apiListHas(nhan.page, 'list/all/expireds', id), 'NHAN: có ở tab Hết hiệu lực').toBe(true);
});

test('ANN-D04 Đổi thời gian hết hiệu lực sang ngày khác', TAG_D, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeD04', { caseId: 'D04' });
  const { page } = await as('admin');
  const tomorrow = F.dayAt(1, 17, 0);
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Chỉnh sửa thời gian hết hiệu lực');
  await m.root.getByText('Thay đổi thành thời gian khác', { exact: true }).click();
  expect(await A.pickDateTime(m.datePicker, tomorrow)).toBe(true);
  await m.save.click();
  await expect(A.feedback(page).toast.filter({ hasText: /thành công/ }).first()).toBeVisible({ timeout: 15_000 });
  const { data } = await F.readDetail(page, id);
  expect(ddmmyyyy(new Date(data.endedAt))).toBe(ddmmyyyy(tomorrow));
  await A.gotoManagerDetail(page, id);
  const again = await A.openMoreAction(page, 'Chỉnh sửa thời gian hết hiệu lực');
  await expect(again.current).toContainText(ddmmyyyy(tomorrow));
  await A.dismissModal(again);
  expect(await managerListBadge(page, id)).toBe('Đang hiệu lực');
});

test('ANN-D05 Modal Chỉnh sửa thời gian: Đóng không lưu', TAG_D, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeD04', { caseId: 'D04' });
  const { page } = await as('admin');
  const before = (await F.readDetail(page, id)).data.endedAt;
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Chỉnh sửa thời gian hết hiệu lực');
  await m.root.getByText('Hết hiệu lực ngay bây giờ', { exact: true }).click();
  const writes = await withWrites(page, () => A.dismissModal(m));
  expect(writes).toHaveLength(0);
  expect((await F.readDetail(page, id)).data.endedAt).toBe(before);
});

test('ANN-D06 Lệch badge danh sách và chi tiết quản lý', F.caseDetails(TAG_D, { cxn: 'Q8 — Badge chi tiết so với danh sách' }), async ({ as }, testInfo) => {
  const id = F.readState().expiredD03;
  test.skip(!id, 'Chưa có thông báo Hết hiệu lực (D03)');
  const { page } = await as('admin');
  const list = await managerListBadge(page, id);
  await A.gotoManagerDetail(page, id);
  const detail = (await A.detailPage(page).header.badge.innerText()).trim();
  await testInfo.attach('d06-chi-tiet-quan-ly', { body: await page.screenshot(), contentType: 'image/png' });
  expect(list).toBe('Hết hiệu lực');
  F.cxn(detail === list, `Danh sách: "${list}", chi tiết quản lý: "${detail}" (Q8)`);
});

test('ANN-E01 Menu ⋯ của TB đã duyệt (ADMIN)', TAG_E, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE01', { caseId: 'E01' });
  const { page } = await as('admin');
  await A.gotoManagerDetail(page, id);
  expect(await A.moreMenuItemNames(page)).toEqual(A.moreMenuItems);
  const { data } = await F.readDetail(page, id);
  expect(data.canPostWithdrawn).toBe(true);
  expect(data.canPostIsDelete).toBe(true);
});

test('ANN-E02 Thu hồi kèm lý do', TAG_E, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE02', { caseId: 'E02' });
  const nhan = await as('nhan');
  // TB vừa duyệt có thể chưa tới danh sách người nhận ngay: chờ tối đa 90 giây rồi mở để NHAN đã đọc.
  await expect.poll(() => F.apiListHas(nhan.page, 'list/all', id), { timeout: 90_000, intervals: [5_000] }).toBe(true);
  await A.gotoRecipientDetail(nhan.page, id);
  const { page } = await as('admin');
  const reason = `AITEST thu hồi ${RUN}`;
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Thu hồi');
  await m.reason.fill(reason);
  await m.confirm.click();
  await expect(A.feedback(page).toast.filter({ hasText: 'Thu hồi thông báo thành công' }).first()).toBeVisible({ timeout: 15_000 });
  F.saveState({ withdrawnE02: id });
  const { data } = await F.readDetail(page, id);
  expect(data.status).toBe(5);
  expect(await managerListBadge(page, id)).toBe('Đã thu hồi');
  await A.gotoManagerDetail(page, id);
  const detail = A.detailPage(page);
  await expect(detail.withdrawnBanner).toContainText(PEOPLE.admin.name);
  await expect(detail.root).toContainText(`Lý do: ${reason}`);
  await expect(detail.history.item('Đã thu hồi thông báo').first()).toBeVisible();
  await expect(detail.history.root).toContainText(reason);
});

test('ANN-E03 Thu hồi không nhập lý do', F.caseDetails(TAG_E, { cxn: 'Q4 — Lý do thu hồi bắt buộc' }), async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE03', { caseId: 'E03' });
  const { page } = await as('admin');
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Thu hồi');
  const writes = await withWrites(page, () => m.confirm.click());
  const withdrawn = writes.filter(w => F.WRITE_PATHS.withdraw.test(w.url));
  const toasts = (await A.feedback(page).toast.allInnerTexts()).join(' | ');
  F.cxn(withdrawn.length === 0, `Thu hồi lý do trống: ${withdrawn.length} request; thông báo "${toasts}"; modal còn mở=${await m.root.isVisible()}`);
  if (withdrawn.length) F.track({ kind: 'withdrawn-empty-reason', caseId: 'E03', id });
});

test('ANN-E04 Người nhận sau khi thu hồi', F.caseDetails(TAG_E, { cxn: 'Q5 — Tab người nhận thấy thông báo đã thu hồi' }), async ({ as }) => {
  const id = F.readState().withdrawnE02;
  test.skip(!id, 'Chưa có thông báo Đã thu hồi (E02)');
  const { page } = await as('nhan');
  const tabs = {};
  for (const [name, path] of [['Tất cả', 'list/all'], ['Đang hiệu lực', 'list/all/activatings'], ['Đã đọc', 'list/all/readed']]) {
    tabs[name] = await F.apiListHas(page, path, id);
  }
  const loaded = page.waitForResponse(A.isDetailPost(id, false), { timeout: 30_000 }).catch(() => null);
  await A.gotoAnnouncement(page, `/announcements/list/all/detail/${id}`).catch(() => {});
  await loaded;
  await expect(A.detailPage(page).header.title.or(A.main(page).getByText(/không|lỗi|quyền/i)).first()).toBeVisible({ timeout: 15_000 }).catch(() => {});
  const detail = (await A.main(page).innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
  F.cxn(!tabs['Đang hiệu lực'], `NHAN thấy TB đã thu hồi ở: ${JSON.stringify(tabs)}; mở chi tiết: "${detail}" (Q5)`);
});

test('ANN-E05 Menu ⋯ ở trạng thái Đã thu hồi', F.caseDetails(TAG_E, { observe: 'Tài liệu chưa mở menu ⋯ ở Đã thu hồi: chỉ ghi lại các mục' }), async ({ as }) => {
  const id = F.readState().withdrawnE02;
  test.skip(!id, 'Chưa có thông báo Đã thu hồi (E02)');
  const { page } = await as('admin');
  await A.gotoManagerDetail(page, id);
  const more = A.detailPage(page).header.more;
  const items = await more.isVisible() ? await A.moreMenuItemNames(page) : '(không có nút ⋯)';
  F.note('Quan sát', `Menu ⋯ khi Đã thu hồi: ${JSON.stringify(items)}`);
});

test('ANN-E06 Xóa TB đã duyệt', TAG_E, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE06', { caseId: 'E06' });
  const nhan = await as('nhan');
  expect(await F.apiListHas(nhan.page, 'list/all', id), 'NHAN thấy trước khi xóa').toBe(true);
  const { page } = await as('admin');
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Xóa');
  await expect(m.root).toContainText('Bạn muốn xóa thông báo này?');
  await m.confirm.click();
  await expect(A.feedback(page).toast.filter({ hasText: 'Xóa thông báo thành công' }).first()).toBeVisible({ timeout: 15_000 });
  F.track({ kind: 'deleted', caseId: 'E06', id });
  expect(await F.apiListHas(page, 'manager/all', id)).toBe(false);
  const after = await F.readDetail(page, id);
  F.note('Quan sát', `API chi tiết sau xóa: HTTP ${after.status}, error=${after.json?.error}, message="${after.json?.message}", data=${after.data ? 'có' : 'null'}`);
  expect(!after.data || after.json?.error === true || after.data?.isDeleted === true).toBe(true);
  expect(await F.apiListHas(nhan.page, 'list/all', id), 'NHAN không còn thấy').toBe(false);
});

test('ANN-E07 Xóa: Hủy ở modal', TAG_E, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE01', { caseId: 'E01' });
  const { page } = await as('admin');
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Xóa');
  const writes = await withWrites(page, () => A.dismissModal(m));
  expect(writes).toHaveLength(0);
  expect((await F.readDetail(page, id)).data?.status).toBe(4);
});

test('ANN-E08 Xóa TB đã từ chối', TAG_E, async ({ as }) => {
  const { page } = await as('admin');
  const id = await F.shared('rejectedE08', async () => {
    const { id: created } = await F.createAnnouncement(page, { caseId: 'E08' });
    const d1 = await as('d1');
    await F.decide(d1.page, created, 'reject', 'AITEST lý do từ chối E08');
    return created;
  });
  await A.gotoManagerDetail(page, id);
  const items = await A.moreMenuItemNames(page);
  F.note('Quan sát', `Menu ⋯ khi Đã từ chối: ${JSON.stringify(items)}`);
  expect(items).toEqual(expect.arrayContaining(['Tùy chỉnh bình luận', 'Xóa']));
  await F.deleteAnnouncementUi(page, id);
  F.saveState({ rejectedE08: null });
  expect(await F.apiListHas(page, 'manager/all', id)).toBe(false);
});

test('ANN-E09 Xóa nháp', F.caseDetails(TAG_E, { cxn: 'Q7 — Cách xóa nháp' }), async ({ as }) => {
  const { page } = await as('admin');
  const { id } = await F.createAnnouncement(page, { caseId: 'E09', action: 'Lưu nháp' });
  const { data } = await F.readDetail(page, id);
  const form = await A.openDraftEditForm(page, id);
  const hasDelete = await form.deleteDraft.isVisible();
  F.cxn(hasDelete, `Nháp: canPostDelete=${data.canPostDelete}; form sửa nháp có nút "Xóa"=${hasDelete} (Q7: khảo sát cũ chỉ xem menu ⋯)`);
  test.skip(!hasDelete, 'Không có đường xóa nháp: nháp AITEST để lại');
  await F.deleteAnnouncementUi(page, id, { draft: true });
  const after = await F.readDetail(page, id);
  expect(!after.data || after.json?.error === true).toBe(true);
});

test('ANN-E10 Tắt bình luận sau khi duyệt', TAG_E, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE10', { caseId: 'E10' });
  const { page } = await as('admin');
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Tùy chỉnh bình luận');
  await m.root.getByText('Không hiển thị', { exact: true }).click();
  await expect(m.hide).toBeChecked();
  await m.update.click();
  await expect(A.feedback(page).toast.filter({ hasText: 'Tùy chỉnh bình luận thành công' }).first()).toBeVisible({ timeout: 15_000 });
  F.saveState({ commentOffE10: id });
  expect((await F.readDetail(page, id)).data.isComment).toBe(false);
  const nhan = await as('nhan');
  await A.gotoRecipientDetail(nhan.page, id);
  const interaction = A.detailPage(nhan.page).interaction;
  await expect(interaction.like).toHaveCount(0);
  await expect(interaction.comment).toHaveCount(0);
  await expect(interaction.write).toHaveCount(0);
});

test('ANN-E11 Bật bình luận: người nhận thích và bình luận', TAG_E, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE11', { caseId: 'E11' });
  const text = `AITEST bình luận ${RUN}`;
  const { page } = await as('nhan');
  await A.gotoRecipientDetail(page, id);
  const interaction = A.detailPage(page).interaction;
  const writes = await withWrites(page, async () => {
    await interaction.like.click();
    await interaction.write.click();
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
    await expect(interaction.comments.filter({ hasText: text }).first()).toBeVisible({ timeout: 15_000 });
  });
  F.note('Quan sát', `Request khi Thích + bình luận: ${writes.map(w => `${w.method} ${w.url.split('?')[0].replace(/^.*\/call\//, '')}`).join(', ')}`);
  const likedClass = await interaction.like.getAttribute('class');
  await page.reload();
  await expect(A.detailPage(page).header.title).toContainText(/TB-\d+/, { timeout: 30_000 });
  await expect(interaction.comments.filter({ hasText: text }).first()).toBeVisible({ timeout: 20_000 });
  const likedAfter = await interaction.like.getAttribute('class');
  F.note('Quan sát', `Class nút Thích sau bấm: "${likedClass}", sau reload: "${likedAfter}"`);
  // ADMIN không phải người nhận: trang chi tiết quản lý có thể không có khối bình luận.
  const admin = await as('admin');
  await A.gotoManagerDetail(admin.page, id);
  const adminSees = await A.detailPage(admin.page).interaction.comments.filter({ hasText: text }).first()
    .waitFor({ timeout: 15_000 }).then(() => true).catch(() => false);
  const section = await A.detailPage(admin.page).interaction.write.count() + await A.detailPage(admin.page).interaction.comments.count();
  F.cxn(adminSees, `ADMIN thấy bình luận ở chi tiết quản lý=${adminSees} (khối bình luận có trên trang=${section > 0})`);
});

test('ANN-E12 Tùy chỉnh bình luận: Hủy', TAG_E, async ({ as }) => {
  const id = await F.ensureApproved(as, 'activeE01', { caseId: 'E01' });
  const { page } = await as('admin');
  const before = (await F.readDetail(page, id)).data.isComment;
  await A.gotoManagerDetail(page, id);
  const m = await A.openMoreAction(page, 'Tùy chỉnh bình luận');
  await m.root.getByText(before ? 'Không hiển thị' : 'Hiển thị bình luận, reaction', { exact: true }).click();
  const writes = await withWrites(page, () => A.dismissModal(m));
  expect(writes).toHaveLength(0);
  expect((await F.readDetail(page, id)).data.isComment).toBe(before);
});

test('ANN-E13 Người tạo không phải admin: các thao tác sau duyệt', F.caseDetails(TAG_E, { cxn: 'Q14 — Quyền thao tác sau duyệt của người tạo' }), async ({ as }) => {
  test.skip(true, 'Chờ owner/PO xác nhận quyền và cách kiểm thử của TAO');
  const taoId = F.readState().taoB19;
  test.skip(!taoId, 'Không có thông báo do TAO tạo (B19: TAO không vào được form tạo)');
  const { page } = await as('tao');
  const { data } = await F.readDetail(page, taoId);
  if (data.status === 2) await F.approveAll(as, taoId, 'T1');
  await A.gotoManagerDetail(page, taoId);
  const items = await A.detailPage(page).header.more.isVisible() ? await A.moreMenuItemNames(page) : [];
  const flags = Object.fromEntries(Object.entries((await F.readDetail(page, taoId)).data).filter(([k]) => k.startsWith('canPost')));
  F.cxn(true, `TAO: menu ⋯ ${JSON.stringify(items)}, cờ ${JSON.stringify(flags)} (Q14)`);
});
