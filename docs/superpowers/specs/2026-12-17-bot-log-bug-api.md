# Kiểm chứng API Task staging ngày 17/12/2026

QC cho phép tài khoản ZUIZUI mặc định kiểm chứng chỉ đọc trên Test 3. Đã đăng nhập bằng phiên tạm, so khớp giao diện và chạy các query dưới đây bằng bộ đọc `scripts/bug-bot/staging-read.js`. Đã đóng trình duyệt. Không lưu HAR, cookie, response thật hoặc thông tin người dùng. Mẫu giả nằm ở `scripts/bug-bot/test/contracts.json`.

| Hạng mục | Kết quả quan sát |
|---|---|
| BFF | POST query qua `/call/ta_api/graphql` dùng cookie, không cần _hid. Một số request REST của UI có _hid. |
| Project | `project(id)` đúng Test 3. `members_Count` và số phần tử `member_Ids` đều bằng 1. `active_Status` của project là false, của task function là true. Chưa suy ra quyền ghi từ các cờ này. |
| Task function | `getTaskById(id)` khớp project_Id trong link, name khớp ô tiêu đề đang hiển thị trên UI. `childs.totalCount` bằng 3. |
| Task con | UI gọi `getSubTaskById` với is_get_all=false được 2 bản ghi. Query với true được 3 bản ghi khác ID, cùng parent_Id và project_Id. Đúng một [DEV], một [QC], cả hai hiện trên UI và có assignTo.id khác nhau. Không dùng bộ lọc URL khi chống trùng. |
| Người nhận | assignTo.id và created_By.id là số. Chuyển thành chuỗi khi đối chiếu nội bộ. Người nhận [DEV] không có trong member_Ids. Chỉ yêu cầu BOT là thành viên, vẫn chặn nếu thiếu ID người nhận hoặc người duyệt. Chưa xác nhận server cho phép giao việc mới cho người ngoài danh sách. |
| Người duyệt | [QC] có 2 task con, đều khớp parent và project. Cả hai có approverEntity.user_Id bằng assignTo.id của [QC]. approverEntity.id là ID thực thể dạng chuỗi, không dùng làm user ID. |
| Trạng thái | Các task con quan sát được đều có status=0, active_Status=true và is_Deleted=false. Chưa có mẫu đóng, hoàn thành hoặc xoá. Không tự gán closed từ status. |

## Giới hạn còn lại

- Cần nguồn user ID và org ID của phiên thực tế để so với cấu hình BOT và kiểm tra membership. Tên hiển thị trùng với chủ dự án chưa đủ xác thực. Bộ đọc chỉ dùng trên staging, chưa nối vào CLI ghi.
- So khớp tổng số con với danh sách trả về, dừng nếu thiếu. Chưa kiểm chứng giới hạn phân trang với tập lớn, cách xử lý task đã xoá, lỗi hết phiên và mapping trạng thái.
- Chưa kiểm chứng tạo task, gán duyệt, ngày kế hoạch, bốn mức priority, idempotency, định dạng mô tả, upload, file đính kèm hoặc xoá mềm trong phiên này. Giữ chặn mutation và production.
