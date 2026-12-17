const { API, programName, RUN } = require('./depl-data');
const { scenario } = require('./depl-api');
const { state } = require('./depl-test');

// Dựng chương trình cho các case cần dữ liệu sẵn (bằng ADMIN, qua API giống form). Case kiểm giao diện tạo/duyệt
// làm bằng UI riêng; ở đây chỉ dựng tiền điều kiện.

async function programContext(api) {
  const cached = state.get('ctx');
  if (cached) return cached;
  const [types, priorities, setting, system] = await Promise.all([api.types(), api.priorities(), api.setting(), api.systemSetting()]);
  return state.set('ctx', {
    typeId: types.find(t => t.name === 'Mua 1 tặng 1').id,
    priorityId: priorities.find(p => p.name === 'Cấp 2').id,
    jobtitleIds: setting.jobtitle_Ids,
    filterFrom: system.defaultFilterTaskEndDateFrom,
    filterTo: system.defaultFilterTaskEndDateTo,
    allowEditResult: system.isAllowEditResultJob,
  });
}

// Tạo nháp theo kịch bản. key: khoá lưu trong state (ví dụ 'std'). Trả về { id, name, payload }.
async function createDraft(api, kind, suffix, key, extra) {
  const ctx = await programContext(api);
  const name = programName(suffix);
  const payload = scenario(kind, name, { ...ctx, extra });
  const r = await api.add(payload);
  const id = r.body?.data?.id;
  if (!id) throw new Error(`Không tạo được nháp ${name}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
  state.addProgram({ run: RUN, key, name, id, scenario: kind, status: 'Nháp' });
  if (key) state.set(key, { id, name, kind });
  return { id, name, payload };
}

// Gửi duyệt nháp (status 1) như nút Tạo: POST checklist/update?isSendNoti=true với toàn bộ dữ liệu.
async function submitDraft(request, id) {
  const program = await (await request.get(`${API}/checklist/getbyid?id=${encodeURIComponent(id)}`)).json();
  const p = program.data;
  if (!p || !String(p.name).startsWith('AITEST DEPL ')) throw new Error(`Không gửi duyệt chương trình ngoài DEPL: ${id}`);
  const body = toPayload(p, { status: 1 });
  const r = await request.post(`${API}/checklist/update?isSendNoti=true&isUpdateViewer=false&`, { data: body });
  return { status: r.status(), body: await r.json().catch(() => ({})) };
}

// Chuyển dữ liệu getbyid về dạng payload add/update.
function toPayload(p, override = {}) {
  const items = (list = []) => list.map(i => ({
    ...(i.id ? { id: i.id } : {}),
    ...(i.itemCode ? { itemCode: i.itemCode } : {}),
    type: i.type, name: i.name, description: i.description, startDate: i.startDate, endDate: i.endDate,
    settings: i.settings, attachmentsSample: i.attachmentsSample || [], attachmentsFile: i.attachmentsFile || [],
    assigns: (i.assigns || []).map(a => (a.assignType === 1
      ? { assignToDepartmentId: a.assignToDepartmentId, assignType: 1 }
      : { assignToUserId: a.assignToUserId, assignType: a.assignType })),
    childs: items(i.childs), storeApproveType: i.storeApproveType, storeCustomApprove: i.storeCustomApprove || [],
    isNotiApprover: !!i.isNotiApprover,
  }));
  return {
    id: p.id, name: p.name, status: p.status, description: p.description, startDate: p.startDate, endDate: p.endDate,
    attachments: p.attachments || [], approverId: null, followerIds: (p.follower || []).map(f => f.userId),
    supporterIds: (p.supporter || []).map(s => s.userId), channels: (p.channels || []).map(c => c.id || c),
    jobtitle_Ids: (p.jobtitles || []).map(j => j.id), departmentIds: p.departmentIds || [], items: items(p.items),
    typeDeployment: p.typeDeployment, notiEntityItems: p.notiEntityItems || [], configDepartments: p.configDepartments || [],
    priorityId: p.priorityId, approveRounds: (p.approveRounds || []).map(r => ({ id: r.id, name: r.name, approverId: r.approverId, userName: r.userName })),
    ...override,
  };
}

// Ban hành ở vòng cuối (người gọi phải là người duyệt vòng cuối).
async function publish(request, id) {
  const r = await request.post(`${API}/checklist/changestatus?id=${encodeURIComponent(id)}&status=3&reason=`);
  return { status: r.status(), body: await r.json().catch(() => ({})) };
}

async function approveRound(request, id, roundId) {
  const r = await request.post(`${API}/checklist/approve?id=${encodeURIComponent(id)}&roundId=${encodeURIComponent(roundId)}`);
  return { status: r.status(), body: await r.json().catch(() => ({})) };
}

// Dựng chương trình 1 vòng ADMIN đã ban hành (P-SELF, P-READ, P-LONG, P-PAST, P-ENDED…).
async function createPublished(adminApi, adminRequest, kind, suffix, key, extra) {
  const draft = await createDraft(adminApi, kind, suffix, key, extra);
  const s = await submitDraft(adminRequest, draft.id);
  if (s.status !== 200 || s.body.error) throw new Error(`Gửi duyệt lỗi ${draft.name}: ${s.status} ${JSON.stringify(s.body).slice(0, 200)}`);
  const p = await publish(adminRequest, draft.id);
  if (p.status !== 200 || p.body.error) throw new Error(`Ban hành lỗi ${draft.name}: ${p.status} ${JSON.stringify(p.body).slice(0, 200)}`);
  state.addProgram({ id: draft.id, status: 'Đã ban hành' });
  return draft;
}

// Id công việc theo tên (đọc chi tiết chương trình).
async function taskIds(api, programId) {
  const p = await api.program(programId);
  const out = {};
  const walk = list => (list || []).forEach(i => { out[i.name] = i.id; walk(i.childs); });
  walk(p.items);
  return out;
}

module.exports = { programContext, createDraft, submitDraft, toPayload, publish, approveRound, createPublished, taskIds };
