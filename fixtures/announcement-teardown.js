const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

// globalTeardown: sau mỗi lượt có chạy spec Thông báo, in kế hoạch dọn dữ liệu AITEST còn tồn của lượt đó
// (mặc định CHỈ BÁO CÁO, không xoá). Đặt ANN_CLEANUP_APPLY=1 để chạy luôn `announcement-cleanup.js <RUN> --apply`.
// Không có spec Thông báo trong lượt (không có ANN_RUN hoặc không có nhật ký) thì không làm gì.
module.exports = async () => {
  const run = process.env.ANN_RUN;
  if (!/^\d{12}$/.test(run || '')) return;
  const log = resolve(__dirname, `../.aitest-logs/announcement-${run}.jsonl`);
  if (!existsSync(log)) return;
  const apply = process.env.ANN_CLEANUP_APPLY === '1';
  process.stdout.write(`\n[ANN teardown] RUN ${run}: ${apply ? 'dọn dữ liệu AITEST còn tồn' : 'kế hoạch dọn (chỉ báo cáo, đặt ANN_CLEANUP_APPLY=1 để xoá)'}\n`);
  const args = [resolve(__dirname, 'announcement-cleanup.js'), run, ...(apply ? ['--apply'] : [])];
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env: process.env });
  if (result.status) process.stdout.write(`[ANN teardown] còn bản ghi cần kiểm tra thủ công (mã thoát ${result.status})\n`);
};
