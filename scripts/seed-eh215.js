// Seed 2 môn học AITEST cho EH215 (lịch học trùng giờ) trên staging LnD.
//
// Cách chạy:
//   EH215_RUN=<RUN> node scripts/seed-eh215.js                     -> chỉ in kế hoạch, không đăng nhập, không ghi.
//   EH215_RUN=<RUN> EH215_ALLOW_WRITE=1 node scripts/seed-eh215.js  -> đăng nhập staging và tạo/dùng lại môn.
//   (hoặc thêm cờ --apply thay cho EH215_ALLOW_WRITE=1)
//
// EH215_RUN: 1–12 ký tự chữ/số (khuyến nghị yyyyMMddHHmm như LND_RUN). Tên và mã môn đều chứa nguyên RUN;
// mã có dạng AITEST-<J|K><RUN>, tối đa 20 ký tự theo giới hạn ô "Mã môn học" của LnD.
// Chỉ dùng lại môn khi một dòng duy nhất khớp CHÍNH XÁC cả mã lẫn tên của đúng RUN; nhiều hơn một dòng thì dừng.
// Dòng khớp còn nhãn "Bản nháp"/"Có bản nháp" (lượt trước lỗi trước khi xuất bản) cũng dừng, không tự xoá/xuất bản.
//
// EH215_DATE: đã bỏ. Không tài liệu nào trong repo (docs/, tests/) dùng ngày cho bước seed môn; ngày học chỉ
// cần khi tạo lớp/lịch ở các bước sau, nằm ngoài script này. Nếu còn đặt biến này, script bỏ qua nó.

const SUBJECT_CODE_MAX_LENGTH = 20;
const SUBJECTS = [
  { key: 'M1', letter: 'J', label: 'Mon 01', lesson: 'AITEST EH215 Bài 01' },
  { key: 'M2', letter: 'K', label: 'Mon 02', lesson: 'AITEST EH215 Bài 02' },
];
const SUBJECT_ID = /^[a-f0-9]{24}$/;

function readConfig(env = process.env, argv = process.argv.slice(2)) {
  const run = (env.EH215_RUN || '').trim();
  if (!run) throw new Error('Set EH215_RUN before running.');
  if (!/^[A-Za-z0-9]{1,12}$/.test(run)) {
    throw new Error(`EH215_RUN must be 1-12 letters/digits so the subject code stays <= ${SUBJECT_CODE_MAX_LENGTH} chars.`);
  }
  const allowWrite = env.EH215_ALLOW_WRITE === '1' || argv.includes('--apply');
  return { run, allowWrite, role: env.LND_ROLE || 'default' };
}

function subjectPlan(run) {
  return SUBJECTS.map(({ key, letter, label, lesson }) => {
    const code = `AITEST-${letter}${run}`;
    if (code.length > SUBJECT_CODE_MAX_LENGTH) throw new Error(`Subject code too long: ${code}`);
    return { key, code, name: `AITEST EH215 ${label} ${run}`, lesson };
  });
}

// Nhận href ("/lnd/edit/<id>", "/lnd/manager/detail/<id>", có thể kèm origin) hoặc body của lnd/subject/post.
function subjectIdFromHref(href) {
  let path;
  try {
    path = new URL(href, 'https://placeholder.invalid').pathname;
  } catch {
    path = '';
  }
  const id = /^\/lnd\/(?:edit|manager\/detail)\/([a-f0-9]{24})\/?$/.exec(path)?.[1];
  if (!id) throw new Error(`Cannot parse subject id from href: ${JSON.stringify(href)}`);
  return id;
}

function subjectIdFromResponse(body) {
  const id = body?.data?.lndSubject?.id;
  if (typeof id !== 'string' || !SUBJECT_ID.test(id)) {
    throw new Error(`Cannot parse subject id from lnd/subject/post response: ${JSON.stringify(id)}`);
  }
  return id;
}

// Nhãn cạnh cột Tên ở Quản lý môn học (docs/LND/lnd-module-hoc-tap.md, bảng "Trạng thái môn học"):
// "Bản nháp" = chưa xuất bản lần nào, "Có bản nháp" = đã xuất bản nhưng còn chỉnh sửa chưa tạo phiên bản.
const DRAFT_LABEL = /(?:Có bản nháp|Bản nháp)/i;
const hasDraftLabel = nameCellText => DRAFT_LABEL.test(nameCellText || '');

// rows: [{ code, name, draft, hrefs: [...] }] đọc từ bảng danh sách môn.
// Dòng khớp còn nhãn nháp thì dừng: thường là lượt --apply trước lỗi giữa chừng (đã tự lưu, chưa xuất bản).
// Không tự xoá, không tự xuất bản; người chạy tự xử lý môn đó rồi chạy lại hoặc đổi EH215_RUN.
function decideSubject(rows, { code, name }) {
  const matches = rows.filter(row => row.code === code && row.name === name);
  if (matches.length > 1) {
    throw new Error(`Found ${matches.length} subjects matching code ${code} and name "${name}"; stop and clean up manually.`);
  }
  if (!matches.length) return { action: 'create' };
  if (matches[0].draft) {
    throw new Error(`Subject ${code} "${name}" exists but still has a draft label (likely an interrupted earlier run); `
      + 'not reusing it. Publish or delete it manually, or use a new EH215_RUN.');
  }
  const ids = [...new Set((matches[0].hrefs || []).map(subjectIdFromHref))];
  if (ids.length !== 1) throw new Error(`Subject ${code} row has ${ids.length} distinct subject links; stop.`);
  return { action: 'reuse', id: ids[0] };
}

async function readSubjectRows(page, lnd, name) {
  await lnd.searchSubjects(page, name);
  const main = lnd.main(page);
  const results = main.getByRole('row').filter({ hasText: name });
  const empty = main.getByText('Không tìm thấy môn học nào', { exact: true });
  await results.or(empty).first().waitFor({ state: 'visible', timeout: 30_000 });
  // Cách đọc dòng lặp lại logic của cleanupLeftoverTempSubjects (environments/staging/pages/LND/lnd-pages.js:330-335);
  // sửa một chỗ thì xem lại chỗ kia. Thêm nameCell để nhận nhãn nháp.
  const raw = await results.evaluateAll(trs => trs.map(tr => {
    const cells = tr.querySelectorAll('td');
    const hrefs = [...tr.querySelectorAll('a[href]')]
      .filter(link => /^\/lnd\/(?:edit|manager\/detail)\//.test(link.pathname))
      .map(link => link.href);
    const nameCell = cells[1]?.innerText.trim() || '';
    return { code: cells[0]?.innerText.trim(), name: nameCell.split('\n')[0], nameCell, hrefs };
  }));
  return raw.map(({ nameCell, ...row }) => ({ ...row, draft: hasDraftLabel(nameCell) }));
}

async function createSubject(page, lnd, expect, { code, name, lesson }, run, coverImage) {
  await lnd.openCreateSubject(page);
  const saved = page.waitForResponse(r => r.url().includes('/lnd/subject/post') && r.request().method() === 'POST', { timeout: 30_000 });
  await page.getByRole('textbox', { name: 'Nhập mã môn học' }).fill(code);
  await page.getByRole('textbox', { name: 'Nhập tên môn học' }).fill(name);
  const id = subjectIdFromResponse(await (await saved).json());
  // Chờ form chuyển hẳn sang môn nháp vừa lưu (URL /lnd/edit/<id>, có nút Xóa, Mã còn giữ) thay cho chờ cứng.
  await expect(page).toHaveURL(new RegExp(`/lnd/edit/${id}`));
  await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nhập mã môn học' })).toHaveValue(code);
  await lnd.uploadSubjectCover(page, coverImage);
  await page.getByRole('combobox', { name: 'Chọn hình thức học' }).click();
  await page.getByRole('option', { name: 'Cần mở lớp', exact: true }).click();
  await page.getByRole('textbox', { name: /Editor editing area/ }).first().click();
  await page.keyboard.type(`AITEST EH215 ${run} ${name}`);
  await lnd.continueToContentStep(page);
  await lnd.addTextLesson(page, { name: lesson, content: `AITEST EH215 ${run} - ${lesson}` });
  await lnd.publishSubject(page);
  return id;
}

async function ensureSubject(page, deps, subject, run) {
  const decision = decideSubject(await readSubjectRows(page, deps.lnd, subject.name), subject);
  if (decision.action === 'reuse') {
    console.log('Reusing existing subject:', subject.code, subject.name, 'id:', decision.id);
    return decision.id;
  }
  const id = await createSubject(page, deps.lnd, deps.expect, subject, run, deps.coverImage);
  console.log('Created subject:', subject.code, subject.name, 'id:', id);
  return id;
}

async function main() {
  const config = readConfig();
  const plan = subjectPlan(config.run);
  if (!config.allowWrite) {
    console.log('Dry run (set EH215_ALLOW_WRITE=1 or pass --apply to write). Plan:');
    for (const s of plan) console.log(`  ${s.key}: code=${s.code} name="${s.name}" -> reuse if exactly one exact match, else create`);
    return;
  }
  // Chỉ nạp Playwright và page object khi thực sự ghi, để chế độ in kế hoạch và test không cần trình duyệt.
  const { chromium } = require('playwright');
  const { expect } = require('@playwright/test');
  const { accountForRole } = require('../environments/staging/accounts');
  const { login } = require('../environments/staging/pages/login-page');
  const { SUBJECT_COVER_IMAGE } = require('../fixtures/lnd-data');
  const lnd = require('../environments/staging/pages/LND/lnd-pages');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await login(page, accountForRole(config.role));
    const ids = {};
    for (const subject of plan) {
      ids[subject.key] = await ensureSubject(page, { lnd, expect, coverImage: SUBJECT_COVER_IMAGE }, subject, config.run);
    }
    console.log('Subject IDs:', JSON.stringify(ids));
  } finally {
    await browser.close();
  }
}

module.exports = {
  SUBJECT_CODE_MAX_LENGTH,
  readConfig,
  subjectPlan,
  subjectIdFromHref,
  subjectIdFromResponse,
  decideSubject,
  hasDraftLabel,
  main,
};

if (require.main === module) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
