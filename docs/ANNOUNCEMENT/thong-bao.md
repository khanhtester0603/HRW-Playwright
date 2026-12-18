# Thông báo (Announcements) – Tổng hợp tính năng

> **Nguồn khảo sát:** staging `https://ic.zuizui.io/announcements/list` (app IC, nhóm route `/announcements/...` và `/settings/announcementtypes`), org **THL (Tiên Học Lễ)**, tài khoản ADMIN.
> **Ngày khảo sát:** 06/12/2026.
> **Phạm vi:** chỉ xem. Có mở form tạo/sửa và các modal (Thu hồi, Xóa, Chỉnh sửa thời gian hết hiệu lực, Tùy chỉnh bình luận) để đọc trường rồi đóng. **Không** bấm Lưu nháp/Yêu cầu duyệt/Duyệt/Từ chối/Thu hồi/Xóa/Cập nhật/Lưu. Script khảo sát chặn ở tầng mạng mọi request ghi. Chỉ cho qua GET và các POST truy vấn: danh sách theo tab, và lấy chi tiết `POST /announcements/{id}`. Log không ghi nhận request tạo/sửa/duyệt/xóa nào tới API Thông báo.
> Các nội dung ghi "*(suy luận)*" là suy ra từ giao diện hoặc API, chưa kiểm chứng bằng thao tác ghi.

## 1. Mục đích

Module **Thông báo** dùng để ban hành thông báo nội bộ có **quy trình duyệt**, từ một **đơn vị ban hành** tới tập **người nhận** (theo đơn vị, nhân viên, vị trí, toàn công ty…) và **CC**. Module gồm:

- **Thông báo (phía người nhận):** xem các thông báo mình nhận, lọc theo hiệu lực và trạng thái đọc, đánh dấu sao, thích/bình luận.
- **Quản lý thông báo (phía người tạo / người duyệt):** tạo thông báo, lưu nháp, gửi yêu cầu duyệt, duyệt/từ chối, chỉnh sửa, thu hồi, xóa, đổi thời gian hết hiệu lực, bật/tắt bình luận. Có thống kê đã đọc/chưa đọc và lịch sử thao tác.
- **Loại thông báo (cấu hình):** mỗi loại gắn với một đơn vị ban hành. Loại quy định các **vòng duyệt** (theo vị trí công việc), **đối tượng nhận/CC mặc định**, **đối tượng được tạo** thông báo loại đó, và trạng thái Hoạt động/Ngưng.

## 2. Menu & đường dẫn

Sidebar gồm 3 icon. Tiêu đề trang ở breadcrumb trên cùng.

| Mục menu | Route | Tiêu đề trang | Ghi chú |
|---|---|---|---|
| Thông Báo | `/announcements/list` → tự chuyển `/announcements/list/all/is_or_not_yet_activateds` | Thông báo | Trang mặc định, góc nhìn người nhận |
| Quản Lý Thông Báo | `/announcements/manager/all` | Quản Lý Thông Báo | Góc nhìn người tạo/duyệt, có nút **Tạo thông báo** |
| Loại Thông Báo | `/settings/announcementtypes` | Cấu hình thông báo / "Loại thông báo" | Có nút **Tạo loại thông báo** |

Các route con:

| Màn | Route |
|---|---|
| Chi tiết (người nhận) | `/announcements/list/{tab}/detail/{id}` |
| Chi tiết (quản lý) | `/announcements/manager/all/detail/{id}` |
| Tạo thông báo | `/announcements/manager/create` |
| Tạo loại thông báo | `/settings/announcementtypes/create` |
| Sửa loại thông báo | `/settings/announcementtypes/edit/{typeId}` |

### 2.1. Dropdown tab của danh sách

Mỗi lựa chọn trong dropdown đổi URL và gọi API cùng tên (`POST /call/im_api/announcements/{path}`). Số liệu đếm lúc khảo sát:

**Thông Báo (người nhận):**

| Lựa chọn | Route | Tổng | Trạng thái xuất hiện |
|---|---|---|---|
| Tất cả | `/announcements/list/all` | 235 | Chưa hiệu lực, Đang hiệu lực, Hết hiệu lực |
| Đang hoặc chưa hiệu lực *(mặc định)* | `/announcements/list/all/is_or_not_yet_activateds` | 194 | Chưa hiệu lực, Đang hiệu lực |
| Đang hiệu lực | `/announcements/list/all/activatings` | 193 | Đang hiệu lực |
| Chưa hiệu lực | `/announcements/list/all/not_yet_activateds` | 1 | Chưa hiệu lực |
| Hết hiệu lực | `/announcements/list/all/expireds` | 41 | Hết hiệu lực |
| Đã đọc | `/announcements/list/all/readed` | 179 | Đang hiệu lực, **Đã thu hồi** |
| Chưa đọc | `/announcements/list/all/not_yet_readed` | 23 | Đang hiệu lực, Hết hiệu lực |
| Đánh dấu sao | `/announcements/list/starreds` | 2 | Đang hiệu lực |

**Quản Lý Thông Báo:**

| Lựa chọn | Route | Tổng | Ý nghĩa *(suy luận)* |
|---|---|---|---|
| Tất cả | `/announcements/manager/all` | 479 | Tất cả thông báo user được quản lý/thấy |
| Nháp | `/announcements/manager/created/drafts` | 4 | Nháp do tôi tạo |
| Đã gửi | `/announcements/manager/created/sent` | 207 | Tôi tạo và đã gửi duyệt (Chờ duyệt, Đã từ chối, Đang/Hết hiệu lực) |
| Chưa xử lý | `/announcements/manager/approve/waiting` | 11 | Đang chờ tôi duyệt |
| Đã xử lý | `/announcements/manager/approve/done` | 274 | Tôi đã duyệt hoặc từ chối ở vòng của mình |
| Đã đọc | `/announcements/manager/all/readed` | 241 | |
| Chưa đọc | `/announcements/manager/all/not_yet_readed` | 238 | 241 + 238 = 479 |
| Đánh dấu sao | `/announcements/manager/starreds` | 2 | |

## 3. Khái niệm & trạng thái

| Khái niệm | Mô tả (quan sát) |
|---|---|
| Mã | `TB-xxxxx`, tự sinh |
| Đơn vị ban hành | Đơn vị đứng tên thông báo. Khi tạo, dropdown chỉ liệt kê các đơn vị user được phép ban hành (`announcement_type/departments`) |
| Loại thông báo | Chọn sau đơn vị. Chỉ hiện loại **Hoạt động** của đơn vị đó mà user nằm trong "Đối tượng tạo thông báo". Loại quyết định vòng duyệt, người nhận và CC mặc định |
| Vòng duyệt | 1..n vòng, mỗi vòng là một **vị trí công việc**: "X tại [đơn vị]" (một vị trí trong đơn vị cụ thể) hoặc "Tất cả X" (vị trí đó ở mọi đơn vị). Nếu nhiều người cùng vị trí thì chỉ cần 1 người duyệt. Phải qua lần lượt từng vòng |
| Người nhận (Gửi đến) / CC | Danh sách đối tượng. Nếu loại không bật "Cho phép người viết thêm…" thì người tạo không thêm được |
| Thời gian hiệu lực | Bắt đầu: "từ khi được duyệt" hoặc tùy chỉnh ngày giờ. Kết thúc: "Chưa xác định thời hạn" (hiệu lực đến khi bị thu hồi) hoặc chọn ngày giờ |
| Bình luận | "Hiển thị bình luận, reaction" / "Không hiển thị" (`isComment`) |
| Nhắc đọc tự động | Nếu bật (`autoRemind`), "mỗi ngày lúc 8:00 sáng" hệ thống nhắc những người chưa đọc |
| Thống kê | Số người nhận, Đã đọc, Chưa đọc (biểu đồ donut). Số liệu được đồng bộ định kỳ (`lastSyncedAt`, `latestStatisticsTime`) |

### 3.1. Trạng thái

Giá trị `status` trong API (đọc từ danh sách quản lý và chi tiết):

| status | Nhãn trong danh sách | Nhãn trên trang chi tiết | Ghi chú |
|---|---|---|---|
| 1 | Nháp | Nháp | |
| 2 | Chờ duyệt | Chờ duyệt | |
| 3 | Đã từ chối | Đã từ chối | Lịch sử ghi "Lí do" từ chối |
| 4 | — | **Đã duyệt** | API chi tiết luôn trả 4 khi đã duyệt |
| 5 | Đã thu hồi | Đã thu hồi | Banner "Thông báo được thu hồi bởi … vào lúc … / Lý do: …" |
| 6 | Chưa hiệu lực | (Đã duyệt) | API danh sách tính theo thời gian: đã duyệt, chưa tới ngày bắt đầu |
| 7 | Đang hiệu lực | (Đã duyệt) | |
| 8 | Hết hiệu lực | (Đã duyệt) | |

### 3.2. Loại đối tượng nhận (`tos[].type`, `cCs[].type`)

| type | Ý nghĩa *(suy luận từ dữ liệu)* |
|---|---|
| 1 | Đơn vị |
| 2 | Nhân viên kèm vị trí và đơn vị (có `departmentName`) |
| 4 | Nhân viên (cá nhân) |
| 5 | Tất cả nhân viên |
| 777 | Đơn vị (một kiểu khác của type 1; trong chi tiết có thể hiện thành "Tất cả null") |
| 999 | Công ty (ví dụ "Tiên Học Lễ", "Hậu Học Văn") |

Bộ chọn đối tượng ("Chọn đối tượng" + icon sơ đồ) gồm:

- Popover **Tìm kiếm gần nhất**, liệt kê nhân viên dạng "Tên • Mã / Vị trí • Đơn vị / Công ty".
- Cây chọn có 3 chế độ: **Theo đơn vị** / **Theo vị trí công việc** / **Theo nơi làm việc**. Cây có nút gốc "Tất cả nhân viên (1049)", sau đó tới công ty rồi đơn vị, mỗi nút kèm số NV.
- Ô tìm "Nhập mã NV, tên NV, đơn vị để tìm…", và các icon cài đặt / tải xuống / danh sách.

### 3.3. Luồng nghiệp vụ *(dựng từ giao diện + lịch sử; bước ghi chưa thực hiện)*

1. Admin/đơn vị tạo **Loại thông báo**: chọn đơn vị ban hành, các vòng duyệt, người nhận/CC mặc định, ai được tạo, rồi đặt trạng thái Hoạt động.
2. Người được phép vào **Tạo thông báo**, chọn Đơn vị → Loại. Hệ thống tự điền **Gửi đến** (ví dụ "Ban Giám Đốc", có icon ★ là mục mặc định) và hiển thị **Vòng duyệt** theo loại. Người tạo nhập tiêu đề, nội dung, file đính kèm và thời gian, rồi chọn **Lưu nháp** hoặc **Yêu cầu duyệt**.
3. Người giữ vị trí ở vòng 1 thấy thông báo trong **Chưa xử lý** và bấm **Duyệt** hoặc **Từ chối** (từ chối có lý do). Lần lượt cho tới vòng cuối.
4. Bị từ chối → người tạo **Chỉnh sửa** → **Yêu cầu duyệt** lại. Ví dụ lịch sử TB-00551: yêu cầu duyệt → duyệt → từ chối "ko đc" → yêu cầu lại → duyệt đủ 3 vòng.
5. Duyệt xong vòng cuối → status 4. Tùy thời gian, danh sách hiển thị Chưa hiệu lực / Đang hiệu lực / Hết hiệu lực. Người nhận thấy thông báo trong danh sách của mình.
6. Sau khi duyệt, quản lý có thể **Chỉnh sửa thời gian hết hiệu lực**, **Tùy chỉnh bình luận**, **Thu hồi** (kèm lý do) hoặc **Xóa**.

## 4. Thông Báo – danh sách người nhận (`/announcements/list/...`)

- **Thanh trên:** dropdown tab (mục 2.1) + ô **Tìm kiếm** + nút **Hiển thị bộ lọc**. Chip bộ lọc đang áp dụng, ví dụ "Trạng thái: Chưa hiệu lực, Đang … (2)" có nút ×.
- **Bộ lọc mở rộng** ("Rút gọn bộ lọc" để ẩn):
  - Các trường: **Đơn vị ban hành** (Chọn đơn vị), **Loại** (Chọn loại), **Trạng thái** (mặc định Chưa hiệu lực + Đang hiệu lực), **Thời gian ban hành** (Chọn thời gian), **Tình trạng** (Chọn tình trạng).
  - Nút **Đặt lại bộ lọc**, **Áp dụng bộ lọc**.
- **Cột:** ☆ (đánh dấu sao) · Mã · Nơi ban hành · Tiêu đề · Loại · Trạng thái (badge màu: cam = Chưa hiệu lực, xanh = Đang hiệu lực) · 📎 (có file đính kèm) · Thời gian (`dd/MM`).
- **Dòng in đậm** là thông báo **chưa đọc** *(suy luận: in đậm khớp `isReaded=false`)*. Bấm vào ô bất kỳ để mở chi tiết.
- **Phân trang:** Hiển thị 20 (chọn được), "Tổng cộng N kết quả", các số trang.

### 4.1. Chi tiết (người nhận) (`/announcements/list/{tab}/detail/{id}`)

- **Header:** "TB-xxxxx - Tiêu đề" + badge hiệu lực.
- **Thông tin:** ĐƠN VỊ BAN HÀNH, THỜI GIAN HIỆU LỰC ("Từ …" hoặc "Từ khi được duyệt"), link **Xem chi tiết** (mở rộng metadata), thời gian ban hành, ☆.
- **Nội dung:** rich text (bảng, ảnh, link), **File đính kèm** (tên, kích thước, loại).
- **Tương tác:** **Thích**, **Bình luận**, khung "Bình luận liên quan", "Viết bình luận" (có input file). Phần này ẩn khi thông báo tắt bình luận.
- Dữ liệu lấy qua `POST /im_api/announcements/{id}?isManagerView=false`. *(Suy luận: lời gọi này có thể ghi nhận "đã đọc" cho user hiện tại.)*

## 5. Quản Lý Thông Báo (`/announcements/manager/...`)

### 5.1. Danh sách

Giống danh sách người nhận, khác ở 3 điểm:

- Có nút **Tạo thông báo**.
- Dropdown tab theo vai trò (mục 2.1).
- Cột Trạng thái có đủ các nhãn: Nháp, Chờ duyệt, Đã từ chối, Đã thu hồi, Chưa/Đang/Hết hiệu lực.

Bộ lọc có cùng 5 trường, nhưng **Trạng thái** để trống mặc định ("Chọn trạng thái").

### 5.2. Chi tiết (`/announcements/manager/all/detail/{id}`)

Bố cục gồm cột trái (thông tin + nội dung) và cột phải (Thống kê, Lịch sử). Nút ← quay lại, menu **⋯** ở góc phải.

**Cột trái:**

- **Thông tin chung:** ĐƠN VỊ BAN HÀNH, LOẠI THÔNG BÁO, THỜI GIAN HIỆU LỰC.
- **VÒNG DUYỆT:** từng vòng #n kèm trạng thái (Đang chờ duyệt / Đã duyệt / Đã từ chối) và VỊ TRÍ CÔNG VIỆC DUYỆT. Vòng đã xử lý có thêm NGƯỜI DUYỆT và THỜI GIAN DUYỆT.
- **Người liên quan:** NGƯỜI TẠO, NGƯỜI NHẬN, CC.
- **Nội dung và đính kèm.**

**Cột phải:**

- **Thống kê:** chỉ có khi đã duyệt. Gồm Số người nhận / Đã đọc / Chưa đọc và nút **Xem chi tiết người đã đọc**.
- **Lịch sử:** người thao tác, thời gian, hành động (Đã tạo / Đã chỉnh sửa / Đã yêu cầu duyệt / Đã duyệt / Đã từ chối / Đã thu hồi thông báo) kèm "Lí do" nếu có, link **Xem thêm**. API: `GET /im_api/logs/{id}/{page}`.

**Nút và menu ⋯ theo trạng thái** (tài khoản ADMIN; cờ từ `POST /im_api/announcements/{id}?isManagerView=true`):

| Trạng thái | Nút trên header | Menu ⋯ | Cờ `true` trong API |
|---|---|---|---|
| Nháp (TB-00555) | Chỉnh sửa | Tùy chỉnh bình luận | canPostDraft, canPostWaitingApproval, **canPostDelete**, isCanAddTo/CC, isCreatedByMe |
| Chờ duyệt (TB-00573) | Chỉnh sửa, **Từ chối**, **Duyệt** | *(chưa mở)* | canPostDraft, canPostRejected, canPostApproved, canPostIsDelete |
| Đã từ chối (TB-00556) | Chỉnh sửa | Tùy chỉnh bình luận, Xóa | canPostDraft, canPostWaitingApproval, canPostEdit, canPostIsDelete |
| Đã duyệt / đang hiệu lực (TB-00551) | — | **Chỉnh sửa thời gian hết hiệu lực**, Tùy chỉnh bình luận, **Thu hồi**, **Xóa** | canPostWithdrawn, canPostIsDelete |
| Đã thu hồi (TB-00360) | — | *(chưa mở)* | canPostIsDelete |

Các modal trong menu ⋯ (chỉ mở rồi đóng):

| Modal | Nội dung |
|---|---|
| Chỉnh sửa thời gian hết hiệu lực | "Thời gian hiệu lực hiện tại đến: Chưa xác định thời hạn". "Thời gian hiệu lực mới đến" có 2 radio: **Hết hiệu lực ngay bây giờ** / **Thay đổi thành thời gian khác** (date, mặc định hôm nay). Nút Đóng / Lưu |
| Tùy chỉnh bình luận | Radio Hiển thị bình luận, reaction (đang chọn) / Không hiển thị. Nút Hủy / Cập nhật |
| Thu hồi | Tiêu đề "Thông báo", textarea **Lý do thu hồi** (placeholder "Nhập lý do"). Nút Hủy / Thu hồi |
| Xóa | "Xác nhận xóa thông báo – Bạn muốn xóa thông báo này?". Nút Hủy / Xóa |

## 6. Tạo thông báo (`/announcements/manager/create`)

Nút trên cùng: **Hủy** · **Xem trước** · **Lưu nháp** · **Yêu cầu duyệt**.

| Trường | Mô tả |
|---|---|
| Đơn vị ban hành | Dropdown có tìm kiếm. Danh sách đơn vị được ban hành |
| Loại | Dropdown, phụ thuộc đơn vị (trước khi chọn, Vòng duyệt hiện "Chọn loại thông báo để hiển thị vòng duyệt") |
| Gửi đến | Hiện sau khi chọn loại. Tự điền đối tượng mặc định (★), nút × xóa tất cả, icon sơ đồ để chọn thêm |
| CC | "Chọn đối tượng" |
| Vòng duyệt | Chỉ đọc, ví dụ "Vòng duyệt 1: Quản lý khu vực tại Khu vực Hồ Chí Minh" |
| Tiêu đề | Text |
| Nội dung | Editor rich text: undo/redo, Paragraph, cỡ chữ, màu chữ, căn lề, thụt lề, B/I/U/S, highlight, bullet/number list, bảng, link, ảnh, media, chèn thời gian, tìm kiếm, nhúng |
| File đính kèm | "Click hoặc kéo thả file để upload" |
| Thiết lập thời gian | **Bắt đầu**: "Bắt đầu hiệu lực từ khi được duyệt" (mặc định) / "Tùy chỉnh" (datetime, mặc định hôm nay 12:00 SA). **Hết hạn**: "Chưa xác định thời hạn" (mặc định) / "Vui lòng chọn" (datepicker có chọn giờ:phút AM/PM, Hủy/Xác nhận) |
| Tùy chỉnh bình luận | Hiển thị bình luận, reaction (mặc định) / Không hiển thị |
| Thiết lập nhắc nhở đọc | Công tắc **Nhắc tự động** (mặc định tắt) |

## 7. Loại thông báo (`/settings/announcementtypes`)

### 7.1. Danh sách

- Bộ lọc: **Chọn trạng thái**, **Chọn đơn vị ban hành**. Nút **Tạo loại thông báo**.
- Cột: Tên (cắt ngắn "…") · Nơi ban hành · Trạng thái (Đang hoạt động / Ngưng hoạt động) · Thời gian (`dd/MM`, năm cũ thì `dd/MM/yyyy`) · Thao tác. Bấm cả dòng để mở trang sửa.
- Tổng lúc khảo sát: **67** loại. API `settings/announcement_type/search?status=1` trả 62 loại hoạt động.

### 7.2. Form tạo / sửa

| Trường | Mô tả |
|---|---|
| TÊN LOẠI THÔNG BÁO | Text "Nhập tên loại thông báo" |
| ĐƠN VỊ BAN HÀNH | Dropdown đơn vị |
| VỊ TRÍ CÔNG VIỆC DUYỆT | Ghi chú "Nếu có nhiều người cùng vị trí công việc trong đơn vị, chỉ cần 1 người duyệt". Link **Thêm vòng duyệt**. Khi đã chọn đơn vị, lần bấm đầu tự thêm *Vòng duyệt #1* = vị trí quản lý của đơn vị (ví dụ "Trưởng phòng Digital Marketing tại Khu vực Hồ Chí Minh") kèm nút **Thay đổi**, và *Vòng duyệt #2* có nút **Thêm** |
| ĐỐI TƯỢNG NHẬN MẶC ĐỊNH | Bộ chọn đối tượng + checkbox **Cho phép người viết thêm đối tượng nhận** (`isCanAddTos`) |
| ĐỐI TƯỢNG CC MẶC ĐỊNH | Bộ chọn đối tượng + checkbox **Cho phép người viết thêm đối tượng CC** (`isCanAddCC`) |
| ĐỐI TƯỢNG TẠO THÔNG BÁO | Mặc định là user hiện tại (`canCreateByEnts`) |
| Trạng thái (cột phải) | **Hoạt động** – "User có thể tạo loại thông báo này" / **Ngưng hoạt động** – "Loại thông báo ngưng hoạt động sẽ không hiển thị khi tạo thông báo" |

- **Form tạo:** nút Hủy / **Lưu**.
- **Form sửa:** tiêu đề là tên loại + badge trạng thái, nút Hủy / **Cập nhật**. API trả `isTypeUsed` (loại đã được dùng) và `isNameChange`. *(Suy luận: hai cờ này dùng để khóa đổi tên hoặc cấu hình khi loại đã có thông báo.)*
- **Approver** trong API loại có `type: 2`, `approvedBy` = id vị trí công việc, `departmentId`: null nghĩa là "Tất cả {vị trí}", có giá trị nghĩa là "{vị trí} tại {đơn vị}".

## 8. API tham khảo (đọc)

Prefix: `https://ic.zuizui.io/call/im_api`. Mọi request kèm query `_hid`.

| Method | Endpoint | Dùng cho |
|---|---|---|
| POST | `/announcements/list/all[/is_or_not_yet_activateds\|/activatings\|/not_yet_activateds\|/expireds\|/readed\|/not_yet_readed]`, `/announcements/list/starreds` | Danh sách người nhận. Body là profile user hiện tại |
| POST | `/announcements/manager/all[/readed\|/not_yet_readed]`, `/manager/created/drafts\|sent`, `/manager/approve/waiting\|done`, `/manager/starreds` | Danh sách quản lý. Response `{data:{data:[…], totalCount}}` |
| POST | `/announcements/{id}?isManagerView=true\|false` | Chi tiết + cờ quyền (`canPost*`, `isCanAddTo/CC`, `isMeInApproveRound`, `isCreatedByMe`) |
| GET | `/announcements/{id}/receiver/get_all_total` | `{total, totalRead, totalNotRead, sentAtPublish, isSentAtPublishFallback, left, lastSyncedAt}` |
| GET | `/announcements/{id}/get_user?query=&page=&pageSize=` | Danh sách người nhận/đã đọc (`readStatus`, `readedAt`, vị trí chính/kiêm nhiệm) |
| GET | `/logs/{id}/{page}` | Lịch sử thao tác |
| GET | `/settings/announcementtypes?page=&page_size=` | Danh sách loại |
| GET | `/settings/announcement_type/search?departmentId=&status=1` | Loại hoạt động cho form tạo |
| GET | `/announcement/types/{typeId}` | Chi tiết loại |
| GET | `/announcement_type/departments` | Đơn vị được ban hành |

Các trường chính của thông báo: `id, code, name, typeId/typeName, fromDepartmentId/Name, tos[], cCs[], attachments[{id,name,url,size}], startedAt, endedAt, status, approveds[{approvedBy, departmentId, type, isApproved, isRejected, approvedAt, rejectedAt, approvedByName, approvedByUserName}], reasonLog, isComment, isStarred, isReaded, autoRemind, remindedAt, readCount, totalExpectedReceivers, createdByName, content, createdAt, updatedAt`.

## 9. Ghi chú cho test

### 9.1. Điểm bất thường quan sát được

1. **"Tất cả null" trong Người nhận** (TB-00574): danh sách người nhận hiện 10 lần "Tất cả null", tương ứng các đối tượng `type` 777/999 có `userName` rỗng. Tên đối tượng không render đúng.
2. **Trạng thái lệch giữa danh sách và chi tiết:** TB-00306 hiện "Hết hiệu lực" trong danh sách nhưng trang chi tiết hiện badge **"Đã duyệt"**. Tương tự, TB-00574 là "Chưa hiệu lực" trong danh sách nhưng "Đã duyệt" ở chi tiết. Chi tiết dùng status 4, không tính hiệu lực theo thời gian.
3. **Nháp hiển thị vòng duyệt "Đang chờ duyệt"** (TB-00555) dù chưa gửi yêu cầu duyệt.
4. **Nháp không có nút Xóa:** API trả `canPostDelete=true` nhưng menu ⋯ chỉ có "Tùy chỉnh bình luận". Nút Xóa chỉ hiện với `canPostIsDelete` (Đã từ chối, Đã duyệt). Cần xác nhận cách xóa nháp.
5. **Số người nhận lệch:** TB-00360 trên trang chi tiết là 840, còn `totalExpectedReceivers` trong danh sách là 836. Cần xác nhận cơ chế đồng bộ (`lastSyncedAt`).
6. **"Xem chi tiết người đã đọc"** không mở popup/trang nào trong phiên khảo sát (headless Chromium, đã thử 3 cách click, không có request bị chặn). Cần kiểm tra lại bằng trình duyệt thật.
7. **Tab "Đã đọc" của người nhận có thông báo "Đã thu hồi"**, trong khi tab "Tất cả" chỉ gồm Chưa/Đang/Hết hiệu lực. Hai tab dùng tiêu chí không nhất quán.
8. **Cờ quyền trong API danh sách quản lý luôn `false`** (`canPost*`); chỉ API chi tiết trả giá trị đúng. Không lỗi UI, nhưng không nên test quyền bằng API danh sách.
9. **Chính tả:**
   - "đển" trong mô tả "Nhắc tự động": "…gửi lời nhắc đển các nhân viên…".
   - "trị trí" trong ghi chú form sửa loại; form tạo viết đúng "vị trí".
   - Tên loại test "Tets 3 vòng duyệt" là dữ liệu test, không phải lỗi.
10. **Thứ tự cột "Thời gian"** không theo mã (TB-00310 nằm giữa các mã 55x). Cột này có thể là thời gian cập nhật/duyệt chứ không phải ngày tạo *(suy luận)*.
11. Toast "Xin lỗi, đã có lỗi khi thực hiện" xuất hiện trên mọi trang **do script chặn** `ta_api/receivefeedback/checkseen/add` (widget báo lỗi), **không phải lỗi module**.

### 9.2. Kịch bản nên test

- **Loại thông báo:**
  - Tạo loại với 1/2/3 vòng; vòng "Tất cả X" vs "X tại đơn vị".
  - Người nhận/CC mặc định; bật/tắt "Cho phép người viết thêm".
  - Giới hạn "Đối tượng tạo thông báo": user ngoài danh sách không thấy loại trong form tạo.
  - Ngưng hoạt động thì loại biến mất khỏi form tạo.
  - Sửa loại khi `isTypeUsed=true`.
- **Tạo thông báo:**
  - Bắt buộc: đơn vị, loại, tiêu đề, nội dung, người nhận.
  - Đổi đơn vị thì loại bị reset.
  - Upload file (dung lượng, định dạng).
  - Thời gian: bắt đầu tùy chỉnh ở quá khứ hoặc tương lai; hết hạn trước ngày bắt đầu phải bị chặn.
  - Xem trước; Lưu nháp rồi mở lại.
- **Duyệt nhiều vòng:**
  - Vòng n chỉ hiện ở "Chưa xử lý" của đúng người giữ vị trí, và chỉ sau khi vòng n-1 duyệt.
  - Nhiều người cùng vị trí: 1 người duyệt là đủ.
  - Từ chối có lý do; sửa rồi gửi lại thì các vòng bắt đầu lại từ đầu.
- **Hiệu lực:**
  - Thời gian bắt đầu ở tương lai thì trạng thái là "Chưa hiệu lực"; người nhận có thấy hay không cần xác nhận.
  - Hết hạn thì chuyển "Hết hiệu lực".
  - "Hết hiệu lực ngay bây giờ" trong modal Chỉnh sửa thời gian hết hiệu lực.
- **Thu hồi:**
  - Lý do bắt buộc.
  - Người nhận còn thấy không (hiện tại vẫn thấy trong tab "Đã đọc").
  - Banner thu hồi; thống kê sau thu hồi.
- **Xóa:** theo từng trạng thái; nháp (mục 9.1 #4).
- **Đọc / thống kê:**
  - Người nhận mở chi tiết → Đã đọc tăng (sau đồng bộ).
  - Tab Đã đọc/Chưa đọc; in đậm dòng chưa đọc.
  - Nhắc tự động 8:00 chỉ gửi người chưa đọc.
- **Bình luận:** tắt bình luận thì ẩn Thích/Bình luận ở phía người nhận.
- **Người nhận theo loại đối tượng:**
  - Đơn vị (có/không gồm đơn vị con), vị trí công việc, nơi làm việc, cá nhân, toàn công ty.
  - CC nhận được nhưng không trùng lặp.
- **Đánh dấu sao và tab Đánh dấu sao;** tìm kiếm; bộ lọc 5 trường; phân trang 20/… .

### 9.3. Chưa khảo sát (do giới hạn read-only)

- Không bấm Lưu nháp / Yêu cầu duyệt / Duyệt / Từ chối / Thu hồi / Xóa / Cập nhật / Lưu loại; không upload file; không thích/bình luận/đánh dấu sao.
- Chưa mở menu ⋯ ở trạng thái Chờ duyệt và Đã thu hồi. Chưa mở form **Chỉnh sửa** thông báo. Chưa mở modal Duyệt/Từ chối. Chưa mở được popup **Xem chi tiết người đã đọc** và **Xem trước**.
- Chưa mở dropdown chọn vị trí trong "Thay đổi" / "Thêm" vòng duyệt. Chưa duyệt chế độ "Theo vị trí công việc" và "Theo nơi làm việc" của bộ chọn đối tượng.
- Chỉ xem bằng một tài khoản ADMIN. Chưa kiểm tra góc nhìn người nhận thường, người duyệt không phải admin, và người không có quyền tạo.
- Đã mở chi tiết TB-00551 ở góc nhìn người nhận (`isManagerView=false`). Nếu API này ghi nhận đã đọc thì trạng thái đọc của tài khoản khảo sát với TB-00551 có thể đã thay đổi.
