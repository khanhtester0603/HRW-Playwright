const { PREFIX } = require('./depl-data');

// Dọn dữ liệu DEPL. `cleaned: true` chỉ ghi sau khi api.remove xác nhận (đã xoá và đọc lại không còn,
// hoặc server xác nhận không còn). Phản hồi lỗi hoặc không xác định: không ghi cleaned.

// Chương trình trong state của lượt. Thử hết danh sách, trả các id lỗi để test dừng sau khi ghi log.
async function cleanStatePrograms({ api, programs, run, addProgram }) {
  const log = [];
  const failed = [];
  for (const p of programs) {
    if (p.cleaned || !p.id) continue;
    // Chương trình của lượt này phải đúng mã lượt (QA1 không khớp QA12).
    // Bản nháp không tên và chương trình của lượt cũ (run khác) giữ quy tắc riêng.
    const ownRun = !p.run || p.run === run;
    try {
      const r = await api.remove(p.id, { allowUnnamed: !!p.unnamed || /không tên/.test(p.name || ''), ...(ownRun && { run }) });
      if (r?.confirmed !== true) throw new Error('chưa xác nhận đã xoá');
      addProgram({ id: p.id, cleaned: true, status: `${p.status || ''} → đã xoá khi dọn` });
      log.push(`${p.id} ${r.skipped ?? r.status} đã xoá`);
    } catch (e) {
      addProgram({ id: p.id, cleaned: false });
      failed.push(p.id);
      log.push(`${p.id} lỗi: ${String(e.message).slice(0, 160)}`);
    }
  }
  return { log, failed };
}

// Còn sót theo tên của lượt (ví dụ bản nháp trùng do lưu nháp 2 lần ở B02). Lỗi thì ném ngay.
async function sweepRun({ api, run, addProgram, pageSize = 200 }) {
  const log = [];
  for (const p of await api.runPrograms(run, pageSize)) {
    const r = await api.remove(p.id, { run });
    if (r?.confirmed !== true) throw new Error(`Dừng: chưa xác nhận đã xoá ${p.id}`);
    addProgram({ id: p.id, name: p.name, status: 'Sót theo tên → đã xoá khi dọn', cleaned: true });
    log.push(`sót ${p.id} → ${r.skipped ?? r.status}`);
  }
  return log;
}

// Lượt cũ (test data mục 5.6): mã lượt 12 chữ số (runStamp) cũ hơn 1 ngày, khác lượt hiện tại.
function oldRuns(programs, run, now = Date.now()) {
  return programs.map(p => {
    const m = String(p.name).match(/^AITEST DEPL (\d{12})(?: |$)/);
    if (!m || m[1] === run) return null;
    const t = Date.UTC(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6, 8), +m[1].slice(8, 10) - 7, +m[1].slice(10, 12));
    return now - t > 24 * 3600 * 1000 ? { ...p, oldRun: m[1] } : null;
  }).filter(Boolean);
}

// Xoá với đúng mã lượt cũ để đọc lại tên ngay trước khi xoá. Lỗi thì ném ngay.
async function cleanOldRuns({ api, run, addProgram, now = Date.now() }) {
  const notes = [];
  for (const p of oldRuns(await api.paging(PREFIX), run, now)) {
    const r = await api.remove(p.id, { run: p.oldRun });
    if (r?.confirmed !== true) throw new Error(`Dừng: chưa xác nhận đã xoá ${p.id}`);
    addProgram({ run: 'cũ', name: p.name, id: p.id, status: `xoá khi dọn lượt cũ (${r.skipped ?? r.status})`, cleaned: true });
    notes.push(`Dọn lượt cũ: ${p.name} (${p.id}) → ${r.skipped ?? r.status}`);
  }
  return notes;
}

module.exports = { cleanStatePrograms, sweepRun, oldRuns, cleanOldRuns };
