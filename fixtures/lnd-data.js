const { resolve } = require('node:path');

// Dữ liệu cho bộ test module Học tập (LnD) trên staging.
// Mọi dữ liệu do test tạo mới đều có tiền tố AITEST và hậu tố RUN (yyyyMMddHHmm).

const LND_BASE_URL = (process.env.LND_BASE_URL || 'https://ic.zuizui.io').replace(/\/$/, '');

// Mã nhân viên của tài khoản admin dùng để đăng nhập (vừa là người phụ trách vừa là học viên).
const ADMIN_EMPLOYEE_CODE = process.env.ADMIN_EMPLOYEE_CODE || 'LNK151515';

function runStamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}`;
}

// Đặt LND_RUN để dùng lại cùng một hậu tố (ví dụ khi chạy lại một bước của luồng E2E).
const RUN = process.env.LND_RUN || runStamp();

// Ảnh đại diện môn học: .png đúng kích thước 352 x 198.
const SUBJECT_COVER_IMAGE = resolve(__dirname, 'lnd/subject-cover-352x198.png');

// A1. Dữ liệu AITEST cố định trên staging, chỉ dùng cho case đọc. KHÔNG sửa.
const FIXED = Object.freeze({
  subject: Object.freeze({
    id: '6b137828d353dd20cdacd8d9',
    code: 'AITEST-MH-01',
    name: 'AITEST Môn học 01',
    status: 'Ẩn',
    versions: Object.freeze(['05/12/2026 09:45', '05/12/2026 09:51']),
    lessons: Object.freeze(['AITEST Bài 1 - Văn bản', 'AITEST Bài 2 - PDF', 'AITEST Bài 3 - Video link (v2)']),
    exam: 'AITEST Đề trong môn 01',
    minScore: '50',
  }),
  learningTurn: Object.freeze({
    id: '6b137ba57765e72de23ea4ad',
    status: 'Đã hoàn thành',
    result: 'Đạt',
    score: '100',
  }),
  rating: Object.freeze({
    content: 'AITEST đánh giá thử nghiệm',
    stars: 4,
    type: 'Đánh giá môn học',
  }),
  exam: Object.freeze({
    name: 'AITEST Đề thi 01',
    code: 'AITEST DT',
  }),
});

// Ô "Mã môn học" chỉ nhận tối đa 20 ký tự, nên không dùng được AITEST-MH-TMP-<RUN> (26 ký tự).
// Mã rút gọn: AITEST-<chữ cái><RUN> = 20 ký tự. T/U/V: môn nháp tạm W-01/W-02/W-03, E: môn E2E.
const SUBJECT_CODE_MAX_LENGTH = 20;
const subjectCode = (letter, run = RUN) => `AITEST-${letter}${run}`;

const TEMP_SUBJECT = Object.freeze({
  code: letter => subjectCode(letter),
  name: `AITEST Môn tạm ${RUN}`,
  // Nhận diện môn nháp tạm còn sót để dọn: mã rút gọn hoặc mã cũ AITEST-MH-TMP-* (đã bị cắt còn 20 ký tự).
  leftoverCode: /^(AITEST-[TUVC]\d{12}|AITEST-MH-TMP-\d*)$/,
  leftoverName: /^AITEST Môn tạm \d{12}$/,
});

const E2E = Object.freeze({
  subjectCode: subjectCode('E'),
  subjectName: `AITEST Môn E2E ${RUN}`,
  lesson1: 'AITEST Bài 1',
  lesson1Content: 'AITEST nội dung bài 1',
  lesson2: 'AITEST Bài 2',
  lesson2Content: 'AITEST nội dung bài 2',
  exam: `AITEST Đề trong môn ${RUN}`,
  ratingComment: `AITEST đánh giá E2E ${RUN}`,
  versionNote: `AITEST v2 ${RUN}`,
});

// Đáp án đề thi trong môn: câu 1 Đúng, câu 2 Sai.
const EXAM_QUESTIONS = Object.freeze([
  Object.freeze({ text: 'AITEST câu 1: chọn Đúng', correct: 'Đúng', wrong: 'Sai' }),
  Object.freeze({ text: 'AITEST câu 2: chọn Sai', correct: 'Sai', wrong: 'Đúng' }),
]);

module.exports = {
  LND_BASE_URL,
  ADMIN_EMPLOYEE_CODE,
  RUN,
  runStamp,
  SUBJECT_COVER_IMAGE,
  FIXED,
  SUBJECT_CODE_MAX_LENGTH,
  TEMP_SUBJECT,
  E2E,
  EXAM_QUESTIONS,
  CERTIFICATE_NAME: `AITEST Chứng nhận ${RUN}`,
  CERTIFICATE_LEFTOVER_NAME: /^AITEST Chứng nhận \d{12}$/,
  DRAFT_EXAM_NAME: `AITEST Đề tạm ${RUN}`,
  DRAFT_EXAM_CODE: 'AITESTTMP',
};
