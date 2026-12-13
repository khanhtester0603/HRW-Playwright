const { expect } = require('@playwright/test');
const {
  paths, exactText, button, main, gotoAnnouncement, card, modal, actionHeader,
} = require('./announcement-common');

// Trang chi tiết thông báo: góc nhìn người nhận (/announcements/list/{tab}/detail/{id}) và quản lý
// (/announcements/manager/{tab}/detail/{id}). Bảng thông tin là <table> với ô nhãn có dấu ":" ("Đơn vị ban hành:").

const isDetailPost = (id, managerView) => response => response.request().method() === 'POST'
  && response.url().includes(`/im_api/announcements/${id}?isManagerView=${managerView}`);

// Lưu ý: API isManagerView=false có thể ghi nhận "đã đọc" cho tài khoản đang đăng nhập (tài liệu mục 4.1).
async function gotoRecipientDetail(page, id, tab = 'all') {
  const loaded = page.waitForResponse(isDetailPost(id, false), { timeout: 30_000 });
  await gotoAnnouncement(page, paths.recipientDetail(id, tab));
  await loaded;
  await expect(detailPage(page).header.title).toContainText(/TB-\d+/, { timeout: 20_000 });
}

// Thống kê nạp riêng (GET …/receiver/get_all_total) và hiện 0 trong lúc chờ: đợi response này (nếu có, chỉ khi đã duyệt).
async function gotoManagerDetail(page, id, tab = 'all') {
  const loaded = page.waitForResponse(isDetailPost(id, true), { timeout: 30_000 });
  const stats = page.waitForResponse(r => r.url().includes(`/announcements/${id}/receiver/get_all_total`), { timeout: 15_000 }).catch(() => null);
  await gotoAnnouncement(page, paths.managerDetail(id, tab));
  await loaded;
  await expect(detailPage(page).header.title).toContainText(/TB-\d+/, { timeout: 20_000 });
  await expect(detailPage(page).history.root).toBeVisible({ timeout: 20_000 });
  if (await detailPage(page).stats.root.count()) {
    await stats;
    await expect(detailPage(page).stats.receivers).toBeVisible();
  }
}

// Dòng thông tin theo nhãn (không kèm dấu ":"). Nhãn thực tế: Đơn vị ban hành, Loại thông báo, Thời gian hiệu lực,
// Vòng duyệt, "người tạo" (chữ thường), Người nhận, CC (không có dấu ":").
function infoRow(scope, label) {
  return scope.locator('.ui-table-information tr').filter({
    has: scope.page().locator('td:first-child').filter({ hasText: new RegExp(`^\\s*${label}:?\\s*$`, 'i') }),
  }).first();
}

function infoValue(scope, label) {
  return infoRow(scope, label).locator(':scope > td').nth(1);
}

// Vòng duyệt #n trong bảng Vòng duyệt: trạng thái (Đang chờ duyệt / Đã duyệt / Đã từ chối), vị trí, người duyệt, thời gian.
function approvalRound(page, n) {
  const rounds = infoValue(main(page), 'Vòng duyệt');
  const head = rounds.locator('tr').filter({ has: page.locator('td').filter({ hasText: exactText(`Vòng duyệt #${n}`) }) });
  // Các dòng của một vòng nằm liền sau dòng tiêu đề vòng.
  const after = label => head.locator(`xpath=following-sibling::tr[td[1][normalize-space()="${label}:"]][1]`).locator('td').nth(1);
  return {
    head,
    status: head.locator('td').nth(1),
    position: after('Vị trí công việc duyệt'),
    approver: after('Người duyệt'),
    approvedAt: after('Thời gian duyệt'),
  };
}

function detailPage(page) {
  const root = main(page);
  const header = actionHeader(page);
  const stats = card(root, 'Thống kê');
  const history = card(root, 'Lịch sử');
  return {
    root,
    header: {
      ...header,
      // Tiêu đề "TB-xxxxx - Tên" nằm trong span đầu, badge trạng thái ngay sau.
      heading: header.title.locator('span').first(),
      badge: header.title.locator('.badge'),
      edit: header.button('Chỉnh sửa'),
      approve: header.button('Duyệt'),
      reject: header.button('Từ chối'),
      // Menu ⋯: div không nhãn ARIA (class ui-btn-action trong announcement-detail-header-action).
      more: root.locator('.announcement-detail-header-action .ui-btn-action'),
    },
    info: {
      issuer: infoValue(root, 'Đơn vị ban hành'),
      type: infoValue(root, 'Loại thông báo'),
      period: infoValue(root, 'Thời gian hiệu lực'),
      rounds: infoValue(root, 'Vòng duyệt'),
      creator: infoValue(root, 'người tạo'),
      recipients: infoValue(root, 'Người nhận'),
      cc: infoValue(root, 'CC'),
      row: label => infoRow(root, label),
      value: label => infoValue(root, label),
    },
    // Thời gian ban hành + ☆ ở góc phải khối thông tin (icon-star không nhãn).
    issuedAt: root.locator('.ui-action-header-action.align-items-center > div').first(),
    star: root.locator('.ui-btn-action.icon-star'),
    // Người nhận: link "Xem chi tiết" mở rộng metadata.
    showMore: root.locator('span.show-more-action'),
    // Nội dung CKEditor ở chế độ chỉ đọc.
    content: root.locator('.ck-content-read-only'),
    attachments: root.locator('.attach-file__list li, .lists-attachment-new li'),
    // Banner thu hồi: "Thông báo được thu hồi bởi … vào lúc … Lý do: …".
    withdrawnBanner: root.getByText(/^Thông báo được thu hồi bởi/),
    stats: {
      root: stats,
      receivers: stats.getByText(/^Số người nhận: \d+$/),
      read: stats.getByText(/^Đã đọc: \d+$/),
      unread: stats.getByText(/^Chưa đọc: \d+$/),
      readersButton: button(stats, 'Xem chi tiết người đã đọc'),
    },
    history: {
      root: history,
      items: history.getByRole('listitem'),
      item: action => history.getByRole('listitem').filter({ hasText: action }),
      more: history.getByText('Xem thêm', { exact: true }),
    },
    // Tương tác phía người nhận (ẩn khi thông báo tắt bình luận). Nút Thích/Bình luận của thông báo nằm trong
    // .reaction-frame; "Thích" còn xuất hiện ở từng bình luận nên phải giới hạn phạm vi.
    interaction: {
      like: root.locator('.reaction-frame .reaction-frame__button').filter({ hasText: exactText('Thích') }),
      comment: root.locator('.reaction-frame .reaction-frame__button').filter({ hasText: exactText('Bình luận') }),
      related: root.locator('.hrw-comment-ver2-filter-comments').filter({ hasText: 'Bình luận liên quan' }),
      comments: root.locator('.hrw-content-comment-item'),
      // Ô viết bình luận là SunEditor (contenteditable); placeholder "Viết bình luận" là span, không phải thuộc tính.
      write: root.locator('.content-typing-item').filter({ has: page.locator('.se-placeholder').filter({ hasText: exactText('Viết bình luận') }) }).locator('.sun-editor-editable'),
    },
  };
}

// Đọc số liệu thống kê thành số. "Số người nhận" thường hiện 0 vài giây sau khi trang tải: chờ tới khi
// Số người nhận = Đã đọc + Chưa đọc (tối đa 15 giây) rồi trả về giá trị đang hiển thị.
async function readStats(page) {
  const { stats } = detailPage(page);
  const num = async loc => Number((await loc.innerText()).replace(/\D+/g, ''));
  const read = async () => ({ receivers: await num(stats.receivers), read: await num(stats.read), unread: await num(stats.unread) });
  await expect.poll(async () => { const v = await read(); return v.receivers === v.read + v.unread; }, { timeout: 15_000 }).toBe(true).catch(() => {});
  return read();
}

// ---------- Menu ⋯ và các modal ----------

const moreMenuItems = ['Chỉnh sửa thời gian hết hiệu lực', 'Tùy chỉnh bình luận', 'Thu hồi', 'Xóa'];

function moreMenu(page) {
  const root = page.locator('.hrv-popover:visible').filter({ has: page.locator('.hrv-dropdown-menu') });
  return {
    root,
    items: root.locator('.hrv-dropdown-menu-item'),
    item: name => root.locator('.hrv-dropdown-menu-item').filter({ hasText: exactText(name) }),
  };
}

async function openMoreMenu(page) {
  await detailPage(page).header.more.click();
  await expect(moreMenu(page).root).toBeVisible();
}

async function moreMenuItemNames(page) {
  await openMoreMenu(page);
  const names = (await moreMenu(page).items.allInnerTexts()).map(name => name.trim());
  await page.keyboard.press('Escape');
  await detailPage(page).header.more.click(); // bấm lại để đóng popover
  await expect(moreMenu(page).root).toBeHidden();
  return names;
}

// Modal "Chỉnh sửa thời gian hết hiệu lực": radio Hết hiệu lực ngay bây giờ / Thay đổi thành thời gian khác,
// ô ngày (bị khoá tới khi chọn radio thứ 2). Nút Đóng / Lưu (Lưu bị khoá tới khi chọn).
function expiryModal(page) {
  const m = modal(page, 'Chỉnh sửa thời gian hết hiệu lực');
  return {
    ...m,
    current: m.root.locator('.expired-announcement__wrapper__box__time'),
    expireNow: m.root.getByRole('radio', { name: 'Hết hiệu lực ngay bây giờ' }),
    changeDate: m.root.getByRole('radio', { name: 'Thay đổi thành thời gian khác' }),
    datePicker: m.root.locator('.expired-announcement__wrapper__content__timePicker'),
    closeButton: m.button('Đóng'),
    save: m.button('Lưu'),
  };
}

// Modal "Tùy chỉnh bình luận" (cũng dùng name="isComment"). Nút Hủy / Cập nhật.
function commentModal(page) {
  const m = modal(page, 'Tùy chỉnh bình luận');
  return {
    ...m,
    show: m.root.getByRole('radio', { name: 'Hiển thị bình luận, reaction' }),
    hide: m.root.getByRole('radio', { name: 'Không hiển thị' }),
    cancel: m.button('Hủy'),
    update: m.button('Cập nhật'),
  };
}

// Modal Thu hồi: tiêu đề "Thông báo", textarea "Lý do thu hồi". Nút Hủy / Thu hồi.
function withdrawModal(page) {
  const m = modal(page, 'Thông báo', 'Lý do thu hồi');
  return { ...m, reason: m.root.getByPlaceholder('Nhập lý do'), cancel: m.button('Hủy'), confirm: m.button('Thu hồi') };
}

// Modal Xóa: "Xác nhận xóa thông báo – Bạn muốn xóa thông báo này?". Nút Hủy / Xóa.
function deleteModal(page) {
  const m = modal(page, 'Xác nhận xóa thông báo');
  return { ...m, cancel: m.button('Hủy'), confirm: m.button('Xóa') };
}

// Nút Từ chối trên header (Chờ duyệt): tiêu đề "Thông báo", textarea "Lý do từ chối". Nút Hủy / Từ chối.
function rejectModal(page) {
  const m = modal(page, 'Thông báo', 'Lý do từ chối');
  return { ...m, reason: m.root.getByPlaceholder('Nhập lý do'), cancel: m.button('Hủy'), confirm: m.button('Từ chối') };
}

// Nút Duyệt trên header: "Bạn muốn duyệt thông báo này?". Nút Hủy / Duyệt.
function approveModal(page) {
  const m = modal(page, 'Thông báo', 'Bạn muốn duyệt thông báo này?');
  return { ...m, cancel: m.button('Hủy'), confirm: m.button('Duyệt') };
}

// Mở một modal từ menu ⋯ (chỉ mở, chưa ghi).
async function openMoreAction(page, name) {
  await openMoreMenu(page);
  await moreMenu(page).item(name).click();
  const target = {
    'Chỉnh sửa thời gian hết hiệu lực': expiryModal,
    'Tùy chỉnh bình luận': commentModal,
    'Thu hồi': withdrawModal,
    'Xóa': deleteModal,
  }[name](page);
  await expect(target.root).toBeVisible();
  return target;
}

// Đóng modal không lưu: bấm Hủy/Đóng và chờ modal ẩn.
async function dismissModal(target) {
  await (target.cancel || target.closeButton).click();
  await expect(target.root).toBeHidden();
}

// ---------- Thao tác GHI (chưa kiểm chứng trên staging, chỉ dùng với thông báo AITEST) ----------
// Endpoint ghi chưa quan sát được (khảo sát chặn mọi request ghi): helper chờ request im_api không phải GET đầu tiên.
const isAnnouncementWrite = response => response.url().includes('/im_api/') && response.request().method() !== 'GET'
  && !/\/announcements\/(list|manager)\//.test(response.url()) && !/isManagerView=/.test(response.url());

async function confirmAndWait(page, confirmButton) {
  const written = page.waitForResponse(isAnnouncementWrite, { timeout: 30_000 });
  await confirmButton.click();
  const response = await written;
  expect(response.ok(), `API ghi ${response.url()} thành công`).toBe(true);
  return response;
}

async function approveAnnouncement(page) {
  await detailPage(page).header.approve.click();
  const m = approveModal(page);
  await expect(m.root).toBeVisible();
  return confirmAndWait(page, m.confirm);
}

async function rejectAnnouncement(page, reason) {
  await detailPage(page).header.reject.click();
  const m = rejectModal(page);
  await expect(m.root).toBeVisible();
  await m.reason.fill(reason);
  return confirmAndWait(page, m.confirm);
}

async function withdrawAnnouncement(page, reason) {
  const m = await openMoreAction(page, 'Thu hồi');
  await m.reason.fill(reason);
  return confirmAndWait(page, m.confirm);
}

async function deleteAnnouncement(page) {
  const m = await openMoreAction(page, 'Xóa');
  return confirmAndWait(page, m.confirm);
}

async function setCommentVisibility(page, visible) {
  const m = await openMoreAction(page, 'Tùy chỉnh bình luận');
  await (visible ? m.show : m.hide).check({ force: true });
  return confirmAndWait(page, m.update);
}

async function expireNow(page) {
  const m = await openMoreAction(page, 'Chỉnh sửa thời gian hết hiệu lực');
  await m.expireNow.check({ force: true });
  return confirmAndWait(page, m.save);
}

module.exports = {
  isDetailPost,
  gotoRecipientDetail,
  gotoManagerDetail,
  infoRow,
  infoValue,
  approvalRound,
  detailPage,
  readStats,
  moreMenuItems,
  moreMenu,
  openMoreMenu,
  moreMenuItemNames,
  expiryModal,
  commentModal,
  withdrawModal,
  deleteModal,
  rejectModal,
  approveModal,
  openMoreAction,
  dismissModal,
  isAnnouncementWrite,
  approveAnnouncement,
  rejectAnnouncement,
  withdrawAnnouncement,
  deleteAnnouncement,
  setCommentVisibility,
  expireNow,
};
