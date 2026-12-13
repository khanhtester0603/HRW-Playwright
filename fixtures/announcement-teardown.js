const { existsSync, readFileSync, rmSync } = require('node:fs');
const { resolve } = require('node:path');
const { spawnSync } = require('node:child_process');
const { LOG_DIR, runnerMarker } = require('./announcement-data');

// globalTeardown chạy sau MỌI lệnh `playwright test` (mọi project, mọi bộ: shift, lnd, --list...). Vì vậy chỉ
// làm việc khi chắc chắn chính lượt này có chạy ca Thông báo:
//   1. Có marker .aitest-logs/announcement-runner-<PID runner>.json do worker của CHÍNH runner này ghi (fixture `as`),
//      RUN lấy từ marker chứ không từ biến môi trường; hoặc
//   2. Người chạy đặt tường minh ANN_CLEANUP_RUN trùng ANN_RUN (dọn lại một RUN cụ thể).
// Không thoả điều kiện nào thì không làm gì (không đọc nhật ký, không xoá).
// Mặc định CHỈ BÁO CÁO kế hoạch dọn; đặt ANN_CLEANUP_APPLY=1 để chạy luôn `announcement-cleanup.js <RUN> --apply`.
function runOfThisRunner() {
  const marker = runnerMarker(process.pid);
  if (existsSync(marker)) {
    let run = null;
    try {
      const data = JSON.parse(readFileSync(marker, 'utf8'));
      if (data.runnerPid === process.pid) run = data.run;
    } catch { /* marker hỏng: bỏ qua */ }
    rmSync(marker, { force: true });
    return run;
  }
  const forced = process.env.ANN_CLEANUP_RUN;
  if (forced && forced === process.env.ANN_RUN) return forced;
  return null;
}

module.exports = async () => {
  const run = runOfThisRunner();
  if (!/^\d{12}$/.test(run || '')) return;
  const log = resolve(LOG_DIR, `announcement-${run}.jsonl`);
  if (!existsSync(log)) return;
  const apply = process.env.ANN_CLEANUP_APPLY === '1';
  process.stdout.write(`\n[ANN teardown] RUN ${run}: ${apply ? 'dọn dữ liệu AITEST còn tồn' : 'kế hoạch dọn (chỉ báo cáo, đặt ANN_CLEANUP_APPLY=1 để xoá)'}\n`);
  const args = [resolve(__dirname, 'announcement-cleanup.js'), run, ...(apply ? ['--apply'] : [])];
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ANN_RUN: run } });
  if (result.status) process.stdout.write(`[ANN teardown] còn bản ghi cần kiểm tra thủ công (mã thoát ${result.status})\n`);
};
