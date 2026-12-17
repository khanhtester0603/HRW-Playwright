// QC: trước mỗi lượt DEPL đọc toàn bộ nhân viên đang làm ở DP-AITEST-1 qua HR API.
// Chỉ cho chạy khi chứng minh được danh sách đầy đủ và mọi người đều thuộc nhóm "Nguyễn Văn AI…".

const STORE_GUARD_TTL = 30 * 60_000;
// Tăng khi đổi cách kiểm. Cache không có hoặc khác version (ví dụ bản cũ chỉ đọc trang đầu) phải đọc lại toàn bộ.
const STORE_GUARD_VERSION = 2;
const isAitest = name => /^Nguyễn Văn AI\b/.test(name);
const nameOf = e => e.fullName || e.name || e.displayName || '';
const idOf = e => String(e.id ?? e.haraId ?? e.userId ?? e.employeeId ?? JSON.stringify(e));

function totalOf(data) {
  for (const key of ['total', 'totalRecord', 'total_record', 'totalCount', 'total_count', 'totalItems']) {
    if (Number.isInteger(data?.[key]) && data[key] >= 0) return data[key];
  }
  return undefined;
}

// fetchPage(page, pageSize) → { status, body }. Đọc tới trang ngắn hơn pageSize hoặc đủ tổng số server báo.
// Không chứng minh được (trang lỗi, trang lặp, tổng số lệch, quá maxPages) → complete:false.
async function readStoreEmployees(fetchPage, { pageSize = 50, maxPages = 100 } = {}) {
  const seen = new Set();
  const names = [];
  let total;
  for (let page = 1; page <= maxPages; page++) {
    // Lỗi kết nối hoặc đăng nhập ném ra ngoài: dừng lượt, không lưu kết quả.
    const response = await fetchPage(page, pageSize);
    const list = response?.body?.data?.data;
    if (response?.status !== 200 || !Array.isArray(list)) {
      return { complete: false, reason: `trang ${page} lỗi (${response?.status ?? 'không phản hồi'})` };
    }
    const reported = totalOf(response.body.data);
    if (reported !== undefined) {
      if (total !== undefined && total !== reported) return { complete: false, reason: `tổng số đổi từ ${total} thành ${reported}` };
      total = reported;
    }
    for (const employee of list) {
      const id = idOf(employee);
      if (seen.has(id)) return { complete: false, reason: `trang ${page} lặp nhân viên đã đọc` };
      seen.add(id);
      names.push(nameOf(employee));
    }
    if (total !== undefined && names.length > total) return { complete: false, reason: `đọc ${names.length} > tổng ${total}` };
    if (list.length < pageSize || (total !== undefined && names.length === total)) {
      if (total !== undefined && names.length !== total) return { complete: false, reason: `đọc ${names.length}/${total}` };
      return { complete: true, names, pages: page };
    }
  }
  return { complete: false, reason: `quá ${maxPages} trang` };
}

// Kết quả đạt chỉ lưu sau khi đọc toàn bộ. Dừng (không lưu) nếu không chứng minh được danh sách đầy đủ.
async function guardStore({ fetchPage, state, now = Date.now(), pageSize, maxPages }) {
  const last = state.get('storeGuard');
  if (last?.version === STORE_GUARD_VERSION && Number.isFinite(last.at) && last.at <= now && now - last.at <= STORE_GUARD_TTL) {
    if (last.ok) return last;
    throw new Error(`Dừng: kiểm tra DP-AITEST-1 lần trước không đạt (${(last.bad || []).join(', ')})`);
  }
  const result = await readStoreEmployees(fetchPage, { pageSize, maxPages });
  if (!result.complete) {
    throw new Error(`Dừng: không chứng minh được danh sách nhân viên DP-AITEST-1 đầy đủ (${result.reason})`);
  }
  const bad = result.names.filter(name => !isAitest(name));
  if (!result.names.length || bad.length) {
    state.set('storeGuard', { version: STORE_GUARD_VERSION, at: now, ok: false, bad, count: result.names.length });
    throw new Error(`Dừng: DP-AITEST-1 có nhân viên không phải AITEST hoặc danh sách rỗng (${result.names.length} người, lạ: ${bad.join(', ')})`);
  }
  return state.set('storeGuard', { version: STORE_GUARD_VERSION, at: now, ok: true, count: result.names.length, pages: result.pages });
}

module.exports = { readStoreEmployees, guardStore, isAitest, STORE_GUARD_TTL, STORE_GUARD_VERSION };
