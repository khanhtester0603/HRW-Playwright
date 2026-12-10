const { test, expect } = require('../../../fixtures/announcement-test');
const F = require('../../../fixtures/announcement-flow');

const { A } = F;
const TAG = { tag: ['@announcement', '@ann-observe'] };

// H. Điểm bất thường cần xác nhận: chỉ đọc và ghi lại giá trị thực tế (đánh Cần xác nhận khi khác kỳ vọng).
test.describe.configure({ timeout: 600_000 });

test('ANN-H01 "Tất cả null" trong Người nhận (TB-00574, chỉ đọc) [CXN]', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const { items } = await F.listFind(page, { manager: true, query: 'TB-00574' });
  const row = items.find(i => i.code === 'TB-00574');
  test.skip(!row, 'Không tìm thấy TB-00574 trong danh sách quản lý của ADMIN');
  await A.gotoManagerDetail(page, row.id);
  const shown = (await A.detailPage(page).info.recipients.innerText()).replace(/\s+/g, ' ');
  const tos = (await F.readDetail(page, row.id)).data.tos.map(t => ({ type: t.type, userName: t.userName, departmentName: t.departmentName, jobtitleName: t.jobtitleName }));
  F.cxn(!/null/i.test(shown), `Người nhận hiển thị: "${shown}"; tos: ${JSON.stringify(tos)} (Q10)`);
});

test('ANN-H02 Nháp hiển thị vòng duyệt "Đang chờ duyệt" [CXN]', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const { id } = await F.createAnnouncement(page, { caseId: 'H02', action: 'Lưu nháp' });
  await A.gotoAnnouncement(page, `/announcements/manager/all/detail/${id}`);
  await page.waitForTimeout(3_000);
  const rounds = await A.detailPage(page).info.rounds.innerText().catch(() => '(không có khối Vòng duyệt — route chi tiết nháp mở form sửa)');
  F.cxn(!/Đang chờ duyệt/.test(rounds), `Khối VÒNG DUYỆT của nháp: "${rounds.replace(/\s+/g, ' ')}" (Q9)`);
  await F.cleanup(page, id, { draft: true });
});

test('ANN-H03 Số người nhận giữa danh sách và chi tiết [CXN]', TAG, async ({ as }) => {
  const id = await F.ensureApproved(as, 'unreadF', { caseId: 'F02' });
  const { page } = await as('admin');
  const { data } = await F.readDetail(page, id);
  const row = (await F.listFind(page, { manager: true, query: data.code })).items.find(i => i.id === id);
  await A.gotoManagerDetail(page, id);
  const stats = await A.readStats(page);
  const total = (await F.callApi(page, 'GET', `im_api/announcements/${id}/receiver/get_all_total`)).json?.data;
  const totalValue = total?.total ?? total;
  F.cxn(row?.totalExpectedReceivers === stats.receivers && stats.receivers === totalValue,
    `totalExpectedReceivers=${row?.totalExpectedReceivers}, Thống kê=${stats.receivers}, get_all_total=${JSON.stringify(total)}, lastSyncedAt/latestStatisticsTime=${row?.latestStatisticsTime}`);
});

test('ANN-H04 Thứ tự cột "Thời gian" [CXN]', TAG, async ({ as }) => {
  const { page } = await as('admin');
  await A.gotoManagerList(page);
  const { items } = await F.apiList(page, 'manager/all');
  const list = A.listPage(page);
  const pad = v => String(v).padStart(2, '0');
  // Cùng cách hiển thị của danh sách: trong ngày "hh:mm SA/CH", ngày khác "dd/MM".
  const fmt = v => {
    if (!v) return null;
    const d = new Date(v);
    if (d.toDateString() === new Date().toDateString()) return `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'SA' : 'CH'}`;
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  };
  const rows = [];
  for (const item of items.slice(0, 6)) {
    const time = (await A.listRow(list.rowByCode(item.code)).time.innerText().catch(() => '')).trim();
    const approvedAt = item.approveds?.map(r => r.approvedAt).filter(Boolean).pop();
    rows.push({ code: item.code, time, createdAt: fmt(item.createdAt), updatedAt: fmt(item.updatedAt), startedAt: fmt(item.startedAt), approvedAt: fmt(approvedAt) });
  }
  const fields = ['createdAt', 'updatedAt', 'startedAt', 'approvedAt'].filter(f => rows.every(r => !r.time || r.time.startsWith(r[f] || '—')));
  F.cxn(fields.length > 0, `Cột Thời gian khớp trường: ${JSON.stringify(fields)}; mẫu ${JSON.stringify(rows)}`);
  expect(rows.length).toBeGreaterThan(0);
});
