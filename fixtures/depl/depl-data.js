const { relative, resolve } = require('node:path');

// Dữ liệu cho bộ test module Triển khai chương trình (DEPL) trên staging, org THL.
// Nguồn: docs/DEPL/test-data-trien-khai-chuong-trinh.md. Mật khẩu chỉ đọc từ .env.zuizui.local.

const DEPL_ORIGIN = 'https://tasks.zuizui.io';
const API = `${DEPL_ORIGIN}/call/ta_api/deployment`;

function runStamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}`;
}

// RUN cố định cho cả lượt: DEPL_RUN nếu có; không thì dùng .depl-run/CURRENT nếu tạo trong 6 giờ qua
// (worker khởi động lại sau lỗi vẫn cùng RUN), còn lại tạo mới. Tên chương trình luôn bắt đầu "AITEST DEPL <RUN>".
function currentRun() {
  if (process.env.DEPL_RUN) return process.env.DEPL_RUN;
  const { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } = require('node:fs');
  const file = resolve(__dirname, '../../.depl-run/CURRENT');
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 6 * 3600 * 1000) return readFileSync(file, 'utf8').trim();
  const run = runStamp();
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, run);
  return run;
}
const RUN = currentRun();
const PREFIX = 'AITEST DEPL ';
const programName = suffix => `${PREFIX}${RUN} ${suffix}`;

// Tài khoản theo vai trò (mục 1 file test data). Username không phải bí mật; mật khẩu lấy theo tên biến.
// Có thể ghi đè bằng ZUIZUI_DEPL_<ROLE>_USERNAME / ZUIZUI_DEPL_<ROLE>_PASSWORD trong .env.zuizui.local.
const ROLES = Object.freeze({
  admin: { username: null, passwordVar: 'ZUIZUI_PASSWORD', haraId: 200000318020, code: 'LNK151515', name: 'Lâm Ngô Khánh' },
  duyet1: { username: 'HRW00930', passwordVar: 'ZUIZUI_AITEST_PASSWORD', haraId: 2000001098381, code: 'HRW00930', name: 'Nguyễn Văn AI Vy' },
  cht: { username: 'HRW00945', passwordVar: 'ZUIZUI_AITEST_PASSWORD', haraId: 2000001098396, code: 'HRW00945', name: 'Nguyễn Văn AI Minh' },
  nvch: { username: 'HRW00946', passwordVar: 'ZUIZUI_AITEST_EMPLOYEE_PASSWORD', haraId: 2000001098397, code: 'HRW00946', name: 'Nguyễn Văn AI Hà' },
  canhan: { username: 'HRW00959', passwordVar: 'ZUIZUI_AITEST_EMPLOYEE_PASSWORD', haraId: 2000001098410, code: 'HRW00959', name: 'Nguyễn Văn AI NV-A' },
  ngoai: { username: 'HRW00955', passwordVar: 'ZUIZUI_AITEST_EMPLOYEE_PASSWORD', haraId: 2000001098406, code: 'HRW00955', name: 'Nguyễn Văn AI Tuấn' },
});

const STORE = Object.freeze({ id: 14208, code: 'DP-AITEST-1' });
const OTHER_STORE = Object.freeze({ id: 14209, code: 'DP-AITEST-2' });
const TYPE_BUY1GET1 = 'Mua 1 tặng 1';
const PRIORITY_2 = 'Cấp 2';
const DELETE_REASON = 'AITEST dọn dữ liệu test';

// Thư mục docs/DEPL (test case, test data, file nhập). Mặc định docs/DEPL trong repo (không theo dõi trong Git);
// đặt DEPL_DOCS_DIR nếu để nơi khác. Fixture kiểm đủ REQUIRED_DOCS trước khi đăng nhập hoặc ghi dữ liệu.
const DOCS_DIR = process.env.DEPL_DOCS_DIR || resolve(__dirname, '../../docs/DEPL');
const DATA_DIR = resolve(DOCS_DIR, 'data');
const TEST_DATA_DOC = resolve(DOCS_DIR, 'test-data-trien-khai-chuong-trinh.md');
const FILES = Object.freeze({
  template: resolve(DATA_DIR, 'Mau_nhap_cong_viec_trien_khai.xlsx'),
  importValid: resolve(DATA_DIR, 'depl-import-hop-le.xlsx'),
  importCsv: resolve(DATA_DIR, 'depl-import-hop-le.csv'),
  importErrors: resolve(DATA_DIR, 'depl-import-loi.xlsx'),
  import500: resolve(DATA_DIR, 'depl-import-500-dong.xlsx'),
  import501: resolve(DATA_DIR, 'depl-import-501-dong.xlsx'),
  importBadHeader: resolve(DATA_DIR, 'depl-import-sai-tieu-de.xlsx'),
  importText: resolve(DATA_DIR, 'depl-import-sai-dinh-dang.txt'),
  resultText: resolve(DATA_DIR, 'aitest_ketqua.txt'),
  resultImage: resolve(DATA_DIR, 'aitest_ketqua.png'),
});

const TEST_CASES_DOC = resolve(DOCS_DIR, 'test-cases-trien-khai-chuong-trinh.md');
const REQUIRED_DOCS = Object.freeze([TEST_DATA_DOC, TEST_CASES_DOC, ...Object.values(FILES)]);

// docs/DEPL là tài liệu nội bộ, không theo dõi trong Git. Trước mọi thao tác ghi (kể cả dọn lượt cũ) phải có đủ file.
function missingDocs(files = REQUIRED_DOCS) {
  const { statSync } = require('node:fs');
  return files.filter(file => {
    try { const stat = statSync(file); return !stat.isFile() || !stat.size; } catch { return true; }
  });
}

function assertDocs(files = REQUIRED_DOCS, dir = DOCS_DIR) {
  const missing = missingDocs(files);
  if (missing.length) {
    throw new Error(`Dừng trước khi ghi staging: thiếu ${missing.length} file tài liệu DEPL trong ${dir} ` +
      `(${missing.map(file => relative(dir, file)).join(', ')}). Đặt DEPL_DOCS_DIR trỏ tới thư mục docs/DEPL đầy đủ.`);
  }
}

module.exports = {
  DEPL_ORIGIN, API, RUN, PREFIX, programName, runStamp, ROLES, STORE, OTHER_STORE,
  TYPE_BUY1GET1, PRIORITY_2, DELETE_REASON, DOCS_DIR, DATA_DIR, TEST_DATA_DOC, TEST_CASES_DOC, FILES,
  REQUIRED_DOCS, missingDocs, assertDocs,
};
