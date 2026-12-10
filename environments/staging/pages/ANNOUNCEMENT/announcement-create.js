const { expect } = require('@playwright/test');
const {
  paths, main, modal, gotoAnnouncement, uiSelect, chooseUiSelect, formGroup, card, actionHeader, targetPicker,
} = require('./announcement-common');
const { isAnnouncementWrite } = require('./announcement-detail');

// Form Tạo thông báo (/announcements/manager/create). Gửi đến / CC chỉ hiện sau khi chọn Loại.
// Các ô không có nhãn ARIA: lấy theo <label> của form-group.
// Cùng bố cục được dùng cho form sửa:
// - Nháp: mở /announcements/manager/created/drafts/detail/{id} là vào thẳng form sửa (tiêu đề = tên thông báo,
//   nút Hủy · Xóa · Xem trước · Lưu nháp · Yêu cầu duyệt).
// - Bị từ chối / Chờ duyệt: bấm "Chỉnh sửa" ở trang chi tiết, form hiện tại chỗ (URL không đổi), nút Hủy · Lưu ·
//   Yêu cầu duyệt; Đơn vị ban hành và Loại chỉ đọc.

function createForm(page) {
  const root = main(page);
  const header = actionHeader(page);
  const field = label => formGroup(root, label);
  const time = card(root, 'Thiết lập thời gian');
  const comment = card(root, 'Tùy chỉnh bình luận');
  const remind = card(root, 'Thiết lập nhắc nhở đọc');
  return {
    root,
    header,
    heading: header.title,
    cancel: header.button('Hủy'),
    preview: header.button('Xem trước'),
    saveDraft: header.button('Lưu nháp'),
    requestApproval: header.button('Yêu cầu duyệt'),
    // Chỉ có ở form sửa.
    save: header.button('Lưu'),
    deleteDraft: header.button('Xóa'),
    breadcrumb: page.getByRole('link', { name: 'Danh sách thông báo', exact: true }),
    field,
    issuer: uiSelect(field('Đơn vị ban hành')),
    type: uiSelect(field('Loại')),
    to: targetPicker(field('Gửi đến')),
    cc: targetPicker(field('CC')),
    // Trước khi chọn loại: "Chọn loại thông báo để hiển thị vòng duyệt"; sau đó: "Vòng duyệt 1: <vị trí>".
    rounds: field('Vòng duyệt'),
    roundsHint: root.getByText('Chọn loại thông báo để hiển thị vòng duyệt', { exact: true }),
    round: n => field('Vòng duyệt').locator('.approved-round-container').filter({ hasText: `Vòng duyệt ${n}:` }),
    title: field('Tiêu đề').locator('input'),
    // CKEditor: vùng soạn thảo có tên "Editor editing area: main…".
    content: root.getByRole('textbox', { name: /Editor editing area/ }),
    toolbar: root.getByRole('toolbar', { name: 'Editor toolbar' }),
    fileInput: field('File đính kèm').locator('input[type="file"]'),
    dropzone: field('File đính kèm').getByText('Click hoặc kéo thả file để upload', { exact: true }),
    attachments: root.locator('.attach-file__list li'),
    time: {
      root: time,
      // Radio name="inputStartedAt": [0] từ khi được duyệt, [1] tùy chỉnh. Tên ARIA của radio tùy chỉnh đổi thành
      // giá trị ngày giờ sau khi chọn, nên lấy theo thứ tự.
      startOnApprove: time.locator('input[name="inputStartedAt"]').nth(0),
      startCustom: time.locator('input[name="inputStartedAt"]').nth(1),
      startPicker: time.locator('.hrv-daterangepicker').first(),
      // Radio name="inputEndedAt": [0] Chưa xác định thời hạn, [1] Vui lòng chọn (ngày giờ).
      endUnlimited: time.locator('input[name="inputEndedAt"]').nth(0),
      endCustom: time.locator('input[name="inputEndedAt"]').nth(1),
      endPicker: time.locator('label.end-date .hrv-daterangepicker'),
    },
    comment: {
      root: comment,
      show: comment.getByRole('radio', { name: 'Hiển thị bình luận, reaction' }),
      hide: comment.getByRole('radio', { name: 'Không hiển thị' }),
    },
    remind: {
      root: remind,
      // Công tắc không nhãn (button.hrv-switch), mô tả "Nhắc tự động" nằm cạnh.
      toggle: remind.locator('button.hrv-switch'),
      label: remind.getByText('Nhắc tự động', { exact: true }),
    },
  };
}

// Mở form sửa nháp (route chi tiết của tab Nháp).
async function openDraftEditForm(page, id) {
  await gotoAnnouncement(page, paths.managerDetail(id, 'created/drafts'));
  const form = createForm(page);
  await expect(form.requestApproval).toBeVisible({ timeout: 20_000 });
  await expect(form.title).not.toHaveValue('', { timeout: 20_000 });
  return form;
}

async function openCreateForm(page) {
  await gotoAnnouncement(page, paths.create);
  const form = createForm(page);
  await expect(form.requestApproval).toBeVisible({ timeout: 20_000 });
  await expect(form.issuer.value).toBeVisible();
  return form;
}

// Chọn Đơn vị ban hành (có ô tìm) rồi Loại. Sau khi chọn Loại chờ Gửi đến xuất hiện.
async function chooseIssuerAndType(page, { issuer, type }) {
  const form = createForm(page);
  await chooseUiSelect(form.issuer, issuer, { search: issuer });
  if (type) {
    await chooseUiSelect(form.type, type);
    await expect(form.field('Gửi đến')).toBeVisible({ timeout: 15_000 });
  }
  return form;
}

async function fillTitleAndContent(page, { title, content }) {
  const form = createForm(page);
  if (title !== undefined) await form.title.fill(title);
  if (content !== undefined) {
    await form.content.click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type(content);
  }
}

async function attachFiles(page, files) {
  await createForm(page).fileInput.setInputFiles(files);
}

// Hộp xác nhận sau khi bấm "Yêu cầu duyệt": "Bạn có chắc chắn muốn gửi yêu cầu duyệt thông báo này?".
function requestApprovalModal(page) {
  const m = modal(page, 'Thông báo', 'Bạn có chắc chắn muốn gửi yêu cầu duyệt');
  return { ...m, cancel: m.button('Hủy'), confirm: m.button('Yêu cầu duyệt') };
}

// Thời gian hết hiệu lực mặc định là "Vui lòng chọn": phải chọn "Chưa xác định thời hạn" hoặc ngày, nếu không
// Lưu nháp/Yêu cầu duyệt báo "Vui lòng chọn thời hạn hết hiệu lực".
async function chooseNoEndDate(page) {
  await createForm(page).time.endUnlimited.check({ force: true });
}

// ---------- GHI (chỉ dùng cho thông báo AITEST) ----------
// Endpoint bắt được 10/12/2026: Lưu nháp = POST im_api/announcements/draft?isRejectStatus=false.
// Trả về response ghi đầu tiên (json.data.id là id thông báo).
async function submitCreateForm(page, action = 'Yêu cầu duyệt') {
  const form = createForm(page);
  const written = page.waitForResponse(isAnnouncementWrite, { timeout: 30_000 });
  if (action === 'Lưu nháp') await form.saveDraft.click();
  else if (action === 'Lưu') await form.save.click();
  else {
    await form.requestApproval.click();
    const confirm = requestApprovalModal(page);
    await expect(confirm.root).toBeVisible();
    await confirm.confirm.click();
  }
  return written;
}

module.exports = {
  createForm,
  openCreateForm,
  openDraftEditForm,
  chooseIssuerAndType,
  fillTitleAndContent,
  attachFiles,
  submitCreateForm,
  requestApprovalModal,
  chooseNoEndDate,
};
