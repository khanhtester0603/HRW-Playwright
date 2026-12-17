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

## A01 — Danh tính phiên (17/12/2026, chỉ đọc)

Kiểm tra bằng hai tài khoản staging (`ZUIZUI` mặc định và `ZUIZUI_NV_B`). Chỉ in kiểu dữ liệu và kết quả so sánh, không lưu giá trị.

| Nguồn | Kết quả |
|---|---|
| `document.user` trên trang app Task (`/task/me`) | Server nhúng sẵn khi trả HTML. Có `Id` (number), `OrgId` (number), `OrgName`, `Roles`. Không cần gọi thêm API. |
| `document.user.Id` | Với cả hai tài khoản, trùng `created_By.id` của task do chính tài khoản đó tạo. Với `ZUIZUI` mặc định, có trong `member_Ids` của Test 3. **Dùng làm user ID của BOT.** |
| `document.user.OrgId` | Trùng orgId của org THL. **Dùng làm org ID của BOT.** |
| `document.user.data.haraId` | Không trùng `Id` và không trùng `created_By.id`. Không dùng. |
| `hr_api/me` | Có `haraId` nhưng không có orgId ở cấp ngoài, và trả nhiều thông tin cá nhân. Không dùng. |
| Phiên hết hạn | Trang `/task/me` trả 302 về `/Account/Login`, nên `document.user` không có. Binding `identity()` trả `null` trong trường hợp này để `openSession` đăng nhập lại. |
| `project.active_Status = false` (Test 3) | UI vẫn hiển thị dự án bình thường, có nút "Tạo công việc"; bug mẫu vẫn tạo được. Không phải tín hiệu quyền ghi. BOT không dựa vào cờ này. |

## A05 — Lỗi và phiên hết hạn (17/12/2026, phần chỉ đọc)

| Tình huống | Phản hồi |
|---|---|
| GraphQL không có cookie hoặc cookie sai | HTTP 401, `content-type: application/json`, `errors[].extensions.code = "authorization"`. `task-api.js` đã coi 401/403 là mất quyền. |
| Trang app Task không có cookie | HTTP 302, `Location: /Account/Login?...` |
| Query sai trường | HTTP 200 kèm `errors[].extensions.code = "Field"` và không có `data` đầy đủ. `task-api.js` đã từ chối mọi kết quả có `errors`. |
| Idempotency key | Chưa kiểm chứng; cần thao tác ghi, chờ QC cho phép. Đã biết `POST /api/internal/tasks` không chống trùng. |

## Đính chính về giao diện kiểm chứng (17/12/2026)

- QC dùng giao diện panel `/task/me/<id>`. Các ảnh trước đây chụp ở `/task/detail/<id>` là giao diện cũ, bố cục và trường hiển thị khác.
- Trên `/task/me/<id>`, task tạo bằng `createTask` + `assignTo_Id` **hiển thị đúng "Người thực hiện"**, dù `assignToEntity = null`. Nhận định "người thực hiện trống trên UI" chỉ đúng với giao diện cũ, không phải lỗi cần xử lý.
- Giao diện thật có nhóm "Thông tin công việc" (Khách hàng, Ứng dụng, Nền tảng, Phân loại, Nguyên nhân, mã đề xuất/bản phát…) mà giao diện cũ không có. Chưa xác định BOT có phải điền nhóm này không.
- Từ nay mọi kiểm chứng UI của BOT dùng `/task/me/<id>`.

## A02–A05 — Kiểm chứng ghi trên sandbox (17/12/2026)

QC cho phép tạo sandbox `AITEST BOT-A sandbox` (`6b238667eb26056109ba7b48`, Test 3) bằng tài khoản `ZUIZUI` mặc định. Đã xoá 11 task con sau khi kiểm chứng; giữ task cha sandbox. Kiểm chứng UI dùng giao diện `/task/me/<id>`. QC xác nhận BOT không điền nhóm "Thông tin công việc".

### A02 — Trạng thái

| Hạng mục | Kết quả |
|---|---|
| `changeStatus(id, status, reason, noteReason)` | Chọn trên UI ra: **0 = Mới, 1 = Đang thực hiện, 2 = Tạm ngưng, 5 = Hoàn thành**. Server nhận cả 3, 4, 6, 7 không báo lỗi; 6, 7 không có nhãn trên UI. 3/4 nhiều khả năng là chờ duyệt/từ chối (theo bộ lọc URL), chưa xác minh. |
| Đóng task | `updateActiveStatusOfTask(taskId, isActive:false)` → `active_Status=false`, UI "Đã đóng". `status` giữ nguyên. |
| Xoá | `deleteTask` → `is_Deleted=true`, `active_Status=false`. Không xuất hiện trong `getSubTaskById` (cả `is_get_all` true/false); `childs.totalCount` không tính task đã xoá. |
| `is_get_all:false` | Chỉ trả task con đang mở (`active_Status=true`). Chống trùng phải dùng `true`. |
| **Kế thừa trạng thái mở/đóng** | Task con tạo dưới task cha đã đóng luôn có `active_Status=false`, kể cả khi truyền `active_Status:true` hoặc tạo bằng UI. Task cấp cao nhất trong Test 3 (dự án `active_Status=false`) cũng bị đóng ngay. → BOT phải **dừng nếu task [QC] đang đóng**, và đọc lại `active_Status` sau khi tạo. |

### A03 — Độ ưu tiên

| `setPriority` | Dropdown (giao diện cũ) | Panel `/task/me` |
|---|---|---|
| 1 | Ưu tiên 1 | Cờ đỏ |
| 2 | Ưu tiên Cao | Cờ đỏ (không phân biệt được với 1) |
| 3 | Ưu tiên | Cờ vàng |
| 4 | Không ưu tiên | Cờ xám |

Server nhận 0 và 5 không báo lỗi (0 hiện như 4, 5 hiện như 1). Ánh xạ Critical→1, High→2, Major→3, Minor→4 dùng được; trên panel Critical và High trông giống nhau.

### A04 — Mô tả và ảnh

| Hạng mục | Kết quả |
|---|---|
| Lưu mô tả | `updateTaskContent(id, content)`; `content` là HTML (SunEditor). `createTask` nhận luôn `content` HTML. |
| Định dạng | `<p>`, `<strong>`, `<a>`, `<ul>`, `<ol>` hiển thị đúng. `<ol start="2">` bị bỏ qua → đánh số bước bằng chữ trong `<p>`. |
| Upload | `POST https://<tasks origin>/file/upload_multi` (không có `/call/ta_api`), multipart trường `files`. Phản hồi `[{name, file:{name,url,ext,size}}]`. URL CDN đọc được từ trang (200, `image/png`). |
| Ảnh nội tuyến | `<img src="<file.url>">` trong `content` được lưu nguyên và hiển thị đúng trên panel (đã kiểm chứng bằng ảnh chụp màn hình thật). |
| Giới hạn upload | 5 MB và 15 MB thành công; 30 MB bị ngắt kết nối (`Failed to fetch`). Giới hạn nằm giữa 15 và 30 MB → BOT nén hoặc từ chối ảnh > 15 MB. |
| Lưu ý | Ô bình luận cũng là SunEditor; bấm Enter trong đó gửi bình luận (`createComment`). BOT không thao tác UI soạn thảo. |

### A05 — Chống trùng phía server

2 lệnh `createTask` song song cùng payload + 1 lệnh tuần tự → 3 task khác ID. Server **không chống trùng** và không có idempotency key. BOT phải tự khoá và kiểm tra trùng trước khi tạo (đã có trong `state.json`/khoá theo đích).

## is_Draft và mục "Công việc con" (17/12/2026)

- Panel `/task/me/<id>` lấy "Công việc con" bằng `getSubTaskById(is_get_all:false)`. Truy vấn này chỉ trả task con có `is_Draft = false` (và đang mở).
- UI gửi `is_Draft:false` khi tạo; `createTask` không truyền trường này thì lưu `null` → task vẫn tồn tại, mở được bằng link, nhưng **không hiện** trong danh sách công việc con. Đã kiểm chứng trên sandbox (task `null` bị ẩn, task `false` hiện).
- BOT luôn gửi `is_Draft:false`. Sửa task đã tạo bằng `setIsDrapOfTask(taskId, isDrap:false)`; đã áp cho AITEST-B01/B02, chỉ trường `is_Draft` thay đổi.
- Các task con cũ dưới `[QC] test` tạo bằng API (BOT-SMOKE, AITEST [QC] Task con 1/2) vẫn `is_Draft = null`, chưa sửa.

### A06 — Hợp đồng đang dùng sau review 17/12/2026

Các mục trên là nhật ký khảo sát theo thời điểm. Mẫu kiểm thử ở [contracts.json](../../../scripts/bug-bot/test/contracts.json) dùng ID, tên và đường dẫn giả. Không lưu phiên, cookie, token hay URL ký trong mẫu.

- Đọc JSON của `document.user`, đối chiếu `Id` và `OrgId` với cấu hình. Chỉ coi task active có status 0, 1, 2 là mở. Inactive hoặc status 5 là đóng. Chặn ghi nếu trạng thái [QC] hoặc task trùng chưa rõ.
- Gửi PNG qua `/file/upload_multi`. BOT đặt trần 15 MiB mỗi ảnh. Kiểm tra trước khi tạo task mới hoặc tái phát. Chỉ cho phép CDN staging `https://cdn-staging-cf.hrws.cloud`. Tải lại không mang phiên Task, từ chối chuyển hướng, kiểm tra PNG và SHA-256.
- Khi chèn nội tuyến lỗi, dùng lại file đã upload cho `updateAttachmentOfTask`. Biến danh sách kiểu `[AttachmentOfTaskInput!]`, đọc `{id name}` của từng phần tử, sau đó đọc lại attachments và kiểm tra bytes. Nhãn alt hoặc tên file riêng lẻ chưa đủ xác nhận. Ghi bước thiếu vào báo cáo.
- Chỉ tính xoá thành công nếu mutation thành công và đọc lại thấy `is_Deleted=true`. Không suy diễn đã xoá khi mất quyền hoặc không đọc được.
- Các nhánh dự phòng, lỗi tải ảnh, timeout, crash và mất quyền dùng API giả trong lượt này. Chưa xác minh lại trên staging. Chưa xác định CDN production.
