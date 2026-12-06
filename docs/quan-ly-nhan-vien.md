# Quản lý nhân viên (HR – Danh sách nhân viên và các màn liên quan)

> **Nguồn khảo sát:** staging `https://hr.zuizui.io/employees/list_v2?statusactive=1&employeetype=1`, org **THL (Tiên Học Lễ)**, tài khoản ADMIN.
> **Ngày khảo sát:** 04/12/2026.
> **Phạm vi:** chỉ xem. Có mở form/modal/popup để đọc trường rồi đóng, không lưu. Không nhập file, không xuất file, không duyệt, không cấp mật khẩu, không sửa hồ sơ nào. Script khảo sát chặn mọi request ghi (POST/PUT/DELETE) tới `/call/*` khi mở form sửa.
> Tài liệu chỉ ghi **tên trường và chức năng**, không chép dữ liệu cá nhân. Các nhận định không quan sát trực tiếp được ghi rõ là **(suy luận)**.

## 1. Mục đích

Nhóm menu **Quản lý nhân viên** là nơi HR/ADMIN quản lý hồ sơ toàn bộ nhân sự của công ty. Nhóm này gồm:

- **Danh sách nhân viên:** tra cứu, lọc, thêm mới, nhập/xuất dữ liệu, in hồ sơ. Từ đây mở được **Chi tiết hồ sơ** để xem và sửa.
- **Hợp đồng lao động:** quản lý HĐLĐ, chữ ký số, phụ lục.
- **Duyệt công**, **Duyệt phép**, **Duyệt YC Công, Phép**, **YC cập nhật thông tin:** các màn duyệt ở cấp HR, áp dụng cho toàn công ty.
- **Cấp lại mật khẩu (HRM):** cấp lại mật khẩu cho nhân viên và xem lịch sử cấp.

Sidebar trái của app chỉ hiện icon. Nhóm "Quản lý nhân viên" là icon danh sách người (vị trí thứ 5). Danh sách menu lấy từ API `GET /call/hr_api/me/getmenu`, nhóm có `id=16`.

## 2. Menu và đường dẫn

| Thứ tự | Menu | Route | Tiêu đề trang | Quyền (từ getmenu) |
|---|---|---|---|---|
| 0 | Nhân viên | `/employees/list_v2` | Danh sách nhân viên | EmployeeReadAll |
| 1 | Hợp đồng lao động | `/employees/contractv3` | Danh sách hợp đồng lao động | ContractReadAll |
| 1 | Cấp lại mật khẩu (HRM) | `/supervisor/passwordreset` | Lịch sử cấp mật khẩu | hr_api.admin, osc.hr.employees, hr.emp.basic.read/write… |
| 2 | Duyệt công | `/employees/timekeepingsheet/V2` | Duyệt công | EmployeeTimekeepingReadAll |
| 11 | Duyệt phép | `/employees/employeeleaves` | Danh sách phiếu nghỉ phép | EmployeeLeaveReadAll |
| 15 | YC cập nhật thông tin | `/employees/profilerequests` | Y/C Cập Nhật Thông Tin | RequestApproveReadAll |
| 15 | Duyệt YC Công, Phép | `/employees/employeerequest` | Danh sách duyệt yêu cầu công, ca, phép | EmployeeRequestReadAll |

Các route phụ đi kèm:

| Route | Màn hình |
|---|---|
| `/hrws/employees/create` | Thêm mới nhân viên (trang riêng, không phải modal) |
| `/hrws/employee/{id}` | Chi tiết hồ sơ nhân viên. Bấm "Sửa hồ sơ" thì chuyển sang chế độ sửa ngay tại chỗ, URL giữ nguyên |
| `/employees/employeesetting` | Thiết lập thông tin nhân viên: tại các màn hình thông tin nhân viên |
| `/employees/employeesettingbytype/1` | Thiết lập thông tin tại card profile |
| `/employees/employeesettingbytype/2` | Thiết lập thông tin tại danh bạ |
| `/employees/employeesettingbytype/3` | Cấu hình xuất dữ liệu |
| `/employees/printtemplate` | Template in hồ sơ nhân viên |

## 3. Danh sách nhân viên (`/employees/list_v2`)

### 3.1. Bố cục

| Khu vực | Nội dung |
|---|---|
| Đầu trang | Số lượng "**N Nhân viên**" theo bộ lọc hiện tại (lúc khảo sát: 946 nhân viên đang làm việc) |
| Bộ chọn trạng thái | Dropdown chọn nhiều giá trị, hiện dạng chip (mặc định là chip "Đang làm việc") |
| Bộ chọn đơn vị | Ô "Nhập mã, tên đơn vị để tìm kiếm" có icon cây. Popup hiện mục "Tìm kiếm gần nhất" và danh sách đơn vị kèm mã, cấp đơn vị, công ty |
| Ô tìm kiếm | "Nhập mã, tên, CCCD, SĐT để tìm kiếm". Phải nhấn **Enter** mới tìm |
| Toolbar (icon, có tooltip) | **Nhập dữ liệu**, **Xuất dữ liệu**, **In hồ sơ nhân viên**, **Thiết lập thông tin**, **Cấu hình hiển thị**, nút **Thêm mới** |
| Dòng "Bộ lọc đang được áp dụng" | Các chip: phạm vi công ty ("Toàn công ty") hoặc đơn vị đã chọn, trạng thái, bộ lọc cột. Có nút **Đặt lại bộ lọc** khi đã thêm lọc |
| Bảng | Cột checkbox, cột "Nhân viên" cố định bên trái, các cột còn lại cuộn ngang |
| Phân trang | **Cuộn vô hạn**: mỗi lần tải 20 dòng (`page=2…` khi cuộn tới cuối bảng). Không có thanh phân trang |

### 3.2. Tham số URL và bộ lọc

| Tham số | Ý nghĩa | Giá trị quan sát |
|---|---|---|
| `statusactive` | Trạng thái làm việc (bộ chọn trạng thái), chọn nhiều thì nối bằng dấu phẩy | `0` Đã nghỉ việc · `1` Đang làm việc · `2` Tạm nghỉ · `4` Chưa vào làm. Giá trị `3` không có trên UI và trả 0 bản ghi |
| `employeetype` | Loại đối tượng. Bản ghi trả về có `type = {id:1, code:"NV", name:"Nhân viên"}` | `1` = Nhân viên (946 bản ghi). Giá trị 0, 2, 3 trả 0 bản ghi. **(suy luận)** Tham số này dùng để tách nhân viên khỏi cộng tác viên, vốn có menu riêng |
| `departmentId` | Đơn vị chọn từ cây | ví dụ `departmentId=…`. Khi chọn, chip "Toàn công ty" được thay bằng tên đơn vị |
| `query` | Từ khoá tìm kiếm | Tìm theo mã, tên, CCCD, SĐT |
| `contractType` | Lọc theo cột **Trạng thái HĐLĐ** | `3` = Đã hết hạn hợp đồng |

Số bản ghi theo trạng thái lúc khảo sát (gọi API GET): đang làm việc 946–947, đã nghỉ việc 92, tạm nghỉ 9, chưa vào làm 0.

API danh sách: `GET /call/hr_api/employees/list?page=&page_size=20&employeetype=&statusactive=&departmentId=&query=&contractType=…`, trả về `{data:[…], totalCount}`.

### 3.3. Cột của bảng

| Cột | Lọc tại header | Giá trị lọc (quan sát) |
|---|---|---|
| Nhân viên (tên và mã, là link) | – | – |
| Loại quá trình | – | Hiển thị chấm màu và "Đang làm việc"… |
| Trạng thái làm việc | Có | Chính thức, Tạm Nghỉ thai sản, Tạm Nghỉ NVQS, Tạm nghỉ khác, Thực tập, Thử việc, Đình chỉ công tác, Nghỉ hưu, Sa thải, Nghỉ việc, Nghỉ khác, Thử vai, Học việc, Cộng tác viên, Mang thai trên 7 tháng, Con nhỏ dưới 12 tháng, Người lớn tuổi |
| Đơn vị | – (lọc bằng cây đơn vị) | – |
| Vị trí công việc | Có | Danh sách VTCV của công ty |
| Quản lý trực tiếp (link, có thể nhiều người, kèm "(n)") | – | – |
| Ngày bắt đầu làm việc | Có | Lịch chọn ngày |
| Trạng thái HĐLĐ | Có | Đã có hợp đồng, Chưa có hợp đồng, Đã hết hạn hợp đồng, Chưa có hiệu lực |
| Loại HĐLĐ | Có | Danh sách loại hợp đồng (cấu hình ở Lương thưởng → Loại hợp đồng) |
| Hình thức làm việc | Có | Toàn thời gian, Bán thời gian, Cộng tác viên |
| Số điện thoại | – | – |
| Ngày sinh | Có | Lịch |
| Ngày nghỉ việc | Có | Lịch |
| Quyền | Có | Popup 3 cấp: Công ty / Ứng dụng / Quyền. Ô hiển thị dạng "Phân quyền tại … + n" |
| Trường tuỳ chọn | – | Các custom field kiểu employee (lúc khảo sát: "VTCV chi tiết", "Chọn file", "hà test", "Chứng chỉ") |

### 3.4. Thao tác trên dòng

- Bấm tên nhân viên mở **tab mới** tới `/hrws/employee/{id}`. Phần tử không phải thẻ `<a href>` nên phải bắt sự kiện tab mới.
- Bấm tên quản lý trực tiếp: là link (chưa bấm thử).
- Không thấy menu "…" hay icon thao tác riêng cho từng dòng.

### 3.5. Chọn nhiều dòng

- Có checkbox từng dòng và checkbox chọn tất cả.
- Khi chọn dòng, **không xuất hiện thanh thao tác hàng loạt** (không có Nghỉ việc, Chuyển đơn vị, Xoá… hàng loạt) và không hiện số dòng đã chọn.
- Dòng đã chọn chỉ dùng cho **In hồ sơ nhân viên** (xem 3.6). **(suy luận)** Có thể dùng cả cho Xuất dữ liệu; chưa kiểm chứng.

### 3.6. Toolbar

| Nút (tooltip) | Hành vi quan sát |
|---|---|
| **Nhập dữ liệu** (icon mũi tên xuống) | Popup chọn loại: Hồ sơ nhân viên, Quá trình làm việc, Kiêm nhiệm công ty khác, Người thân, Bằng cấp, Chứng chỉ, Quyền truy cập, Trường dữ liệu tùy chọn, Khen thưởng/ kỷ luật. Mỗi loại mở modal **"Tải lên dữ liệu"** gồm: bước 1 "Tải về template mẫu" (nút Tải về), bước 2 "Tải lên file dữ liệu" (Chọn dữ liệu tải lên), bảng ánh xạ "Tên thuộc tính / Giá trị thuộc tính / Thuộc tính tương ứng", nút Huỷ / Nhập dữ liệu |
| **Xuất dữ liệu** (icon mũi tên lên) | **Không bấm** (tránh xuất file). Cấu hình mẫu xuất nằm ở Thiết lập thông tin → Xuất dữ liệu |
| **In hồ sơ nhân viên** | Chưa chọn dòng: báo lỗi "Vui lòng chọn nhân viên cần in". Đã chọn: modal "In hồ sơ nhân viên · n nhân viên" để chọn template (các template đang hoạt động), nút Đóng / Tải Word / Xem và in PDF |
| **Thiết lập thông tin** | Popup "THIẾT LẬP THÔNG TIN": Tại các màn hình thông tin nhân viên · Tại card profile · Tại danh bạ · Xuất dữ liệu · Template in. Mỗi mục mở một trang riêng (route ở mục 2) |
| **Cấu hình hiển thị** | Popup bật/tắt cột: Họ và tên, Mã nhân viên, Loại quá trình, Trạng thái làm việc, Đơn vị, Vị trí công việc, Quản lý trực tiếp, Ngày bắt đầu làm việc, Trạng thái HĐLĐ, Loại HĐLĐ, Hình thức làm việc, Số điện thoại, Ngày sinh, Quyền, Trường tuỳ chọn. Đã mở để đọc, không bật/tắt cột nào. **(suy luận)** Cấu hình lưu theo người dùng qua `user-available-columns?moduleKey=1` |
| **Thêm mới** | Chuyển tới `/hrws/employees/create` |

### 3.7. Các trang Thiết lập thông tin (chỉ xem)

Mọi trang thiết lập đều có cùng ghi chú: *"Khi một đối tượng (nhân viên, đơn vị, VTCV,...) được cấu hình trong nhiều thiết lập dưới đây (trừ thiết lập mặc định), Haraworks sẽ tự động cộng gộp lại tất cả các điều kiện liên quan để áp dụng."*

| Trang | Cột | Ghi chú |
|---|---|---|
| Thiết lập thông tin nhân viên | Tên thiết lập, Áp dụng cho, Màn hình áp dụng, Trạng thái áp dụng thiết lập, Thao tác | Có "Thiết lập mặc định". Màn hình áp dụng: Chi tiết NV tại sơ đồ tổ chức, Hồ sơ cá nhân, Danh sách nhân viên |
| Thiết lập thông tin tại card profile / tại danh bạ / Cấu hình xuất dữ liệu | Tên thiết lập, Áp dụng cho, Trạng thái áp dụng thiết lập, Thao tác | Mỗi trang có nút Thêm mới. Đối tượng "Áp dụng cho" có thể là công ty, đơn vị, VTCV hoặc nhân viên cụ thể |
| Template in | STT, Tên template, Bảng dữ liệu sử dụng, Trạng thái, Người cập nhật, Cập nhật lần cuối, Thao tác | Tab Tất cả / Hoạt động / Ngưng hoạt động. Nút "Dùng mẫu có sẵn" và "Tạo template". Mỗi template ghi "n khối nội dung" |

## 4. Thêm mới nhân viên (`/hrws/employees/create`)

Trang dài, chia section. Bên trái có thanh điều hướng anchor. Header hiện avatar, **mã nhân viên tự sinh** (lấy từ `employees/nextuserid`), "Họ tên nhân viên", "Vị trí công việc". Nút: **Hủy**, **Lưu và thêm mới**, **Lưu hồ sơ** (không bấm nút lưu nào).

Đầu section Thông tin chung có liên kết **"Danh sách ứng viên xác nhận đi làm"**, dùng để lấy dữ liệu từ module Tuyển dụng qua API `recruitment/profiles/confirm?Statuses=10`. **(suy luận)** Đây là luồng chuyển ứng viên đã nhận việc thành nhân viên.

Dấu `*` = bắt buộc trên form.

| Section | Trường |
|---|---|
| Thông tin chung | Ảnh đại diện; **Mã nhân viên\***, **Họ và tên\***, **Giới tính\***, Ngày sinh, Ngày bắt đầu làm việc, **Số điện thoại\***, Mã số thuế cá nhân, Dân tộc, Tôn giáo, Quốc tịch, Nơi sinh, Tình trạng hôn nhân, Email cá nhân, Email công ty, Telegram, Zalo, Facebook, Lao động nước ngoài (checkbox) |
| Thẻ CMND/Thẻ căn cước | **Số\***, Ngày cấp, Nơi cấp, Ngày hết hạn, ảnh Mặt trước / Mặt sau |
| Hộ chiếu (sau "Xem thêm") | Số, Ngày cấp, Nơi cấp, Ngày hết hạn |
| Thông tin khác (custom field) | **Nhóm máu\***, "Con người", "Bạn thuộc nhóm tính cánh nào?", Cửa hàng tuyển vào, **Cửa hàng tuyển vào test\***, New field… (custom field của org test) |
| Thông tin công việc | **Đơn vị công tác\***, **Vị trí công việc\***, Cấp bậc, Chức danh, Nhóm vị trí (3 trường này tự điền theo VTCV, không sửa được), Quản lý trực tiếp, **Trạng thái làm việc\***, **Hình thức làm việc\***, Nơi làm việc, Mã liên kết, Áp dụng tính lương tự động, Tham gia công đoàn, Tính thâm niên, Số ngày phép (theo năm), Điểm PC, Tự động tăng phép theo thâm niên, Tổng số ngày thâm niên, Mô tả công việc |
| Thông tin lương | Vùng lương, Lương cơ bản (VND) + Đơn vị lương, Lương đóng Bảo Hiểm (VND) + Đơn vị lương |
| Thông tin bảo hiểm | Ngày tham gia bảo hiểm, Ngày hết hạn, Mức đóng bảo hiểm + Đơn vị, Mã số BHXH, Số sổ BHXH, Chọn tỉnh thành + Mã, Số thẻ BHYT, Nơi đăng ký khám chữa bệnh, Mã số nơi khám chữa bệnh, Cơ quan đóng BHXH, Mã cơ quan đóng BHXH |
| Thông tin ngân hàng | Tài khoản ngân hàng, Tên ngân hàng, Chi nhánh ngân hàng |
| Kiêm nhiệm | "+ Thêm mới" (bảng rỗng: "Chưa có vị trí kiêm nhiệm") |
| Kiêm nhiệm công ty khác | "+ Thêm mới" |
| Thông tin liên hệ (mới) | Hộ khẩu thường trú: Là chủ hộ, nút "Đồng bộ địa chỉ cũ với địa chỉ mới", Quốc gia, Tỉnh/ thành phố, Phường/ Xã, Số nhà/ Đường/ Thôn xóm, Số sổ hộ khẩu. Chỗ ở hiện nay: "Giống hộ khẩu thường trú" + các trường địa chỉ tương tự. Địa chỉ mới gồm 2 cấp Tỉnh → Phường/Xã; Thông tin liên hệ cũ gồm 3 cấp có Quận/Huyện |
| Thông tin người thân / Bằng cấp / Chứng chỉ/Kỹ năng | "+ Thêm mới" cho từng mục |
| Thông tin mở rộng (custom field) | **VTCV chi tiết\***, Đồng phục (Ngày nhận, Số lượng), License, Hồ sơ nhân viên (file), "Xác minh SĐT chính chủ", Tiềm năng, Sở thích cá nhân, Nhóm tính cách, "Bạn có đam mê gì?", Sở thích, Nhóm Email / Email ký số… |
| Quyền truy cập | Quyền áp dụng; chọn Công ty (danh sách công ty trong hệ thống); bảng "Ứng dụng / Quyền - Phân cấp quyền" có checkbox, ô tìm "Tìm kiếm theo tên ứng dụng, quyền" |

## 5. Chi tiết hồ sơ nhân viên (`/hrws/employee/{id}`)

### 5.1. Bố cục và thao tác

- Banner gồm avatar, mã NV, họ tên, "VTCV tại Đơn vị" và 2 nút **In hồ sơ**, **Sửa hồ sơ**.
- **In hồ sơ** mở modal giống ở danh sách: "In hồ sơ nhân viên · 1 nhân viên", chọn template, rồi Tải Word hoặc Xem và in PDF.
- **Sửa hồ sơ** chuyển cả trang sang chế độ sửa, URL giữ nguyên. Header thu gọn và có nút **Hủy** / **Lưu hồ sơ**. Các bảng con có thêm cột **Thao tác** (icon sửa, icon xoá) và nút **+ Thêm mới**.
- Không thấy nút riêng cho "Nghỉ việc" hay "Chuyển công tác". Thay đổi trạng thái thực hiện bằng cách **thêm Quá trình làm việc** (xem 5.3).

### 5.2. Các section (thanh điều hướng bên trái)

| Section | Nội dung (chế độ xem) |
|---|---|
| Thông tin chung | Như form tạo, có "Xem thêm" để hiện Hộ chiếu |
| Thông tin công việc | Như form tạo, thêm "Tăng thêm 1 ngày phép sau", "Chu kỳ", "Tổng số ngày thâm niên" (dạng "x ngày (y năm, z tháng, t ngày)"), nhóm custom field (Hệ số bậc thợ, VTCV chi tiết…), Thông tin lương, bảo hiểm, ngân hàng |
| Quá trình làm việc | Bảng: Ngày áp dụng, Ngày kết thúc, Loại quá trình, Trạng thái làm việc, Công ty, Đơn vị công tác, Vị trí công việc, Hình thức làm việc, Tham chiếu, Ghi chú, các custom field workinghistory |
| Khen thưởng/ kỷ luật | Bảng: Ngày áp dụng, Loại quyết định, Số quyết định, Hình thức, Cấp bậc, Điểm số, Giá trị khen thưởng/ thiệt hại, Ngày kết thúc, Người tạo, Người duyệt, Mã phiếu, Tham chiếu, Ghi chú, custom field |
| Hợp đồng lao động | Bảng: Trạng thái hợp đồng (Đang hiệu lực / Đã hết hạn…), Trạng thái ký (CHƯA KÝ / CHỜ XỬ LÝ…), Mã hợp đồng, Loại hợp đồng, Thời hạn hợp đồng, Ngày có hiệu lực, Ngày hiệu lực cuối cùng, Mức lương chính, Mức đóng bảo hiểm, Tài liệu |
| Kiêm nhiệm | Đơn vị, Vị trí công việc, Từ ngày, Đến ngày, Ghi chú |
| Kiêm nhiệm công ty khác | Công ty, Đơn vị, Vị trí công việc, Từ ngày, Đến ngày, Ghi chú |
| Thông tin liên hệ / Thông tin liên hệ mới | Địa chỉ cũ (3 cấp) và địa chỉ mới (2 cấp) |
| Thông tin người thân | Họ tên, Giới tính, Ngày sinh, Mã số thuế, Quan hệ, Là người phụ thuộc, Thời gian tính giảm trừ, custom field |
| Thu nhập nhân viên | (trống với hồ sơ đã xem) |
| Bằng cấp | "Chưa có bằng cấp" hoặc bảng |
| Chứng chỉ/Kỹ năng | Tên, Số, Ngày cấp, Ngày hết hiệu lực, Trình độ đào tạo, Xếp loại, Chứng chỉ (link "Xem chứng chỉ"). Có chứng chỉ do module Học tập (LnD) cấp |
| Thông tin mở rộng | Custom field |
| Nhận diện khuôn mặt | (trống với hồ sơ đã xem) |
| Liên kết tài khoản | Ví dụ: Google Calendar |
| Quyền truy cập | Chế độ "Nhiều công ty", Quyền "Tùy chọn", Công ty được cho phép, bảng Ứng dụng → Quyền |
| Lịch sử truy cập | Danh sách phiên: trình duyệt/hệ điều hành, IP, "Đăng nhập lần cuối", nhãn "Thiết bị này" |

### 5.3. Form con trong chế độ sửa (chỉ mở để đọc, không lưu)

| Modal | Trường (`*` = bắt buộc) | Nút |
|---|---|---|
| Thêm mới quá trình làm việc | **Công ty\***, **Loại quá trình\*** (Nghỉ việc / Đang làm việc / Tạm nghỉ việc), **Đơn vị công tác\***, **Trạng thái làm việc\***, **Vị trí công việc\***, **Hình thức làm việc\***, Cấp bậc, Chức danh (khoá), **Ngày áp dụng\***, Ngày kết thúc, Ghi chú, Quản lý trực tiếp (khoá), Tính thâm niên (checkbox), Tham chiếu, custom field | Hủy / Lưu / Lưu và thêm mới |
| Thêm mới khen thưởng/ kỷ luật | **Ngày áp dụng\***, Ngày kết thúc, **Loại quyết định\***, **Hình thức\***, Cấp bậc, Điểm số, Số quyết định, Giá trị khen thưởng/ thiệt hại, Mã phiếu, Tham chiếu (link), Ghi chú, custom field | như trên |
| Thêm mới kiêm nhiệm | **Đơn vị\***, **Vị trí công việc\***, Từ ngày, Đến ngày, Ghi chú | như trên |
| Thêm mới kiêm nhiệm công ty khác | **Công ty\***, **Đơn vị\***, **Vị trí công việc\***, Từ ngày, Đến ngày, Ghi chú, "Tính số lượng trên cây sơ đồ" | như trên |
| Thêm mới người thân | **Họ và tên\***, **Giới tính\***, **Mối quan hệ\***, Ngày sinh, Mã số thuế cá nhân, Số CMND/ Thẻ căn cước, Số điện thoại, Ghi chú, Là người liên hệ khẩn cấp, Là người phụ thuộc, Ngày bắt đầu / kết thúc tính giảm trừ, Nhóm người thân, custom field | như trên |
| Thêm mới bằng cấp | Nơi đào tạo, Khoa, Chuyên ngành, Trình độ đào tạo, Hình thức, Xếp loại, Từ năm, Đến năm, Ghi chú, custom field (không có trường bắt buộc) | như trên |
| Thêm mới chứng chỉ/kỹ năng | **Chọn chứng chỉ/kỹ năng\***, Số chứng chỉ/kỹ năng, Nơi cấp, Trình độ đào tạo, Ngày cấp, Ngày hết hạn, Chương trình đào tạo, Tổng điểm, Xếp loại, Ghi chú, file Chứng chỉ | như trên |

## 6. Hợp đồng lao động (`/employees/contractv3`)

- **Tab** (kèm số lượng): Tất cả, Mới, Sắp hết hạn, Hết hạn, Tái ký, Đến hạn ký. Số lượng từng tab lấy từ `GET /call/hr_api/contracts?page_size=0&tab=…`.
- **Nút:** Nhập dữ liệu, Xuất dữ liệu, Thêm mới. Ngoài ra có "Sắp xếp theo: Ngày tạo ↓" và phân trang "1-50 / Tổng số" với nút ‹ ›.
- **Cột:** Nhân viên (lọc được), Chữ ký Haraworks (lọc được; giá trị CHỜ XỬ LÝ / CHƯA KÝ / HẾT HẠN…), Tài liệu ký, Tình trạng cấp ID (lọc được; Chờ cấp mã / Chưa cấp mã), Tài liệu liên quan ("n TÀI LIỆU"), Mã hợp đồng, Phụ lục hợp đồng ("n PHỤ LỤC"), Vùng lương, Loại hợp đồng, Nơi làm việc, Trạng thái HĐ, Ngày hiệu lực, Ngày hiệu lực cuối cùng, Mức lương chính, Mức đóng bảo hiểm.
- **Form "Thêm mới hợp đồng lao động"** (đã mở, không lưu): **Nhân viên áp dụng\***. Thông tin hợp đồng: **Loại hợp đồng\***, **Mã hợp đồng\***, Ngày có hiệu lực, **Nơi làm việc\***, Ngày hiệu lực cuối cùng, **Vùng lương\***, Ngày ký hợp đồng, **Mức lương chính\*** + **Đơn vị tính\***, **Người đại diện ký hợp đồng\***, **Mức đóng bảo hiểm\*** + **Đơn vị tính\***, **Vị trí công việc của người đại diện\***, Tên gọi khác của VTCV, **Giờ công chuẩn 1 ngày\***, **Giờ công tối thiểu/ tuần\***, **Giờ công tối đa/ tuần\***, Ghi chú, Tổng thu nhập, Mô tả công việc, Địa chỉ đơn vị, Phụ cấp lương chính, Các khoản bổ sung, Thông tin khác. Nút: "Thêm mới và sẵn sàng tạo hợp đồng lao động tiếp theo", "Thêm mới".
- Mục này chỉ khảo sát lướt. Module HĐLĐ (ký số, phụ lục, tái ký) nên có tài liệu riêng.

## 7. Cấp lại mật khẩu (HRM) (`/supervisor/passwordreset`)

- Tiêu đề trang: **Lịch sử cấp mật khẩu**.
- Thanh trên có ô "Tìm kiếm theo tên và mã nhân viên" và nút **+ Cấp mật khẩu mới**.
- Bộ lọc: Nhân viên (ô "Tìm kiếm theo tên, mã nhân viên"), Trạng thái (mặc định Tất cả).
- Cột: Nhân viên (tên, mã, VTCV - đơn vị), Trạng thái (ví dụ "Đã cấp"), Ngày gửi yêu cầu, Ngày cấp, Người cấp, Thao tác. Phân trang dạng "Hiển thị 100", "Tổng cộng N kết quả", có trang số, » Next, »» Go Last Page.
- Modal **"Yêu cầu cấp lại mật khẩu"** (đã mở để đọc, **không bấm Xác nhận**): **Nhân viên\***, **Mật khẩu\***, **Nhập lại mật khẩu\***, checkbox "Đăng xuất khỏi tất cả thiết bị" (có icon ?), nút Hủy / Xác nhận.
- Dữ liệu lấy từ API `employeerequest/managed`. Route này trùng với menu Quản lý trực tiếp → Cấp lại mật khẩu.

## 8. Duyệt công (`/employees/timekeepingsheet/V2`)

- Lưới theo tuần: cột Nhân viên, "Công đã duyệt/ Công đã chấm" (ví dụ 4/4), rồi các cột Thứ 2 → CN. Cột ngày hôm nay được tô màu. Mỗi ô có dấu + và chip giờ công (ví dụ "+ 04:00").
- **Nút:** ô tìm "Tìm kiếm theo tên, mã nhân viên", Nhập dữ liệu, Xuất dữ liệu, **Duyệt theo điều kiện**, **Duyệt chấm công tự động**. Ngoài ra có phân trang "1 - 50 trong số N" ‹ ›, nút làm mới, nút cấu hình, nút bộ lọc.
- **Bộ lọc** (drawer): Khoảng thời gian (mặc định tuần hiện tại), Chức danh, Đơn vị, Vị trí công việc, Loại ca, nút Áp dụng.
- **Cấu hình hiển thị:** "Hiển thị các nhân viên do tôi quản lý trực tiếp", "Hiển thị các nhân viên Báo cáo công việc cho tôi".
- **Duyệt theo điều kiện** (drawer, chỉ đọc): Điều kiện duyệt gồm **Chọn giờ để duyệt\*** (mặc định "Lớn hơn nửa ca"), **IP/Vị trí duyệt\*** (mặc định "Hợp lệ"), **Ghi chú\*** (mặc định "Có ghi chú"). Duyệt thành: Nguyên ngày / Nửa ngày / Duyệt chi tiết / Như đã chấm / Từ chối. Checkbox "Bao gồm cả phiếu tạo công tay". Nút Đóng / Duyệt.
- Không mở "Duyệt chấm công tự động" vì có thể là thao tác bật cấu hình.

## 9. Duyệt phép (`/employees/employeeleaves`)

- Tiêu đề: **Danh sách phiếu nghỉ phép**. Nút **Xuất Dữ Liệu**, **Nhập Dữ Liệu**.
- Bộ lọc: Khoảng thời gian, Nhân viên, Đơn vị (cây), Chức danh, Loại phép, Trạng thái (mặc định Tất cả).
- Cột: checkbox, Tên nhân viên, Ca làm việc, Loại phép, Đơn vị, Thời gian tạo, Trạng thái (ví dụ Mới tạo / Đã duyệt), Từ ngày, Đến ngày, Tổng ngày nghỉ. Phân trang 100 dòng/trang.

## 10. YC cập nhật thông tin (`/employees/profilerequests`)

- Tab: **Đang chờ duyệt**, **Đã duyệt**, **Đã Từ chối**. Bộ lọc "Chọn đơn vị, vị trí công việc, nhân viên" (dạng cây). Sắp xếp theo Ngày tạo, phân trang "x-y trong số N".
- Cột: checkbox, Thông tin nhân viên, Trường dữ liệu (lọc được), Thông tin cũ, Thông tin mới, Ghi chú. Mỗi dòng có icon ✓ (duyệt) và ✗ (từ chối). Không bấm thử.
- Nguồn dữ liệu: nhân viên tự gửi yêu cầu sửa hồ sơ (ví dụ Số điện thoại, Số giấy tờ). API `v2/requestapprove/paging`.

## 11. Duyệt YC Công, Phép (`/employees/employeerequest`)

- Tiêu đề: **Danh sách duyệt yêu cầu công, ca, phép**.
- Bộ lọc: Loại yêu cầu, Đơn vị, Vị trí công việc, Nhân viên.
- Cột: Người yêu cầu, Loại yêu cầu (ví dụ Yêu cầu tạo công, Yêu cầu duyệt công), Yêu cầu duyệt cho ngày (khoảng thời gian), Ghi chú yêu cầu, Ngày tạo yêu cầu, Tính năng (icon ⓘ xem chi tiết, icon ✗). Phân trang 100 dòng/trang. API `supervisor/employeerequest/paging`.

## 12. Khái niệm và luồng nghiệp vụ

- **Trạng thái tổng (statusactive)** khác với **Trạng thái làm việc (statusWorking)**:
  - statusactive là nhóm lớn: Đang làm việc / Tạm nghỉ / Đã nghỉ việc / Chưa vào làm.
  - statusWorking là trạng thái chi tiết, cấu hình được: Chính thức, Thử việc, Thực tập, Học việc, Tạm nghỉ thai sản, Tạm nghỉ NVQS, Nghỉ hưu, Sa thải…
- **Loại quá trình** gồm 3 giá trị: Đang làm việc / Tạm nghỉ việc / Nghỉ việc. Mỗi bản ghi **Quá trình làm việc** (có Ngày áp dụng) quyết định trạng thái, đơn vị và VTCV của nhân viên theo thời gian. **(suy luận)** Nghỉ việc, tạm nghỉ, điều chuyển hay thăng chức đều làm bằng cách thêm một quá trình làm việc mới trong hồ sơ hoặc nhập Excel "Quá trình làm việc"; không có nút nghiệp vụ riêng.
- **Luồng quan sát được:**
  1. **Onboarding:** Thêm mới thủ công, hoặc lấy từ "Danh sách ứng viên xác nhận đi làm" (Tuyển dụng), hoặc Nhập dữ liệu Hồ sơ nhân viên. Mã NV tự sinh. Cấp quyền truy cập ngay trong form. Cấp mật khẩu qua màn Cấp lại mật khẩu.
  2. **Đang làm việc:** HĐLĐ (tạo, ký số, tái ký), kiêm nhiệm, khen thưởng/kỷ luật, chứng chỉ. Nhân viên gửi YC cập nhật thông tin để HR duyệt. HR duyệt công, phép, yêu cầu công/ca/phép.
  3. **Tạm nghỉ / Nghỉ việc:** thêm quá trình làm việc với loại tương ứng. Khi đó nhân viên chuyển sang nhóm statusactive 2 hoặc 0. Cột "Ngày nghỉ việc" trên danh sách lấy từ dữ liệu này **(suy luận)**.
- **Phân quyền xem/sửa trường** được cấu hình ở Thiết lập thông tin, theo màn hình (Chi tiết NV, Hồ sơ cá nhân, Danh sách, Card profile, Danh bạ, Xuất dữ liệu). Nhiều thiết lập trùng đối tượng thì được cộng gộp.

## 13. Ghi chú cho test

### 13.1. Điểm bất thường quan sát được

1. **Icon Nhập/Xuất có vẻ ngược:** trên danh sách NV, icon mũi tên **xuống** có tooltip "Nhập dữ liệu", icon mũi tên **lên** là "Xuất dữ liệu". HĐLĐ và Duyệt công dùng cùng quy ước này. Màn Duyệt phép thì ngược lại: "Xuất Dữ Liệu" dùng icon mũi tên xuống. Chữ cũng viết hoa không thống nhất ("Xuất Dữ Liệu" so với "Xuất dữ liệu").
2. **Bản ghi lệch trạng thái:** API `employees/list?statusactive=0` (Đã nghỉ việc) trả về 1 bản ghi có `status=1` và `statusWorking="Chính thức"`. **(suy luận)** Có thể là nhân viên có quá trình nghỉ việc ở tương lai, hoặc dữ liệu không đồng bộ. Cần kiểm tra trên UI.
3. **Số lượng không khớp giữa các màn:** `statusactive=1` không có `employeetype` trả 947, có `employeetype=1` trả 946; màn Duyệt công hiện "trong số 948". Cần xác định định nghĩa tập nhân viên của từng màn.
4. **Chọn nhiều dòng không có thao tác hàng loạt:** tick checkbox không hiện thanh hành động hay số dòng đã chọn. Người dùng khó biết checkbox dùng cho In hồ sơ.
5. **Cấu hình hiển thị thiếu cột:** bảng có cột "Ngày nghỉ việc" (có bộ lọc) nhưng danh sách bật/tắt cột không có mục này.
6. **Dấu bắt buộc không nhất quán:** ở chế độ xem chi tiết, "Ngày sinh\*" và "Ngày bắt đầu làm việc\*" có dấu `*`; trong form tạo mới và form sửa thì hai trường này **không** có dấu bắt buộc.
7. **Trang tạo mới:**
   - Breadcrumb là "Danh sách nhân viên / **Chi tiết hồ sơ**" thay vì "Thêm mới".
   - Trang gọi API với tham số `undefined`: `colleague/avatar/undefined`, `employee/custom/data/getlistcustomfield/byemployeeid?employeeId=undefined`. Trang chi tiết cũng gọi `colleague/avatar/undefined`.
8. **Modal nhập dữ liệu giống hệt nhau:** cả 9 loại đều có tiêu đề "Tải lên dữ liệu" và nội dung như nhau, không ghi đang nhập loại nào. Dễ nhập nhầm template.
9. **Tên tham số URL gây nhầm:** bộ lọc cột "Trạng thái HĐLĐ" sinh tham số `contractType=3`, dễ nhầm với "Loại HĐLĐ".
10. **Tìm kiếm phải nhấn Enter:** gõ xong không tự tìm. Nếu không tìm thấy, bảng hiện *"Không tìm thấy kết quả có chứa "…" — Ðề xuất: Hãy thử những từ khóa khác."* (chữ "Ð" là ký tự Eth, khác "Đ" tiếng Việt).
11. **Cấp lại mật khẩu:**
    - Có 2 ô tìm nhân viên (thanh trên và bộ lọc).
    - Cột "Thao tác" luôn là "—".
    - Tiêu đề trang "Lịch sử cấp mật khẩu" khác tên menu.
    - Route dùng chung với menu Quản lý trực tiếp, và sidebar tô sáng icon Quản lý trực tiếp.
12. **YC cập nhật thông tin:**
    - Tab viết hoa lạ "Đã **T**ừ chối".
    - Chữ "Loading..." vẫn nằm trong DOM sau khi tải xong.
    - Yêu cầu sửa "Số giấy tờ" có "Thông tin cũ" trống.
13. **Duyệt YC Công, Phép:** có bản ghi hiện "Yêu cầu duyệt cho ngày" dạng "dd/mm/yyyy hh:mm **đến**" mà không có thời điểm kết thúc.
14. **Lịch sử truy cập (chi tiết hồ sơ):** mọi phiên đều gắn nhãn "Thiết bị này", lẽ ra chỉ phiên hiện tại mới có.
15. **Nút "+ Thêm mới" của HĐLĐ trong chế độ sửa hồ sơ:** khi bấm, script ghi nhận section bị thu/mở lại chứ không mở form. Có thể do vị trí click trùng header collapse. **Cần kiểm tra lại thủ công.**
16. Dữ liệu staging có nhiều tên test ("hà test", "New field", "Cửa hàng tuyển vào test" bắt buộc…). Custom field bắt buộc ("Nhóm máu\*", "Cửa hàng tuyển vào test\*", "VTCV chi tiết\*") sẽ chặn việc tạo nhân viên tự động nếu script không điền.

### 13.2. Kịch bản nên test

- **Bộ lọc danh sách:**
  - Từng giá trị `statusactive` và tổ hợp nhiều giá trị (0,1,2,4); đối chiếu tổng số trên header với `totalCount`.
  - Xoá hết chip trạng thái thì ra kết quả gì.
  - Bấm "Đặt lại bộ lọc".
  - Giữ bộ lọc qua URL (copy URL sang tab mới).
- **Lọc cột:** từng cột lọc kết hợp với lọc đơn vị và từ khoá. Lọc ngày (Ngày bắt đầu, Ngày sinh, Ngày nghỉ việc) cho đúng biên.
- **Tìm kiếm:** theo mã, tên có dấu/không dấu, CCCD, SĐT có hoặc không có khoảng trắng (UI hiển thị SĐT dạng "0xx xxx xxxx"). Thử ký tự đặc biệt và chuỗi rất dài.
- **Cuộn vô hạn:** cuộn đến hết 946 bản ghi, kiểm tra không trùng hay thiếu dòng và số request `page=n`.
- **Cấu hình hiển thị:** tắt/bật cột, F5 xem có lưu không, và có ảnh hưởng người dùng khác không (dùng account test).
- **In hồ sơ:** in khi chưa chọn dòng (phải báo lỗi), chọn 1 hoặc nhiều dòng, template ngưng hoạt động không được hiện.
- **Thêm mới nhân viên:**
  - Validate từng trường bắt buộc (kể cả custom field bắt buộc).
  - Mã NV trùng.
  - SĐT/email sai định dạng.
  - CCCD trùng.
  - Lấy dữ liệu từ "Danh sách ứng viên xác nhận đi làm".
  - "Lưu và thêm mới" phải reset form và tăng mã tự sinh.
  - Dùng đơn vị/VTCV test (DP-AITEST, JOB-AITEST).
- **Quá trình làm việc:**
  - Thêm "Nghỉ việc" thì NV chuyển sang tab Đã nghỉ việc và có Ngày nghỉ việc.
  - "Tạm nghỉ việc" thì NV sang Tạm nghỉ.
  - Ngày áp dụng ở tương lai: NV có đổi trạng thái ngay không (liên quan bất thường #2).
  - Hai quá trình chồng ngày.
- **Required mismatch:** tạo NV không có Ngày sinh/Ngày bắt đầu rồi xem chi tiết (liên quan bất thường #6).
- **Nhập dữ liệu:** từng loại template, file sai định dạng, file trống, ánh xạ thuộc tính thiếu.
- **Phân quyền:**
  - Đăng nhập user không có EmployeeReadAll / ContractReadAll… thì menu ẩn và truy cập route trực tiếp bị chặn.
  - Thiết lập thông tin ẩn trường có áp dụng đúng màn hình không.
- **YC cập nhật thông tin:** duyệt thì dữ liệu hồ sơ phải đổi; từ chối thì giữ nguyên; duyệt hàng loạt bằng checkbox.
- **Cấp lại mật khẩu:**
  - Mật khẩu không khớp, mật khẩu yếu.
  - Bật "Đăng xuất khỏi tất cả thiết bị" thì các phiên cũ phải mất hiệu lực.
  - Lịch sử ghi đúng người cấp.
  - Chỉ làm với account test.

### 13.3. API chính (tham khảo)

| API | Dùng cho |
|---|---|
| `GET /call/hr_api/me/getmenu` | Cây menu sidebar |
| `GET /call/hr_api/employees/list?page&page_size&statusactive&employeetype&departmentId&query&contractType` | Danh sách NV |
| `GET /call/hr_api/user-available-columns?moduleKey=1` | Cột hiển thị của người dùng |
| `GET /call/hr_api/me/getviewemployee` | Quyền xem từng trường (theo Thiết lập thông tin) |
| `GET /call/hr_api/customfield/getlistfieldname/bydatatype?dataType=employee\|workinghistory` | Định nghĩa custom field |
| `GET /call/hr_api/employees/nextuserid` | Mã NV tự sinh khi tạo mới |
| `GET /call/hr_api/recruitment/profiles/confirm?Statuses=10` | Ứng viên xác nhận đi làm |
| `GET /call/hr_api/employees/{id}`, `employees/workinghistory/{haraId}`, `contracts/employee/{id}`, `osc/acting/getbyemployeeid`, `osc/permission_employee/group/{id}` | Dữ liệu chi tiết hồ sơ |
| `GET /call/hr_api/contracts?tab=…` | Danh sách HĐLĐ |
| `GET /call/hr_api/employeeleaves` | Duyệt phép |
| `GET /call/hr_api/v2/requestapprove/paging` | YC cập nhật thông tin |
| `GET /call/hr_api/supervisor/employeerequest/paging` | Duyệt YC Công, Phép |
| `GET /call/hr_api/employeerequest/managed` | Lịch sử cấp mật khẩu |

### 13.4. Chưa khảo sát (thao tác ghi hoặc rủi ro)

- Không bấm: Lưu hồ sơ, Lưu, Lưu và thêm mới, Nhập dữ liệu (upload), Tải về template, **Xuất dữ liệu** (mọi màn), Tải Word / Xem và in PDF, Duyệt / Từ chối, Xác nhận cấp mật khẩu, Duyệt chấm công tự động, Áp dụng bộ lọc trong Duyệt công, icon sửa/xoá dòng trong hồ sơ, các nút Thêm mới trong trang Thiết lập thông tin và Template in.
- Chưa mở chi tiết một HĐLĐ, phụ lục, luồng ký số, tab Tái ký và Đến hạn ký (bấm tab chưa làm đổi URL hay dữ liệu, cần kiểm tra lại).
- Chưa kiểm tra hiển thị khi đăng nhập bằng quyền thấp hơn ADMIN.
- Chưa kiểm tra form sửa của từng dòng Quá trình làm việc / HĐLĐ và hành vi xoá.
- Chưa xem dropdown Trạng thái và Loại phép (Duyệt phép), Loại yêu cầu (Duyệt YC), Trạng thái (Cấp mật khẩu): click bằng script không mở được.
