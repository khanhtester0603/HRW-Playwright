const { existsSync, readFileSync, readdirSync, lstatSync, rmSync } = require('node:fs');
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

// Marker của runner bị kill (không tới được teardown) còn lại trong .aitest-logs. Mỗi lượt teardown dọn marker
// announcement-runner-<PID>.json của runner KHÁC khi PID đó không còn sống, hoặc marker cũ hơn 24 giờ (PID có thể
// đã bị hệ điều hành cấp lại cho tiến trình khác). Chỉ xét đúng tên file marker; không đụng nhật ký/state khác.
// Marker của chính runner này do runOfThisRunner() xử lý.
const MARKER_NAME = /^announcement-runner-(\d+)\.json$/;
const MARKER_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM'; // tồn tại nhưng thuộc người dùng khác
  }
}

function sweepStaleMarkers(now = Date.now()) {
  let names;
  try {
    names = readdirSync(LOG_DIR);
  } catch {
    return; // chưa có .aitest-logs
  }
  for (const name of names) {
    const match = MARKER_NAME.exec(name);
    if (!match) continue;
    const pid = Number(match[1]);
    if (pid === process.pid) continue;
    const file = runnerMarker(pid);
    try {
      const stat = lstatSync(file);
      if (!stat.isFile()) continue;
      if (!pidAlive(pid) || now - stat.mtimeMs > MARKER_MAX_AGE_MS) rmSync(file, { force: true });
    } catch { /* file vừa bị xoá hoặc không đọc được: bỏ qua */ }
  }
}

const teardown = async () => {
  sweepStaleMarkers();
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

module.exports = teardown;
module.exports.sweepStaleMarkers = sweepStaleMarkers;
