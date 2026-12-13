const { appendFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const { expect, test } = require('@playwright/test');
const A = require('../environments/staging/pages/ANNOUNCEMENT/announcement-pages');
const { ANN_BASE_URL, ISSUER, TYPES, RUN, title, content } = require('./announcement-data');

// Luồng dùng chung cho các spec Thông báo. Endpoint ghi bắt từ network ngày 10/12/2026 (prefix /call/im_api, kèm _hid):
//   Lưu nháp        POST announcements/draft?isRejectStatus=false   body {announcement, userInfo}
//   Yêu cầu duyệt   POST announcements/waiting_approval             body = announcement
//   Duyệt           POST announcements/approved                      body {announcement, userInfo}
//   Từ chối         POST announcements/reject                        body {announcement (reasonLog), userInfo}
//   Thu hồi         POST announcements/withdrawn                     body {announcement (reasonLog), userInfo}
//   Xóa             POST announcements/{id}/delete
//   Xóa nháp        DELETE announcements/{id}   (nút Xóa ở form sửa nháp, hộp xác nhận "Đồng ý")
//   Bình luận bật/tắt PUT announcements/{id}/comment?isComment=…
//   Đánh dấu sao    PUT announcements/{id}/starred?isStarred=…
//   Tạo loại        POST announcement_type
const WRITE_PATHS = {
  draft: /\/im_api\/announcements\/draft\b/,
  request: /\/im_api\/announcements\/waiting_approval\b/,
  approve: /\/im_api\/announcements\/approved\b/,
  reject: /\/im_api\/announcements\/reject\b/,
  withdraw: /\/im_api\/announcements\/withdrawn\b/,
  delete: /\/im_api\/announcements\/[0-9a-f]{24}\/delete\b/,
  draftDelete: /\/im_api\/announcements\/[0-9a-f]{24}\?/,
  comment: /\/im_api\/announcements\/[0-9a-f]{24}\/comment\?/,
  star: /\/im_api\/announcements\/[0-9a-f]{24}\/starred\?/,
  type: /\/im_api\/announcement_type(\?|\/|$)/,
};

// Truy vấn đọc dùng POST của app (không ghi dữ liệu nghiệp vụ): recordWrites bỏ qua, withAllWritesBlocked cho qua.
const READ_POSTS = /negotiate|graphql|listemp|announcements\/(list|manager)\/|isManagerView=|announcement_type\/search/;
const BACKGROUND_WRITES = [/checkseen/];
const INFRA_ALLOWLIST = [
  /^https:\/\/(?:[^/]+\.)?zuizui\.io\/cdn-cgi\//,
  /^https:\/\/(?:[^/]+\.)?zuizui\.io\/signin-oidc/,
  /^https:\/\/id\.zuizui\.io\/connect\//,
];
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

// Ghi nhận request ghi tới im_api trong suốt một khối thao tác (để kiểm "không gửi request" và bắt endpoint mới).
function recordWrites(page) {
  const writes = [];
  const handler = request => {
    const url = request.url();
    if (!url.includes('/call/') || ['GET', 'OPTIONS', 'HEAD'].includes(request.method())) return;
    if (READ_POSTS.test(url) || BACKGROUND_WRITES.some(re => re.test(url))) return;
    writes.push({ method: request.method(), url: url.replace(/_hid=[^&]+/, '_hid=…'), body: request.postData() || '' });
  };
  page.on('request', handler);
  return { writes, stop: () => page.off('request', handler) };
}

// Chờ tín hiệu sau một thao tác có thể ghi: request ghi khớp pattern, hoặc một tín hiệu UI (toast, lỗi trường,
// modal). Trả 'write' | 'ui' | 'none' (hết timeout mà không có gì). Dùng thay cho waitForTimeout rồi kết luận.
async function waitForOutcome(page, { write, ui = [], timeout = 5_000 }) {
  const signals = [];
  if (write) signals.push(page.waitForRequest(r => write.test(r.url()) && !['GET', 'OPTIONS'].includes(r.method()), { timeout }).then(() => 'write'));
  for (const locator of ui) signals.push(locator.first().waitFor({ state: 'visible', timeout }).then(() => 'ui'));
  if (!signals.length) return 'none';
  return Promise.any(signals).catch(() => 'none');
}

// Chặn (abort) request ghi khớp pattern trong lúc chạy fn: dùng cho ca validation để không tạo bản ghi thiếu tên
// AITEST trên staging. Request vẫn được ghi nhận bởi recordWrites (sự kiện request xảy ra trước route).
async function withWritesBlocked(page, pattern, fn) {
  const handler = route => (['GET', 'OPTIONS', 'HEAD'].includes(route.request().method()) ? route.fallback() : route.abort('blockedbyclient'));
  await page.route(pattern, handler);
  try {
    return await fn();
  } finally {
    await page.unroute(pattern, handler);
  }
}

// Chế độ chỉ đọc cho ca @ann-readonly có thao tác UI: trong lúc chạy fn, MỌI request không phải GET/HEAD/OPTIONS
// của page bị abort ở trình duyệt, trừ:
//   - truy vấn đọc dùng POST của app (READ_POSTS);
//   - hạ tầng đăng nhập/CDN (INFRA_ALLOWLIST: /cdn-cgi/, /signin-oidc, id.zuizui.io/connect), như bộ chặn của shift/lnd.
// Request ghi app tự gửi khi tải trang (BACKGROUND_WRITES, vd. checkseen) vẫn bị chặn nhưng không tính là lỗi.
// Trả { result, blocked, background }; blocked là request ghi bị chặn do thao tác của test (ca assert rỗng).
// Không áp dụng cho page.request (API context), chỉ cho request do trang gửi.
async function withAllWritesBlocked(page, fn) {
  const blocked = [];
  const background = [];
  const handler = route => {
    const request = route.request();
    const url = request.url();
    if (READ_METHODS.includes(request.method()) || INFRA_ALLOWLIST.some(re => re.test(url))) return route.fallback();
    if (url.includes('/call/') && READ_POSTS.test(url)) return route.fallback();
    const entry = { method: request.method(), url: url.replace(/_hid=[^&]+/, '_hid=…') };
    (BACKGROUND_WRITES.some(re => re.test(url)) ? background : blocked).push(entry);
    return route.abort('blockedbyclient');
  };
  await page.route('**/*', handler);
  try {
    const result = await fn();
    return { result, blocked, background };
  } catch (error) {
    // Thao tác lỗi có thể do một request ghi/đọc chưa biết bị chặn: kèm danh sách để dễ chẩn đoán.
    if (blocked.length && error instanceof Error) error.message += `\nRequest bị chặn ở chế độ chỉ đọc: ${JSON.stringify(blocked)}`;
    throw error;
  } finally {
    await page.unroute('**/*', handler);
  }
}

// Playwright làm mới test-results, vì vậy nhật ký tồn dư nằm riêng theo RUN.
const CREATED_LOG = resolve(__dirname, `../.aitest-logs/announcement-${RUN}.jsonl`);
function track(record) {
  mkdirSync(dirname(CREATED_LOG), { recursive: true, mode: 0o700 });
  appendFileSync(CREATED_LOG, `${JSON.stringify({ at: new Date().toISOString(), ...record, run: RUN, origin: ANN_BASE_URL })}\n`, { mode: 0o600 });
}

// Quy ước annotation (thống nhất toàn bộ ANN):
//   issue        — bug đã biết (kèm tag @bug)
//   cxn          — câu hỏi Q.. đang CHỜ owner/PO xác nhận (gắn sẵn trên case, không phụ thuộc kết quả)
//   observe      — case chỉ ghi nhận hành vi, không có kỳ vọng pass/fail riêng
//   Cần xác nhận — KẾT QUẢ thực tế lệch kỳ vọng ở điểm đang chờ xác nhận (ghi lúc chạy, xem cxn())
//   Quan sát / Bug — ghi chú lúc chạy
function caseDetails(base, { issue, cxn, persistent, observe }) {
  const tag = [...base.tag];
  const annotation = [];
  if (issue) {
    tag.push('@bug');
    annotation.push({ type: 'issue', description: issue });
  }
  if (cxn) annotation.push({ type: 'cxn', description: cxn });
  if (observe) annotation.push({ type: 'observe', description: typeof observe === 'string' ? observe : 'Ca chỉ ghi nhận hành vi, không có kỳ vọng pass/fail' });
  if (persistent) tag.push('@persistent');
  return { ...base, tag, annotation };
}

// Ghi chú vào kết quả test: "Cần xác nhận" ([CXN]), "Quan sát", "Bug".
function note(type, description) {
  test.info().annotations.push({ type, description: String(description) });
}

// [CXN]: không fail cứng, ghi giá trị thực tế; lệch kỳ vọng thì ghi "Cần xác nhận" (khác annotation cxn = câu hỏi chờ).
function cxn(ok, description) {
  note(ok ? 'Quan sát' : 'Cần xác nhận', description);
  return ok;
}

// Tạo thông báo qua form. action: 'Lưu nháp' | 'Yêu cầu duyệt'. Trả về { id, data }.
// onCreated(id): gọi ngay khi có id từ response tạo (trước bước chờ toast).
async function createAnnouncement(page, {
  caseId, type = 'T1', name = title(caseId), body = content(), action = 'Yêu cầu duyệt', prepare, onCreated,
} = {}) {
  await A.openCreateForm(page);
  await A.chooseIssuerAndType(page, { issuer: ISSUER.name, type: TYPES[type].name });
  await A.fillTitleAndContent(page, { title: name, content: body });
  await A.chooseNoEndDate(page);
  if (prepare) await prepare(A.createForm(page));
  const response = await A.submitCreateForm(page, action);
  const json = await response.json();
  expect(json?.error, `Tạo thông báo: ${json?.message || ''}`).toBeFalsy();
  const id = json?.data?.id;
  expect(id, 'API trả về id thông báo').toBeTruthy();
  track({ kind: 'announcement', caseId, id, name, type, action });
  // Báo id cho caller trước khi chờ toast: toast không hiện thì caller vẫn dọn được bản ghi vừa tạo.
  if (onCreated) onCreated(id);
  await expect(A.feedback(page).toast.filter({ hasText: /thành công/ }).first()).toBeVisible({ timeout: 15_000 });
  return { id, data: json.data, name };
}

// Duyệt / từ chối ở trang chi tiết quản lý bằng vai trò hiện tại.
async function decide(page, id, decision, reason) {
  await A.gotoManagerDetail(page, id);
  const header = A.detailPage(page).header;
  const pattern = decision === 'approve' ? WRITE_PATHS.approve : WRITE_PATHS.reject;
  const written = page.waitForResponse(r => pattern.test(r.url()), { timeout: 30_000 });
  if (decision === 'approve') {
    await header.approve.click();
    await A.approveModal(page).confirm.click();
  } else {
    await header.reject.click();
    const m = A.rejectModal(page);
    await m.reason.fill(reason);
    await m.confirm.click();
  }
  const json = await (await written).json();
  expect(json?.error, `${decision}: ${json?.message || ''}`).toBeFalsy();
  return json;
}

// Duyệt đủ các vòng của loại: T1 = D1 rồi D2; T2 = D2.
async function approveAll(as, id, type = 'T1') {
  const order = type === 'T1' ? ['d1', 'd2'] : ['d2'];
  as.requireAccounts(...order);
  for (const role of order) {
    const { page } = await as(role);
    await decide(page, id, 'approve');
    await page.context().close();
  }
}

// Đọc chi tiết (cờ quyền + dữ liệu) bằng API của trang (POST …?isManagerView=).
async function readDetail(page, id, managerView = true) {
  const response = await page.evaluate(async ({ id: annId, managerView: mv }) => {
    const hid = (performance.getEntriesByType('resource').map(e => e.name).find(u => u.includes('_hid=')) || '').match(/_hid=([^&]+)/)?.[1] || '';
    const res = await fetch(`/call/im_api/announcements/${annId}?isManagerView=${mv}&_hid=${hid}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30_000),
    });
    return { status: res.status, body: await res.text() };
  }, { id, managerView });
  let json = null;
  try { json = JSON.parse(response.body); } catch { /* không phải JSON */ }
  return { status: response.status, json, data: json?.data };
}

// Gọi API bất kỳ trong phiên của page (fetch cùng origin, tự gắn _hid).
async function callApi(page, method, path, body) {
  return page.evaluate(async ({ method: m, path: p, body: b }) => {
    const hid = (performance.getEntriesByType('resource').map(e => e.name).find(u => u.includes('_hid=')) || '').match(/_hid=([^&]+)/)?.[1] || '';
    const url = `/call/${p}${p.includes('?') ? '&' : '?'}_hid=${hid}`;
    const res = await fetch(url, { method: m, headers: { 'content-type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b), signal: AbortSignal.timeout(30_000) });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* bỏ qua */ }
    return { status: res.status, json, text: text.slice(0, 500) };
  }, { method, path, body });
}

// Hồ sơ người dùng hiện tại (app gửi kèm làm userInfo trong các request ghi).
async function currentProfile(page) {
  const res = await callApi(page, 'GET', 'hr_api/me');
  return res.json?.data || null;
}

// Xóa thông báo AITEST (dọn dẹp). Nháp: nút Xóa trong form sửa nháp; trạng thái khác: menu ⋯ → Xóa.
async function deleteAnnouncementUi(page, id, { draft = false, expectedName } = {}) {
  const path = `/call/im_api/announcements/${id}${draft ? '' : '/delete'}`;
  const written = page.waitForResponse(r => new URL(r.url()).pathname === path
    && r.request().method() === (draft ? 'DELETE' : 'POST'), { timeout: 30_000 }).catch(() => null);
  if (draft) {
    const form = await A.openDraftEditForm(page, id);
    if (expectedName) {
      await expect(page).toHaveURL(`${ANN_BASE_URL}${A.paths.managerDetail(id, 'created/drafts')}`);
      await expect(form.title).toHaveValue(expectedName);
    }
    await form.deleteDraft.click();
    const confirm = page.getByRole('dialog').filter({ hasText: /xóa/i });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: /^(Đồng ý|Xóa|Xác nhận)$/ }).click();
  } else {
    await A.gotoManagerDetail(page, id);
    if (expectedName) await expect(page).toHaveURL(`${ANN_BASE_URL}${A.paths.managerDetail(id)}`);
    const m = await A.openMoreAction(page, 'Xóa');
    await m.confirm.click();
  }
  const response = await written;
  expect(response, 'Nhận phản hồi xóa đúng ID').toBeTruthy();
  const json = await response.json().catch(() => ({}));
  expect(response.ok() && !json?.error, `Xóa thông báo: HTTP ${response.status()}`).toBe(true);
  track({ kind: 'deleted', id });
}

// Dọn mềm: không làm hỏng kết quả test nếu xóa không được, chỉ ghi lại.
async function cleanup(page, id, opts) {
  try {
    await deleteAnnouncementUi(page, id, opts);
    return true;
  } catch {
    track({ kind: 'cleanup-failed', id });
    return false;
  }
}

// Tìm trên danh sách (người nhận hoặc quản lý) bằng ô Tìm kiếm; trả các bản ghi API danh sách trả về.
async function listFind(page, { manager = false, tab, query }) {
  if (manager) await A.gotoManagerList(page, tab || 'Tất cả');
  else await A.gotoRecipientList(page, tab || 'Đang hoặc chưa hiệu lực');
  // Ô tìm gọi lại API danh sách của tab với ?text=… (debounce khi gõ, Enter không gọi thêm).
  const loaded = page.waitForResponse(r => r.url().includes('/im_api/announcements/') && r.url().includes('text='), { timeout: 30_000 });
  const search = A.listPage(page).search;
  await search.fill(query);
  await search.press('Enter');
  const json = await (await loaded).json().catch(() => null);
  // Chờ bảng vẽ lại theo kết quả tìm (tổng số / dòng đầu / "Không tìm thấy") thay vì ngủ cố định.
  await A.waitForList(page);
  return { items: arrayOf(json), total: json?.data?.totalCount ?? json?.data?.total ?? null };
}

// Gọi thẳng API danh sách (POST im_api/announcements/<path>, trang đầu, mới nhất trước) trong phiên của page.
// path: 'manager/all', 'manager/approve/waiting', 'manager/approve/done', 'manager/created/sent', 'list/all', …
async function apiList(page, path) {
  // Tab Nháp / Đã gửi (manager/created/…) dùng GET, các tab khác POST.
  const res = await callApi(page, path.startsWith('manager/created') ? 'GET' : 'POST', `im_api/announcements/${path}`);
  return { status: res.status, items: arrayOf(res.json), total: res.json?.data?.totalCount ?? res.json?.data?.total ?? null };
}
async function apiListHas(page, path, id) {
  return (await apiList(page, path)).items.some(item => item.id === id);
}

// Có thông báo id trong danh sách tìm theo query không (trả bản ghi hoặc undefined).
async function findInList(page, opts, id) {
  return (await listFind(page, opts)).items.find(item => item.id === id);
}

// Lịch sử thao tác (GET im_api/logs/{id}/{page}): trả chuỗi JSON để tìm hành động.
async function historyText(page, id) {
  const res = await callApi(page, 'GET', `im_api/logs/${id}/1`);
  return JSON.stringify(res.json?.data ?? res.json ?? '');
}

// Trạng thái dùng chung giữa các test (lưu ra file theo RUN, sống qua lần khởi động lại worker).
// Đặt cạnh nhật ký tồn dư (.aitest-logs, đã gitignore): Playwright xoá test-results ở đầu mỗi lượt.
const STATE_FILE = resolve(__dirname, `../.aitest-logs/announcement-state-${RUN}.json`);
function readState() {
  return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};
}
function saveState(patch) {
  mkdirSync(dirname(STATE_FILE), { recursive: true, mode: 0o700 });
  writeFileSync(STATE_FILE, JSON.stringify({ ...readState(), ...patch }, null, 2), { mode: 0o600 });
}
// Lấy giá trị đã lưu, hoặc tạo bằng factory rồi lưu.
async function shared(key, factory) {
  const state = readState();
  if (state[key]) return state[key];
  const value = await factory();
  saveState({ [key]: value });
  return value;
}

// Tên người duyệt của một vòng: approvedByName là tên vị trí công việc, tên người nằm ở approvedByUserName.
function approverName(round) {
  return round?.approvedByUserName || round?.approvedByUser?.fullName || round?.approvedByUser?.name || '';
}

// Thông báo AITEST đã duyệt xong (Đang hiệu lực), tạo một lần cho mỗi key trong một RUN.
async function ensureApproved(as, key, { caseId = key, type = 'T1', prepare } = {}) {
  return shared(key, async () => {
    as.requireAccounts('admin', ...(type === 'T1' ? ['d1', 'd2'] : ['d2']));
    const { page } = await as('admin');
    const { id } = await createAnnouncement(page, { caseId, type, prepare });
    await approveAll(as, id, type);
    return id;
  });
}

// Ngày giờ địa phương +N ngày, đặt giờ:phút.
function dayAt(offsetDays, hours, minutes = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

// Lấy mảng bản ghi từ JSON API (data | data.data | data.items).
function arrayOf(json) {
  const d = json?.data;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.data)) return d.data;
  if (Array.isArray(d?.items)) return d.items;
  return [];
}

module.exports = {
  waitForOutcome, withWritesBlocked, withAllWritesBlocked, arrayOf, apiList, apiListHas, listFind, findInList, historyText, readState, saveState, shared, ensureApproved, approverName, dayAt, A, WRITE_PATHS, recordWrites, CREATED_LOG, track, caseDetails, note, cxn, createAnnouncement, decide, approveAll, readDetail, callApi,
  currentProfile, deleteAnnouncementUi, cleanup,
};
