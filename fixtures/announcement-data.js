const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { parseEnv } = require('node:util');

// Dữ liệu cho bộ test module Thông báo trên staging (docs/ANNOUNCEMENT/test-data-thong-bao.md, dựng 10/12/2026).
// Mọi dữ liệu do test tạo mới có tên "AITEST … <RUN>" (RUN = yyyyMMddHHmm).

const ANN_BASE_URL = (process.env.ANNOUNCEMENT_BASE_URL || 'https://ic.zuizui.io').replace(/\/$/, '');

function runStamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}`;
}

// Đặt ANN_RUN để dùng lại cùng một hậu tố. Không throw lúc nạp module (module được nạp cả khi chỉ --list hoặc
// khi chạy bộ khác cùng project): RUN sai định dạng được báo trong fixture `as` (RUN_ERROR), chỉ ca Thông báo bị lỗi.
const RUN = process.env.ANN_RUN || runStamp();
const RUN_ERROR = /^\d{12}$/.test(RUN) ? null : `ANN_RUN phải có định dạng yyyyMMddHHmm (đang là "${RUN}").`;
// Worker khởi động lại (sau test lỗi) kế thừa env của tiến trình chính: giữ cùng RUN trong một lần chạy.
if (!RUN_ERROR) process.env.ANN_RUN = RUN;

// Nhật ký tồn dư, trạng thái dùng chung và marker lượt chạy nằm trong .aitest-logs (đã gitignore).
const LOG_DIR = resolve(__dirname, '../.aitest-logs');
// Marker do worker ghi khi thực sự chạy ca Thông báo, đặt tên theo PID tiến trình runner (process.ppid của worker).
// globalTeardown chỉ dọn khi thấy marker của chính runner đó (fixtures/announcement-teardown.js).
const runnerMarker = pid => resolve(LOG_DIR, `announcement-runner-${pid}.json`);

const ISSUER = { name: 'HRW_QC', id: 13533 };

// 3 loại cố định. KHÔNG đổi cấu hình.
const TYPES = {
  T1: { id: '6b1a1f84502977744ad4baa5', name: 'AITEST TB 2 vòng duyệt' },
  T2: { id: '6b1a1f84502977744ad4baa6', name: 'AITEST TB 1 vòng tất cả JOB-AITEST-2' },
  T3: { id: '6b1a1f84502977744ad4baa7', name: 'AITEST TB ngưng hoạt động' },
};

// Tài khoản theo vai trò. Mật khẩu chỉ đọc từ biến môi trường / .env.zuizui.local, không ghi ở đây.
// Có thể ghi đè bằng ZUIZUI_ANN_<ROLE>_USERNAME / ZUIZUI_ANN_<ROLE>_PASSWORD / ZUIZUI_ANN_<ROLE>_COMPANY.
const PEOPLE = {
  admin: { name: 'Lâm Ngô Khánh', usernameVar: 'ZUIZUI_USERNAME', passwordVar: 'ZUIZUI_PASSWORD' },
  tao: { name: 'Nguyễn Văn AI Hà', code: 'HRW00946', haraId: 2000001098397, username: 'HRW00946', passwordVar: 'ZUIZUI_AITEST_EMPLOYEE_PASSWORD' },
  d1: { name: 'Nguyễn Văn AI Minh', code: 'HRW00945', haraId: 2000001098396, username: 'HRW00945', passwordVar: 'ZUIZUI_AITEST_PASSWORD' },
  d2: { name: 'Nguyễn Văn AI Vy', code: 'HRW00930', haraId: 2000001098381, username: 'HRW00930', passwordVar: 'ZUIZUI_AITEST_PASSWORD' },
  nhan: { name: 'Nguyễn Văn AI NV-A', code: 'HRW00959', haraId: 2000001098410, username: 'HRW00959', passwordVar: 'ZUIZUI_AITEST_EMPLOYEE_PASSWORD' },
  ngoai: { name: 'Nguyễn Văn AI Tuấn', code: 'HRW00955', haraId: 2000001098406, username: 'HRW00955', passwordVar: 'ZUIZUI_AITEST_EMPLOYEE_PASSWORD' },
  // Không có mật khẩu: chỉ dùng để chọn / đối chiếu.
  cc: { name: 'Nguyễn Văn AI Thảo', code: 'HRW00941', haraId: 2000001098392 },
  d2b: { name: 'Nguyễn Văn AI Long', code: 'HRW00932', haraId: 2000001098383 },
};

let localEnv;
function envValue(key) {
  if (!localEnv) {
    try {
      localEnv = parseEnv(readFileSync(resolve(__dirname, '../.env.zuizui.local'), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      localEnv = {};
    }
  }
  return process.env[key] || localEnv[key];
}

function annAccount(role) {
  const person = PEOPLE[role];
  if (!person || !person.passwordVar) throw new Error(`Vai trò "${role}" không có tài khoản đăng nhập.`);
  const prefix = `ZUIZUI_ANN_${role.toUpperCase()}`;
  return {
    // Staging chọn công ty sau khi đăng nhập; login() mặc định "Tiên Học Lễ" khi không đặt biến nào.
    company: envValue(`${prefix}_COMPANY`) || envValue('ZUIZUI_COMPANY'),
    username: envValue(`${prefix}_USERNAME`) || (person.usernameVar ? envValue(person.usernameVar) : person.username),
    password: envValue(`${prefix}_PASSWORD`) || envValue(person.passwordVar),
  };
}

function missingAnnAccount(role) {
  const account = annAccount(role);
  const person = PEOPLE[role];
  const prefix = `ZUIZUI_ANN_${role.toUpperCase()}`;
  const missing = [];
  if (!account.username) missing.push(`${prefix}_USERNAME hoặc ${person.usernameVar}`);
  if (!account.password) missing.push(`${prefix}_PASSWORD hoặc ${person.passwordVar}`);
  return missing;
}

const title = caseId => `AITEST TB ${RUN} ${caseId}`;
const content = () => `AITEST nội dung ${RUN}`;

module.exports = { ANN_BASE_URL, RUN, RUN_ERROR, LOG_DIR, runnerMarker, runStamp, ISSUER, TYPES, PEOPLE, annAccount, missingAnnAccount, title, content };
