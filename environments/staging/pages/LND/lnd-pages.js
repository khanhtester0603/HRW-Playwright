const { expect } = require('@playwright/test');
const { PROTECTED_SUBJECT_ID, LND_BASE_URL, SUBJECT_CODE_MAX_LENGTH, SUBJECT_COVER_IMAGE, TEMP_SUBJECT } = require('../../../../fixtures/lnd-data');

// Selector của module Học tập (LnD). Giao diện ít nhãn ARIA: tab và nhiều nút chỉ là text/div,
// nên ưu tiên getByRole/getByText theo nhãn và chỉ dùng class khi không có nhãn (đã ghi chú từng chỗ).

const main = page => page.locator('main').first();
const dialog = page => page.getByRole('dialog').last();
const isSubjectPost = response => response.url().includes('/lnd/subject/post') && response.request().method() === 'POST';

// Mở một trang LnD và chờ phần nội dung chính hiển thị. Trang /lnd/report/overview không bao giờ phát sự kiện load,
// nên chỉ chờ domcontentloaded. Lần mở trực tiếp đầu tiên đôi khi trả về trang trắng: tải lại một lần.
async function gotoLnd(page, path) {
  await page.goto(`${LND_BASE_URL}${path}`, { waitUntil: 'domcontentloaded' });
  try {
    await main(page).waitFor({ state: 'visible', timeout: 20_000 });
  } catch {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await main(page).waitFor({ state: 'visible', timeout: 30_000 });
  }
}

async function expectStillInLnd(page) {
  await expect(page, 'Không bị chuyển về trang đăng nhập hoặc trang lỗi').toHaveURL(
    url => url.origin === LND_BASE_URL && url.pathname.startsWith('/lnd'),
  );
}

// Các ô tìm kiếm danh sách dùng placeholder làm tên; chờ bảng tải xong trước khi gõ để không bị ghi đè.
async function searchList(page, placeholder, query) {
  const box = page.getByRole('textbox', { name: placeholder, exact: true });
  await expect(main(page).getByText(/trong số \d+|trống|Không tìm thấy/).first()).toBeVisible({ timeout: 30_000 });
  await box.fill(query);
}

const tableRow = (page, text) => page.getByRole('row').filter({ hasText: text });

// ---------- Quản lý môn học ----------

const SUBJECT_SEARCH = 'Nhập mã, tên môn học để tìm kiếm...';

async function searchSubjects(page, query) {
  await gotoLnd(page, '/lnd/manager/list');
  await searchList(page, SUBJECT_SEARCH, query);
}

// Mở /lnd/create và chờ form khởi tạo xong (ô Người phụ trách đã có giá trị). Nếu gõ Mã/Tên sớm hơn, form bị
// nạp lại sau khi tự lưu và môn nháp bị lưu với Mã/Tên rỗng (đã gặp khi khảo sát).
async function openCreateSubject(page) {
  await gotoLnd(page, '/lnd/create');
  const textboxes = main(page).getByRole('textbox');
  await expect(page.getByRole('textbox', { name: 'Nhập mã môn học' })).toBeVisible();
  await expect(textboxes.nth(2), 'Ô Người phụ trách đã được điền mặc định').toHaveValue(/\S/, { timeout: 30_000 });
}

// Nhập Mã + Tên để hệ thống tự lưu nháp. Trả về id môn mới (từ response lnd/subject/post).
async function createDraftSubject(page, { code, name }) {
  await openCreateSubject(page);
  const saved = page.waitForResponse(isSubjectPost, { timeout: 30_000 });
  await page.getByRole('textbox', { name: 'Nhập mã môn học' }).fill(code);
  await page.getByRole('textbox', { name: 'Nhập tên môn học' }).fill(name);
  const response = await saved;
  const id = (await response.json())?.data?.lndSubject?.id;
  expect(id, 'API lnd/subject/post trả về id môn học').toBeTruthy();
  await expect(page).toHaveURL(new RegExp(`/lnd/edit/${id}`));
  // Nút Xóa xuất hiện khi form đã chuyển sang môn nháp vừa lưu.
  await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nhập mã môn học' }), 'Mã môn học vẫn giữ sau khi tự lưu').toHaveValue(code);
  await expect(page.getByRole('textbox', { name: 'Nhập tên môn học' })).toHaveValue(name);
  return id;
}

async function uploadSubjectCover(page, file = SUBJECT_COVER_IMAGE) {
  const chooser = page.waitForEvent('filechooser');
  await main(page).getByText('Chọn file từ máy tính').first().click();
  await (await chooser).setFiles(file);
  const crop = page.getByRole('dialog').filter({ hasText: 'Chọn vị trí và kích thước hình' });
  await expect(crop).toBeVisible();
  const uploaded = page.waitForResponse(r => r.url().includes('/file/upload') && r.request().method() === 'POST', { timeout: 30_000 });
  await crop.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(crop).toBeHidden();
  expect((await uploaded).ok(), 'Tải ảnh đại diện lên thành công').toBe(true);
  // Ảnh xem trước sau khi tải lên (class image__banner__chosen, không có nhãn ARIA).
  await expect(main(page).locator('img.image__banner__chosen')).toBeVisible();
}

async function fillSubjectGeneralInfo(page, { description = 'AITEST mô tả' } = {}) {
  await uploadSubjectCover(page);
  await page.getByRole('combobox', { name: 'Chọn hình thức học' }).click();
  await page.getByRole('option', { name: 'Tự học', exact: true }).click();
  await main(page).getByRole('textbox', { name: /Editor editing area/ }).first().click();
  await page.keyboard.type(description);
}

async function continueToContentStep(page) {
  const saved = page.waitForResponse(isSubjectPost, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await saved;
  await expect(main(page).getByText('Thêm bài học', { exact: true })).toBeVisible({ timeout: 20_000 });
}

// Dòng bài học/đề thi trong bước Thiết lập nội dung. 4 nút thao tác chỉ là icon có tooltip (class lnd-content-item__btn).
const contentItem = (page, name) => page.locator('.lnd-content-item__group-body').filter({ hasText: name });

async function contentItemActionTooltips(page, name) {
  const item = contentItem(page, name);
  await item.hover();
  const buttons = item.locator('.lnd-content-item__btn');
  const visibleTooltip = async () => (await page.getByRole('tooltip').allInnerTexts()).map(t => t.trim()).filter(Boolean).pop() || '';
  const tips = [];
  for (let i = 0; i < await buttons.count(); i++) {
    const previous = tips.at(-1);
    const button = buttons.nth(i);
    let tooltip;
    await expect.poll(async () => {
      try {
        // Read a delayed tooltip before moving the pointer to retrigger hover.
        if (tooltip !== undefined) {
          tooltip = await visibleTooltip();
          if (tooltip && tooltip !== previous) return true;
          await item.hover({ position: { x: 1, y: 1 }, timeout: 2_000 });
        }
        await button.hover({ timeout: 2_000 });
      } catch (error) {
        if (error.name === 'TimeoutError') return false;
        throw error;
      }
      tooltip = await visibleTooltip();
      return Boolean(tooltip) && tooltip !== previous;
    }, { timeout: 15_000 }).toBe(true);
    tips.push(tooltip);
  }
  return tips;
}

// Thêm bài học loại "Trình soạn thảo". Không bấm tab "File âm thanh" (tạo bài rỗng ngầm, mục 11.8).
// Khi sửa nội dung môn đã xuất bản, "Tạo bài học" chỉ gọi lesson/add mà không lưu tên/nội dung (lỗi khảo sát):
// nếu không thấy lesson/update thì mở lại bài và bấm "Cập nhật bài học".
async function addTextLesson(page, { name, content }) {
  await main(page).getByText('Thêm bài học', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Tên bài học', exact: true }).fill(name);
  await page.getByText('Trình soạn thảo', { exact: true }).click();
  const editor = page.getByRole('textbox', { name: /Editor editing area/ }).last();
  await expect(editor).toBeVisible();
  await editor.click();
  await page.keyboard.type(content);
  const updated = page.waitForResponse(r => r.url().includes('/lnd/lesson/update'), { timeout: 15_000 }).catch(() => null);
  await page.getByRole('button', { name: 'Tạo bài học' }).click();
  await expect(contentItem(page, name)).toBeVisible();
  if (!await updated) {
    const item = contentItem(page, name);
    await item.hover();
    await item.locator('.lnd-content-item__btn').first().click();
    await expect(page.getByRole('button', { name: 'Cập nhật bài học' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Tên bài học', exact: true })).toHaveValue(name);
    const retry = page.waitForResponse(r => r.url().includes('/lnd/lesson/update'), { timeout: 15_000 });
    await page.getByRole('button', { name: 'Cập nhật bài học' }).click();
    await retry;
    await expect(contentItem(page, name)).toBeVisible();
  }
}

// "Thêm câu hỏi" lần đầu sau khi sửa một câu chỉ thu gọn câu đó, cần bấm lại để mở menu loại câu hỏi.
async function addQuestionOfType(page, type) {
  const option = page.getByText(type, { exact: true });
  for (let attempt = 0; attempt < 3 && !await option.isVisible(); attempt++) {
    await page.getByText('Thêm câu hỏi', { exact: true }).click();
    if (await option.waitFor({ state: 'visible', timeout: 1_000 }).then(() => true, () => false)) break;
  }
  await option.click();
}

async function addTrueFalseQuestion(page, { text, correct }) {
  await addQuestionOfType(page, 'Đúng/Sai');
  await page.getByRole('textbox', { name: 'Câu hỏi * Điểm *' }).last().fill(text);
  // Chỉ câu đang sửa hiển thị radio: thứ tự A. Đúng, B. Sai.
  const radios = page.getByRole('radio');
  await expect(radios).toHaveCount(2);
  await radios.nth(correct === 'Đúng' ? 0 : 1).check({ force: true });
}

async function enableAutoPoint(page) {
  // Công tắc không có nhãn ARIA; nằm cạnh chữ "Chia điểm tự động".
  await page.locator('.lnd-box-info__autoPoint .hrv-switch').click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Bật tính năng chia điểm tự động' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(confirm).toBeHidden();
}

const examConfigRow = (page, label) => page.locator('.lnd-exam_setting_row').filter({ hasText: label });

async function enableRetake(page, { score, times }) {
  await examConfigRow(page, 'Cho phép thi lại').locator('.hrv-switch').click();
  const fields = page.locator('.lnd-exam-config__body').getByRole('spinbutton');
  await expect(fields).toHaveCount(2);
  if (score !== undefined) await fields.nth(0).fill(String(score));
  await fields.nth(1).fill(String(times));
}

// Đề thi trong môn: 2 câu Đúng/Sai, chia điểm tự động, cho phép thi lại. Trả về văn bản bảng điểm bên trái.
async function addSubjectExam(page, { name, minutes, questions, retakeScore, retakeTimes }) {
  await main(page).getByText('Thêm đề thi', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Tên đề thi', exact: true }).fill(name);
  await page.getByRole('textbox', { name: '_', exact: true }).fill(String(minutes));
  for (const question of questions) await addTrueFalseQuestion(page, question);
  await enableAutoPoint(page);
  await enableRetake(page, { score: retakeScore, times: retakeTimes });
  const summary = (await page.locator('.lnd-box-info__autoPoint').locator('xpath=..').innerText()).replace(/\s+/g, ' ');
  await page.getByRole('button', { name: 'Tạo đề thi', exact: true }).click();
  await expect(contentItem(page, name)).toBeVisible({ timeout: 30_000 });
  return summary;
}

async function setMinimumScore(page, score) {
  const input = main(page).getByRole('spinbutton');
  // Chỉ fill có thể hiện số trên ô nhưng form vẫn báo thiếu điểm khi xuất bản.
  await input.click();
  await input.selectText();
  await input.press('Backspace');
  const [saved] = await Promise.all([
    page.waitForResponse(response => {
      if (!isSubjectPost(response)) return false;
      const payload = response.request().postDataJSON();
      return !payload.isPublish && String(payload.lndSubjectContent?.passingScore) === String(score);
    }, { timeout: 20_000 }),
    (async () => {
      await input.pressSequentially(String(score));
      await input.press('Tab');
    })(),
  ]);
  expect(saved.ok(), 'Tự lưu điểm tối thiểu').toBe(true);
  await saved.finished();
  await expect(input).toHaveValue(String(score));
  await expect(main(page).getByText('Vui lòng nhập điểm đạt môn học', { exact: true })).toHaveCount(0);
}

async function publishSubject(page) {
  // Bấm Xuất bản lúc môn đang tự lưu đôi khi không xuất bản được (vẫn ở /lnd/edit) và nút bị khoá luôn
  // cho tới khi tải lại trang. Khi đó tải lại màn nội dung rồi thử thêm một lần.
  const publish = page.getByRole('button', { name: 'Xuất bản', exact: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) {
      const id = page.url().match(/\/lnd\/edit\/([0-9a-f]{24})/)?.[1];
      await gotoLnd(page, `/lnd/edit/${id}?tab=2`);
      await expect(page.getByText('Thêm bài học', { exact: true })).toBeVisible({ timeout: 20_000 });
    }
    await expect(publish).toBeEnabled({ timeout: 20_000 });
    await publish.click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận xuất bản môn học' });
    await expect(confirm).toBeVisible();
    const saved = page.waitForResponse(isSubjectPost, { timeout: 30_000 });
    await confirm.getByRole('button', { name: 'Xuất bản', exact: true }).click();
    await saved;
    if (await page.waitForURL(/\/lnd\/manager\/list/, { timeout: 15_000 }).then(() => true, () => false)) return;
  }
  await expect(page).toHaveURL(/\/lnd\/manager\/list/);
}

// Xoá môn đã xuất bản từ trang chi tiết: "⋯" → "Xóa môn học" → "Xác nhận xóa" → "Xóa".
// Chỉ thực hiện được khi môn chưa phát sinh lượt học.
async function deletePublishedSubject(page, id, expected) {
  const path = `/lnd/manager/detail/${id}`;
  await gotoLnd(page, path);
  if (expected) {
    if (!isSubjectPage(page, expected.origin, path)) return false;
    const name = main(page).getByText(expected.name, { exact: true });
    const matches = await expect(name).toBeVisible({ timeout: 5_000 }).then(() => true, () => false);
    if (!matches) return false;
  }
  await expect(subjectStatusText(page)).toBeVisible({ timeout: 20_000 });
  if (expected && !isSubjectPage(page, expected.origin, path)) return false;
  await openSubjectMoreMenu(page);
  await page.getByText('Xóa môn học', { exact: true }).filter({ visible: true }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận xóa' });
  await expect(confirm).toBeVisible();
  if (expected && !isSubjectPage(page, expected.origin, path)) return false;
  const deleted = page.waitForResponse(r => r.url().includes(`/lnd/subject/delete?id=${id}`), { timeout: 30_000 });
  await confirm.getByRole('button', { name: /^(Xóa|Xoá)$/ }).click();
  expect((await deleted).ok(), 'API xoá môn học thành công').toBe(true);
  // Sau khi xoá, app tự chuyển trang: chờ xong để lệnh goto kế tiếp không bị chen ngang.
  await expect(confirm).toBeHidden({ timeout: 15_000 });
  await page.waitForURL(url => !url.pathname.includes(`/lnd/manager/detail/${id}`), { timeout: 15_000 });
  return true;
}

// Xoá môn nháp bằng nút "Xóa" ở /lnd/edit/:id (chỉ có khi môn chưa phát sinh lượt học).
async function deleteDraftSubject(page, id, expected) {
  const path = `/lnd/edit/${id}`;
  await gotoLnd(page, path);
  if (expected && !isSubjectPage(page, expected.origin, path)) return false;
  const code = page.getByRole('textbox', { name: 'Nhập mã môn học' });
  if (expected) {
    const name = page.getByRole('textbox', { name: 'Nhập tên môn học' });
    const matches = await Promise.all([
      expect(code).toHaveValue(expected.code, { timeout: 5_000 }),
      expect(name).toHaveValue(expected.name, { timeout: 5_000 }),
    ]).then(() => true, () => false);
    if (!matches || !isSubjectPage(page, expected.origin, path)) return false;
  } else {
    await expect(code).toBeVisible();
  }
  await page.getByRole('button', { name: 'Xóa', exact: true }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận xoá môn học' });
  await expect(confirm).toBeVisible();
  if (expected && !isSubjectPage(page, expected.origin, path)) return false;
  const deleted = page.waitForResponse(r => r.url().includes(`/lnd/subject/delete?id=${id}`), { timeout: 30_000 });
  await confirm.getByRole('button', { name: 'Đồng ý' }).click();
  expect((await deleted).ok(), 'API xoá môn học thành công').toBe(true);
  return true;
}

function isSubjectPage(page, origin, path) {
  const url = new URL(page.url());
  return url.origin === origin && url.pathname === path;
}

// Chỉ dọn các ID đã xác minh thuộc môi trường và RUN được chỉ định.
async function cleanupLeftoverTempSubjects(page) {
  const run = process.env.LND_RUN;
  const origin = process.env.LND_TEMP_SUBJECT_CLEANUP_ORIGIN;
  const ids = (process.env.LND_TEMP_SUBJECT_CLEANUP_IDS || '').split(',').map(id => id.trim());
  if (!/^\d{12}$/.test(run || '') || origin !== LND_BASE_URL || new URL(origin).origin !== origin ||
      ids.some(id => !/^[a-f0-9]{24}$/.test(id))) return [];
  const allowedIds = new Set(ids);
  allowedIds.delete(PROTECTED_SUBJECT_ID);
  if (!allowedIds.size) return [];

  const path = '/lnd/manager/list';
  const name = TEMP_SUBJECT.name;
  await gotoLnd(page, path);
  if (!isSubjectPage(page, origin, path)) return [];
  await searchList(page, SUBJECT_SEARCH, name);

  const paths = [...allowedIds].flatMap(id => [`/lnd/edit/${id}`, `/lnd/manager/detail/${id}`]);
  const links = paths.flatMap(path => [`a[href="${path}"]`, `a[href="${origin}${path}"]`]).join(', ');
  const candidates = main(page).getByRole('row')
    .filter({ has: page.getByText(name, { exact: true }) })
    .filter({ has: page.locator(links) });
  const empty = main(page).getByText('Không tìm thấy môn học nào', { exact: true });
  try {
    await candidates.or(empty).first().waitFor({ state: 'visible', timeout: 10_000 });
  } catch (error) {
    if (error.name === 'TimeoutError') return [];
    throw error;
  }
  if (!isSubjectPage(page, origin, path)) return [];

  const rows = await candidates.evaluateAll(trs => trs.map(tr => {
    const cells = tr.querySelectorAll('td');
    const matches = [...tr.querySelectorAll('a[href]')]
      .filter(link => /^\/lnd\/(?:edit|manager\/detail)\//.test(link.pathname))
      .map(link => link.href);
    return { code: cells[0]?.innerText.trim(), name: cells[1]?.innerText.trim().split('\n')[0], matches };
  }));
  const draftCodes = new Set(['T', 'U', 'V', 'C'].map(TEMP_SUBJECT.code));
  draftCodes.add(`AITEST-MH-TMP-${run}`.slice(0, SUBJECT_CODE_MAX_LENGTH));
  const removed = [];
  for (const row of rows) {
    const [href] = row.matches;
    if (row.name !== name || row.matches.length !== 1) continue;
    if (rows.some(other => other !== row && other.matches.includes(href))) continue;
    const url = new URL(href);
    const match = /^\/lnd\/(edit|manager\/detail)\/([a-f0-9]{24})$/.exec(url.pathname);
    if (url.origin !== origin || url.search || url.hash || !match || !allowedIds.has(match[2])) continue;
    const [, view, id] = match;
    const expected = { origin, name, code: row.code };
    const draft = view === 'edit';
    if (draft ? !draftCodes.has(row.code) : row.code !== TEMP_SUBJECT.code('C')) continue;
    allowedIds.delete(id);
    const deleted = draft ? await deleteDraftSubject(page, id, expected) : await deletePublishedSubject(page, id, expected);
    if (deleted) removed.push(row.code);
  }
  return removed;
}

// ---------- Trang chi tiết môn (/lnd/manager/detail/:id) ----------

async function openSubjectMoreMenu(page) {
  // Nút "⋯" không có nhãn ARIA (class btn-more).
  await page.locator('.btn-more').click();
}

async function readVersionHistory(page) {
  await openSubjectMoreMenu(page);
  await page.getByText('Xem lịch sử phiên bản', { exact: true }).click();
  const history = page.getByRole('dialog').filter({ hasText: 'Lịch sử phiên bản' });
  await expect(history.getByText(/Ngày xuất bản/).first()).toBeVisible();
  const text = await history.innerText();
  await history.getByRole('button', { name: 'Đóng' }).click();
  return text;
}

const subjectStatusText = page => page.getByText(/^Trạng thái: (Hiển thị|Ẩn)$/);

async function hideSubject(page, subjectId) {
  await gotoLnd(page, `/lnd/manager/detail/${subjectId}`);
  await expect(subjectStatusText(page)).toBeVisible();
  if ((await subjectStatusText(page).innerText()).includes('Ẩn')) return false;
  await subjectStatusText(page).locator('xpath=..').locator('.hrv-switch').click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận Ẩn môn học' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Ẩn', exact: true }).click();
  await expect(subjectStatusText(page)).toHaveText('Trạng thái: Ẩn');
  return true;
}

// ---------- Chọn nhân viên (ô Người phụ trách / Học viên) ----------

// Ô chọn nhân viên mở popover "Tìm kiếm gần nhất"; gõ mã nhân viên rồi chọn dòng có mã đó.
async function pickEmployee(page, opener, employeeCode) {
  const searched = page.waitForResponse(r => r.url().includes('/colleague/search') && r.url().includes(employeeCode), { timeout: 30_000 });
  await opener.click();
  await expect(page.locator('.hrv-popover:visible')).toBeVisible();
  await page.keyboard.type(employeeCode, { delay: 30 });
  await searched;
  const item = page.locator('.hrv-popover:visible').getByText(employeeCode);
  // Popover đôi khi đóng trong lúc tìm: bấm lại ô để mở danh sách kết quả.
  if (!await item.waitFor({ state: 'visible', timeout: 1_000 }).then(() => true, () => false)) {
    await opener.click();
  }
  await expect(item).toHaveCount(1, { timeout: 15_000 });
  await item.click();
}

// ---------- Quản lý chứng nhận (/lnd/certificate) ----------

const certificateRow = (page, name) => page.getByRole('row').filter({ has: page.getByRole('cell').first().getByText(name, { exact: true }) });

// Xoá chứng nhận theo tên: menu "⋯" ở cột cuối (không có nhãn ARIA, class button-action) → "Xóa" → hộp "Xóa chứng nhận" → "Xoá".
async function deleteCertificate(page, name) {
  const row = certificateRow(page, name);
  await row.hover();
  await row.getByRole('cell').last().locator('.button-action').click();
  await page.getByText('Xóa', { exact: true }).filter({ visible: true }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Xóa chứng nhận' });
  await expect(confirm).toContainText(name);
  const deleted = page.waitForResponse(r => r.url().includes('/lnd/certification/delete/'), { timeout: 30_000 });
  await confirm.getByRole('button', { name: /^(Xóa|Xoá)$/ }).click();
  expect((await deleted).ok(), 'API xoá chứng nhận thành công').toBe(true);
  await expect(row).toHaveCount(0);
}

// Dọn chứng nhận AITEST tạm còn sót (tên khớp mẫu) ở trang đầu danh sách. Trả về danh sách tên đã xoá.
async function cleanupLeftoverCertificates(page, pattern) {
  await gotoLnd(page, '/lnd/certificate');
  await expect(page.getByRole('row').nth(1)).toBeVisible({ timeout: 20_000 });
  const names = (await page.getByRole('row').evaluateAll(trs => trs.map(tr => tr.querySelector('td')?.innerText.trim() || '')))
    .filter(name => pattern.test(name));
  for (const name of names) await deleteCertificate(page, name);
  return names;
}

// Số sao trong bảng Quản lý đánh giá: mỗi sao là một svg ở cột thứ 3.
async function ratingStars(row) {
  return row.getByRole('cell').nth(2).locator('svg').count();
}

module.exports = {
  main,
  dialog,
  gotoLnd,
  expectStillInLnd,
  searchList,
  tableRow,
  SUBJECT_SEARCH,
  searchSubjects,
  openCreateSubject,
  createDraftSubject,
  deletePublishedSubject,
  uploadSubjectCover,
  fillSubjectGeneralInfo,
  continueToContentStep,
  contentItem,
  contentItemActionTooltips,
  addTextLesson,
  addQuestionOfType,
  addTrueFalseQuestion,
  enableAutoPoint,
  examConfigRow,
  enableRetake,
  addSubjectExam,
  setMinimumScore,
  publishSubject,
  deleteDraftSubject,
  cleanupLeftoverTempSubjects,
  openSubjectMoreMenu,
  readVersionHistory,
  subjectStatusText,
  hideSubject,
  pickEmployee,
  certificateRow,
  deleteCertificate,
  cleanupLeftoverCertificates,
  ratingStars,
};
