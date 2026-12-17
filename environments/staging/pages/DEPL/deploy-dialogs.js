const { button, placeholder, text } = require('./deploy-common');

const dialog = (page, heading) => page.getByRole('dialog')
  .filter({ has: page.getByText(heading, { exact: typeof heading === 'string' }) });
const reason = scope => scope.locator('textarea');
const textarea = (scope, label) => reason(scope).and(placeholder(scope, label));
const close = scope => scope.getByText(/^(?:Đóng|Hủy|Huỷ)$/);

function confirmation(page, heading, confirm = 'Đồng ý') {
  const root = dialog(page, heading);
  return { root, cancel: close(root), confirm: button(root, confirm) };
}

function programDialogs(page) {
  const update = confirmation(page, /Bạn có chắc chắn muốn cập nhật chương trình triển khai này/i);
  const reject = confirmation(page, 'Từ chối chương trình triển khai', 'Từ chối');
  const duplicate = confirmation(page, 'Nhân bản chương trình', 'Xác nhận');
  const endDate = confirmation(page, 'Điều chỉnh thời gian kết thúc');
  const deletePublishedMessage = 'Bạn có chắc chắn muốn xóa chương trình triển khai này?';
  const deletePublished = dialog(page, 'Thông báo').filter({ has: text(page, deletePublishedMessage) });
  return {
    saveDraft: confirmation(page, /Bạn có chắc chắn muốn lưu nháp chương trình triển khai này/i),
    create: confirmation(page, /Bạn có chắc chắn muốn tạo chương trình triển khai này/i),
    update: {
      ...update,
      resetRead: text(update.root, 'Đánh dấu lại là chưa đọc/hiểu với tất cả mọi người'),
      notify: text(update.root, 'Gửi thông báo cho mọi người'),
      notification: update.root.locator('textarea'),
    },
    reject: { ...reject, reason: reject.root.getByPlaceholder('Ví dụ: Sai thời gian triển khai', { exact: true }) },
    approveOrPublish: confirmation(page, /Bạn có chắc chắn muốn duyệt chương trình triển khai này/i),
    acknowledge: confirmation(page, /Xác nhận bạn đã hiểu rõ về/i, 'Xác nhận'),
    duplicate: { ...duplicate, copyDates: text(duplicate.root, 'Nhân bản thời gian') },
    endDate: {
      ...endDate,
      date: endDate.root.locator('input:not([type]), input[type="text"], input[type="date"]'),
      notice: endDate.root.getByText(/Người thực hiện không thể cập nhật, thay đổi các kết quả công việc/),
    },
    deleteDraft: confirmation(page, 'Bạn có chắc chắn muốn xoá chương trình này?', 'Xoá'),
    deletePublished: {
      root: deletePublished,
      title: text(deletePublished, 'Thông báo'),
      message: text(deletePublished, deletePublishedMessage),
      cancel: close(deletePublished),
      reason: textarea(deletePublished, 'Nhập lý do xoá chương trình'),
      confirm: button(deletePublished, 'Đồng ý'),
    },
  };
}

function taskDialogs(page) {
  const complete = confirmation(page, /Xác nhận hoàn thành công việc này/i);
  const update = confirmation(page, /Xác nhận cập nhật kết quả công việc này/i);
  const approve = confirmation(page, 'Duyệt kết quả', 'Duyệt');
  const reject = confirmation(page, /^(?:Từ chối công việc|Từ chối kết quả công việc)$/i, 'Từ chối');
  const rework = confirmation(page, 'Yêu cầu xử lý lại', 'Gửi yêu cầu');
  return {
    complete: { ...complete, note: complete.root.getByPlaceholder('Nhập ghi chú (nếu có)', { exact: true }) },
    update: { ...update, note: update.root.getByPlaceholder('Nhập ghi chú (nếu có)', { exact: true }) },
    approve: { ...approve, cancel: button(approve.root, 'Huỷ'), note: textarea(approve.root, 'Nhập nội dung') },
    reject: { ...reject, reason: reason(reject.root) },
    rework: {
      ...rework,
      reason: text(rework.root, 'Loại lý do'),
      note: textarea(rework.root, 'Mô tả lý do'),
    },
  };
}

module.exports = { dialog, close, programDialogs, taskDialogs };
