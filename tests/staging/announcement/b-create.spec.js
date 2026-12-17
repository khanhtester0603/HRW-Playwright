const { writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { test, expect } = require('../../../fixtures/announcement-test');
const { priority, stepWithShot } = require('./priority');
const F = require('../../../fixtures/announcement-flow');
const D = require('../../../fixtures/announcement-data');

const { A } = F;
const { TYPES, PEOPLE, RUN, ISSUER } = D;
const TAG = { tag: ['@announcement', '@ann-create'] };

// B. Tạo thông báo. Mỗi case tự tạo dữ liệu AITEST của mình và xóa nháp khi xong (nếu xóa được).
test.describe.configure({ timeout: 600_000 });

const draftPath = id => `/announcements/manager/created/drafts/detail/${id}`;

async function openT1Form(page, type = 'T1') {
  await A.openCreateForm(page);
  return A.chooseIssuerAndType(page, { issuer: ISSUER.name, type: TYPES[type].name });
}

// Request tạo (Lưu nháp / Yêu cầu duyệt) trong các ca validation bị CHẶN ở trình duyệt: ca chỉ kiểm form có gửi
// request hay không, không tạo bản ghi thiếu tên AITEST trên staging.
const CREATE_WRITE = /\/im_api\/announcements\/(draft|waiting_approval)\b/;

// Bấm nút, chờ tín hiệu (request tạo hoặc toast / hộp xác nhận / lỗi trường), ghi lại request ghi + toast.
async function tryAction(page, action) {
  const rec = F.recordWrites(page);
  const form = A.createForm(page);
  const signals = [A.feedback(page).toast, form.root.locator('.text-danger, .error-message, .has-error')];
  await F.withWritesBlocked(page, CREATE_WRITE, async () => {
    if (action === 'Lưu nháp') await form.saveDraft.click();
    else {
      await form.requestApproval.click();
      const confirm = A.requestApprovalModal(page);
      const step = await F.waitForOutcome(page, { write: CREATE_WRITE, ui: [confirm.root, ...signals], timeout: 3_000 });
      if (step === 'ui' && await confirm.root.isVisible()) await confirm.confirm.click();
    }
    await F.waitForOutcome(page, { write: CREATE_WRITE, ui: signals });
  });
  rec.stop();
  const toasts = (await A.feedback(page).toast.allInnerTexts()).map(t => t.trim()).join(' | ');
  const created = rec.writes.filter(w => F.WRITE_PATHS.draft.test(w.url) || F.WRITE_PATHS.request.test(w.url));
  return { writes: created, toasts };
}

async function cleanupDraft(page, id) {
  const ok = await F.cleanup(page, id, { draft: true });
  F.note('Quan sát', `Dọn nháp ${id}: ${ok ? 'đã xóa' : 'không xóa được'}`);
}

test('ANN-B01 Form tạo hiển thị đủ trường và mặc định', priority(F.caseDetails(TAG, { issue: 'ANN-B01 — Mặc định thời hạn hết hiệu lực sai' }), {
  case: 'ANN-B01', severity: 'Major',
  expected: 'Form tạo mặc định chọn “Chưa xác định thời hạn” cho thời điểm hết hiệu lực.',
  data: 'ADMIN mở form tạo mới, chưa chọn loại.',
}), async ({ as }) => {
  const { page } = await as('admin');
  await stepWithShot(page, 'Kiểm tra thời hạn mặc định của thông báo mới', async () => {
    const form = await A.openCreateForm(page);
    for (const button of [form.cancel, form.preview, form.saveDraft, form.requestApproval]) await expect(button).toBeVisible();
    await expect(form.roundsHint).toBeVisible();
    await expect(form.time.startOnApprove).toBeChecked();
    await expect(form.comment.show).toBeChecked();
    await expect(form.remind.toggle).not.toHaveClass(/checked|active|is-checked/);
    const endUnlimited = await form.time.endUnlimited.isChecked();
    const endCustom = await form.time.endCustom.isChecked();
    if (!endUnlimited) F.note('Bug', `Hết hạn mặc định không phải "Chưa xác định thời hạn" (đang chọn ${endCustom ? '"Vui lòng chọn"' : 'không có'}); Lưu nháp sẽ báo "Vui lòng chọn thời hạn hết hiệu lực"`);
    expect.soft(endUnlimited, 'Hết hạn mặc định = Chưa xác định thời hạn').toBe(true);
  }, { role: 'ADMIN' });
});

test('ANN-B02 Chọn loại tự điền Gửi đến, CC, vòng duyệt', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const form = await openT1Form(page);
  await expect(form.to.badge(PEOPLE.nhan.name)).toBeVisible();
  await expect(form.cc.badge(PEOPLE.cc.name)).toBeVisible();
  await expect(form.round(1)).toContainText('Cửa hàng trưởng tại DP-AITEST-1');
  await expect(form.round(2)).toContainText('JOB-AITEST-2 tại DP-AITEST-2');
  const star = await form.to.defaultBadges.count();
  F.cxn(star >= 1, `Badge ★ mặc định ở Gửi đến: ${star}`);
  // Vòng duyệt chỉ đọc: không có nút Thay đổi/Thêm trong khối vòng duyệt.
  await expect(form.rounds.getByText(/^(Thay đổi|Thêm)$/)).toHaveCount(0);
});

test('ANN-B03 Đổi đơn vị ban hành thì loại phải chọn lại', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const form = await openT1Form(page);
  await form.issuer.trigger.click();
  await expect(form.issuer.menu).toBeVisible();
  // Ô tìm còn giữ "HRW_QC" từ lần chọn trước: xoá để thấy các đơn vị khác.
  if (await form.issuer.search.count()) await form.issuer.search.fill('');
  await expect.poll(() => form.issuer.options.count(), { timeout: 15_000 }).toBeGreaterThan(1);
  const otherName = (await form.issuer.options.allInnerTexts()).map(t => t.trim()).find(t => t && t !== ISSUER.name);
  await form.issuer.option(otherName).first().click();
  await expect(form.issuer.value).toContainText(otherName);
  await expect.poll(async () => (await form.type.value.innerText().catch(() => '')).trim(), { timeout: 10_000 }).not.toBe(TYPES.T1.name).catch(() => {});
  const typeValue = (await form.type.value.innerText().catch(() => '')).trim();
  F.note('Quan sát', `Đổi đơn vị sang "${otherName}": Loại hiển thị "${typeValue}", Gửi đến hiển thị=${await form.field('Gửi đến').isVisible()}`);
  expect(typeValue, 'Không còn giữ T1').not.toBe(TYPES.T1.name);
});

test('ANN-B04 Lưu nháp thành công', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const { id, name } = await F.createAnnouncement(page, { caseId: 'B04', action: 'Lưu nháp' });
  const { data } = await F.readDetail(page, id);
  expect(data.status).toBe(1);
  expect(data.name).toBe(name);
  expect(data.typeId).toBe(TYPES.T1.id);
  expect(data.fromDepartmentId).toBe(ISSUER.id);
  expect(data.isCreatedByMe).toBe(true);
  expect(data.code || '').toMatch(/^TB-\d+/);
  const row = await F.findInList(page, { manager: true, tab: 'Nháp', query: name }, id);
  expect(row, 'Có ở tab Nháp').toBeTruthy();
  await expect(A.listRow(A.listPage(page).rowByTitle(name)).status).toHaveText('Nháp');
  F.saveState({ draftB04: id });
});

test('ANN-B05 Mở lại nháp và sửa', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const id = await F.shared('draftB04', async () => (await F.createAnnouncement(page, { caseId: 'B04', action: 'Lưu nháp' })).id);
  const newName = D.title('B05');
  try {
    await A.openDraftEditForm(page, id);
    await A.fillTitleAndContent(page, { title: newName });
    const response = await A.submitCreateForm(page, 'Lưu nháp');
    expect((await response.json())?.error).toBeFalsy();
    F.track({ kind: 'announcement', caseId: 'B05', id, name: newName, action: 'Lưu nháp' });
    const { data } = await F.readDetail(page, id);
    expect(data.name).toBe(newName);
    const history = await F.historyText(page, id);
    F.cxn(/chỉnh sửa/i.test(history), `Lịch sử (API logs) sau khi sửa nháp: ${history.slice(0, 300)}`);
  } finally {
    await cleanupDraft(page, id);
    F.saveState({ draftB04: null });
  }
});

test('ANN-B06 Yêu cầu duyệt từ form tạo', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const { id, name } = await F.createAnnouncement(page, { caseId: 'B06' });
  await expect(page).toHaveURL(/\/announcements\/manager\/all/);
  const { data } = await F.readDetail(page, id);
  expect(data.status).toBe(2);
  expect(data.approveds?.[0]?.isApproved).toBe(false);
  const row = await F.findInList(page, { manager: true, tab: 'Đã gửi', query: name }, id);
  expect(row, 'Có ở tab Đã gửi').toBeTruthy();
  await expect(A.listRow(A.listPage(page).rowByTitle(name)).status).toHaveText('Chờ duyệt');
  await A.gotoManagerDetail(page, id);
  await expect(A.approvalRound(page, 1).status).toContainText('Đang chờ duyệt');
  await expect(A.detailPage(page).history.item('Đã yêu cầu duyệt').first()).toBeVisible();
  F.saveState({ pendingB06: id });
});

test('ANN-B07 Trường bắt buộc khi Yêu cầu duyệt', F.caseDetails(TAG, { cxn: 'Q1 — Trường bắt buộc khi yêu cầu duyệt' }), async ({ as }) => {
  const { page } = await as('admin');
  const results = [];
  for (const missing of ['tiêu đề', 'nội dung', 'Gửi đến']) {
    const form = await openT1Form(page);
    await A.fillTitleAndContent(page, {
      title: missing === 'tiêu đề' ? undefined : D.title(`B07-${missing}`),
      content: missing === 'nội dung' ? undefined : D.content(),
    });
    await A.chooseNoEndDate(page);
    if (missing === 'Gửi đến') await form.to.clearAll.click();
    const { writes, toasts } = await tryAction(page, 'Yêu cầu duyệt');
    // Request (nếu có) đã bị chặn ở trình duyệt: không có bản ghi nào trên staging để dọn.
    results.push({ missing, writes: writes.length, toasts });
  }
  const summary = results.map(r => `thiếu ${r.missing}: ${r.writes} request tạo, thông báo "${r.toasts}"`).join('; ');
  F.cxn(results.every(r => r.writes === 0 && r.toasts), summary);
  expect(results.filter(r => r.writes > 0).map(r => r.missing), `Không gửi request khi thiếu trường: ${summary}`).toEqual([]);
});

test('ANN-B08 Trường bắt buộc khi Lưu nháp', F.caseDetails(TAG, { cxn: 'Q1 — Trường bắt buộc khi lưu nháp' }), async ({ as }) => {
  const { page } = await as('admin');
  await openT1Form(page);
  await A.chooseNoEndDate(page);
  const { writes, toasts } = await tryAction(page, 'Lưu nháp');
  F.cxn(writes.length === 0, `Lưu nháp khi trống tiêu đề/nội dung: ${writes.length} request (đã chặn, server không nhận), thông báo "${toasts}"`);
});

test('ANN-B09 Tiêu đề ký tự đặc biệt / XSS', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const dialogs = [];
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  const name = `AITEST <script>alert(1)</script> "&'${RUN} B09`;
  const { id } = await F.createAnnouncement(page, {
    caseId: 'B09', name, body: 'AITEST <img src=x onerror=alert(1)> nội dung', action: 'Lưu nháp',
  });
  try {
    const { data } = await F.readDetail(page, id);
    F.note('Quan sát', `API name lưu: ${JSON.stringify(data.name)}`);
    expect([name, name.replace(/</g, '&lt;').replace(/>/g, '&gt;')]).toContain(data.name);
    await F.listFind(page, { manager: true, tab: 'Nháp', query: `${RUN} B09` });
    await expect(A.listPage(page).rows.filter({ hasText: '<script>alert(1)</script>' }).first()).toBeVisible();
    const form = await A.openDraftEditForm(page, id);
    await expect(form.title).toHaveValue(name);
    // Nội dung (chứa <img onerror>) đã vẽ xong trong editor thì mọi alert (nếu có) đã bật.
    await expect(form.content).toContainText('AITEST');
    expect(dialogs, 'Không có hộp thoại alert nào').toEqual([]);
  } finally {
    await cleanupDraft(page, id);
  }
});

test('ANN-B10 Nội dung rich text', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const html = `<p><strong>AITEST đậm ${RUN}</strong></p><ul><li>Mục 1</li><li>Mục 2</li></ul>`
    + '<figure class="table"><table><tbody><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></tbody></table></figure>'
    + '<p><a href="https://zuizui.io">AITEST link</a></p>';
  const { id } = await F.createAnnouncement(page, {
    caseId: 'B10', action: 'Lưu nháp',
    prepare: async form => {
      await form.content.evaluate((el, value) => el.ckeditorInstance.setData(value), html);
    },
  });
  try {
    const { data } = await F.readDetail(page, id);
    for (const tag of ['<strong>', '<ul>', '<table>', 'href="https://zuizui.io"']) expect(data.content, `content có ${tag}`).toContain(tag);
    const form = await A.openDraftEditForm(page, id);
    await expect(form.content.locator('strong')).toHaveText(`AITEST đậm ${RUN}`);
    await expect(form.content.locator('table td')).toHaveCount(4);
  } finally {
    await cleanupDraft(page, id);
  }
});

test('ANN-B11 Đính kèm file hợp lệ', TAG, async ({ as }, testInfo) => {
  const { page } = await as('admin');
  const file = testInfo.outputPath('aitest.pdf');
  mkdirSync(testInfo.outputDir, { recursive: true });
  writeFileSync(file, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const { id } = await F.createAnnouncement(page, {
    caseId: 'B11', action: 'Lưu nháp',
    prepare: async form => {
      const uploaded = page.waitForResponse(r => r.request().method() === 'POST' && /upload|file|attachment/i.test(r.url()), { timeout: 30_000 }).catch(() => null);
      await A.attachFiles(page, file);
      const res = await uploaded;
      if (res) F.note('Quan sát', `Upload: ${res.request().method()} ${res.url().replace(/_hid=[^&]+/, '_hid=…')} → ${res.status()}`);
      await expect(form.root.getByText('aitest.pdf').first()).toBeVisible({ timeout: 20_000 });
    },
  });
  try {
    const { data } = await F.readDetail(page, id);
    const att = data.attachments?.[0];
    expect(att, 'API attachments có file').toBeTruthy();
    expect(att.name).toContain('aitest');
    expect(att.url || att.path || att.id).toBeTruthy();
    F.note('Quan sát', `attachments[0]: name="${att.name}", size=${att.size}`);
  } finally {
    await cleanupDraft(page, id);
  }
});

test('ANN-B12 Đính kèm file sai định dạng / quá dung lượng', F.caseDetails(TAG, { cxn: 'Q17 — Định dạng và dung lượng tệp đính kèm được phép' }), async ({ as }, testInfo) => {
  const { page } = await as('admin');
  mkdirSync(testInfo.outputDir, { recursive: true });
  const exe = testInfo.outputPath('aitest.exe');
  writeFileSync(exe, Buffer.from('MZ AITEST fake exe'));
  const big = testInfo.outputPath('aitest-big.pdf');
  writeFileSync(big, Buffer.alloc(30 * 1024 * 1024, 65));
  const results = [];
  for (const file of [exe, big]) {
    const form = await openT1Form(page);
    const uploads = [];
    const name = file.split('/').pop();
    const isUpload = r => r.request().method() === 'POST' && /upload|file/i.test(r.url());
    const onResponse = r => { if (isUpload(r)) uploads.push(r.status()); };
    page.on('response', onResponse);
    // Chờ tín hiệu: phản hồi upload, toast, hoặc tên file hiện trong form (tối đa 15 giây).
    const signal = Promise.any([
      page.waitForResponse(isUpload, { timeout: 15_000 }),
      A.feedback(page).toast.first().waitFor({ timeout: 15_000 }),
      form.root.getByText(name).first().waitFor({ timeout: 15_000 }),
    ]).catch(() => null);
    await A.attachFiles(page, file);
    await signal;
    page.off('response', onResponse);
    const shown = await form.root.getByText(name).count();
    const toasts = (await A.feedback(page).toast.allInnerTexts()).join(' | ');
    results.push({ name, shown, uploads, toasts });
  }
  const summary = results.map(r => `${r.name}: hiện trong form=${r.shown > 0}, upload=${JSON.stringify(r.uploads)}, thông báo "${r.toasts}"`).join('; ');
  F.cxn(results.every(r => r.shown === 0 && r.toasts), summary);
});

test('ANN-B13 Thời gian bắt đầu tùy chỉnh ở tương lai (T2, D2 duyệt)', TAG, async ({ as }) => {
  as.requireAccounts('admin', 'd2');
  const { page } = await as('admin');
  const start = F.dayAt(1, 8, 0);
  const { id, name } = await F.createAnnouncement(page, {
    caseId: 'B13', type: 'T2',
    prepare: async form => {
      await form.time.startCustom.check({ force: true });
      expect(await A.pickDateTime(form.time.startPicker, start), 'Chọn được ngày mai 08:00').toBe(true);
    },
  });
  F.saveState({ futureB13: id });
  const created = (await F.readDetail(page, id)).data;
  F.note('Quan sát', `startedAt = ${created.startedAt}`);
  expect(new Date(created.startedAt).getTime()).toBe(start.getTime());
  const d2 = await as('d2');
  await F.decide(d2.page, id, 'approve');
  const { data } = await F.readDetail(page, id);
  expect(data.status).toBe(4);
  const row = await F.findInList(page, { manager: true, query: name }, id);
  expect(row, 'Có trong danh sách quản lý').toBeTruthy();
  await expect(A.listRow(A.listPage(page).rowByTitle(name)).status).toHaveText('Chưa hiệu lực');
});

test('ANN-B14 Hết hạn trước bắt đầu', F.caseDetails(TAG, { cxn: 'Q2 — Hạn kết thúc trước ngày bắt đầu' }), async ({ as }) => {
  const { page } = await as('admin');
  const form = await openT1Form(page);
  await A.fillTitleAndContent(page, { title: D.title('B14'), content: D.content() });
  await form.time.startCustom.check({ force: true });
  await A.pickDateTime(form.time.startPicker, F.dayAt(1, 8, 0));
  await form.time.endCustom.check({ force: true });
  const endPicked = await A.pickDateTime(form.time.endPicker, F.dayAt(0, 23, 0));
  const { writes, toasts } = await tryAction(page, 'Yêu cầu duyệt');
  F.cxn(writes.length === 0, `Chọn được ngày hết hạn hôm nay=${endPicked}; ${writes.length} request tạo (đã chặn, server không nhận); thông báo "${toasts}"`);
});

test('ANN-B15 Bắt đầu tùy chỉnh ở quá khứ', F.caseDetails(TAG, { cxn: 'Q2 — Ngày bắt đầu trong quá khứ' }), async ({ as }) => {
  const { page } = await as('admin');
  const form = await openT1Form(page);
  await A.fillTitleAndContent(page, { title: D.title('B15'), content: D.content() });
  await A.chooseNoEndDate(page);
  await form.time.startCustom.check({ force: true });
  const picked = await A.pickDateTime(form.time.startPicker, F.dayAt(-1, 8, 0));
  const { writes, toasts } = await tryAction(page, 'Lưu nháp');
  F.cxn(!picked || writes.length === 0, `Chọn được ngày hôm qua=${picked}; ${writes.length} request (đã chặn, server không nhận); thông báo "${toasts}"`);
});

test('ANN-B16 Datepicker Hết hạn có chọn giờ', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const form = await openT1Form(page);
  await form.time.endCustom.check({ force: true });
  const when = F.dayAt(2, 15, 30);
  expect(await A.pickDateTime(form.time.endPicker, when)).toBe(true);
  const pad = v => String(v).padStart(2, '0');
  const shown = await form.time.endPicker.innerText().catch(() => '') || await form.time.endPicker.locator('input').inputValue().catch(() => '');
  expect(shown).toContain(`${pad(when.getDate())}/${pad(when.getMonth() + 1)}/${when.getFullYear()}`);
  expect(shown).toMatch(/03:30 CH|3:30 CH|03:30 PM|15:30/);
  await A.pickDateTime(form.time.endPicker, F.dayAt(5, 9, 0), { confirm: false });
  const after = await form.time.endPicker.innerText().catch(() => '') || await form.time.endPicker.locator('input').inputValue().catch(() => '');
  expect(after, 'Hủy không đổi giá trị').toBe(shown);
});

test('ANN-B17 Xem trước', F.caseDetails(TAG, { cxn: 'Q18 — Nội dung và cách mở bản xem trước' }), async ({ as }) => {
  const { page } = await as('admin');
  const form = await openT1Form(page);
  const name = D.title('B17');
  await A.fillTitleAndContent(page, { title: name, content: D.content() });
  const popup = page.waitForEvent('popup', { timeout: 5_000 }).catch(() => null);
  const rec = F.recordWrites(page);
  await form.preview.click();
  const opened = await popup;
  const target = opened || page;
  await target.getByText(name).last().waitFor({ timeout: 5_000 }).catch(() => {});
  rec.stop();
  const titleShown = await target.getByText(name).last().isVisible().catch(() => false);
  const contentShown = await target.getByText(D.content()).last().isVisible().catch(() => false);
  F.cxn(titleShown && contentShown, `Xem trước (${opened ? 'tab mới' : 'cùng trang'}): tiêu đề=${titleShown}, nội dung=${contentShown}`);
  expect(rec.writes.filter(w => F.WRITE_PATHS.draft.test(w.url) || F.WRITE_PATHS.request.test(w.url))).toHaveLength(0);
});

test('ANN-B18 Hủy tạo', TAG, async ({ as }) => {
  const { page } = await as('admin');
  const form = await openT1Form(page);
  const name = D.title('B18');
  await A.fillTitleAndContent(page, { title: name, content: D.content() });
  const rec = F.recordWrites(page);
  await form.cancel.click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Các thiết lập sẽ không được lưu lại' });
  if (await confirm.waitFor({ timeout: 1_500 }).then(() => true).catch(() => false)) {
    F.note('Quan sát', `Hủy mở hộp xác nhận: "${(await confirm.innerText()).replace(/\s+/g, ' ')}"`);
    // Nút "Đồng ý" là link tới /announcements/manager.
    await confirm.getByRole('link', { name: 'Đồng ý', exact: true }).or(confirm.getByRole('button', { name: 'Đồng ý', exact: true })).first().click();
  }
  await expect(page).toHaveURL(/\/announcements\/manager/, { timeout: 15_000 });
  await A.waitForList(page);
  rec.stop();
  expect(rec.writes.filter(w => F.WRITE_PATHS.draft.test(w.url) || F.WRITE_PATHS.request.test(w.url))).toHaveLength(0);
  const { items } = await F.listFind(page, { manager: true, tab: 'Nháp', query: name });
  expect(items.filter(i => i.name === name)).toHaveLength(0);
});

test('ANN-B19 Người tạo không phải admin (TAO) tạo được thông báo', F.caseDetails(TAG, { cxn: 'Q13 — Quyền mở form và tạo thông báo của TAO' }), async ({ as }) => {
  test.skip(true, 'Chờ owner/PO xác nhận quyền và cách kiểm thử của TAO');
  const { page } = await as('tao');
  await page.locator('a[href^="/announcements/list"]').first().waitFor({ timeout: 30_000 });
  const menu = await page.locator('a[href="/announcements/manager/all"]').count();
  await page.goto(`${D.ANN_BASE_URL}/announcements/manager/create`);
  const formShown = await A.createForm(page).requestApproval.waitFor({ timeout: 25_000 }).then(() => true).catch(() => false);
  F.cxn(menu > 0 && formShown, `TAO: menu Quản lý thông báo=${menu > 0}, form tạo hiển thị=${formShown}`);
  test.skip(!formShown, 'TAO không vào được form tạo (ghi nhận Cần xác nhận)');
  const { id } = await F.createAnnouncement(page, { caseId: 'B19' });
  const { data } = await F.readDetail(page, id);
  expect(data.isCreatedByMe).toBe(true);
  expect(data.createdByName || '').toContain(PEOPLE.tao.name);
  F.saveState({ taoB19: id });
});

test('ANN-B20 Người ngoài không tạo được với loại AITEST', TAG, async ({ as }) => {
  const { page } = await as('ngoai');
  await page.locator('a[href^="/announcements/list"]').first().waitFor({ timeout: 30_000 });
  const menu = await page.locator('a[href="/announcements/manager/all"]').count();
  await page.goto(`${D.ANN_BASE_URL}/announcements/manager/create`);
  const form = A.createForm(page);
  const formShown = await form.requestApproval.waitFor({ timeout: 25_000 }).then(() => true).catch(() => false);
  let units = [];
  let types = [];
  if (formShown) {
    await form.issuer.trigger.click();
    await form.issuer.search.fill(ISSUER.name);
    await expect.poll(async () => (await form.issuer.options.allInnerTexts()).map(t => t.trim()).includes(ISSUER.name), { timeout: 10_000 }).toBe(true).catch(() => {});
    units = (await form.issuer.options.allInnerTexts()).map(t => t.trim());
    if (units.includes(ISSUER.name)) {
      await form.issuer.option(ISSUER.name).first().click();
      await form.type.trigger.click();
      await expect(form.type.menu.locator('.loading-box')).toHaveCount(0, { timeout: 15_000 });
      types = (await form.type.options.allInnerTexts()).map(t => t.trim());
    }
  }
  const api = await F.callApi(page, 'GET', `im_api/settings/announcement_type/search?departmentId=${ISSUER.id}&status=1`);
  const apiNames = F.arrayOf(api.json).map(t => t.name);
  F.note('Quan sát', `NGOAI: menu QLTB=${menu > 0}, form tạo=${formShown}, HRW_QC trong danh sách=${units.includes(ISSUER.name)}, loại UI=${JSON.stringify(types)}, API search=${JSON.stringify(apiNames)}`);
  expect(types.filter(t => t.startsWith('AITEST'))).toEqual([]);
  expect(apiNames.filter(t => t.startsWith('AITEST'))).toEqual([]);
});

test('ANN-B21 Nhắc tự động: mô tả và lưu cờ', priority(F.caseDetails(TAG, { issue: 'ANN-B21 — Mô tả nhắc tự động viết sai chính tả' }), {
  case: 'ANN-B21', severity: 'Minor',
  expected: 'Mô tả dùng chữ “đến” và bản nháp lưu autoRemind=true.',
  data: 'ADMIN bật nhắc tự động trên bản nháp AITEST B21.',
}), async ({ as }) => {
  const { page } = await as('admin');
  let description = '';
  const { id } = await F.createAnnouncement(page, {
    caseId: 'B21', action: 'Lưu nháp',
    prepare: async form => {
      await stepWithShot(page, 'Đọc mô tả và bật nhắc tự động', async () => {
        description = (await form.remind.root.innerText()).replace(/\s+/g, ' ');
        await form.remind.toggle.click();
      }, { role: 'ADMIN' });
    },
  });
  try {
    const { data } = await F.readDetail(page, id);
    expect.soft(data.autoRemind).toBe(true);
    if (description.includes('đển')) F.note('Bug', `Mô tả nhắc tự động viết "đển": ${description}`);
    expect.soft(description, 'Mô tả dùng chữ "đến"').not.toContain('đển');
    F.note('Quan sát', `Mô tả: "${description}"`);
  } finally {
    await cleanupDraft(page, id);
  }
});

test('ANN-B22 Tùy chỉnh bình luận khi tạo', priority(F.caseDetails(TAG, { issue: 'ANN-B22 — Không chọn được tùy chọn ẩn bình luận' }), {
  case: 'ANN-B22', severity: 'Major',
  expected: 'Chọn được “Không hiển thị” và bản nháp lưu isComment=false.',
  data: 'ADMIN, bản nháp AITEST B22 loại T1, không giới hạn thời hạn.',
}), async ({ as }) => {
  const { page } = await as('admin');
  await stepWithShot(page, 'Chọn Không hiển thị bình luận trên form T1', async () => {
    const form = await openT1Form(page);
    // Bấm nhãn rồi bấm thẳng vào nút radio "Không hiển thị".
    await form.comment.root.getByText('Không hiển thị', { exact: true }).click();
    if (!await form.comment.hide.isChecked()) await form.comment.hide.click({ force: true }).catch(() => {});
    const selected = await form.comment.hide.isChecked();
    if (!selected) F.note('Bug', 'Form tạo: bấm "Không hiển thị" (nhãn, nút radio) không đổi lựa chọn, vẫn là "Hiển thị bình luận, reaction"');
    expect(selected, 'Chọn được "Không hiển thị"').toBe(true);
  }, { role: 'ADMIN' });
  await A.fillTitleAndContent(page, { title: D.title('B22'), content: D.content() });
  await A.chooseNoEndDate(page);
  const response = await A.submitCreateForm(page, 'Lưu nháp');
  const id = (await response.json())?.data?.id;
  F.track({ kind: 'announcement', caseId: 'B22', id, name: D.title('B22'), action: 'Lưu nháp' });
  try {
    const { data } = await F.readDetail(page, id);
    expect(data.isComment).toBe(false);
  } finally {
    await cleanupDraft(page, id);
  }
});

module.exports = { draftPath };
