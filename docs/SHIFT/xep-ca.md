# Xếp ca (Shift / SXCC) – Tổng hợp tính năng

> **Nguồn khảo sát:** staging `https://hr.zuizui.io/shift/calendar/employee` (app Xếp ca, prefix route `/shift/...`), org **THL (Tiên Học Lễ)**, tài khoản ADMIN.
> **Ngày khảo sát:** 04/12/2026.
> **Phạm vi:** chỉ xem. Có mở form tạo/sửa để đọc trường rồi đóng (Esc / Hủy / X), **không** bấm Lưu/Tạo/Gửi/Duyệt/Hoàn tất/Đồng bộ, không kéo thả ca, không bật/tắt cấu hình, không xuất/nhập file. Script khảo sát chặn mọi request ghi (POST/PUT/DELETE không phải truy vấn) ở tầng mạng. Log không ghi nhận request ghi nào tới API Xếp ca.
> Các nội dung ghi "*(suy luận)*" là suy ra từ giao diện hoặc API, chưa kiểm chứng bằng thao tác ghi.

## 1. Mục đích

Module **Xếp ca** (trong code/API gọi là **SXCC**, `shift_arrange`) dùng để xếp ca làm việc theo tuần hoặc tháng cho các **đơn vị chia ca**, thường là cửa hàng. Module gồm:

- **Kỳ chia ca:** hệ thống tự sinh kỳ theo chu kỳ cấu hình (hiện tại là 1 tuần/lần). Mỗi kỳ có một khoảng thời gian **mở thiết lập**. Trong khoảng đó, quản lý đơn vị xếp ca cho nhân viên rồi bấm **Hoàn tất chia ca**.
- **Định biên:** đặt định mức giờ công và số nhân sự theo tháng cho từng nhóm cửa hàng, để so sánh với giờ công đã chia.
- **Phía nhân viên:** xem lịch cá nhân hoặc lịch đơn vị, tạo **phiếu đổi ca**, **đăng ký phép**, **yêu cầu tạo công** và **phiếu làm thêm**.
- **Phía quản lý:** duyệt công, duyệt phép, duyệt yêu cầu công/phép, quản lý làm thêm và cấp lại mật khẩu cho nhân viên.
- **Báo cáo:** giờ công theo đơn vị và trạng thái công.
- **Phân quyền** riêng cho module, và **Cấu hình** chung.

## 2. Menu & đường dẫn

Sidebar `.hrv-menu-container` mặc định thu gọn thành cột icon và mở rộng khi rê chuột. Cuối sidebar có link nhanh **"Vào kỳ chia ca Tuần 50"**, trỏ tới kỳ đang mở.

| Nhóm | Mục menu | Route | Tiêu đề trang | Ghi chú |
|---|---|---|---|---|
| Cá nhân | Lịch làm việc cá nhân | `/shift/calendar/employee` | Lịch làm việc cá nhân | Trang mặc định |
| Cá nhân | Lịch làm việc đơn vị | `/shift/calendar/store` | Lịch làm việc đơn vị | |
| Cá nhân | *(Đăng ký ca)* | `/shift/register` | → `/permission` "Bạn không có quyền truy cập" | Link có trong DOM nhưng **không hiện** khi mở rộng menu. Xem mục 9 |
| Cá nhân | Làm thêm | `/shift/me/overtime/list` | Danh sách phiếu làm thêm | |
| Cá nhân | Phiếu đổi ca | `/shift/ticket` | Danh sách phiếu đổi ca | |
| Cá nhân | Nghỉ phép | `/shift/me/leaves` | Danh sách phiếu nghỉ phép của tôi | |
| Cá nhân | Thông tin thu nhập | `/shift/incomes/report/me` | Thu nhập của tôi | Tự thêm `?salaryPeriodId=` |
| Quản lý đơn vị | Kỳ chia ca | `/shift/campaign/list` | Danh sách kỳ chia ca | Chi tiết: `/shift/campaign/detail/{id}` |
| Quản lý đơn vị | Nhân viên | `/shift/supervisor/employees` | (danh sách NV) | Mặc định `?statusactive=1&employeetype=1` |
| Quản lý đơn vị | Duyệt công | `/shift/supervisor/timekeepingsheet/V2` | Duyệt công | |
| Quản lý đơn vị | Duyệt phép | `/shift/supervisor/leaves` | Danh sách phiếu nghỉ phép | |
| Quản lý đơn vị | Duyệt yêu cầu công phép | `/shift/supervisor/employeerequest` | Danh sách duyệt yêu cầu công, ca, phép | |
| Quản lý đơn vị | Cấp lại mật khẩu | `/shift/supervisor/passwordreset` | Lịch sử cấp mật khẩu | |
| Quản lý đơn vị | Quản lý làm thêm | `/shift/supervisor/overtime/list` | Quản lý làm thêm | |
| Thiết lập định biên | Kỳ định biên | `/shift/normperiod/list` | Danh sách kỳ định biên | Chi tiết: `/shift/normperiod/{id}/store` |
| Thiết lập định biên | Nhóm định biên | `/shift/norm_group` | Nhóm định biên | |
| Báo cáo | Giờ công theo đơn vị | `/shift/report/department` | Báo cáo giờ công theo đơn vị | |
| Báo cáo | Trạng thái công | `/shift/report/workinghours/state` | Báo cáo trạng thái công | |
| Phân quyền | — | `/shift/permission/config` | Phân quyền | |
| Cấu hình | — | `/shift/setting` | Cấu hình | 4 tab, mỗi tab có menu con bên trái (mục 7) |

Hai nút tạo dẫn ra **app HR chính** (layout khác, sidebar HR) thay vì mở form trong app Xếp ca:

- **Làm thêm → Tạo phiếu** mở `/me/overtime/create`.
- **Nghỉ phép → Tạo phép mới** mở `/me/leaves/create`.

"Ca làm việc" (định nghĩa ca cố định) **không** nằm trong app này mà ở HR `/timeconfigs/shifts`, theo menu API `me/getmenu`.

## 3. Khái niệm & luồng nghiệp vụ

| Khái niệm | Mô tả (quan sát) |
|---|---|
| Đơn vị chia ca | Danh sách đơn vị dùng xếp ca, ghi chú "Tự động đồng bộ đơn vị có loại là cửa hàng", có thể thêm tay. Kỳ chia ca đếm khoảng **157** đơn vị |
| Vị trí công việc chia ca | Chỉ nhân viên thuộc các vị trí này mới xuất hiện trong bảng chia ca, nhóm theo vị trí |
| Kỳ chia ca (campaign) | Sinh theo **Chu kỳ chia ca**. Cấu hình hiện tại là 1 tuần/lần, mở thiết lập từ **Thứ 5 00:00 đến Chủ nhật 24:00** của tuần trước. Có thể sinh kỳ thủ công theo `weekId` hoặc `monthId` (ví dụ có kỳ "Tháng 9 / 2026") |
| Trạng thái kỳ (danh sách) | "Đang mở thiết lập", "Đã hết hạn" |
| Trạng thái kỳ của một đơn vị (chi tiết) | Badge **"Chia ca"** (đang chia) và **"Hoàn tất chia ca"**. Khi đã hoàn tất, nút đổi thành **"Chỉnh sửa"**. Ngày hoàn tất có thể kèm nhãn **"trễ hạn"** |
| Hình thức chia ca | **Ca cố định**: theo khung giờ thiết lập sẵn. **Ca tự do**: kéo theo khung giờ bất kỳ. Hiện bật cả hai |
| Loại ca | Ví dụ "Ca chuẩn" (mặc định trong form), "Ca giao hàng", "Ca phó cửa hàng", "Làm thêm ca đêm"… Dùng để phân loại và thống kê |
| Khu vực làm việc | Ví dụ "Quầy Thu ngân", "Khô", "Rau củ"…, kèm "Công việc cần thực hiện mặc định" (checklist). Màu ca có thể đặt theo khu vực |
| Nghỉ giữa ca | Chỉ áp dụng cho ca tự do. Hiện có 2 mốc: 30 phút lúc 09:00 và 30 phút lúc 19:00, cho "Tất cả các ca". Hệ thống **tự trừ** khi tính giờ |
| Người hỗ trợ | Nhân viên từ đơn vị khác được thêm vào kỳ ("Thêm nhân viên hỗ trợ"). Có cấu hình cho phép chia ca trùng giờ với ca cố định của người hỗ trợ |
| Định biên | Định mức **số nhân sự** và **giờ công** theo tháng, cho từng **nhóm định biên** × **nhóm vị trí công việc**. Cửa hàng được gán nhóm theo các **trường phân loại** (Số tầng lầu, Số bàn, Doanh thu) |
| COL | Chi phí nhân sự (Cost of Labor) và tỷ lệ %COL/Doanh thu, hiển thị trong kỳ định biên |

**Luồng chính** *(dựng từ giao diện và cấu hình; bước ghi chưa thực hiện)*:

1. Cấu hình đơn vị chia ca, vị trí công việc chia ca, chu kỳ, hình thức ca, loại ca, khu vực, nghỉ giữa ca và màu.
2. *(Tùy chọn)* Mở kỳ định biên tháng. Quản lý hoặc admin nhập định biên cho từng cửa hàng.
3. Hệ thống sinh kỳ chia ca và mở thiết lập vào Thứ 5. Bước **Đăng ký ca** của nhân viên đang **tắt** (xem 7.2).
4. Quản lý đơn vị vào chi tiết kỳ và tạo ca theo một trong các cách: bấm **+** trên ô ngày; dùng menu **⋮** (chia hàng loạt, sao chép, từ Excel, bằng AI); hoặc **chuột phải** trên view khung giờ. Sau đó bấm **Hoàn tất chia ca**. Hoàn tất sau hạn sẽ bị đánh dấu "trễ hạn".
5. Nhân viên xem ca trên Lịch làm việc cá nhân/đơn vị, chấm công theo ca. Màu ô ca cho biết trạng thái: chưa chấm, đã chấm vào, chờ duyệt, đã duyệt, bị từ chối…
6. Phát sinh: **Phiếu đổi ca** (cần cửa hàng trưởng duyệt, vì cấu hình đang bật), **Yêu cầu tạo công** (với ca đã chia hoặc ca mới), **Nghỉ phép**, **Làm thêm**.
7. Quản lý duyệt các phiếu này ở nhóm *Quản lý đơn vị*. Số liệu tổng hợp nằm ở *Báo cáo*.

## 4. Nhóm Cá nhân

### 4.1 Lịch làm việc cá nhân (`/shift/calendar/employee`)

- **Thanh công cụ:** ☰ (ẩn/hiện panel trái), **Hôm nay**, ‹ ›, nhãn tháng; bên phải có **Đổi ca**, **Đăng ký phép**, **Yêu cầu tạo công**.
- **Panel trái:**
  - Thẻ ca hôm nay, ví dụ "Bạn không còn lịch làm việc trong ngày hôm nay (Không có xếp ca)".
  - Bảng **"Giờ công từ đầu tháng của tôi"**, cột *Loại ca / Giờ công*, các dòng: Đã xếp ca, Đã chấm công, Chờ duyệt, Đã duyệt, Đã từ chối.
  - **Chú thích ca** (12 trạng thái): Ca chưa chấm công, Ca đã chấm vào, Ca chờ duyệt, Ca đã duyệt, Ca bị từ chối, Ca NV yêu cầu tạo, Ca quản lý tạo tay, Chấm công ngoài IP/vị trí cho phép, Đi hỗ trợ đơn vị khác, Nghỉ phép chờ duyệt, Nghỉ phép đã duyệt, Ngày lễ.
- **Lưới tuần** T2–CN, theo mốc 30 phút từ 00:30 đến 23:30.
- **API:** `shift_arrange/timeworking/detail?weekId=DDMMYYYY`, `me/getshifscheckin`, `me/getdepartmentshiftditribution`, `shift_arrange/campaign/latest/`.

### 4.2 Lịch làm việc đơn vị (`/shift/calendar/store`)

- Giống lịch cá nhân. Khác biệt: có dropdown **Đơn vị**, dropdown chế độ xem **Xem lịch ngày / Xem lịch tuần**, và mục **"Đồng nghiệp đang ở đơn vị"**.
- Trạng thái trống hiển thị "Hiện tại không có lịch làm việc".
- **API:** `shift_arrange/timeworking/store/detail?departmentId=&date=&isWeek=`.

### 4.3 Form "Đổi ca" (từ lịch, hoặc nút **Đổi ca** ở `/shift/ticket`)

Modal **"Yêu cầu đổi ca"**:

| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| Đơn vị | * | |
| Nhân viên đổi | * | Báo "Không có ca có thể đổi trong đơn vị này" khi người dùng không có ca |
| Ca nguồn | * | |
| Nhân viên được đổi | * | Chỉ gồm người cùng **nhóm đổi ca** (vị trí). Nếu không có ai: "Không có người thuộc vị trí công việc có thể đổi ca với bạn trong đơn vị này" |
| Ca đích | | |
| Ghi chú | | textarea |

Nút: **Hủy**, **Gửi yêu cầu** (không bấm). API đọc: `shift_arrange/shift_ticket/user_changed`, `shift_arrange/timeworking/shifts?departmentId=`.

### 4.4 Form "Đăng ký phép" (modal "Tạo Phép" trên lịch)

| Trường | Bắt buộc |
|---|---|
| Ca làm việc | * |
| Người duyệt trực tiếp | * |
| Loại phép | * |
| Thời gian nghỉ: Từ ngày / Đến ngày | (không có dấu *) |
| Tổng thời gian nghỉ phép | tự tính, hiển thị "0 ngày" |
| Lý do nghỉ phép | * |
| Người theo dõi | "+ Thêm người theo dõi" |

Modal còn có link "Xem danh sách phiếu nghỉ phép của tôi" và nút **Huỷ** / **Gửi yêu cầu**.

> Trang **Tạo phép mới** (`/me/leaves/create`, app HR) có bộ trường khác: thêm **Thời gian nghỉ \*** (Nghỉ nguyên ngày / Nghỉ buổi sáng / Nghỉ buổi chiều) và **Loại bệnh**. Ở đây *Người duyệt trực tiếp* được điền sẵn và không có dấu \*. Nút là **Hủy / Lưu**.

### 4.5 Form "Yêu cầu tạo công"

Modal có 2 tab: **Đã có ca được chia** (mô tả: quên chấm công…) và **Tạo ca mới**.

| Trường (tab "Đã có ca được chia") | Bắt buộc | Ghi chú |
|---|---|---|
| Đơn vị | | "Chọn đơn vị" |
| Ngày làm việc | | "Chọn ngày" |
| Ca làm việc | | "Chọn ca làm việc" |
| File đính kèm | * | Kéo thả; định dạng docs, xlsx, png, pdf…; tối đa 30 MB |
| Lý do | | "Nhập lý do yêu cầu tạo công..." |

Tab *Tạo ca mới* chưa mở. Hai tab tương ứng với 2 công tắc trong *Cấu hình chức năng sử dụng*.

### 4.6 Làm thêm (`/shift/me/overtime/list`)

- **Tab:** Tất cả, Chờ duyệt, Đã duyệt, Từ chối, Đã hủy, **Đang theo dõi** (hiện là 5, trong khi các tab khác đều 0).
- **Bộ lọc:** Sắp xếp theo *Ngày đăng ký*; *Ngày đăng ký* mặc định là tháng hiện tại.
- Nút **Tạo phiếu** chuyển sang `/me/overtime/create`. Form gồm:
  - Dòng hạn mức: "Tổng thời gian làm thêm của bạn là 55 giờ/Tháng, đã đăng ký 0, còn lại 55".
  - **Lịch làm thêm \***: Ngày đăng ký, Làm thêm từ, Làm thêm đến, Trừ thời gian nghỉ giữa ca (giờ), Tổng thời gian làm thêm.
  - **Loại lý do \***, File đính kèm, Người theo dõi.
  - Nút Hủy / Tạo phiếu.
- **API:** `me/signovertime/list`, `me/signovertime/getcount`, `POST me/signovertime/getconfig`.

### 4.7 Phiếu đổi ca (`/shift/ticket`)

- **Tab:** Tôi đổi (`type=0`), Đổi cho tôi (`type=1`), Tôi duyệt (`type=2&statuses=1`), Tất cả (`type=3`).
- **Bộ lọc:** Thời gian tạo, mặc định 30 ngày gần nhất.
- **Nút:** Xuất dữ liệu, Đổi ca.
- **Cột:** Mã phiếu, Đơn vị, Nhân viên đổi, Ca nguồn, Nhân viên được đổi, Ca đích, Thời gian tạo, Trạng thái.
- Hiện cả 4 tab đều trống ("Chưa có phiếu đổi ca").
- **API:** `shift_arrange/shift_ticket/paging`.

### 4.8 Nghỉ phép (`/shift/me/leaves`)

- **Tab:** Danh sách phiếu nghỉ phép, Chi tiết phép tồn. Bộ lọc *Thời gian nghỉ phép*.
- **Cột:** Tên nhân viên, Loại phép, Thời gian nghỉ, Trạng thái, Lý do nghỉ, Ngày tạo phép, Người phê duyệt, Tính năng. Danh sách nhóm theo tháng ("THÁNG 11 NĂM 2026"…).
- **API:** `me/leave/history?fromDate=…&toDate=…?page=1&`. Lưu ý query string có **hai dấu `?`** (xem mục 9).

### 4.9 Thông tin thu nhập (`/shift/incomes/report/me`)

- Bộ lọc **Kỳ lương** (ví dụ T11/2026).
- Bảng 1 dòng của chính người dùng. Các cột là thành phần lương lấy từ công thức (ví dụ "Ngày công chuẩn", "Số tháng thâm niên", "Thu nhập tính thuế"…). Giá trị không ghi lại ở đây.
- **API:** `me/salaryEmployees`, `salaryFormulas/getbysetting`.

## 5. Nhóm Quản lý đơn vị

### 5.1 Kỳ chia ca – danh sách (`/shift/campaign/list`)

- **Cột:** Kỳ (ví dụ "Tuần 50 / 2026", "07/12 - 13/12"), Ngày mở thiết lập, Ngày hết hạn, Trạng thái, Đơn vị hoàn tất chia ca (x/157).
- Phân trang tự động khi cuộn (`campaign/paging?page=1,2…&page_size=20`). Không có nút tạo kỳ trên trang này; sinh kỳ nằm trong Cấu hình.
- Số liệu hiện tại: Tuần 50 "Đang mở thiết lập" 0/157; Tuần 49 4/157; các tuần trước 0–4 đơn vị hoàn tất.

### 5.2 Kỳ chia ca – chi tiết (`/shift/campaign/detail/{id}`)

Mỗi cặp *(kỳ, đơn vị)* có `id` riêng. Khi đổi đơn vị trong dropdown, URL đổi theo.

**Header:**

- Breadcrumb "Kỳ chia ca / Tuần 50 (07/12 - 13/12)".
- Dropdown **kỳ** (`campaign/period_options`) và dropdown **đơn vị** (có ô tìm).
- Khoảng ngày, badge trạng thái.
- Nút **Hoàn tất chia ca**, hoặc **Chỉnh sửa** nếu kỳ đã hoàn tất.
- Menu **⋮**: Thêm nhân viên hỗ trợ, Sao chép dữ liệu theo ngày, Sao chép dữ liệu kỳ quá khứ, **Chia ca bằng AI**, Chia ca hàng loạt, Chia ca từ Excel, Thiết lập màu ca, Tên viết tắt cho ca.

**Tab:**

| Tab | Nội dung |
|---|---|
| Thông tin chung | Kỳ, Đơn vị, Ngày mở thiết lập, Ngày hết hạn thiết lập, Ngày hoàn tất kỳ (ví dụ "03/12/2026 09:44 - trễ hạn"), Quản lý; bảng **Bảng công đã chia (h)** (Tên / Kỳ / Tháng); khối "Giờ công đã chia / Định biên tháng N" |
| Xem theo kỳ (mặc định) | Ma trận: hàng là *Vị trí công việc → Nhân viên* (kèm tổng giờ), cột là các ngày. Dòng cuối "Tổng giờ công trong ngày"; góc phải "Tổng: X giờ" |
| Xem theo ngày | Timeline 01:00–23:00 theo nhân viên, kèm dòng tham khảo từ **API tham khảo** (ví dụ "Item Code" với số liệu theo giờ) và dòng "Nhân sự" |
| Xem theo khung giờ làm việc | Gantt 7 ngày × 24 giờ, dòng "Số nhân viên trong ca". Mẹo: Shift + lăn để cuộn ngang; **chuột phải** mở menu gợi ý tạo ca; kéo gần mép để tự cuộn |
| Thống kê | Theo ngày: "Số nhân sự/ca/ngày", Ngày nghỉ, Tổng, từng khung giờ ca kèm số NV |

**Thao tác trên ô (ngày × nhân viên):**

- Hover hiện **+ (Tạo)** và **…**.
- Bấm **+** mở danh sách **"Đã chia gần đây"** (ví dụ "16:30 - 18:30 (2h)", "20:00 - 05:00 (9h)" có icon trăng cho ca qua đêm). Ô tìm "Nhập tên ca hoặc khung giờ" có nút ↗ để mở form đầy đủ. Bấm một dòng gợi ý có thể **tạo ca ngay** *(suy luận)*, nên không bấm.
- Menu **…** gồm Sao chép, Dán, **Đánh dấu ngày nghỉ**.
- Bấm vào một ca có sẵn mở panel chi tiết: Hình thức chia ca (Ca tự do), Khung giờ, Nghỉ giữa ca, Thời gian làm việc, Loại ca, Người xếp ca, Thời gian xếp ca, Ghi chú (có bút sửa).

**Form "Chia ca cho {NV} – {ngày}"** (mở bằng ↗):

| Trường | Bắt buộc | Giá trị/Options |
|---|---|---|
| Ca làm việc | * | Ca tự do (mặc định), Khối nhân sự, Ca 13h30-13h40 cho phòng AI, DC6. Ca 22:00-06:00 (ca cố định áp dụng cho NV) |
| Là ca qua đêm | | checkbox, có tooltip ⓘ |
| Khung giờ | | Từ → Đến (dropdown) |
| Màu | | color picker |
| Giờ nghỉ giữa ca | | Chọn |
| Khu vực làm việc | | Chọn |
| Công việc cần thực hiện | | Chọn |
| Loại ca | | mặc định **Ca chuẩn** |
| Ghi chú | | textarea |

Nút **Huỷ** / **Tạo** (Tạo bị disable khi chưa đủ dữ liệu).

**API chính:**

- Đọc kỳ: `campaign/getbyid`, `campaign/all/week?weekId=`, `normperiod/store_detail/in_month`.
- Cấu hình phụ: `setting/area/all`, `setting/relax-time/all`, `setting/color`, `setting/shortname`, `connectapi/referdatashift`, `connectapi/datahuman`.
- Khi mở ô: `get_history_shift_by_users`, `campaign/getlistshiftfixed?haraId=`.

Ví dụ dữ liệu: *Cửa hàng Xếp Ca*, Tuần 49, có 2 NV vị trí "Nhân viên QC", tổng 41 giờ. Giờ đã trừ nghỉ giữa ca: ca 08–12 và 19–21 bị trừ 30 phút, nên 22 h thô còn 20,5 h/NV. Số liệu khớp giữa các tab.

### 5.3 Nhân viên (`/shift/supervisor/employees`)

- Danh sách 944 NV "Đang làm việc", với ô "Chọn đơn vị" và ô tìm "Nhập mã, tên, số điện thoại…".
- **Cột:** Nhân viên, Loại quá trình, Trạng thái làm việc, Đơn vị, Vị trí công việc, Quản lý trực tiếp, Ngày bắt đầu làm việc, Trạng thái HĐLĐ, Loại HĐLĐ, Hình thức làm việc, Số điện thoại, Ngày sinh, Ngày nghỉ việc, Quyền, VTCV chi tiết, cùng các trường tùy chỉnh ("Chọn file", "hà test", "Chứng chỉ").
- **API:** `supervisor/employees/list?...&isCheckSXCCSupervisor=true`.

### 5.4 Duyệt công (`/shift/supervisor/timekeepingsheet/V2`)

- **Nút:** Xuất dữ liệu, **Duyệt theo điều kiện** (không mở).
- **Bộ lọc:** Đơn vị (mặc định 1 đơn vị của người dùng), ô tìm "tên, mã nhân viên", nút Đặt lại.
- **Cột:** Nhân viên, **Công đã duyệt/Công đã chấm** (ví dụ 32/32), 7 cột ngày của tuần. Ô hiển thị giờ vào ca (08:00) hoặc nhãn phép, ví dụ "NKL (184 ng)", "Thai s...áng (110 ng)".
- **API:** `supervisor/approve/list?isGetByRole=true&fromDate&toDate&departmentIds&directApprove&nondirectApprove`.

### 5.5 Duyệt phép (`/shift/supervisor/leaves`)

- **Bộ lọc:** Khoảng thời gian, Nhân viên (tìm), Đơn vị (mặc định HRW_QC), Chức danh, Loại phép, Trạng thái.
- **Cột:** checkbox, Tên nhân viên, Ca làm việc, Loại phép, Đơn vị, Thời gian tạo, Trạng thái (Mới tạo / Đã duyệt…), Từ ngày, Đến ngày, Tổng ngày nghỉ.
- **API:** `supervisor/leaves?departmentId=`.

### 5.6 Duyệt yêu cầu công phép (`/shift/supervisor/employeerequest`)

- **Bộ lọc:** Loại yêu cầu, Đơn vị, Vị trí công việc, Nhân viên (tìm).
- **Cột:** Người yêu cầu, Loại yêu cầu (*Yêu cầu tạo công*, *Yêu cầu duyệt công*…), Yêu cầu duyệt cho ngày (khoảng giờ), Ghi chú yêu cầu, Ngày tạo yêu cầu, Tính năng.
- **API:** `supervisor/employeerequest/paging`.

### 5.7 Cấp lại mật khẩu (`/shift/supervisor/passwordreset`)

- **Nút:** **Cấp mật khẩu mới**, Cấp mật khẩu. Hai nút này **không mở**, vì là thao tác thay đổi mật khẩu.
- **Bộ lọc:** Nhân viên (tìm theo tên/mã), Trạng thái.
- **Cột:** Nhân viên, Trạng thái (Đã cấp…), Ngày gửi yêu cầu, Ngày cấp, Người cấp, Thao tác.
- **API:** `employeerequest/managed?typeId=6`.

### 5.8 Quản lý làm thêm (`/shift/supervisor/overtime/list`)

- **Nút:** Nhập dữ liệu, Xuất dữ liệu, Tạo và duyệt phiếu (không mở).
- **Tab:** Chờ tôi duyệt (0), Đã duyệt (1), Từ chối (0), Tất cả (5).
- **Bộ lọc:** ô tìm, Sắp xếp theo Ngày đăng ký, khoảng ngày đăng ký (tháng hiện tại).
- **API:** `supervisor/signovertime/list|getcount`, `overTimeConfig/getconfig`.

## 6. Thiết lập định biên & Báo cáo

### 6.1 Kỳ định biên (`/shift/normperiod/list`)

- **Cột:** Kỳ (Tháng M/YYYY), Số ngày trong kỳ, Ngày mở thiết lập, Ngày đóng thiết lập, Trạng thái (Đang mở thiết lập / Đã đóng), Số CH hoàn thành. Tổng 70 kỳ.
- Kỳ tháng N mở trong tháng N-1, từ ngày 1 lúc 00:30 đến ngày 31 lúc 24:00 theo cấu hình. Ví dụ Tháng 1/2027 mở 01/12–31/12/2026.
- **Chi tiết** (`/shift/normperiod/{id}/store`):
  - Nút **Điều chỉnh ngày đóng thiết lập**, **Xuất dữ liệu**.
  - Thẻ tóm tắt: Số ngày, Ngày mở/đóng, Trạng thái, Số CH hoàn thành.
  - **Cột** bảng cửa hàng: Đơn vị, Trạng thái, Người cập nhật, Ngày cập nhật. Nhóm *Số liệu thiết lập*: Doanh thu, Nhóm, Số nhân sự, Giờ công, COL, %COL. Nhóm *MTD (đến hết ngày 04/12)*: Doanh thu, Số nhân sự, Giờ công. Nhóm *Tháng này (dự kiến)*: Doanh thu, Số nhân sự, Giờ công.

### 6.2 Nhóm định biên (`/shift/norm_group`)

- **Nút:** Nhập dữ liệu, **Thêm nhóm định biên**. Ô tìm "Nhập tên nhóm định biên...".
- **Cột:** Nhóm định biên, Số tầng lầu, Số bàn, Doanh Thu (dạng khoảng), Tổng định biên headcount, Tổng định biên giờ công, Người cập nhật, Ngày cập nhật. Hiện có 9 nhóm.
- **Form "Tạo nhóm định biên":**

| Khối | Trường |
|---|---|
| Tên nhóm | text "Nhập tên nhóm định biên..." |
| Thông tin đơn vị | Một cặp **Từ – Đến** cho mỗi *trường phân loại cửa hàng*: Số tầng lầu, Số bàn, Doanh Thu |
| Định biên hàng tháng | Với mỗi *nhóm vị trí công việc* (Nhóm Quản lý, Nhóm Nhân viên, Nhóm Phòng Ban (Thiện Báo cáo), Nhóm ngoại lệ): **Số nhân sự** (người) và **Giờ công** (giờ) |

Form không có dấu \* nào. Nút: Tạo nhóm định biên.

### 6.3 Báo cáo giờ công theo đơn vị (`/shift/report/department`)

- **Tab:** Số liệu tổng quan, Giờ công theo nhân viên, Giờ công so với định biên. Checkbox "Bao gồm số liệu đơn vị con".
- **Tổng quan:**
  - "Số liệu chờ duyệt được tính trong kỳ lương hiện tại": Số công chờ duyệt, Số phiếu nghỉ phép chờ duyệt, Số yêu cầu công/phép chờ duyệt.
  - "Giờ công trong tháng 12": chọn Tổng quan / Trung bình 1 ngày / Tháng. Các chỉ số: Giờ công định biên, Giờ công đã xếp, % đã xếp/định biên, Giờ công đã duyệt, % đã duyệt/định biên.
  - Thông báo "Số liệu chưa được thiết lập".
- **Giờ công theo nhân viên:**
  - Bộ lọc: thời gian (01/12–31/12), Loại ca, Nhóm.
  - Cột: Nhân viên, Đơn vị, Đã xếp ca (h), Đã chấm công (h), Đã duyệt (h), Chưa duyệt (h), Đã từ chối (h). Nhóm theo vị trí, có dòng Tổng cộng.
- **Giờ công so với định biên:** cột Vị trí công việc, MTD đến ngày 04/12 (h), Định biên (h), Giờ công dự kiến tháng này (h).

### 6.4 Báo cáo trạng thái công (`/shift/report/workinghours/state`)

- "Xem theo: Đơn vị", nút Xuất dữ liệu, bộ lọc Thời gian (01/12–31/12/2026).
- **Cột:** Đơn vị, Đã xếp ca (h), Đã chấm công (h), Chờ duyệt (h), Đã duyệt (h), Đã từ chối (h), có dòng Tổng cộng. Có 157 đơn vị.
- **API:** `shift_arrange/report/units/workinghours?...&fromDate=undefined&toDate=undefined` (xem mục 9).

## 7. Phân quyền & Cấu hình

### 7.1 Phân quyền (`/shift/permission/config`)

- **Nút:** Thêm nhóm quyền, link "Các đối tượng có quyền mặc định". Ô tìm theo tên nhóm.
- **Cột:** Nhóm quyền, Mô tả, Người cập nhật, Ngày cập nhật, Trạng thái (Đang sử dụng / Ngưng sử dụng). Hiện có 4 nhóm.
- **Form "Thêm nhóm quyền":** Tên nhóm quyền, Mô tả, công tắc **Đang sử dụng**, 2 tab **Quyền truy cập** / **Đối tượng áp dụng**. Danh sách quyền:

| Nhóm | Quyền |
|---|---|
| Lịch làm việc | Xem lịch làm việc (tất cả đơn vị) |
| Phiếu đổi ca | Xem phiếu đổi ca (tất cả đơn vị); Xuất dữ liệu |
| Kỳ chia ca | Thiết lập kỳ chia ca (tất cả đơn vị); Xem kỳ chia ca (tất cả đơn vị) |
| Kỳ định biên | Điều chỉnh ngày đóng thiết lập; Xuất dữ liệu kỳ định biên; Thiết lập định biên (tất cả đơn vị); Xem định biên (tất cả đơn vị) |
| Nhóm định biên | Thiết lập nhóm định biên; Xuất dữ liệu nhóm định biên; Xem nhóm định biên |
| Báo cáo | Xem báo cáo trạng thái công; Xem báo cáo giờ công theo đơn vị (tất cả đơn vị) |

Nút: Hủy / Lưu (không bấm).

### 7.2 Cấu hình (`/shift/setting`)

Có 4 tab trên cùng (`.tabs-sxcc-setting-item`), mỗi tab có menu con bên trái (`.sxcc-setting-tab-left__item`). Trạng thái ghi lại theo ảnh chụp ngày 04/12/2026.

> ⚠️ Các **công tắc** (toggle) hiển thị trực tiếp, không cần bấm "Chỉnh sửa". Bấm vào có thể lưu ngay *(suy luận)*. Khi test cần cẩn thận.

**Tab Cấu hình chung**

| Mục | Nội dung |
|---|---|
| Vị trí công việc chia ca | Bảng Vị trí công việc / Người cập nhật / Ngày cập nhật (20 vị trí, ví dụ Tư vấn bán hàng, Nhân viên thu ngân, Cửa hàng trưởng…). Nút **Thêm vị trí công việc** |
| Cấu hình chức năng sử dụng | 4 công tắc, **đều BẬT**: Thiết lập định biên; Đổi ca; Yêu cầu tạo công với ca đã chia; Yêu cầu tạo công với ca mới |
| Đồng bộ dữ liệu | Đồng bộ vào kỳ hiện tại: cửa hàng mới, vị trí mới, NV mới vào cửa hàng, NV nghỉ việc giữa kỳ. Nút **Đồng bộ ngay**. Ghi chú: hệ thống tự đồng bộ lúc 0 giờ mỗi đêm |
| Người phụ trách | 1 người phụ trách (picker nhân viên). "Nhân viên sẽ liên hệ với người phụ trách khi có các vấn đề phát sinh về xếp ca" |
| Đơn vị chia ca | "Tự động đồng bộ đơn vị có loại là cửa hàng". Nút **Thêm đơn vị**. Danh sách tên đơn vị (khoảng 150) |

**Tab Chia ca**

| Mục | Nội dung |
|---|---|
| Các bước chia ca | Checkbox (sửa qua nút **Chỉnh sửa**): *Thiết lập ca*, gồm Thủ công hoặc Tự động ("Hệ thống tự động tạo ca cho nhân viên đăng ký") — đang **TẮT**; *Đăng ký ca* — **TẮT**; *Chia ca* — **BẬT** |
| Hình thức chia ca | Ca cố định ☑; Ca tự do ☑. Thiết lập ca tự do: Loại ca mặc định = "CA THU NGÂN BUỔI SÁNG (THU NGÂN 01)"; ☑ Không cho phép chấm thêm ca khác; ☑ Bắt buộc kết ca. Cách duyệt: ☑ Duyệt chi tiết, ☐ Duyệt như đã chấm, ☑ Khác = "Duyệt nhanh nguyên ca/ nửa ca" |
| Loại ca | Nút **Thêm loại ca**; cột Tên ca / Người cập nhật / Ngày cập nhật (5 loại) |
| Khu vực làm việc | Nút **Thêm**; cột Khu vực làm việc / Công việc cần thực hiện mặc định / Người cập nhật / Ngày cập nhật |
| Nghỉ giữa ca | "Chỉ áp dụng với ca tự do". Nút **Thêm**; cột Thời gian nghỉ / Giờ bắt đầu / Điều kiện áp dụng / Ngày cập nhật |
| Người hỗ trợ | Nút Chỉnh sửa; "Cho phép chia ca trùng thời gian với ca cố định" (API `isOverlapWithFixedShiftAllowed=true`) |
| Thời gian mở kỳ | Chu kỳ chia ca: 1 tuần 1 lần, từ Thứ 5 00:00 đến Chủ nhật 24:00. Cảnh báo: thay đổi sau 0 giờ ngày mở kỳ không áp dụng cho kỳ sau. **Sinh kỳ thủ công**: nút **Xóa kỳ**, **Sinh kỳ**; ô *Sinh kỳ theo tuần (weekId)* và *Sinh kỳ theo tháng (monthId)* |
| Khung giờ làm việc | Từ 00:00 đến 24:00 (nút Chỉnh sửa) |
| Màu ca | Công tắc "Thiết lập màu ca chung cho toàn bộ hệ thống" — **BẬT**. Nếu tắt, quản lý từng đơn vị tự đặt màu. Dropdown "Theo khu vực làm việc"; bảng Ca làm việc / Màu ca (color picker từng dòng) |
| API thông tin tham khảo chia ca | Nút **Thêm API**; cột Tên cột / API link / Người cập nhật / Ngày cập nhật. Ví dụ "Item Code" trỏ tới một webhook. Số liệu hiện ở tab *Xem theo ngày* của kỳ |

**Tab Thiết lập định biên**

| Mục | Nội dung |
|---|---|
| Nhóm vị trí công việc | Nút **Thêm nhóm vị trí công việc**; cột Nhóm / Vị trí công việc / Người cập nhật / Ngày cập nhật (4 nhóm) |
| Trường phân loại cửa hàng | Nút **Thêm trường**; hiện có Số tầng lầu, Số bàn, Doanh Thu |
| Thời gian mở kỳ | Mở kỳ định mức tháng tới từ Ngày 1 00:30 đến Ngày 31 24:00 |
| Cách tính chi phí theo giờ dự kiến | "Thiết lập chi phí theo giờ cố định theo vị trí công việc" |
| Cấu hình %COL/Doanh thu | "Hiển thị thông tin %COL/Doanh thu" |
| Cấu hình khác | ☐ Cho phép Quản lý cấp trên thiết lập định biên cho các cửa hàng họ quản lý (TẮT); ☑ Cộng giờ làm thêm đã duyệt vào tổng giờ công đã chia của cửa hàng (BẬT) |

**Tab Đổi ca**

| Mục | Nội dung |
|---|---|
| Cấu hình đổi ca | ☑ Yêu cầu cửa hàng trưởng duyệt phiếu đổi ca (BẬT); ☐ Thông báo cho Quản lý trực tiếp của Đơn vị cha khi phiếu đổi ca hoàn tất (TẮT) |
| Nhóm đổi ca | "Các vị trí công việc có thể đổi ca cho nhau". Nút **Thêm nhóm đổi ca**; cột Nhóm / Vị trí công việc trong nhóm / Người cập nhật / Ngày cập nhật (2 nhóm) |

## 8. API tham khảo (đọc)

Tất cả nằm dưới `https://hr.zuizui.io/call/hr_api/`.

- **Kỳ chia ca:** `shift_arrange/campaign/{paging|getbyid|latest/|period_options|all/week|getlistshiftfixed}`
- **Lịch:** `shift_arrange/timeworking/{detail?weekId=|store/detail|shifts}`
- **Cấu hình:** `shift_arrange/setting/{time/list|area/all|relax-time/all|color|shortname|jobtitles|field/paging|group_jobtitle/paging|group_changedshift/paging}`, `shift_arrange/other_setting{?type=N|/all|/general|/general_settings?type=9}`, `shift_arrange/system/{settings|setting/color}`
- **Định biên:** `shift_arrange/normperiod/{paging|store/paging|store_detail/in_month}`, `shift_arrange/norm_group/{paging|all}`
- **Báo cáo:** `shift_arrange/report/{units/workinghours|units/total_working_hours|employees/workinghours|data/department|data/waiting_approved/department|working_in_month}`
- **Đổi ca:** `shift_arrange/shift_ticket/{paging|user_changed}`
- **Quyền:** `shift_arrange/access/permission/{me|all}`
- **Quản lý:** `supervisor/{approve/list|leaves|employeerequest/paging|signovertime/list|employees/list}`

## 9. Ghi chú cho test

### 9.1 Bất thường / nghi lỗi quan sát được

1. **Báo cáo trạng thái công gửi `fromDate=undefined&toDate=undefined`.** UI hiển thị bộ lọc "Thời gian: 01/12/2026 - 31/12/2026", nhưng API `report/units/workinghours` và `total_working_hours` nhận `undefined`. Toàn bộ 157 đơn vị và dòng Tổng cộng đều bằng **0**. Trong khi đó, báo cáo theo đơn vị cho HRW_QC có 48 h đã duyệt trong tháng 12. Nghi lỗi lọc thời gian.
2. **Số giờ duyệt lệch giữa các tab báo cáo** (đơn vị HRW_QC, tháng 12):
   - Tab *Tổng quan*: "Giờ công đã duyệt **24** giờ".
   - Tab *Giờ công theo nhân viên*: tổng Đã duyệt **48** h (2 NV × 24 h).
   - Tab *Giờ công so với định biên*: MTD **64** h.
   Cần làm rõ công thức (có thể khác phạm vi hoặc tính cả làm thêm).
3. **Chi tiết kỳ Tuần 49 (30/11–06/12), Cửa hàng Xếp Ca:** "Bảng công đã chia" có cột *Kỳ* = 20,5 h/NV nhưng cột *Tháng* = **0**, và khối ghi "Định biên **tháng 11**". Mọi ca của kỳ lại rơi vào 03–05/12 (tháng 12). Nghi gán tháng theo ngày bắt đầu kỳ.
4. **"Đăng ký ca" (`/shift/register`):** link có trong DOM sidebar nhưng bị ẩn. Vào thẳng thì bị chuyển sang `/permission` "Bạn không có quyền truy cập", dù tài khoản là ADMIN. Có thể do bước *Đăng ký ca* đang tắt trong Cấu hình *(suy luận)*. Nên có thông báo rõ hơn thay vì báo lỗi quyền.
5. **Ngày hết hạn kỳ hiển thị không thống nhất.** Danh sách kỳ ghi "Thứ Hai, 07/12 lúc 00:00", còn chi tiết ghi "06/12/2026 23:59".
6. **Kỳ hoàn tất trễ hạn vẫn được chấp nhận.** Ví dụ Tuần 49 hoàn tất 03/12 09:44, nhãn "trễ hạn", ca được xếp sau khi kỳ hết hạn. Cần xác nhận đây là quy tắc mong muốn.
7. **Danh sách kỳ chia ca bị thiếu tuần.** Không có Tuần 36, 37, 39; có kỳ "Tháng 9 / 2026" (01/09–30/09) chồng lên Tuần 38. Đây là dữ liệu sinh kỳ thủ công (`monthId`/`weekId`). Kiểm tra xem kỳ tuần và kỳ tháng chồng nhau có được chặn không.
8. **Kỳ định biên Tháng 12/2026** có "Số CH hoàn thành **0/0**" và bảng cửa hàng rỗng. Các tháng 11 và 10 có mẫu số 157/154. Có thể chưa sinh dữ liệu cửa hàng cho kỳ.
9. **Nhóm định biên "Nhom87"** có Doanh thu "20,000,000 - **7,000,000**" (Từ > Đến) và Tổng định biên giờ công 287,110. Form không có ràng buộc Từ ≤ Đến.
10. **Khu vực làm việc** có 2 dòng trùng tên "Quầy Khô - Ca Sáng" (cùng người, cùng thời điểm). Có thể thiếu kiểm tra trùng tên.
11. **Vị trí công việc chia ca:** dòng "Tư vấn bán hàng" bị trống *Người cập nhật*.
12. **Duyệt công:** 1 NV hiển thị chức danh "**null - null**".
13. **API lịch sử phép cá nhân** có URL sai cú pháp: `me/leave/history?fromDate=…&toDate=…?page=1&` (hai dấu `?`). Tham số `page` có thể bị bỏ qua.
14. **Hai form phép khác nhau.** Modal "Đăng ký phép" trên lịch bắt buộc *Người duyệt trực tiếp*, không có Nghỉ nguyên ngày/sáng/chiều. Trang "Tạo phép mới" (`/me/leaves/create`) có các lựa chọn đó và điền sẵn người duyệt. "Tạo phiếu" làm thêm và "Tạo phép mới" cũng rời app Xếp ca sang layout HR.
15. **Lịch cá nhân** ngày 04/12 hiển thị nhãn "**Tháng 11, 2026**", vì tuần bắt đầu 30/11. Lịch đơn vị mặc định chọn "Nhân Sự Phát Triển Tổ Chức", trong khi các trang quản lý mặc định HRW_QC.
16. **Làm thêm (cá nhân):** "Tất cả (0)" nhưng "Đang theo dõi (5)". Quản lý làm thêm: "Tất cả (5)", "Đã duyệt (1)", tab mặc định trống. Cần đối chiếu cách đếm.
17. **Toast lỗi.** Có lần trang Làm thêm hiện toast "Có lỗi xảy ra trong quá trình xử lý". Có thể do script khảo sát chặn request POST `ta_api/receivefeedback/checkseen/add`, nên **chưa kết luận là lỗi**.

### 9.2 Gợi ý kịch bản test

- **Chu kỳ kỳ chia ca:** sinh tự động vào Thứ 5 00:00; trạng thái chuyển Đang mở thiết lập → Đã hết hạn. Sinh và xóa kỳ thủ công theo `weekId`/`monthId`; kiểm tra kỳ trùng.
- **Chia ca:**
  - Tạo ca tự do hoặc ca cố định; ca qua đêm.
  - Trừ nghỉ giữa ca đúng mốc 09:00/19:00.
  - Chặn ca trùng giờ, và cho phép trùng với ca cố định của người hỗ trợ.
  - Đánh dấu ngày nghỉ; sao chép/dán; sao chép theo ngày hoặc từ kỳ quá khứ; chia hàng loạt; chia từ Excel; chia bằng AI.
  - Tổng giờ theo NV, theo ngày và theo kỳ phải khớp ở cả 5 tab.
- **Hoàn tất:** trước hạn và sau hạn (nhãn trễ hạn). Sau hoàn tất, nhấn "Chỉnh sửa" để mở lại. NV thấy ca trên lịch cá nhân/đơn vị đúng màu trạng thái.
- **Đổi ca:**
  - Chỉ đổi được trong cùng *nhóm đổi ca*.
  - Cửa hàng trưởng duyệt (công tắc đang bật); thông báo quản lý đơn vị cha khi bật công tắc còn lại.
  - Kiểm tra 4 tab Tôi đổi / Đổi cho tôi / Tôi duyệt / Tất cả.
- **Yêu cầu tạo công:**
  - Với ca đã chia: file đính kèm bắt buộc, tối đa 30 MB.
  - Với ca mới.
  - Tắt từng công tắc thì tab tương ứng phải ẩn.
  - Duyệt ở *Duyệt yêu cầu công phép* rồi phản ánh lên Duyệt công và báo cáo.
- **Định biên:**
  - Tạo nhóm với khoảng Từ/Đến (Từ > Đến phải bị chặn).
  - Gán cửa hàng theo trường phân loại; nhập định biên trong kỳ.
  - %COL; điều chỉnh ngày đóng.
  - Công tắc "Cộng giờ làm thêm đã duyệt" làm thay đổi số so sánh.
- **Báo cáo:** đối chiếu Tổng quan, Theo nhân viên, So với định biên và Trạng thái công cho cùng đơn vị/khoảng thời gian (các lỗi 9.1 #1, #2). Kiểm tra checkbox "Bao gồm số liệu đơn vị con".
- **Phân quyền:**
  - Tạo nhóm quyền chỉ có "Xem", gán đối tượng, rồi xác nhận ẩn các nút thiết lập/xuất dữ liệu.
  - Nhóm "Ngưng sử dụng" không còn hiệu lực.
- **Cấu hình:** tắt "Màu ca chung" thì quản lý đơn vị tự đặt màu được; bật "Đăng ký ca" thì menu và route `/shift/register` mở được.

### 9.3 Chưa khảo sát (do giới hạn read-only)

- **Không bấm:** Lưu/Tạo/Gửi yêu cầu/Hoàn tất chia ca/Chỉnh sửa (mở lại kỳ)/Đồng bộ ngay/Sinh kỳ/Xóa kỳ/Duyệt.
- **Không bật/tắt** công tắc nào; không kéo thả ca; không chọn gợi ý ca trong popup "Đã chia gần đây".
- **Không mở:** các mục trong menu ⋮ của kỳ (AI, hàng loạt, Excel, sao chép…), **Duyệt theo điều kiện**, **Cấp mật khẩu mới / Cấp mật khẩu**, **Tạo và duyệt phiếu** làm thêm, **Nhập dữ liệu**. Không xuất dữ liệu.
- **Chưa mở** form: thêm vị trí công việc, loại ca, khu vực, nghỉ giữa ca, API tham khảo, nhóm vị trí, trường phân loại, nhóm đổi ca, đơn vị chia ca, và các form "Chỉnh sửa" trong Cấu hình. Tab "Tạo ca mới" của Yêu cầu tạo công và tab "Đối tượng áp dụng" của nhóm quyền cũng chưa mở.
- Mục 1–9 chỉ xem bằng một tài khoản ADMIN. Góc nhìn quản lý đơn vị và nhân viên thường khảo sát bổ sung ngày 10/12/2026, xem mục 10.

## 10. Góc nhìn theo vai trò (Admin / Quản lý đơn vị / Nhân viên)

> **Nguồn:** khảo sát read-only ngày **10/12/2026** trên staging, org THL, bằng 3 tài khoản. Script chặn mọi request ghi tới `/call/` (trừ truy vấn đọc), không bấm nút ghi nào. Với mỗi role đã mở lần lượt 20 route ở mục 2, ghi URL cuối, nút hiển thị, sidebar khi mở rộng, và phản hồi API quyền.
> Số liệu (Tuần 51, số NV…) là tại thời điểm khảo sát.

### 10.1 Tài khoản test

| Vai trò | Tài khoản | Đơn vị / VTCV | Quyền SXCC trả về (`shift_arrange/access/permission/me`) | Biến env hiện có |
|---|---|---|---|---|
| Admin | biến `ZUIZUI_USERNAME` | HRW_QC (13533) / QC Specialist | `permissions: []`, `departments`: toàn bộ đơn vị. Quyền đến từ `admin`, `hr_api.admin` trong `me/getpermission` | `ZUIZUI_USERNAME/PASSWORD` (role `default`) |
| Quản lý đơn vị | HRW00945 – Nguyễn Văn AI Minh | DP-AITEST-1 (14208) / Cửa hàng trưởng (7172) | `managedDeptIds: [14208]`, `managedStoreIds: [14208]`, `permissions: []`, `isAllowManagerSettingNorm: false` | `ZUIZUI_AITEST_USERNAME/PASSWORD` (khối "Quản lý đơn vị DP-AITEST-1") |
| Nhân viên | HRW00959 – Nguyễn Văn AI NV-A | DP-AITEST-1 (14208) / JOB-AITEST-1 (8214) | Tất cả mảng rỗng | Chưa có key riêng; mật khẩu ở `ZUIZUI_AITEST_EMPLOYEE_PASSWORD` |

Cả 3 tài khoản đều có `sxcc.access`. Quản lý đơn vị ở đây là **quản lý trực tiếp** của DP-AITEST-1 (dữ liệu "Quản lý trực tiếp" của NV trong đơn vị là Minh), không có nhóm quyền SXCC nào ở mục 7.1.

> ⚠️ `.env.zuizui.local` đang khai báo `ZUIZUI_AITEST_USERNAME/PASSWORD` **4 lần** (HRW00945, HRW00946, HRW00947, HRW00948). `parseEnv` lấy giá trị cuối, nên `accountForRole('aitest')` trả về **HRW00948**, không phải quản lý. Đề xuất khai báo key riêng: `ZUIZUI_SHIFT_MANAGER_USERNAME/PASSWORD` (= HRW00945) và `ZUIZUI_SHIFT_EMPLOYEE_USERNAME/PASSWORD` (= HRW00959), rồi gọi `accountForRole('shift_manager')`, `accountForRole('shift_employee')`.

### 10.2 Sidebar theo vai trò

| Nhóm menu | Admin | Quản lý đơn vị | Nhân viên |
|---|---|---|---|
| Cá nhân (7 mục, gồm **Đăng ký ca**) | Có | Có | Có |
| Quản lý đơn vị | Có | **Không** | Không |
| Thiết lập định biên | Có | Không | Không |
| Báo cáo | Có | Không | Không |
| Phân quyền, Cấu hình | Có | Không (link vẫn có trong DOM, bị ẩn) | Không (link vẫn có trong DOM, bị ẩn) |
| Link "Vào kỳ chia ca Tuần N" | Có | **Không** | Không |

Ngày 10/12, **Đăng ký ca** hiện trong sidebar của cả 3 role (khác ghi nhận ngày 04/12 ở mục 2 và 9.1 #4).

### 10.3 Truy cập route theo vai trò (vào thẳng URL)

Ký hiệu: ✅ mở được, có dữ liệu trong phạm vi; ⚪ mở được khung trang nhưng báo không phải quản lý / dữ liệu rỗng; ⛔ chuyển sang `/permission` "Bạn không có quyền truy cập"; ↩ chuyển về `/shift/calendar/employee`.

| Route | Admin | Quản lý đơn vị | Nhân viên |
|---|---|---|---|
| `/shift/calendar/employee` | ✅ | ✅ (có thêm khối chấm công + cảnh báo IP/vị trí) | ✅ (như QLĐV) |
| `/shift/calendar/store` | ✅ (dropdown Đơn vị, Xem lịch ngày/tuần) | ↩ | ↩ |
| `/shift/register` | ✅ "Kỳ chia ca chưa mở" (Tuần 51) | ✅ như Admin | ✅ như Admin |
| `/shift/me/overtime/list` | ✅ | ✅ | ✅ |
| `/shift/ticket` (Phiếu đổi ca) | ✅ | ⛔ | ⛔ |
| `/shift/me/leaves` | ✅ | ✅ | ✅ |
| `/shift/incomes/report/me` | ✅ | ✅ | ✅ |
| `/shift/campaign/list` | ✅ 157 đơn vị | ↩ (API `campaign/paging` vẫn trả 200) | ⛔ (API 403) |
| `/shift/supervisor/employees` | ✅ 949 NV | ✅ 10 NV của DP-AITEST-1 | ⚪ "0 Nhân viên", API báo "Bạn không là quản lý của đơn vị nào." |
| `/shift/supervisor/timekeepingsheet/V2` | ✅ (mặc định HRW_QC) | ✅ 9 NV DP-AITEST-1; nút Xuất dữ liệu, Duyệt theo điều kiện | ⚪ vẫn hiện nút **Xuất dữ liệu**, **Duyệt theo điều kiện**; toast "Bạn không là quản lý của đơn vị nào." |
| `/shift/supervisor/leaves` | ✅ (mặc định HRW_QC) | ✅ (mặc định DP-AITEST-1, rỗng) | ⚪ bộ lọc Đơn vị = DP-AITEST-1; "Bạn không quản lý đơn vị nào cả" |
| `/shift/supervisor/employeerequest` | ✅ | ✅ (rỗng) | ⛔ (API 403 "Bạn không phải quản lý trực tiếp của phòng ban nào.") |
| `/shift/supervisor/passwordreset` | ✅ nút **Cấp mật khẩu mới**, **Cấp mật khẩu** | ✅ chỉ nút **Cấp mật khẩu mới** (rỗng) | ⚪ vẫn hiện nút **Cấp mật khẩu mới**; "Bạn không phải quản lý đơn vị nào" |
| `/shift/supervisor/overtime/list` | ✅ | ✅ (0 phiếu) | ⛔ |
| `/shift/normperiod/list` | ✅ | ⛔ | ⛔ |
| `/shift/norm_group` | ✅ | ⛔ | ⛔ |
| `/shift/report/department` | ✅ | ✅ (số liệu đơn vị mình, không có checkbox "Bao gồm số liệu đơn vị con") | ⛔ |
| `/shift/report/workinghours/state` | ✅ | ⛔ (API 403) | ⛔ |
| `/shift/permission/config` | ✅ | ⛔ | ⛔ |
| `/shift/setting` | ✅ | ⛔ | ⛔ |

### 10.4 Nhận xét và điểm cần xác nhận

1. **Quản lý trực tiếp của cửa hàng chưa chắc là "quản lý đơn vị" của Xếp ca.** HRW00945 có `managedStoreIds: [14208]` nhưng không thấy nhóm menu Quản lý đơn vị, không có link vào kỳ, `/shift/campaign/list` bị đẩy về lịch cá nhân. Không thấy DP-AITEST-1 trong danh sách *Đơn vị chia ca* (Cấu hình chung) khi xem bằng Admin. Cần xác nhận điều kiện để quản lý thấy kỳ chia ca của đơn vị: đơn vị phải là *Đơn vị chia ca* (loại cửa hàng) hay cần nhóm quyền ở mục 7.1. *(suy luận, chưa kiểm chứng)*
2. **Phiếu đổi ca bị chặn với QLĐV và NV** (`/shift/ticket` → `/permission`), trong khi nút **Đổi ca** vẫn hiện trên lịch cá nhân và cấu hình Đổi ca đang bật. Có thể cần đơn vị là đơn vị chia ca, hoặc là lỗi chặn route. Cần xác nhận.
3. **Chặn route không nhất quán với Nhân viên.** 4 trang quản lý (Nhân viên, Duyệt công, Duyệt phép, Cấp lại mật khẩu) vẫn mở khung trang và nút thao tác, chỉ báo lỗi bằng toast; các trang quản lý khác chuyển `/permission`. Nghi lỗi phân quyền giao diện (nút **Cấp mật khẩu mới**, **Duyệt theo điều kiện**, **Xuất dữ liệu** hiện cho người không có quyền). Chưa bấm thử các nút này.
4. **Lịch làm việc đơn vị** chỉ Admin mở được; QLĐV và NV bị chuyển về lịch cá nhân dù menu vẫn hiện mục này.
5. **Phạm vi dữ liệu QLĐV** đúng với `managedDeptIds`: danh sách NV, Duyệt công, Duyệt phép, báo cáo giờ công chỉ trả về DP-AITEST-1.
6. **Quyền cấp mật khẩu khác nhau:** Admin có 2 nút (Cấp mật khẩu mới, Cấp mật khẩu), QLĐV chỉ có Cấp mật khẩu mới.
7. **Chi tiết kỳ Tuần 51 (đang mở thiết lập, Admin):** header hiện badge "Đang Thiết lập" và nút **Mở đăng ký**; chỉ có 3 tab (Thông tin chung, Xem theo kỳ, Xem theo ngày). Mục 5.2 mô tả 5 tab và nút Hoàn tất chia ca, vốn ghi từ kỳ khác. Bộ tab và nút phụ thuộc trạng thái kỳ/đơn vị, cần ghi rõ.

### 10.5 Kịch bản test theo vai trò

| ID | Vai trò | Kịch bản | Kết quả mong đợi | Loại |
|---|---|---|---|---|
| SHIFT-R01 | Admin | Mở rộng sidebar | Thấy đủ 6 nhóm + link "Vào kỳ chia ca Tuần N" | Đọc |
| SHIFT-R02 | QLĐV | Mở rộng sidebar | Thấy nhóm Cá nhân; nhóm Quản lý đơn vị theo kết luận của 10.4 #1 | Đọc |
| SHIFT-R03 | NV | Mở rộng sidebar | Chỉ thấy nhóm Cá nhân | Đọc |
| SHIFT-R04 | QLĐV, NV | Vào thẳng 6 route Admin-only (`normperiod`, `norm_group`, `report/workinghours/state`, `permission/config`, `setting`, và `campaign/list` cho NV) | Chuyển `/permission`; API trả 403 | Đọc |
| SHIFT-R05 | NV | Vào thẳng 4 route quản lý đang mở được (bảng 10.3, ⚪) | Kỳ vọng: chuyển `/permission`, không hiện nút thao tác. Hiện tại **Fail** (10.4 #3) | Đọc |
| SHIFT-R06 | QLĐV | Danh sách NV, Duyệt công, Duyệt phép, Duyệt yêu cầu công phép | Chỉ có NV/phiếu thuộc `managedDeptIds`; dropdown Đơn vị không có đơn vị khác | Đọc |
| SHIFT-R07 | QLĐV | Sửa query `departmentIds`/`departmentId` sang đơn vị khác (ví dụ 13533) trên API Duyệt công / Duyệt phép | API trả lỗi quyền hoặc rỗng, không lộ dữ liệu đơn vị khác | Đọc |
| SHIFT-R08 | Admin | Duyệt công / Duyệt phép đổi đơn vị bất kỳ | Thấy dữ liệu mọi đơn vị | Đọc |
| SHIFT-R09 | QLĐV | Mở kỳ chia ca của đơn vị mình (sau khi đơn vị là *Đơn vị chia ca*) | Dropdown đơn vị chỉ có đơn vị quản lý; có nút Hoàn tất chia ca / Chỉnh sửa | Đọc (cần chuẩn bị dữ liệu) |
| SHIFT-R10 | QLĐV | Tạo ca cho NV trong kỳ, Hoàn tất chia ca | Ca hiện trên lịch cá nhân của NV đúng màu "Ca chưa chấm công" | **Ghi**, cần owner đồng ý |
| SHIFT-R11 | NV | Lịch cá nhân, Đăng ký phép, Yêu cầu tạo công, Làm thêm, Nghỉ phép, Thu nhập | Mở được, chỉ thấy dữ liệu của mình | Đọc |
| SHIFT-R12 | NV | Gửi phiếu đổi ca với NV cùng nhóm đổi ca | Phiếu vào tab "Tôi đổi"; QLĐV (cửa hàng trưởng) thấy ở "Tôi duyệt" | **Ghi**, phụ thuộc 10.4 #2 |
| SHIFT-R13 | NV → QLĐV | NV gửi Yêu cầu tạo công; QLĐV duyệt ở *Duyệt yêu cầu công phép* | Phản ánh lên Duyệt công và Báo cáo giờ công theo đơn vị | **Ghi** |
| SHIFT-R14 | QLĐV | Cấp lại mật khẩu | Chỉ có nút "Cấp mật khẩu mới"; danh sách chỉ NV đơn vị mình | Đọc (không bấm) |
| SHIFT-R15 | Admin | Tạo nhóm quyền chỉ "Xem kỳ chia ca (tất cả đơn vị)", gán cho NV test | NV thấy Kỳ chia ca mọi đơn vị nhưng không có nút thiết lập | **Ghi** cấu hình, cần owner đồng ý |
| SHIFT-R16 | QLĐV | Báo cáo giờ công theo đơn vị | Chỉ số liệu đơn vị mình; không có checkbox "Bao gồm số liệu đơn vị con" | Đọc |

Các kịch bản **Ghi** chỉ chạy khi owner đồng ý từng lượt, dùng dữ liệu DP-AITEST.
