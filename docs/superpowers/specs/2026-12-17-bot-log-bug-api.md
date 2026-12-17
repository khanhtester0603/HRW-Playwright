# Kiểm chứng API Task

Chưa có phiên BOT staging để kiểm chứng. Các operation dưới đây dựa trên §3 của thiết kế. Không bật kết nối ghi thật cho đến khi đối chiếu trên Test 3 và có bộ chuyển đổi dữ liệu đã xác minh.

| Hạng mục | Bằng chứng hiện có | Còn phải xác nhận |
|---|---|---|
| BFF | Cookie, /call/ta_api/graphql | Hết phiên, lỗi GraphQL trong HTTP 200, nguồn _hid cho REST |
| Danh tính | Chưa xác nhận | User ID, org ID, danh sách thành viên, bằng chứng UI |
| Task | getSubTaskById(id, is_get_all:true) có id và name | parent_Id, project_Id, tác giả, assignTo, approverEntity, trạng thái, cursor cuối |
| Tạo | createTask, setApproverUserOfTask | Kiểu biến, ngày, bốn mức priority trên UI, idempotency, cách đối soát |
| Nội dung | Chưa xác nhận | Rich text, upload, giới hạn, ảnh nội tuyến, file đính kèm, đọc lại |
| Dọn staging | deleteTask xoá mềm | reason, noteReason và đọc lại is_Deleted |

Chỉ lưu cấu trúc đã thay giá trị giả. Không lưu HAR hoặc response thật. Trước khi kết nối, thêm test hợp đồng cho từng operation với mẫu đã đối chiếu. Chạy thử chỉ được gọi truy vấn đọc.
