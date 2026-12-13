# Báo cáo test Xếp ca (SHIFT), staging, ngày 12–13/12/2026

- Phạm vi: chỉ P1 (đọc). Ngoài ra có **một lần ghi cấu hình do owner duyệt** (mục 3). P2 (ghi) **chưa chạy**. `readOnly` luôn bật.
- Môi trường: `https://hr.zuizui.io`. App Xếp ca chạy ở đây; `ic.zuizui.io/shift` trắng trang, không gọi API `shift_arrange`. Đây là điểm lệch so với đề bài (đề bài ghi `ic.zuizui.io`).
- Tài khoản:
  - Admin: role `default`.
  - QLĐV: `ZUIZUI_SHIFT_MANAGER_*`, hiện là **HRW00945**.
  - NV: `ZUIZUI_SHIFT_EMPLOYEE_*`, hiện là **HRW00946** (Hà, DP-AITEST-1 / JOB-AITEST-1; owner chọn thay cho HRW00959 trong kế hoạch).
  - Mã NV dùng trong assert lấy từ env (`fixtures/shift-data.js` → `PEOPLE`), không hard-code.
- Lệnh chạy: `npm run test:shift` (tương đương `playwright test --project=staging tests/staging/shift --grep @shift --workers=1`).
- `node --check` sạch cho mọi file SHIFT. `npx playwright test --project=staging tests/staging/shift --grep @shift --list` sạch: **58 tests / 6 files** (bộ SHIFT; đã gồm R02b thêm ngày 12/12, R09 thêm ngày 13/12).
- Đợt sửa review 13/12 (S1–S7): xem mục 2b. Kết quả chạy lại: xem mục 2b.2.
- Tài liệu khảo sát: `docs/SHIFT/xep-ca.md` (bản 551 dòng, chép nguyên từ repo gốc; bản cũ `docs/xep-ca.md` đã xoá).
- Đã merge vào `main` qua PR #5 (head `d5ba83b`, merge `4f75389`). Không in mật khẩu hay token.

## 1. Kết quả theo case (run7, 12/12 23:37, 1 worker, 8.7 phút)

> Lần chạy mới nhất là **run11 (13/12 15:18): 58/58 đúng kỳ vọng**, chi tiết ở mục 2b.2. Bảng dưới giữ số liệu run7, chỉ cập nhật các dòng R02b, R09, R11.

**57/57 đúng kỳ vọng, 0 fail ngoài dự kiến, 0 skip.**

- 48 Pass.
- 9 case `test.fail` (bug đã biết) fail đúng như dự kiến:
  - R05 ×4: SHIFT-BUG-01
  - P08b: SHIFT-BUG-02
  - B02: SHIFT-BUG-03
  - B03: SHIFT-BUG-06
  - R02b: SHIFT-BUG-07
  - Ngoài ra C05 ghi nhận SHIFT-BUG-04 khi gặp; D02 ghi nhận SHIFT-BUG-05 bằng annotation.
- Cả 30 case QLĐV/NV trước đây bị skip nay đã chạy thật.

| Case | Nội dung | Kết quả | Nguyên nhân / ghi chú |
|---|---|---|---|
| R01 | Admin thấy 6 nhóm menu + link "Vào kỳ chia ca Tuần N" | Pass | |
| R02 | QLĐV thấy nhóm menu theo cấu hình Đơn vị chia ca | Pass | DP-AITEST-1 đã có trong Đơn vị chia ca, nên HRW00945 thấy **Cá nhân, Quản lý đơn vị, Báo cáo**. Nếu đơn vị chưa cấu hình, test kỳ vọng chỉ có Cá nhân (rẽ nhánh) |
| R02b | Link "Vào kỳ chia ca" của QLĐV trỏ tới kỳ của đơn vị | Fail như dự kiến ở run7; **Pass ở run11 (13/12)** | **SHIFT-BUG-07**: `campaign/latest` trả "Chưa có dữ liệu kỳ" nhưng sidebar vẫn hiện link "Vào kỳ chia ca Tuần 50" trỏ tới `/shift/campaign/detail/undefined`. Khi kỳ có đơn vị của QLĐV, test tự chạy như case thường |
| R03 | NV chỉ thấy nhóm Cá nhân | Pass | HRW00946 |
| R04 ×17 | QLĐV/NV mở URL chỉ dành cho Admin | Pass 17/17 | Hành vi đổi sau khi thêm DP-AITEST-1: QLĐV mở được `/shift/campaign/list` và `/shift/calendar/store`; NV mở được `/shift/calendar/store` (trước đây cả hai bị đưa về lịch cá nhân). Test rẽ nhánh theo cấu hình. Các route khác vẫn chuyển `/permission` |
| R05 ×4 | NV mở employees / timekeeping V2 / leaves / passwordreset | Fail như dự kiến (`test.fail`) | **SHIFT-BUG-01**: trang vẫn mở cho NV, nút thao tác vẫn hiện |
| R05b | NV mở Nhân viên: danh sách rỗng, API báo "không là quản lý" | Pass | |
| N01 | Admin mở đủ 20 route, đúng tiêu đề | Pass | |
| P01 | Lịch cá nhân | Pass | |
| P02 | Lịch đơn vị (Admin) | Pass | |
| P03 | Modal Yêu cầu đổi ca | Pass [CXN] | Nút Hủy bị disable khi user không có ca |
| P04 | Modal Tạo phép | Pass [CXN] | Có thêm "Thời gian nghỉ" |
| P05 | Yêu cầu tạo công | Pass | |
| P06 | Làm thêm | Pass | |
| P07 | Phiếu đổi ca | Pass | |
| P08 | Nghỉ phép: 2 tab, 8 cột | Pass | Run6 fail 1 lần vì bảng không render khi không có phiếu. Đã rẽ nhánh theo dữ liệu API (giống R11) |
| P08b | API lịch sử phép đúng cú pháp | Fail như dự kiến (`test.fail`) | **SHIFT-BUG-02** |
| P09 | Thu nhập (NV) | Pass | Assert mã NV trên riêng ô "Thông tin nhân viên" |
| R11 | NV mở các trang cá nhân (đổi tên 13/12, S6) | Pass [CXN] | HRW00946 không có phiếu phép: không hiện bảng hay thông báo trống |
| C01 | Danh sách kỳ | Pass | |
| C02 | Chi tiết kỳ hiện tại; menu ⋮ | Pass [CXN] | Menu ⋮ thiếu 5 mục so với tài liệu 5.2 |
| C03 | Tab/nút theo trạng thái kỳ | Pass [CXN] | Kỳ hết hạn có thêm tab "Xem theo đăng ký ca", không có "Chỉnh sửa" |
| C04 | Mở form chia ca (chỉ khi readOnly) | Pass | |
| C05 | Tổng giờ khớp | Pass | |
| C06 | Ngày hết hạn danh sách vs chi tiết | Pass [CXN] | 30/11 00:00 vs 29/11 23:59 |
| M01 | Admin mở 6 trang quản lý | Pass | |
| R08 | Admin đổi đơn vị trên API Duyệt công | Pass | |
| R06 | QLĐV chỉ thấy dữ liệu DP-AITEST-1 | Pass | |
| R09 | QLĐV mở kỳ hiện tại của đơn vị mình (mới, 13/12) | Pass (run10, run11) | `campaign/latest` của QLĐV đã trả kỳ vào chiều 13/12, nên test chạy thật thay vì skip: URL đúng id, ô Đơn vị là DP-AITEST-1, popover chỉ có đơn vị DP-AITEST |
| R07 | QLĐV đổi departmentId sang 13533 | Pass | Bị từ chối hoặc rỗng |
| R14 | Cấp lại mật khẩu (không bấm) | Pass [CXN] | Admin chỉ có "Cấp mật khẩu mới" |
| D01 | Kỳ định biên | Pass | |
| D02 | Nhóm định biên: 8 cột, form | Pass | **SHIFT-BUG-05**: Nhom87 có doanh thu Từ > Đến |
| B01 | Báo cáo giờ công theo đơn vị (Admin) | Pass | |
| R16 | Báo cáo giờ công (QLĐV) | Pass | |
| B02 | Báo cáo trạng thái công | Fail như dự kiến (`test.fail`) | **SHIFT-BUG-03** |
| B03 | Giờ đã duyệt: Tổng quan (Tháng) vs theo NV | Fail như dự kiến (`test.fail`) | **SHIFT-BUG-06**: HRW_QC Tổng quan 144h, theo NV 96h, MTD 112h. Chờ PO (tài liệu 9.1 #2) |
| G01 | Phân quyền | Pass | |
| G02 | Cấu hình: đọc công tắc (không bấm) | Pass [CXN] | Có mục mới "Cảnh báo giờ công vượt ngưỡng" |

**Diễn biến các lần chạy lại hôm nay:**
- **run5 (22:55)**: 25 fail.
  - 19 case NV fail vì HRW00946 bị báo sai mật khẩu (`account/invalidinfo?type=password`). Fixture lúc đó tự thử đăng nhập lại ở mỗi test.
  - Đã báo coordinator. Owner sửa mật khẩu lúc 23:24; tôi đăng nhập thử đúng 1 lần, thành công.
  - Fixture đã sửa: QLĐV/NV không còn thử lại; lỗi sai thông tin thì skip các test của vai trò đó.
- **run6 (23:26)**: 3 fail (R02, R04 NV lịch đơn vị, P08). Đã sửa như bảng trên.
- **run7 (23:37)**: sạch.

## 2. Sửa theo góp ý review (Emnis-Review)

| # | Góp ý | Cách sửa | File:dòng |
|---|---|---|---|
| 1 | R02/R04 assert hiện trạng nghi lỗi, sẽ đổi sau khi thêm DP-AITEST-1 | Rẽ nhánh theo việc DP-AITEST-1 có trong cấu hình "Đơn vị chia ca": Admin đọc `GET /call/hr_api/anotherDepartmentSetting`, nhớ theo worker. R02 kỳ vọng [Cá nhân, Quản lý đơn vị, Báo cáo] khi đã cấu hình, chỉ [Cá nhân] khi chưa. R04 dùng loại `unit-configured` cho QLĐV `campaign/list`, `calendar/store` và NV `calendar/store`. Thêm R02b cho link "Vào kỳ chia ca" (SHIFT-BUG-07, `test.fail` khi `campaign/latest` chưa có kỳ). Không rẽ nhánh theo `campaign/latest`, vì quyền menu đã đổi ngay khi cấu hình, trước khi kỳ đồng bộ | `tests/staging/shift/a-navigation.spec.js:15`, `:38`, `:56`, `:88`, `:93`, `:101` |
| 2 | B03 làm bộ test đỏ vì điểm chờ PO | `test.fail` kèm **SHIFT-BUG-06**, giữ annotation CXN số liệu | `tests/staging/shift/e-norm-report.spec.js:108-110` |
| 3 | Log mạng còn `_hid` | Bỏ hẳn query khỏi URL trong `network-ghi.txt` (trước đó đã che `_hid=…`). Đã grep `_hid/token/cookie/Bearer/password` trong `docs/SHIFT/`: không còn giá trị phiên. Ảnh chụp bằng `page.screenshot`, không có thanh địa chỉ hay cookie | `docs/SHIFT/cau-hinh-aitest-2026-12-12/network-ghi.txt` |
| 4 | P09/R11 `toContainText` trên cả dòng thu nhập | Thêm `MyIncomePage.employeeInfoCell` (ô "Thông tin nhân viên": tên, mã, vị trí; không có số tiền) và chỉ assert mã NV trên ô này | `environments/staging/pages/SHIFT/shift-me.js:76`, `tests/staging/shift/b-personal.spec.js:187`, `:218` |
| 5 | Tham chiếu `docs/SHIFT/xep-ca.md` không có trong sablefish | Theo quyết định của owner: chép nguyên bản mới (551 dòng) vào `docs/SHIFT/xep-ca.md`, `git rm docs/xep-ca.md` (chỉ working tree/index). Mọi tham chiếu trong repo đã trỏ `docs/SHIFT/xep-ca.md`; `git grep` không còn chỗ nào trỏ bản cũ | `docs/SHIFT/xep-ca.md`, `fixtures/shift-data.js:3` |
| 6 | Bộ chọn nút X drawer nhóm định biên quá rộng | Dùng đúng `.hrv-drawer-open .drawer-norm_group__header--btn-remove` (xác minh từ DOM) | `environments/staging/pages/SHIFT/shift-norm.js:87` |
| 7 | `switchFor` có thể đọc nhầm công tắc | Neo theo đúng dòng: `.sxcc-settings_body-item` có tiêu đề `.sxcc-settings_body-item-right-title` khớp chính xác, hoặc `.sxcc-setting-tab-body__config-value` có `span` khớp chính xác | `environments/staging/pages/SHIFT/shift-settings.js:91-98` |
| 8 | storageState lưu trong `test-results/.auth` | Lưu vào `mkdtemp(os.tmpdir()/shift-auth-*)`, xoá cả thư mục khi worker kết thúc. Kèm thay đổi: nhớ kết quả đăng nhập theo vai trò; QLĐV/NV không thử lại; gặp `account/invalidinfo` thì không thử lại và skip có lý do | `fixtures/shift-test.js:22`, `:50`, `:57` |
| 9 | C04 bấm "+" trên ô thật mà không xét readOnly | Thêm fixture `readOnly` vào tham số, `test.skip(!readOnly, …)` ở đầu test, kèm chú thích. Làm tương tự cho P03, P04, P05, D02, G01 | `tests/staging/shift/c-campaign-read.spec.js:108`, `b-personal.spec.js:44`, `:70`, `:96`, `e-norm-report.spec.js:39`, `f-settings-read.spec.js:13` |

**Sửa thêm ngoài góp ý:**
- `PEOPLE` lấy mã NV từ env (`fixtures/shift-data.js:38-46`). Tiêu đề test bỏ mã NV cứng.
- P08 rẽ nhánh theo dữ liệu phép (`b-personal.spec.js:156`).
- `CampaignDetailPage.goto` tải lại một lần khi ô Đơn vị chưa render (`shift-campaign.js`).
- README sửa mã NV thành HRW00946.

## 2b. Sửa theo review Emnis-Review ngày 13/12 (S1–S7)

Đã đưa vào PR #5 và merge vào `main` (head `d5ba83b`, merge `4f75389`). Chỉ đọc trên staging, không chạy P2, không bấm nút ghi.

| Mã | Mức | Góp ý | Trạng thái | Cách sửa / lý do | File:dòng |
|---|---|---|---|---|---|
| S1 | TB | `test.fail(true)` ở đầu test che mọi lỗi | Đã sửa | Chuyển `test.fail` xuống ngay trước assert của bug, sau goto / chờ API / mở tab. Lỗi ở các bước trước giờ làm test fail thật. R05 chờ tiêu đề trang hiện xong rồi mới đánh dấu bug | `e-norm-report.spec.js:104` (B02), `:126` (B03); `a-navigation.spec.js:130` (R05); `b-personal.spec.js:176` (P08b) |
| S2 | TB | Thiếu SHIFT-R09 (QLĐV mở kỳ của đơn vị mình) | Đã sửa | Thêm R09. Test đọc `campaign/latest` của QLĐV rồi `test.skip` có lý do nếu chưa có kỳ. Khi có kỳ thì kiểm: URL `/shift/campaign/detail/{id}`, ô Đơn vị là DP-AITEST-1, popover chỉ có đơn vị DP-AITEST, không có request ghi. **Chiều 13/12 `campaign/latest` đã trả kỳ, nên R09 chạy thật và Pass** (không skip) | `d-supervisor.spec.js:118` |
| S3 | T | Allowlist cho qua `POST ta_api/receivefeedback/checkseen/add` (là request ghi) | Đã sửa (chặn) | Bỏ khỏi `READ_ONLY_ALLOWLIST`, nên request này bị chặn, không tới staging. App **tự gửi** request này khi tải trang, không do test bấm. Vì vậy nó nằm trong `BACKGROUND_WRITES`: vẫn bị chặn nhưng ghi vào `blocked.other` thay vì danh sách assert. Run8/run9 assert cả nó nên 10 case fail; run10 trở đi sạch. Chú thích đã sửa đúng lý do | `fixtures/shift-data.js:47-72`; `shift-common.js:131`, `:143` |
| S4 | T | `waitForTimeout` cố định | Đã sửa | B03: `expect.poll` chờ Tổng quan (Tháng) và dòng Tổng cộng có số. R05: chờ tiêu đề trang. `scrollToLoadMore`: chờ response `campaign/paging` trang ≥ 2 bằng `expect.poll`, vừa chờ vừa cuộn. `grep waitForTimeout` trong SHIFT: 0 kết quả | `e-norm-report.spec.js:114`, `:117`; `a-navigation.spec.js:128`; `shift-campaign.js:30-45` |
| S5 | T | R05b assert `toast.or(0 Nhân viên)` luôn đúng | Đã sửa | Bỏ assert đó (và import `toast`). Giữ 2 assert có nghĩa: hiện "0 Nhân viên" và API báo "không là quản lý" | `a-navigation.spec.js:138-142` |
| S6 | T | Tên R11 "5 trang cá nhân" lệch tài liệu (6 mục) | Đã sửa | Đổi tên thành "NV mở các trang cá nhân (lịch, nghỉ phép, làm thêm, thu nhập)…". Thêm chú thích: tài liệu có 6 mục; Đăng ký ca/Phiếu đổi ca kiểm ở R03/P07; 3 modal kiểm ở P03–P05 | `b-personal.spec.js:190-192` |
| S7 | T | Chỉ chặn ghi dưới `/call/**` | Đã sửa | `blockShiftWrites` route `**/*`: chặn mọi method khác GET/HEAD/OPTIONS trên mọi host. Cho qua: allowlist đọc `/call`, truy vấn GraphQL đọc, `INFRA_ALLOWLIST` (Cloudflare `cdn-cgi`, `signin-oidc`, `id.zuizui.io/connect`). Request `/call/**` bị chặn thì assert (phải rỗng); request khác bị chặn (Google Analytics…) ghi vào `blocked.other` (non-enumerable), không assert | `shift-common.js:117-136`; `fixtures/shift-data.js:58-63` |

**Sửa thêm trong lúc kiểm chứng:**
- R11 fail 1 lần ở run10: đọc bảng Thu nhập lúc còn rỗng ("Tổng cộng 0 kết quả"), trước khi chọn xong Kỳ lương. Đã thêm bước chờ URL có `salaryPeriodId` (giống P09) và tăng timeout. Chạy lại R11 + P09 ×3: 6/6 Pass (`b-personal.spec.js:218-222`).
- `captureWrites` (dùng cho assert "Huỷ không gửi request") cũng bỏ qua `BACKGROUND_WRITES`, giống trước khi bỏ allowlist.

**Sửa sau merge (góp ý mức Thấp còn lại của PR #5, nhánh `shift-low-notes`):**
- R05 (`a-navigation.spec.js`): chờ "tiêu đề trang quản lý HOẶC URL `/permission`" bằng `expect(...).toPass`. Chỉ gọi `test.fail` khi trang quản lý thật sự mở. Nếu đã sang `/permission` thì kiểm `expectPermissionDenied`, test pass bình thường và ghi note "SHIFT-BUG-01 có vẻ đã được sửa".
- `INFRA_ALLOWLIST` (`fixtures/shift-data.js`, `fixtures/announcement-flow.js`): regex host đổi thành `^https:\/\/(?:[^/]+\.)?zuizui\.io\/...`, không còn khớp host như `xzuizui.io`.
- Số dòng `file:dòng` trong bảng trên là theo PR #5; R05 nay lệch vài dòng.

### 2b.1. Kiểm chứng tĩnh

| Hạng mục | Kết quả | Nguyên nhân / ghi chú |
|---|---|---|
| `node --check` mọi file SHIFT (pages, fixtures, specs) | Pass | |
| `npx playwright test --list` | Pass | 58 tests / 6 files, bộ SHIFT (57 + R09) |
| `grep waitForTimeout` trong `tests/staging/shift`, `pages/SHIFT` | Pass | 0 kết quả |

### 2b.2. Kết quả chạy đọc trên staging (13/12, `npm run test:shift`, 1 worker)

| Lần chạy | Kết quả | Nguyên nhân |
|---|---|---|
| run8 (14:44) | Fail: 48 đúng kỳ vọng, 10 fail ngoài dự kiến | Lỗi do tôi: chặn `checkseen/add` (S3) nhưng app tự gửi request này mỗi lần tải trang, nên `blockedWrites` của 10 case (N01, P01, R11, C02, C04, M01, R09, D01, D02, G02) không rỗng. Không có request nào tới staging |
| run9 (14:56) | Fail: như run8 | Lần sửa đầu (cho `blocked.other` non-enumerable) không đúng nguyên nhân. Đọc lại lỗi đầy đủ mới thấy toàn bộ là `checkseen/add` |
| run10 (15:07) | Fail: 57/58 đúng kỳ vọng | Đã đưa `checkseen/add` vào `BACKGROUND_WRITES`. Còn R11 đọc bảng Thu nhập lúc rỗng; đã sửa (chờ `salaryPeriodId`), chạy lại riêng ×3 Pass |
| **run11 (15:18, 8.1 phút)** | **Pass: 58/58 đúng kỳ vọng, 0 fail ngoài dự kiến, 0 skip** | 51 Pass, 7 `test.fail` fail đúng như dự kiến (R05 ×4, P08b, B02, B03). R02b nay Pass như case thường vì QLĐV đã có kỳ |

Theo case ở lần chạy cuối (chỉ ghi các case liên quan S1–S7; các case khác giữ như bảng mục 1):

| Case | Mã S | Kết quả | Nguyên nhân / ghi chú |
|---|---|---|---|
| B02 | S1 | Fail như dự kiến (`test.fail` đặt trước assert ngày) | SHIFT-BUG-03; goto, bộ lọc, header vẫn assert thật |
| B03 | S1, S4 | Fail như dự kiến (`test.fail` đặt trước assert so khớp) | SHIFT-BUG-06; poll Tổng quan và Tổng cộng có số đều Pass trước đó |
| R05 ×4 | S1, S4 | Fail như dự kiến | SHIFT-BUG-01; tiêu đề trang render được cho NV (bước trước `test.fail` Pass) |
| P08b | S1 | Fail như dự kiến | SHIFT-BUG-02 |
| R05b | S5 | Pass | |
| R09 | S2 | Pass | QLĐV đã có kỳ (không skip) |
| R11 | S6 | Pass | |
| C01 (cuộn tải thêm) | S4 | Pass | |
| R02b | | Pass | `campaign/latest` của QLĐV đã có kỳ, nên nhánh `test.fail` SHIFT-BUG-07 không bật; link "Vào kỳ chia ca" trỏ đúng kỳ |
| Mọi case `blockedWrites` | S3, S7 | Pass | Rỗng; chỉ `checkseen/add` và request ngoài `/call` bị chặn (không assert) |

## 3. Ghi cấu hình được owner duyệt (12/12, Admin, /shift/setting → Cấu hình chung)

Tôi làm bằng script tạm ngoài repo, không đưa vào spec. Mọi request ghi khác bị chặn; mỗi lần bấm "Thêm" chỉ cho qua đúng 1 request.

| Mục | Endpoint ghi | Body | Kết quả | ID bản ghi mới |
|---|---|---|---|---|
| JOB-AITEST-1 (8214) → Vị trí công việc chia ca | `POST /call/hr_api/shift_arrange/setting/jobtitles` | `[8214]` | 200 `{"error":false}` | `6b1d686b955bd9676b3db996` |
| DP-AITEST-1 (14208) → Đơn vị chia ca | `POST /call/hr_api/anotherDepartmentSetting` | `[{"departmentId":14208,"type":1}]` | Xác minh qua GET cùng endpoint | `6b1d6927955bd9676b3db99d` |

- Không bật/tắt công tắc nào, không bấm "Đồng bộ ngay", không sửa hay xoá mục khác.
- Request phụ `POST /call/hr_api/searchindex` (lưu lịch sử tìm kiếm) bị chặn, nên hiện toast lỗi; không ảnh hưởng thao tác thêm.
- Ảnh trước/sau và log nằm ở `docs/SHIFT/cau-hinh-aitest-2026-12-12/`.

### Kiểm tra (a) và (b)

- **(a) Kỳ Tuần 51 (id `6b1a4b90ff6200f88ca20bd9`, 14–20/12) chưa có DP-AITEST-1 lúc 12/12.**
  - 22:30: Admin xem popover đơn vị (157 đơn vị) và trang `/shift/campaign/week/14122026`: không có DP-AITEST-1.
  - 23:30: `campaign/latest` của QLĐV trả "Chưa có dữ liệu kỳ".
  - **Kiểm lại lúc 13/12 00:06: vẫn chưa đồng bộ.** Admin: popover đơn vị Tuần 51 có 157 đơn vị, trang tuần có 50 đơn vị, không có DP-AITEST-1. QLĐV: `campaign/latest` vẫn trả "Chưa có dữ liệu kỳ"; danh sách kỳ vẫn 0/0.
  - Có thể job đồng bộ chạy muộn hơn 0h, hoặc kỳ đã mở thiết lập (từ 10/12) không nhận đơn vị mới. Cần owner/PO xác nhận và kiểm lại sau (ví dụ sáng 13/12, hoặc kỳ Tuần 52).
  - **Cập nhật chiều 13/12 (run9–run11): `campaign/latest` của QLĐV đã trả kỳ.** R09 mở được chi tiết kỳ với ô Đơn vị là DP-AITEST-1; R02b Pass như case thường.
  - Ảnh: `0h13-admin-picker.png`, `0h13-qldv-sidebar.png`, `0h13-qldv-campaign-list.png`.
- **(b) HRW00945 đã thấy nhóm Quản lý đơn vị (và Báo cáo) và vào được `/shift/campaign/list`** (tiêu đề "Danh sách kỳ chia ca"). Thời điểm kiểm: 12/12 23:30, trước đồng bộ 0h, ngay sau khi thêm cấu hình.
  - Danh sách kỳ hiện Tuần 51…46 với "Đơn vị hoàn tất chia ca" đều là **0/0**, vì chưa kỳ nào có đơn vị của QLĐV.
  - Link sidebar "Vào kỳ chia ca Tuần 50" trỏ tới `/shift/campaign/detail/undefined` (SHIFT-BUG-07).
  - QLĐV và NV HRW00946 giờ mở được Lịch làm việc đơn vị.

## 4. Cần xác nhận / bug

**Bug (case dùng `test.fail` hoặc annotation để đánh dấu):**
- **SHIFT-BUG-01**: NV mở được 4 trang quản lý (employees, timekeepingsheet/V2, leaves, passwordreset), chỉ hiện toast; nút thao tác vẫn hiện.
- **SHIFT-BUG-02**: `me/leave/history?fromDate=…&toDate=…?page=1&…` có 2 dấu `?`.
- **SHIFT-BUG-03**: `report/units/workinghours` và `total_working_hours` gửi `fromDate=undefined&toDate=undefined`; mọi đơn vị bằng 0.
- **SHIFT-BUG-04**: Bảng công đã chia hiển thị số chưa làm tròn (2.9833333333333334). Tổng ở Thông tin chung 14.9 so với header 15.
- **SHIFT-BUG-05**: Nhóm định biên Nhom87 có doanh thu Từ > Đến (20,000,000 – 7,000,000).
- **SHIFT-BUG-06** (mới, từ CXN 9.1 #2): giờ đã duyệt của HRW_QC lệch giữa Tổng quan (Tháng) 144h, theo NV 96h và định biên MTD 112h. Chờ PO chốt.
- **SHIFT-BUG-07** (mới): khi `campaign/latest` của QLĐV trả "Chưa có dữ liệu kỳ", sidebar vẫn hiện "Vào kỳ chia ca Tuần 50" (nhãn kỳ cũ) với `href=/shift/campaign/detail/undefined`.

**Cần xác nhận (lệch tài liệu `docs/SHIFT/xep-ca.md`). Không sửa tài liệu; đề xuất cập nhật như sau:**
1. Menu ⋮ của kỳ đang thiết lập chỉ có [Chia ca ngay, Sao chép dữ liệu theo ngày, Sao chép dữ liệu kỳ quá khứ, Thiết lập màu ca]. Thiếu 5 mục so với tài liệu 5.2.
2. Tab theo trạng thái kỳ: đơn vị đã hoàn tất ở kỳ hết hạn có 6 tab (thêm "Xem theo đăng ký ca") và không có "Chỉnh sửa". Tuần 50 lại có "Chỉnh sửa". Kỳ mới nhất ở trạng thái "Đang thiết lập" có 3 tab và nút "Mở đăng ký".
3. Đăng ký ca: cấu hình đang bật (48h); menu "Đăng ký ca" có trong nhóm Cá nhân của QLĐV/NV. Tài liệu nên ghi rõ.
4. Bấm vào kỳ trong danh sách mở trang tổng hợp `/shift/campaign/week/{DDMMYYYY}`; tài liệu chưa mô tả trang này.
5. Ngày hết hạn: danh sách hiện 30/11 00:00, chi tiết hiện 29/11 23:59.
6. Modal đổi ca: nút Hủy bị disable khi user không có ca. Modal Tạo phép có thêm "Thời gian nghỉ".
7. Admin chỉ có nút "Cấp mật khẩu mới" (tài liệu 5.7/10.4 #6 ghi có thêm "Cấp mật khẩu").
8. Cấu hình có mục mới "Cảnh báo giờ công vượt ngưỡng".
9. Tài liệu 10.4 #1/#4: quyền QLĐV/NV phụ thuộc cấu hình "Đơn vị chia ca".
   - Khi đơn vị đã cấu hình: QLĐV thấy Quản lý đơn vị và Báo cáo, mở được Danh sách kỳ và Lịch đơn vị; NV mở được Lịch đơn vị.
   - Khi chưa cấu hình: chỉ có nhóm Cá nhân và bị đưa về lịch cá nhân.
10. API `supervisor/employees/list` bỏ qua `departmentIds`; `supervisor/leaves` trả body `null`.
11. Form chia ca cho ô vị trí có "Số lượng yêu cầu", tiêu đề là "{Vị trí} {ngày}".

## 5. Case skip và lý do

- Lần chạy cuối (run11, 13/12): **không có case skip.** R09 có `test.skip` có điều kiện (chưa có kỳ cho QLĐV), nhưng chiều 13/12 kỳ đã có nên R09 chạy thật.
- **P2 (mọi thao tác ghi)**: chưa chạy, theo kế hoạch.
- Không bấm: gợi ý "Đã chia gần đây", công tắc cấu hình, Sinh kỳ, Xoá kỳ, Đồng bộ, Cấp mật khẩu, Duyệt, Nhập dữ liệu, Chia ca AI/Excel/hàng loạt, Xuất dữ liệu.

## 6. File tạo / sửa (đã merge qua PR #5)

**Tạo mới:**
- `environments/staging/pages/SHIFT/`: `index.js`, `shift-pages.js`, `shift-common.js`, `shift-calendar.js`, `shift-me.js`, `shift-campaign.js`, `shift-supervisor.js`, `shift-norm.js`, `shift-report.js`, `shift-settings.js`
- `fixtures/shift-data.js`, `fixtures/shift-test.js`
- `tests/staging/shift/`: `a-navigation`, `b-personal`, `c-campaign-read`, `d-supervisor`, `e-norm-report`, `f-settings-read` (`.spec.js`)
- `docs/SHIFT/xep-ca.md` (chép nguyên từ repo gốc), `docs/SHIFT/bao-cao-test-xep-ca.md` (file này), `docs/SHIFT/cau-hinh-aitest-2026-12-12/` (ảnh, log)

**Sửa:**
- `package.json`: thêm script `test:shift`; `npm test` loại trừ thêm `@shift`.
- `README.md`: thêm mục "Bộ test Xếp ca (SHIFT) staging".

**Xoá:** `docs/xep-ca.md` (bản cũ, thay bằng `docs/SHIFT/xep-ca.md`).

**Không đụng:** login helper, ANNOUNCEMENT, DEPL/LnD, file `.env` (owner tự cập nhật).

## 7. Dữ liệu AITEST còn lại trên staging

| Dữ liệu | ID | Lý do giữ lại |
|---|---|---|
| JOB-AITEST-1 trong "Vị trí công việc chia ca" | `6b1d686b955bd9676b3db996` | Owner duyệt thêm, dùng cho P2 |
| DP-AITEST-1 trong "Đơn vị chia ca" | `6b1d6927955bd9676b3db99d` | Owner duyệt thêm, dùng cho P2 |

Cách gỡ 2 mục trên: xem mục 8 (chưa thực hiện).

Ngoài 2 mục trên, bộ P1 không tạo dữ liệu nào: mọi request ghi bị chặn bằng `page.route`, danh sách bị chặn trong các lần chạy đều rỗng.

## 8. Cách gỡ 2 cấu hình toàn org khi không cần cho P2 nữa (**CHƯA thực hiện**)

Hai mục ở mục 3 là cấu hình **toàn org THL**. Chỉ gỡ khi owner cho phép và P2 không cần nữa. Gỡ là thao tác ghi: phải có owner duyệt riêng, vì lần duyệt ngày 12/12 chỉ cho phép **thêm**. Tôi chưa gỡ, chưa bấm nút nào.

| Bước | Vị trí công việc chia ca: JOB-AITEST-1 | Đơn vị chia ca: DP-AITEST-1 |
|---|---|---|
| Bản ghi | id `6b1d686b955bd9676b3db996`, jobtitle 8214 | id `6b1d6927955bd9676b3db99d`, departmentId 14208, type 1 |
| 1. Mở | Admin → `/shift/setting` → tab Cấu hình chung → mục **Vị trí công việc chia ca** | Admin → `/shift/setting` → tab Cấu hình chung → mục **Đơn vị chia ca** |
| 2. Tìm đúng dòng | Ô tìm kiếm gõ `JOB-AITEST-1`; chỉ thao tác trên dòng có đúng tên này | Ô tìm kiếm gõ `DP-AITEST-1`; chỉ thao tác trên dòng có đúng tên này |
| 3. Gỡ | Bấm "…" cuối dòng → chọn mục xoá/gỡ → xác nhận | Bấm icon thùng rác cuối dòng → xác nhận |
| 4. Kiểm mạng khi gỡ | Mở DevTools/Network (hoặc script chặn mọi request ghi khác, chỉ cho qua 1 request như lần thêm). Ghi lại endpoint + body thật. Endpoint xoá **chưa quan sát được**: chỉ biết lệnh thêm là `POST /call/hr_api/shift_arrange/setting/jobtitles` body `[8214]`, nên không đoán endpoint xoá | Như bên trái. Lệnh thêm là `POST /call/hr_api/anotherDepartmentSetting` body `[{"departmentId":14208,"type":1}]`; endpoint xoá chưa quan sát |
| 5. Xác minh | `GET` danh sách Vị trí công việc chia ca (cùng nhóm `shift_arrange/setting/jobtitles`) không còn 8214; UI không còn dòng JOB-AITEST-1 | `GET /call/hr_api/anotherDepartmentSetting`: `data[].departmentId` không còn 14208; UI không còn dòng DP-AITEST-1 |
| 6. Ghi nhận | Chụp ảnh trước/sau, lưu log như `docs/SHIFT/cau-hinh-aitest-2026-12-12/`, cập nhật mục 7 | Như bên trái |

**Ảnh hưởng sau khi gỡ (cần biết trước):**
- Quyền QLĐV HRW00945 và NV HRW00946 quay về như trước 12/12. QLĐV chỉ còn nhóm Cá nhân, mất Quản lý đơn vị/Báo cáo, bị đưa về lịch cá nhân khi mở Danh sách kỳ. Cả hai mất quyền mở Lịch đơn vị.
- Các kỳ đã sinh có DP-AITEST-1 (kỳ QLĐV đang thấy từ chiều 13/12) có thể vẫn còn đơn vị này. Cần PO xác nhận hành vi; P1 không xoá kỳ.
- Bộ test **không cần sửa**: R02/R04 rẽ nhánh theo `anotherDepartmentSetting`, R02b/R09 rẽ nhánh theo `campaign/latest`. Sau khi gỡ, R09 sẽ skip có lý do (nếu QLĐV không còn kỳ), R02b có thể quay lại nhánh SHIFT-BUG-07.
- Không gỡ JOB-AITEST-1/DP-AITEST-1 khỏi Danh mục (vị trí/đơn vị gốc); chỉ gỡ khỏi 2 cấu hình Xếp ca.
