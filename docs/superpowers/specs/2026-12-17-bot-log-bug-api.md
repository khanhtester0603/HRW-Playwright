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
- Phiên đọc ban đầu không ghi dữ liệu. Lần thử riêng bên dưới không mở quyền ghi tự động cho CLI hay production.

## Lần thử ghi một bug trên staging ngày 17/12/2026

QC cho phép ZUIZUI mặc định tạo đúng một bug. Đã tạo BOT-SMOKE-20261217 bằng phiên Playwright riêng. Không chạy lại thao tác tạo. Giữ task để QC kiểm tra.

- createTask trả id. Dùng parent_Id của [QC], project_Id của Test 3, assignTo_Id dạng số của [DEV], priority 4 và hai ngày kế hoạch null. Đọc lại đúng nội dung văn bản, priority, ngày, tác giả, parent, project và người nhận. Tác giả trùng ID chủ dự án có trong member_Ids. Server nhận người thực hiện ngoài member_Ids trong lần thử này.
- setApproverUserOfTask với id task mới và approverId dạng số. Đọc lại approverEntity.user_Id khớp assignTo.id của [QC].
- File đính kèm từ UI dùng POST /file/upload_multi với multipart trường files. Dùng file.url của phần tử phản hồi cho updateAttachmentOfTask với taskId, attachmentOfAdd gồm name, url, isConfig=false và attachmentIdOfDelete rỗng. Không lưu URL ký. Đọc lại đúng một file và trình duyệt đã tải PNG giống từng byte với ảnh minh hoạ gốc.
- Sau khi tải lại, chỉ một task con [QC] có mã này. Chưa xác nhận chèn ảnh nội tuyến, toàn bộ thang priority, giới hạn upload, idempotency, xoá mềm hoặc quy trình CLI bằng tài khoản BOT.
