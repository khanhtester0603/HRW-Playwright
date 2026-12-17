const { randomUUID } = require('node:crypto');
const { API, ROLES, STORE, PREFIX, DELETE_REASON } = require('./depl-data');

// Gọi API ta_api/deployment bằng phiên đăng nhập của một vai trò (APIRequestContext của context đó).
// Chỉ dùng API ghi (add/delete) cho chương trình tên bắt đầu "AITEST DEPL ".

const DAY_MS = 24 * 3600 * 1000;
const VN_OFFSET_MS = 7 * 3600 * 1000;

// Ngày theo giờ VN, lệch `offset` ngày so với hôm nay. Trả về chuỗi dd/MM/yyyy và mốc UTC đầu/cuối ngày như form lưu.
function vnDay(offset = 0, now = Date.now()) {
  const vn = new Date(now + VN_OFFSET_MS + offset * DAY_MS);
  const y = vn.getUTCFullYear(); const m = vn.getUTCMonth(); const d = vn.getUTCDate();
  const startUtc = Date.UTC(y, m, d) - VN_OFFSET_MS;
  const pad = v => String(v).padStart(2, '0');
  return {
    text: `${pad(d)}/${pad(m + 1)}/${y}`,
    short: `${pad(d)}/${pad(m + 1)}`,
    // Nhãn ô ngày của DayPicker, ví dụ "Thu Dec 10 2026".
    ariaLabel: new Date(Date.UTC(y, m, d, 12)).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+).*$/, '$1 $3 $2 $4')
      .replace(/^(\w+) (\w+) (\d) /, '$1 $2 0$3 '),
    monthCaption: `Tháng ${m + 1} / ${y}`,
    start: new Date(startUtc + 999).toISOString(),
    end: new Date(startUtc + DAY_MS - 1).toISOString(),
    date: new Date(Date.UTC(y, m, d)),
  };
}

async function json(response, label) {
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
  return { status: response.status(), ok: response.ok(), body, label };
}

// Tên thuộc đúng lượt: khớp đầy đủ mã lượt, sau đó hết chuỗi hoặc một dấu cách.
function isRunName(name, run) {
  const value = String(name || '');
  const base = `${PREFIX}${run}`;
  return Boolean(run) && !/\s/.test(String(run)) && (value === base || value.startsWith(`${base} `));
}

// Tìm dòng còn sót của lượt trong văn bản trang: sau mã lượt không được là chữ/số nối tiếp (QA1 không khớp QA12),
// nhưng vẫn bắt tên bị cắt hoặc có dấu câu ("AITEST DEPL QA1…").
function runNamePattern(run) {
  return new RegExp(`${PREFIX}${String(run).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_-])`, 'u');
}

// Phản hồi dùng để quyết định xoá/dọn phải rõ ràng: HTTP 200, JSON object, không có cờ lỗi.
// Lỗi hoặc phản hồi không xác định (503, HTML, body {"message":"error"}…) → ném lỗi, không coi là rỗng hay đã xoá.
function confirmed(r, what) {
  const b = r.body;
  const failed = !b || typeof b !== 'object' || Array.isArray(b) || 'raw' in b || !('data' in b) ||
    b.error || b.errors || b.success === false || b.isSuccess === false;
  if (r.status !== 200 || failed) {
    throw new Error(`Dừng: ${what} trả phản hồi lỗi hoặc không xác định (${r.status} ${JSON.stringify(b).slice(0, 120)})`);
  }
  return b.data;
}

// Hợp đồng DELETE checklist/delete (giả định, chưa đối chiếu body thật trên THL): chỉ HTTP 200 với JSON object
// có dấu hiệu thành công rõ ràng (`data === true`, `success === true` hoặc `isSuccess === true`) và không có cờ lỗi.
// `false`, HTML, body rỗng, `{message:"error"}` hay object không có dấu hiệu thành công đều là lỗi/không xác định.
function deleteSucceeded(r) {
  const b = r.status === 200 ? r.body : undefined;
  if (!b || typeof b !== 'object' || Array.isArray(b) || 'raw' in b) return false;
  if (b.error || b.errors || b.success === false || b.isSuccess === false || b.data === false) return false;
  return b.data === true || b.success === true || b.isSuccess === true;
}

function list(r, what) {
  const data = confirmed(r, what);
  if (!Array.isArray(data)) throw new Error(`Dừng: ${what} không trả danh sách (${r.status} ${JSON.stringify(r.body).slice(0, 120)})`);
  return data;
}

function deployApi(request) {
  const get = async path => json(await request.get(`${API}/${path}`), path);
  // true/false chỉ khi server xác nhận; lỗi thì ném.
  const exists = async id => {
    const data = confirmed(await get(`checklist/getbyid?id=${encodeURIComponent(id)}`), `checklist/getbyid ${id}`);
    return data !== null && data !== undefined;
  };
  return {
    get,
    systemSetting: async () => (await get('system_setting')).body.data,
    setting: async () => (await get('setting')).body.data,
    types: async () => (await get('typedeployment/getall')).body.data,
    channels: async () => (await get('channel/getall')).body.data,
    priorities: async () => (await get('priority/all')).body.data,
    checkPermission: async () => (await get('checklist/checkpermission/aaprover')).body.data,
    program: async id => (await get(`checklist/getbyid?id=${encodeURIComponent(id)}`)).body.data,
    programRaw: async id => get(`checklist/getbyid?id=${encodeURIComponent(id)}`),
    statistic: async id => (await get(`viewer/statistic?id=${encodeURIComponent(id)}`)).body.data,
    paging: async (name, pageSize = 50) => {
      const r = await get(`checklist/pagingsetting?name=${encodeURIComponent(name)}&taskName=&page=1&page_size=${pageSize}`);
      // Server không lọc chặt theo tên (trả cả chương trình khác): lọc lại ở client.
      return list(r, 'checklist/pagingsetting').filter(x => String(x.name || '').includes(name));
    },
    add: async payload => {
      if (!String(payload.name || '').startsWith(PREFIX)) throw new Error('Chỉ tạo chương trình tên bắt đầu "AITEST DEPL ".');
      return json(await request.post(`${API}/checklist/add`, { data: payload }), 'checklist/add');
    },
    // Chương trình của đúng lượt `run`: "AITEST DEPL <run>" hoặc "AITEST DEPL <run> …". QA1 không khớp QA12.
    runPrograms: async (run, pageSize = 50) => {
      const r = await get(`checklist/pagingsetting?name=${encodeURIComponent(PREFIX + run)}&taskName=&page=1&page_size=${pageSize}`);
      return list(r, 'checklist/pagingsetting').filter(x => isRunName(x.name, run));
    },
    exists,
    // Xoá theo id sau khi đọc lại tên từ server ngay trước lệnh xoá, rồi đọc lại để xác nhận đã xoá.
    // Trả { status, confirmed: true } hoặc { skipped } khi server xác nhận không còn; mọi trường hợp khác ném lỗi.
    // Có `run`: tên phải thuộc đúng lượt đó (tên có thể đã đổi sau khi truy vấn danh sách).
    // Không có `run`: tên bắt đầu "AITEST DEPL ". `allowUnnamed`: chấp nhận tên rỗng (bản nháp do Nhân bản tạo).
    remove: async (id, { allowUnnamed = false, run } = {}) => {
      const r = await get(`checklist/getbyid?id=${encodeURIComponent(id)}`);
      const program = confirmed(r, `checklist/getbyid ${id}`);
      if (program === null || program === undefined) return { status: r.status, skipped: 'không còn trên server', confirmed: true };
      const name = program.name || '';
      const owned = run === undefined ? name.startsWith(PREFIX) : isRunName(name, run);
      if (!(owned || (allowUnnamed && !name))) {
        throw new Error(`Từ chối xoá chương trình không thuộc ${run === undefined ? 'DEPL' : `lượt ${run}`}: ${id} "${name}"`);
      }
      const reason = program.status === 0 ? '' : `&reason=${encodeURIComponent(DELETE_REASON)}`;
      const d = await json(await request.delete(`${API}/checklist/delete?id=${encodeURIComponent(id)}${reason}`), 'checklist/delete');
      if (!deleteSucceeded(d)) {
        throw new Error(`Dừng: checklist/delete ${id} lỗi hoặc không xác định (${d.status} ${JSON.stringify(d.body).slice(0, 120)})`);
      }
      // Đọc lại chỉ là bước thứ hai: null sau một DELETE không rõ kết quả vẫn bị từ chối ở trên.
      if (await exists(id)) throw new Error(`Dừng: checklist/delete ${id} trả ${d.status} nhưng chương trình vẫn còn`);
      return { ...d, confirmed: true };
    },
  };
}

// ---------- Payload chương trình (theo payload checklist/add bắt được từ form ngày 10/12/2026) ----------

const QUICK = ['is_Quickly'];
const FILE = ['is_Require_File'];
const PARENT = ['is_Completed_Parent'];

function item({ name, type = 2, due, settings = QUICK, user, store = false, approve = 0, customApprover, childs = [] }) {
  return {
    type,
    name,
    startDate: type === 1 || !due ? null : due.start,
    endDate: type === 1 || !due ? null : due.end,
    settings,
    attachmentsSample: [],
    assigns: type === 1 ? [] : store
      ? [{ assignToDepartmentId: STORE.id, assignType: 1 }]
      : user ? [{ assignToUserId: user, assignType: 2 }] : [],
    attachmentsFile: [],
    childs,
    storeApproveType: approve,
    storeCustomApprove: approve === 2 ? [{ departmentId: STORE.id, haraIds: [customApprover] }] : [],
    isNotiApprover: approve === 2,
  };
}

const round = (n, role) => ({ id: randomUUID(), name: `Vòng duyệt ${n}`, approverId: ROLES[role].haraId, userName: ROLES[role].name });

// Tên công việc dùng chung giữa các kịch bản.
const TASKS = Object.freeze({
  stage: 'AITEST DEPL GĐ1',
  cv1: 'AITEST DEPL CV1 nhấn nút',
  cv2: 'AITEST DEPL CV2 yêu cầu file',
  cv3: 'AITEST DEPL CV3 việc con',
  cv31: 'AITEST DEPL CV3.1 nhấn nút',
  cv32: 'AITEST DEPL CV3.2 yêu cầu file',
  cv4: 'AITEST DEPL CV4 cửa hàng nhấn nút',
  cv5: 'AITEST DEPL CV5 cửa hàng file duyệt',
  cv6: 'AITEST DEPL CV6 cửa hàng file không duyệt',
  cv7: 'AITEST DEPL CV7 thêm sau ban hành',
  past: 'AITEST DEPL CV quá hạn cá nhân',
  pastStore: 'AITEST DEPL CV quá hạn cửa hàng',
  ended: 'AITEST DEPL CV cửa hàng đã kết thúc',
  long: 'AITEST DEPL CV hạn xa',
});

function basePayload({ name, from, to, rounds, items, typeId, priorityId, jobtitleIds, extra = {} }) {
  return {
    name,
    status: 0,
    description: `<p>${name} – nội dung test tự động</p>`,
    startDate: from.start,
    endDate: to.end,
    attachments: [],
    approverId: null,
    followerIds: [],
    supporterIds: [ROLES.admin.haraId],
    channels: [],
    jobtitle_Ids: jobtitleIds,
    departmentIds: [STORE.id],
    items,
    typeDeployment: typeId,
    notiEntityItems: [],
    configDepartments: [],
    priorityId,
    approveRounds: rounds,
    ...extra,
  };
}

// Hạn công việc P-STD (test data mục 3): CV1 hôm nay, CV2 +3, CV3/3.1/3.2 +5, CV4–CV6 +6.
// Nếu khoảng lọc mặc định (system_setting) hẹp hơn thì kéo hạn về trong khoảng để công việc hiện ở tab Cần thực hiện.
function stdOffsets(filterTo = 7) {
  const clamp = n => Math.max(0, Math.min(n, filterTo));
  return { cv1: 0, cv2: clamp(3), cv3: clamp(5), store: clamp(6) };
}

function stdItems(filterTo) {
  const canhan = ROLES.canhan.haraId;
  const o = stdOffsets(filterTo);
  return [
    item({ name: TASKS.stage, type: 1 }),
    item({ name: TASKS.cv1, due: vnDay(o.cv1), user: canhan }),
    item({ name: TASKS.cv2, due: vnDay(o.cv2), user: canhan, settings: FILE }),
    item({ name: TASKS.cv3, due: vnDay(o.cv3), user: canhan, settings: PARENT, childs: [
      item({ name: TASKS.cv31, due: vnDay(o.cv3), user: canhan }),
      item({ name: TASKS.cv32, due: vnDay(o.cv3), user: canhan, settings: FILE }),
    ] }),
    item({ name: TASKS.cv4, due: vnDay(o.store), store: true }),
    item({ name: TASKS.cv5, due: vnDay(o.store), store: true, settings: FILE, approve: 2, customApprover: ROLES.duyet1.haraId }),
    item({ name: TASKS.cv6, due: vnDay(o.store), store: true, settings: FILE }),
  ];
}

// ctx: { typeId, priorityId, jobtitleIds, filterTo, extra }
function scenario(kind, name, ctx) {
  const common = { name, typeId: ctx.typeId, priorityId: ctx.priorityId, jobtitleIds: ctx.jobtitleIds, extra: ctx.extra };
  const cv1 = due => item({ name: TASKS.cv1, due, user: ROLES.canhan.haraId });
  const self = [round(1, 'admin')];
  switch (kind) {
    case 'P-STD':
      return basePayload({ ...common, from: vnDay(0), to: vnDay(10), rounds: [round(1, 'duyet1'), round(2, 'admin')], items: stdItems(ctx.filterTo) });
    case 'P-SELF':
    case 'P-READ':
      return basePayload({ ...common, from: vnDay(0), to: vnDay(10), rounds: self, items: [cv1(vnDay(0))] });
    case 'P-2SAME':
      return basePayload({ ...common, from: vnDay(0), to: vnDay(10), rounds: [round(1, 'admin'), round(2, 'admin')], items: [cv1(vnDay(0))] });
    case 'P-PAST':
      return basePayload({ ...common, from: vnDay(-5), to: vnDay(5), rounds: self, items: [
        item({ name: TASKS.past, due: vnDay(-2), user: ROLES.canhan.haraId }),
        item({ name: TASKS.pastStore, due: vnDay(-2), store: true }),
      ] });
    case 'P-ENDED': // cách A: chương trình đã hết hạn ngay khi ban hành
      return basePayload({ ...common, from: vnDay(-5), to: vnDay(-1), rounds: self,
        items: [item({ name: TASKS.ended, due: vnDay(-2), store: true })] });
    case 'P-ENDED-B': // cách B: ban hành bình thường, sau đó Điều chỉnh thời gian kết thúc về hôm nay
      return basePayload({ ...common, from: vnDay(0), to: vnDay(5), rounds: self,
        items: [item({ name: TASKS.ended, due: vnDay(0), store: true })] });
    case 'P-LONG':
      return basePayload({ ...common, from: vnDay(0), to: vnDay(30), rounds: self,
        items: [item({ name: TASKS.long, due: vnDay(20), user: ROLES.canhan.haraId })] });
    default:
      throw new Error(`Kịch bản không biết: ${kind}`);
  }
}

module.exports = { deployApi, deleteSucceeded, isRunName, runNamePattern, vnDay, item, round, scenario, stdItems, stdOffsets, TASKS, QUICK, FILE, PARENT };
