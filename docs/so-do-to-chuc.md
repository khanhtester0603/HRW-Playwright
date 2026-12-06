# Sơ đồ tổ chức (HR – Công ty)

> **Nguồn khảo sát:** staging `https://hr.zuizui.io/companynew/structure_v2`, org **THL (Tiên Học Lễ)**, tài khoản ADMIN.
> **Ngày khảo sát:** 04/12/2026.
> **Phạm vi:** chỉ xem. Không bật/tắt Cấu hình hiển thị, không lưu, không sửa dữ liệu.

## 1. Mục đích

Trang **Sơ đồ tổ chức** cho xem toàn bộ nhân sự của tổ chức dưới dạng **cây phân cấp**. Cây có thể nhóm theo 4 cách: đơn vị, chức danh, vị trí công việc, nơi làm việc.

Bấm vào một nút trên cây sẽ mở **panel chi tiết** ở bên phải. Bút chì trong panel dẫn sang màn hình quản lý tương ứng để chỉnh sửa. Bản thân trang Sơ đồ tổ chức **chỉ để xem**: không có thao tác thêm, sửa, xoá hay kéo thả.

Vị trí trong menu: sidebar app Nhân sự → **Công ty** (icon tòa nhà) → Sơ đồ tổ chức. Tiêu đề tab trình duyệt là "Nhân sự - Sơ đồ công ty".

## 2. Bố cục màn hình

| Khu vực | Nội dung |
|---|---|
| Thanh tab | **Theo đơn vị**, **Theo chức danh**, **Theo vị trí công việc**, **Theo nơi làm việc** |
| Góc phải thanh tab | **Thu gọn tất cả / Mở rộng tất cả** (nút bật tắt), **Cấu hình**, menu **"..."** (chỉ có **Cập nhật lại**) |
| Banner thông tin | "Tên vị trí công việc đang hiển thị theo tên vị trí công việc" (lấy từ cấu hình `configDisplayJobtitle` của màn Sơ đồ tổ chức) |
| Ô tìm kiếm | Placeholder đổi theo tab: "Nhập mã NV, tên NV, **tên đơn vị / chức danh / vị trí công việc / nơi làm việc** để tìm..." |
| Cây | Gốc là **Tất cả nhân viên (tổng số NV)**, cấp 1 là **Công ty**, các cấp dưới tùy tab |
| Panel phải | Chi tiết của nút đang chọn: nhân viên, đơn vị, chức danh, vị trí hoặc nơi làm việc |

### 2.1. Đường dẫn và trạng thái

Dạng URL: `/companynew/structure_v2?nodeType={loại}&nodeId={id}&tabId={tab}`

| `tabId` | Tab |
|---|---|
| 10 | Theo đơn vị (mặc định) |
| 11 | Theo chức danh |
| 12 | Theo vị trí công việc |
| 13 | Theo nơi làm việc |

| `nodeType` | Loại nút |
|---|---|
| 1 | Đơn vị (cửa hàng, phòng ban, vùng, khu vực, nhà máy…) |
| 2 | Vị trí công việc |
| 3 | Nhân viên |
| 4 | Nơi làm việc |
| 5 | Chức danh |

- Mở trang mà không có `nodeType`/`nodeId` thì trang tự chọn **hồ sơ của chính người đăng nhập** và mở cây tới nhân viên đó.
- Bấm vào nút nào thì URL cập nhật theo nút đó, nên có thể chia sẻ hoặc reload và giữ đúng nút và tab.

## 3. Các chế độ xem (tab)

Ở cả 4 tab, cấp 1 dưới gốc đều là danh sách **công ty con** của tổ chức. Staging có 27 công ty, mỗi công ty kèm số NV, ví dụ Tiên Học Lễ 762, KFM - Test Bảo trì 227, Siêu Thị Sỉ (Staging) 60. Mỗi nút hiển thị **badge số nhân viên**.

### 3.1. Theo đơn vị (tabId=10)

Cây theo cơ cấu phòng ban: **Công ty → Đơn vị → Đơn vị con → Nhân viên**. Trong đơn vị:
- **Trưởng đơn vị** (người quản lý) có **icon vương miện**, và các nhân viên thuộc quyền được lồng bên dưới người đó.
- Đơn vị con và nhân viên có thể nằm cùng cấp.

Icon phân biệt loại đơn vị. Bảng dưới đối chiếu với trường `type` trong API, phần tên loại là suy luận từ dữ liệu:

| type | Icon | Ví dụ | Số lượng (staging) |
|---|---|---|---|
| 0 | Cửa hàng | CH test, Cửa hàng 298/2 Phan Văn Trị | 165 |
| 1 | Phòng ban (sơ đồ cây) | Ban Giám Đốc, HRW_QC, Devops | 85 |
| 2 | Vùng / miền | Miền Nam, Vùng Hồ Chí Minh | 18 |
| 3 | Khu vực | Khu vực Hồ Chí Minh | 2 |
| 4 | Nhà máy | Nhà máy A | 1 |

Mỗi dòng nhân viên hiển thị như sau. Các trường hiện ra phụ thuộc vào [Cấu hình hiển thị](#5-cấu-hình-hiển-thị).
- Dòng 1: `Họ tên • Vị trí công việc`
- Dòng 2: `Mã NV • Email công ty`, hoặc "Chưa có email công ty" nếu trống

Nhân viên **kiêm nhiệm** xuất hiện thêm ở đơn vị kiêm nhiệm, kèm nhãn "(Kiêm nhiệm)".

### 3.2. Theo chức danh (tabId=11)

**Công ty → Chức danh (icon huy hiệu) → Nhân viên.**
- Chức danh thực chất là nhóm cấp bậc, ví dụ Tổng giám đốc, Phó chủ tịch/Phó TGĐ, Giám đốc bộ phận, Giám sát, Trưởng phòng, Chuyên viên, Nhân viên.
- Dòng nhân viên có thêm tên đơn vị: `Họ tên • Vị trí công việc • Đơn vị`.

### 3.3. Theo vị trí công việc (tabId=12)

**Công ty → Vị trí công việc → Nhân viên.**
- Ví dụ vị trí: Giám đốc công nghệ thông tin (14), Phó giám đốc điều hành (15), QC Specialist (76).
- Dòng nhân viên: `Họ tên • Đơn vị`.

### 3.4. Theo nơi làm việc (tabId=13)

**Công ty → Nơi làm việc (icon định vị) → Đơn vị → Nhân viên.**
- Ví dụ nơi làm việc: 182 Lê Đại Hành (103), 678 Building (33), 8G 1 (23).
- Nút cửa hàng có thêm dòng thông tin phụ, ví dụ "Số bàn : 2 • Số tầng : 2".
- Nơi làm việc chưa có ai hiển thị "Chưa có thành viên nào".

## 4. Thao tác trên cây

| Thao tác | Kết quả |
|---|---|
| Bấm mũi tên ▸ / ▾ | Mở hoặc đóng nhánh |
| Bấm vào tên nút | Chọn nút (tô nền xanh), mở panel chi tiết bên phải, cập nhật URL |
| **Thu gọn tất cả** | Thu cây về gốc. Nút đổi thành **Mở rộng tất cả** |
| **Mở rộng tất cả** | Mở mọi nhánh |
| **Tìm kiếm** | Lọc ngay khi gõ, không cần Enter. Không phân biệt hoa thường. Chỉ giữ các nhánh có kết quả, tự mở các nút cha và **tô sáng** phần chữ khớp. Có nút ⓧ để xoá từ khóa |
| "..." → **Cập nhật lại** | Tải lại dữ liệu cây |
| Phím `/` hoặc ô "TÌM NHANH" ở header | Tìm nhanh toàn hệ thống (header chung, không riêng màn này) |

Khi tìm ở tab Theo đơn vị:
- Từ khóa là tên đơn vị: tìm được theo tên đơn vị, ví dụ `HRW_QC`.
- Từ khóa là mã NV, ví dụ `LNK151515`: hiện đường dẫn đầy đủ Công ty → Ban Giám Đốc → Công Nghệ Thông Tin → (trưởng đơn vị) → HRW_QC → (trưởng nhóm) → nhân viên.

## 5. Cấu hình hiển thị

Bấm **Cấu hình** để mở popover **"Cấu hình hiển thị"**, gồm các công tắc chọn thông tin hiện trên mỗi dòng của cây.

| Trường | Mặc định trên staging | Ghi chú |
|---|---|---|
| Công ty | Bật | Khoá, không tắt được |
| Đơn vị | Bật | Khoá |
| Họ tên nhân viên | Bật | Khoá |
| Vị trí công việc | Bật | Khoá |
| Vị trí kiêm nhiệm | Bật | |
| Mã nhân viên | Bật | |
| Email công ty | Bật | |
| SĐT nhân viên | Tắt | |
| Trạng thái công việc | Tắt | |
| Hình thức làm việc | Tắt | |

> ⚠️ Cài đặt này lưu ở API `organization/structure/setting` theo **tổ chức**, không theo từng người dùng. Response gồm `employee_code`, `employee_email`, `employee_number`, `acting_position`, `working_type`, `working_formtype`, `viewMode`, `jobtitle_config_field`, `subCompanyId`. Vì vậy bật/tắt có thể **ảnh hưởng mọi người dùng** của org. Lần khảo sát này không thay đổi các công tắc.

## 6. Panel chi tiết

Panel nào cũng có header màu xanh đậm, nút **bút chì (Sửa)** và nút **X (Đóng)**. Bút chì mở màn hình quản lý tương ứng trong **tab mới**.

### 6.1. Nhân viên (nodeType=3)

- **Header:** ảnh đại diện, mã NV, họ tên, vị trí công việc.
- **2 tab:** **Hồ sơ nhân viên** và **Nhật ký hoạt động**. Tab Nhật ký hoạt động hiện "Tính năng đang phát triển".
- **Hồ sơ nhân viên** gồm các nhóm thông tin thu gọn được. Danh sách nhóm theo cấu hình trường của org:
  - Thông tin chung: mã NV, họ tên, giới tính, ngày sinh, ngày bắt đầu làm việc, SĐT, MST cá nhân, dân tộc, tôn giáo, quốc tịch, nơi sinh, tình trạng hôn nhân, email cá nhân/công ty, Telegram, Zalo, Facebook, lao động nước ngoài.
  - Thông tin khác và các nhóm trường tùy biến: Con người, Cửa hàng tuyển vào, New field, Thông tin bổ sung, TuyenDung…
  - Thông tin công việc: đơn vị công tác, công ty trực thuộc, vị trí công việc, vị trí hiển thị, cấp bậc, chức danh, quản lý trực tiếp, hình thức làm việc, nơi làm việc, trạng thái làm việc, mã liên kết, tham gia công đoàn, tính lương tự động, tăng phép theo thâm niên tự động, số ngày phép/năm, điểm PC, mô tả công việc.
  - Thông tin thu nhập: vùng lương, lương cơ bản, lương đóng BH.
  - Thông tin ngân hàng.
  - Kiêm nhiệm: bảng Đơn vị / Vị trí công việc / Thời gian kiêm nhiệm / Ghi chú.
  - Thông tin liên hệ: hộ khẩu thường trú (cũ và mới), chỗ ở hiện nay (cũ và mới), liên hệ khẩn cấp, nhóm liên hệ.
  - Chỉ số hạnh phúc.
  - Quá trình làm việc: bảng loại quá trình, trạng thái, đơn vị, vị trí, hình thức, ngày áp dụng.
  - Khen thưởng/kỷ luật: ngày áp dụng, loại và số quyết định, hình thức, giá trị, ngày kết thúc, người tạo, người duyệt, mã phiếu, tham chiếu.
  - Thông tin mở rộng, Đồng phục, License, Hồ sơ nhân viên (file đính kèm), Nhóm Email…
- **Bút chì:** mở `/hrws/employee/{employeeId}`.

> Panel hiện cả dữ liệu nhạy cảm như lương, ngân hàng, MST, địa chỉ. Cần kiểm tra phân quyền ở vai trò không phải admin (xem mục 7).

### 6.2. Đơn vị (nodeType=1)

- **Header:** tên đơn vị và số nhân viên.
- **2 tab:** **Hồ sơ đơn vị** và **Nhật ký hoạt động** ("Tính năng đang phát triển").
- **Hồ sơ đơn vị:**
  - Thông tin chung: tên đơn vị, mã đơn vị, người quản lý (hiện theo **vị trí công việc** của người quản lý, ví dụ "Trưởng nhóm hệ thống thông tin"), nhiệm vụ chính, chức năng.
  - Thông tin địa chỉ: nhóm thu gọn, địa chỉ theo địa giới cũ.
  - Thông tin địa chỉ mới:
    - Địa chỉ làm việc: nơi làm việc, quốc gia, tỉnh/thành, phường/xã, số nhà.
    - Địa chỉ: có lựa chọn "Giống nơi làm việc".
- **Bút chì:** mở `/settingsnew/departments_v2?status=1&query={tên đơn vị}`.

### 6.3. Chức danh (nodeType=5)

- Thông tin chung: chức danh, mã chức danh (ví dụ CD0003), ghi chú.
- **Bút chì:** mở `/settingsnew/jobtitlesposition?query={tên chức danh}`.

### 6.4. Vị trí công việc (nodeType=2)

- Thông tin chung: tên vị trí, mã vị trí (VTCV0214), cấp bậc (2.1), chức danh, tên gọi khác, tên viết tắt, tên vị trí hiển thị, **vị trí công việc cha**, duyệt công theo tham số lương, số ngày phép được hưởng, ghi chú.
- Thông tin công việc: mô tả công việc, yêu cầu tuyển dụng.
- **Bút chì:** mở `/settingsnew/jobtitles_v2?jobtitleId={id}&query={tên}`.

### 6.5. Nơi làm việc (nodeType=4)

- Có 2 nhóm: Thông tin chung và Thông tin chung Mới.
- **Bút chì:** mở `/settings/workingplaces/detail/{id}`.
- ⚠️ Trên staging, nội dung panel **quay loading mãi**: đã chờ hơn 8 giây với nơi làm việc "8G 1" (id 358) mà không có API nào trả lỗi (xem mục 7).

## 7. Ghi chú cho test

### 7.1. Điểm bất thường quan sát được

1. **Tổng NV lệch giữa các tab:** Theo chức danh là **1045**, ba tab còn lại là **1049**. Theo số liệu API, phần lệch nằm ở công ty "Siêu Thị Sỉ (Staging)" (58 so với 60) và "KFM - Test Bảo trì" (225 so với 227). Khả năng là các NV chưa có chức danh/cấp bậc bị loại khỏi cây chức danh. Cần xác nhận đây là thiết kế hay lỗi, và nếu là thiết kế thì có nên có nhóm "Chưa có chức danh" không.
2. **Panel Nơi làm việc không tải xong:** vòng loading không dừng, không có HTTP lỗi từ `hr_api`.
3. **Nhật ký hoạt động** của nhân viên và đơn vị đều là "Tính năng đang phát triển".
4. **Dữ liệu mâu thuẫn:** vị trí "QC Specialist" có Chức danh "-", nhưng nhân viên giữ vị trí này lại hiện Chức danh "Chuyên viên" (có thể chức danh suy ra từ cấp bậc). Nên đối chiếu nguồn dữ liệu.
5. **Trùng tên nơi làm việc:** có 2 nút "298 Phan Văn Trị" (cùng 0 NV) dưới Tiên Học Lễ.
6. **Badge tổng chưa đối chiếu:** badge gốc ghi 1049 NV, nhưng API `structure/view?type=10` chỉ trả về 875 nút nhân viên. Có thể vì NV ở cấp sâu được tải lười, hoặc vì cách đếm khác nhau. Nên đối chiếu tổng badge với danh sách NV đang làm việc.

### 7.2. Kịch bản nên test

- Chuyển tab và reload: URL giữ `tabId`, `nodeType`, `nodeId` và mở đúng nút. Đã kiểm tra trên staging: hoạt động đúng.
- Tìm kiếm theo mã NV, tên NV có dấu và không dấu, tên đơn vị, tên chức danh, vị trí, nơi làm việc. Từ khóa không tồn tại thì phải có trạng thái rỗng.
- Thu gọn/Mở rộng tất cả khi đang có từ khóa tìm kiếm.
- NV kiêm nhiệm xuất hiện ở cả đơn vị chính và đơn vị kiêm nhiệm (nhãn "(Kiêm nhiệm)"). Số đếm badge có tính NV kiêm nhiệm hai lần không?
- Trưởng đơn vị (vương miện) và cấp dưới trực tiếp lồng đúng theo quản lý trực tiếp.
- Cấu hình hiển thị:
  - Các trường khoá không tắt được.
  - Bật SĐT, Trạng thái, Hình thức thì dòng NV phải đổi theo.
  - Kiểm tra cài đặt áp dụng cho cả org. **Chỉ test trên org hoặc tài khoản test, vì đây là cài đặt dùng chung.**
- Bút chì của từng loại nút mở đúng màn quản lý và đúng bản ghi.
- **Phân quyền:**
  - Trang gọi `getdepartmentroles?role=hr_api.admin,hr_api.emp.write,osc.hr.employees`. Admin nhận `isAdmin: true`, còn người dùng thường nhận danh sách `departmentIds` được phép.
  - Cần test với tài khoản không phải admin: chỉ thấy đơn vị được phân quyền? Panel có ẩn lương, ngân hàng, MST không?
- Đổi công ty ở dropdown header (Tiên Học Lễ, Emnis, Siêu Thị Sỉ…) thì cây phải đổi theo.

### 7.3. API chính (tham khảo)

| API | Mục đích |
|---|---|
| `GET hr_api/organization/structure/view?type={10..13}` | Dữ liệu cây theo tab |
| `GET hr_api/organization/structure/setting` | Cấu hình hiển thị (theo org) |
| `GET hr_api/configDisplayJobtitle/getall` | Cấu hình cách hiển thị tên vị trí công việc |
| `GET hr_api/department/custom/treecompany`, `employee/custom/treecompany` | Cây công ty, đơn vị, nhân viên |
| `GET hr_api/companystructure/employee/{id}` | Chi tiết nhân viên cho panel |
| `GET hr_api/getdepartmentroles?...` | Quyền theo đơn vị |

### 7.4. Chưa khảo sát

- Thay đổi Cấu hình hiển thị: không làm, vì là cài đặt dùng chung của org.
- Các màn hình đích của bút chì (sửa nhân viên, đơn vị, chức danh, vị trí, nơi làm việc): chỉ ghi lại URL, chưa mở form.
- Hành vi với tài khoản không phải admin.
