# BOT log bug — Tiến độ và kế hoạch triển khai tiếp theo

**Cập nhật ngày 17/12/2026** · Nhánh `feature/bug-bot` · Chưa merge vào `main`

**BOT đã log bug thật trên staging bằng CLI `bug:log`.** Nhóm A, B (trừ B02, B07) và C01, C04 đã xong. Module DEPL đã có ảnh theo bước và thông tin bug cho 8 case có bug đã biết. Ngày 17/12, BOT đã log 8 bug DEPL vào `[QC] test` của "Task cha". Việc còn lại: ổn định ảnh khi chạy cả bộ, mở rộng sang LND/ANNOUNCEMENT/SHIFT (C02, C03), kiểm C05, rồi nghiệm thu D và E.

## 1. Quy trình đã duyệt

1. QC chạy Playwright từ terminal hoặc Platform. BOT tổng hợp lỗi, URL và ảnh theo bước nếu có.
2. QC sửa `report.md`, đánh dấu `[x]` cho từng bug muốn ghi và cung cấp link task function của đợt kiểm thử.
3. BOT xác minh tài khoản và quyền thành viên dự án, tìm đúng một task `[QC]` và một task `[DEV]`. Môi trường chạy test có thể khác môi trường ghi bug.
4. BOT chạy thử, hiển thị đích ghi, người thực hiện, người duyệt, ảnh và kết quả kiểm tra trùng. QC duyệt mã SHA-256 của kế hoạch, dùng một lần trong 30 phút.
5. Sau khi xác nhận, BOT tạo từng bug dưới `[QC]`, giao cho người nhận `[DEV]` và đặt người nhận `[QC]` làm người duyệt. Ưu tiên chèn ảnh trong mô tả, dự phòng bằng file đính kèm đánh số theo bước.
6. BOT đọc lại task, lưu trạng thái và cập nhật link vào báo cáo. Nếu mất kết nối khi tạo, BOT đối soát trước khi cho phép thử lại.

Thiết kế và kế hoạch ban đầu đã được duyệt. Nhóm triển khai theo phương án 1, tách từng tác vụ cho agent thực hiện và review độc lập.

## 2. Tiến độ và phạm vi đã kiểm thử

| Hạng mục | Kết quả |
|---|---|
| Đọc kết quả và tạo báo cáo | Đã thử với JSON từ terminal và Platform. Các lần chạy cũ thiếu tên project cần truyền `--env`. |
| Bằng chứng theo bước | Đã có cho TNB và 8 case DEPL. Chỉ che có chọn lọc (ảnh/video, ô email/tel/password, chữ giống email, số điện thoại, dãy số dài); chữ, nút và tên task vẫn đọc được. Chạy riêng từng case thì chụp đủ ảnh. Chạy cả bộ DEPL 121 test thì một số bước bị thiếu ảnh; đã nới thời gian chờ và ghi lý do bỏ qua vào metadata, chưa kiểm lại trên một lượt chạy cả bộ. |
| Phân quyền, duyệt kế hoạch, chống trùng | Đã kiểm thử cục bộ với API giả, gồm thay đổi report sau khi duyệt, chạy đồng thời và chạy lại. |
| Tạo task và phục hồi | Đã log thật qua CLI trên staging (2 bug AITEST, 8 bug DEPL), có đọc lại và chạy lại cho kết quả `skip`. Timeout và crash mới kiểm bằng API giả. |
| Kiểm thử tự động | 66/66 kiểm thử cục bộ của bug-bot đạt. Bộ DEPL (121 test) đã chạy đầy đủ 2 lượt trên staging THL; mỗi lượt tự dọn hết chương trình AITEST. |
| Production DEMO | Chưa thực hiện thao tác trên production. |

### Các file của một lần chạy

| File trong `.bug-reports/<runId>/` | Mục đích |
|---|---|
| `report.md` | QC chỉnh sửa, chọn bug và xem link task. |
| `manifest.json` | Đối chiếu nguồn, bug-key và danh sách ảnh hợp lệ. |
| `img/` | Ảnh theo bug và bước. |
| `plan.json` | Kế hoạch đã lập khi chạy thử, gồm đích ghi và hash nội dung, ảnh. |
| `state.json` | Lịch sử thực thi dùng để phục hồi và chống trùng. Giữ lại khi chạy lại. |

## 3. Kết quả kiểm chứng trên staging

- **Dự án** — Test 3 · [Task function](https://tasks.zuizui.io/task/project/6aa8f879657676f2e55d8e5d/6b234bd9eb26056109ba4cd1)
- **Tài khoản** — QC cho phép dùng `ZUIZUI` mặc định. `ZUIZUI_AITEST` yêu cầu đổi mật khẩu. Chưa cấu hình BOT riêng.
- **Bug mẫu** — BOT-SMOKE-20261217 đã xoá theo yêu cầu QC. Dưới `[QC] test` hiện có AITEST-B01/B02 và 8 bug DEPL (mục 3.1).

| API | Kết quả đã xác minh |
|---|---|
| `project`, `getTaskById` | Đúng dự án, ID và tiêu đề task trên UI. Tác giả bug mẫu khớp chủ dự án có trong danh sách thành viên. |
| `getSubTaskById` | `is_get_all:false` trả 2 task, `true` trả đủ 3 task. Có đúng một `[QC]` và một `[DEV]`. Không áp dụng bộ lọc trạng thái từ URL khi kiểm tra trùng. |
| `createTask` | Tạo đúng một bug dưới `[QC]`. Nội dung văn bản, priority 4 và hai ngày kế hoạch `null` được giữ nguyên. Server chấp nhận người nhận `[DEV]` ngoài `member_Ids` trong lần thử này. BOT vẫn phải là thành viên. |
| `setApproverUserOfTask` | Đọc lại `approverEntity.user_Id` khớp `assignTo.id` của `[QC]`. `approverEntity.id` là mã thực thể. |
| `/file/upload_multi`, `updateAttachmentOfTask` | Đính kèm thành công một PNG minh hoạ. Trình duyệt tải lại ảnh giống từng byte với file gốc. |

Lần thử này xác nhận đường ghi qua API và file đính kèm. Cần kiểm tra riêng ảnh trong mô tả, trạng thái task đã đóng, khả năng chống trùng phía server và quy trình bằng tài khoản BOT thật.

### 3.1. Đợt log bug DEPL ngày 17/12/2026

Lượt `C03R21548` chạy đủ 121 test DEPL trên staging THL (93 đạt, 22 thất bại, 6 bỏ qua; 23 chương trình AITEST đã dọn). QC chọn log 8 bug thật; 14 mục còn lại do lỗi script nên không log. Report: `.bug-reports/staging-712ee7bf22eff0a59ea8e945/report.md`. Người thực hiện: Đỗ Hải Đăng. Người duyệt: Lâm Ngô Khánh.

| Bug | Mức độ | Kết quả thực tế | Ảnh | Task |
|---|---|---|---|---|
| DEPL-E16 | Critical | DUYET1 (vòng 1) gọi `changestatus?status=3` thì chương trình thành Đã ban hành, bỏ qua vòng 2 | 2/4 | [6b23acf5](https://tasks.zuizui.io/task/me/6b23acf5f57357d092399598) |
| DEPL-H11 | Critical | CANHAN (không phải người duyệt) duyệt được kết quả CV5 qua API | 0 | [6b23ace3](https://tasks.zuizui.io/task/me/6b23ace3f57357d09239958f) |
| DEPL-G09 | High | NVCH hoàn thành hộ CV2 của CANHAN qua API | 2/2 | [6b23acdc](https://tasks.zuizui.io/task/me/6b23acdcf57357d09239958c) |
| DEPL-B12 | Major | Người nhận thông báo NGOAI không thấy chương trình ở `/deploy/doing` | 1/3 | [6b23acef](https://tasks.zuizui.io/task/me/6b23aceff57357d092399595) |
| DEPL-J08 | Major | Tìm đúng tên đầy đủ ra 20 dòng, 19 dòng khác tên (tìm theo từng từ rời) | 0/2 | [6b23ace9](https://tasks.zuizui.io/task/me/6b23ace9f57357d092399592) |
| DEPL-B02 | Major | Lưu nháp lần 2 tạo bản nháp trùng, URL không chuyển `/deploy/create/:id` | 4/4 | [6b23acc8](https://tasks.zuizui.io/task/me/6b23acc8f57357d092399586) |
| DEPL-E07 | Minor | Ô Lý do từ chối nhận 301 ký tự, không báo lỗi | 2/2 | [6b23acd3](https://tasks.zuizui.io/task/me/6b23acd3f57357d092399589) |
| DEPL-I04 | Minor | Ô Nội dung thông báo nhận 301 ký tự, không báo lỗi | 0/2 | [6b23acfe](https://tasks.zuizui.io/task/me/6b23acfef57357d09239959b) |

**Thay đổi trong đợt này:**
- Chép bộ test DEPL từ worktree `hermit` (trước đó chưa commit ở đâu) sang nhánh này.
- `verdict` làm test thất bại khi case bị đánh Fail và gắn annotation từ `fixtures/depl/depl-bugs.js`. Mỗi case chỉ báo một bug trong một lượt, vì H11 được kiểm ở nhiều test.
- Sửa các case trước đây Pass sai: G09 đọc khung chi tiết khi chưa tải xong; E07 và I04 nhầm nhãn "(Tối đa 300 ký tự)" là thông báo lỗi.
- J08 kiểm thêm bước tìm theo tên đầy đủ. B02 có thêm bước bấm Lưu nháp lần 2 để chứng minh có bản trùng.
- Tên bug trên Task là chữ thường: không còn mã `&#91;…&#93;` và không lặp lại mã case.

**Việc còn tồn sau đợt này:**
- Một số bước thiếu ảnh khi chạy cả bộ. Cần một lượt chạy cả bộ để kiểm lại sau khi đã nới thời gian chờ (commit `8a58290`).
- Bản H11 ở file 04 chưa chụp ảnh theo bước, mà lại là bản được đưa vào report.
- 14 mục thất bại do lỗi script (không tìm thấy phần tử, hết thời gian chờ…) cần sửa; danh sách nằm trong report của lượt `C03R21548`, ở các mục chưa log.
- Kết quả mong đợi của H09 sai theo bug report (BUG-08 đã rút lại), cần sửa test case.

## 4. Kế hoạch triển khai tiếp theo

Ưu tiên A và B để chạy được CLI trên staging. Cải thiện bằng chứng ở C trước khi nghiệm thu D. Chỉ chuyển sang E sau khi QC nghiệm thu staging.

### A. Xác minh các API còn thiếu trên staging

- [x] A01 — Xác định nguồn user ID và org ID của phiên, đối chiếu với cấu hình BOT và danh sách thành viên. Kiểm tra ý nghĩa của `project.active_Status=false` trên Test 3. *Kết quả: dùng `document.user.Id`/`OrgId` trên trang app Task; `active_Status` của project không phải tín hiệu quyền ghi.*
- [x] A02 — Đối chiếu trạng thái mở, hoàn thành, đóng và xoá với UI. *0/1/2/5 = Mới/Đang thực hiện/Tạm ngưng/Hoàn thành; task con kế thừa trạng thái đóng của cha → dừng nếu [QC] đóng. Phân trang với tập lớn chưa kiểm.*
- [x] A03 — Xác minh đủ bốn mức Critical, High, Major và Minor. *1–4 lưu và hiển thị đúng; trên panel 1 và 2 cùng cờ đỏ.*
- [x] A04 — Kiểm chứng định dạng mô tả, ảnh nội tuyến, giới hạn upload và cách đọc lại ảnh. *HTML qua `updateTaskContent`/`createTask.content`; ảnh nội tuyến hiển thị được; giới hạn upload 15–30 MB.*
- [x] A05 — Kiểm tra hỗ trợ idempotency key, lỗi GraphQL trong HTTP 200 và dấu hiệu phiên hết hạn. *Đã xong phần chỉ đọc (401 `authorization`, 302 `/Account/Login`, lỗi `Field` trong HTTP 200). Server không chống trùng, không có idempotency key.*
- [ ] A06 — Cập nhật tài liệu API và mẫu dữ liệu giả. Loại bỏ cookie, token, thông tin cá nhân và URL ký.

**Điều kiện hoàn thành** — Có căn cứ xác minh đúng phiên, phân loại trạng thái và dựng payload. Chức năng chưa xác minh tiếp tục bị chặn.

### B. Tích hợp API thật vào CLI

- [x] B01 — Hoàn thiện bộ kết nối GraphQL và upload trong `scripts/bug-bot/` dựa trên các thao tác đã kiểm chứng.
- [ ] B02 — Cấu hình tài khoản BOT riêng ngoài Git. Kiểm tra user ID, org ID, membership và quyền đọc task trên UI.
- [x] B03 — Nối `bug:log` với truy vấn đọc. Chạy thử phải hiển thị cả môi trường test và đích ghi, không gọi mutation.
- [x] B04 — Nối tạo task, gán duyệt, upload ảnh và file dự phòng. Chỉ ghi khi có `--yes --plan` đúng mã đã duyệt.
- [x] B05 — Kiểm tra trùng theo key chính xác, bỏ qua task mở và đề xuất tái phát khi tất cả bản trùng đã đóng ở lần chạy trước.
- [x] B06 — Đọc lại các trường, lưu state trước khi cập nhật Markdown. Giữ khoá theo đích và thư mục run.
- [ ] B07 — Đối soát trường hợp timeout hoặc crash. Chặn tạo lại nếu chưa rõ kết quả, dừng khi mất quyền.

**Điều kiện hoàn thành** — CLI có thể thực thi trên staging với đích, danh sách bug, nội dung và ảnh trùng kế hoạch QC đã duyệt.

**Kết quả 17/12/2026:** `bug:log` chạy thật trên staging bằng tài khoản `ZUIZUI` mặc định (B02 tạm, chưa có BOT riêng). Ghi 2 bug vào `[QC] test` của "Task cha": [AITEST-B01](https://tasks.zuizui.io/task/me/6b238ec2eb26056109ba7c06) (Major, 1 ảnh nội tuyến) và [AITEST-B02](https://tasks.zuizui.io/task/me/6b238ec8eb26056109ba7c09) (Minor). Đọc lại đúng parent, người thực hiện, người duyệt, nội dung, ảnh; report cập nhật `logged` kèm link; chạy lại cho `skip`. B07 (timeout/crash thật) mới kiểm bằng API giả.

### C. Hoàn thiện chất lượng báo cáo

- [x] C01 — Che dữ liệu nhạy cảm có chọn lọc để giữ lại chữ cần đối chiếu. Bỏ ảnh nếu không thể bảo đảm an toàn. *Giữ chữ và giá trị ô nhập thường (tên task); che ảnh/video, ô email/tel/password, phần tử riêng tư và chữ/giá trị giống email, số điện thoại, dãy số ≥ 9 chữ số. Đã kiểm trên trang Task staging.*
- [ ] C02 — Bổ sung annotation `case`, `expected`, `severity` và `data` cho test ưu tiên. *DEPL xong cho 8 case có bug (`fixtures/depl/depl-bugs.js`); còn LND, ANNOUNCEMENT, SHIFT.*
- [ ] C03 — Mở rộng `stepWithShot` theo thứ tự đề xuất DEPL, LND, ANNOUNCEMENT, SHIFT, rà lại TNB rồi đến các module khác.
  - 17/12 DEPL: xong ảnh theo bước cho 8 case B02, E16, H11 (file 06b), G09, B12, J08, E07, I04. Đã log 8 bug lên staging (mục 3.1). Còn lại: H11 ở file 04, ổn định ảnh khi chạy cả bộ, rồi đến LND → ANNOUNCEMENT → SHIFT.
- [x] C04 — Chuẩn hoá mô tả, URL, bước tái hiện, kết quả mong đợi, kết quả thực tế và dữ liệu test. *Thêm mục "Mức độ nghiêm trọng" trước Data test; ảnh trong mô tả cao tối đa 480px; bảng chạy thử hiện tên người thực hiện/duyệt.*
- [ ] C05 — Kiểm tra đa tài khoản, nhiều phiên, retry và bước thiếu bằng chứng.

**Điều kiện hoàn thành** — QC nhận diện được đúng phiên và bước lỗi, biết phần nào cần bổ sung và có thể duyệt báo cáo mà không lộ bí mật.

### D. Nghiệm thu toàn bộ luồng trên staging

**Phạm vi đã được phép** chỉ gồm một bug mẫu đã tạo. Cần QC xác nhận riêng trước khi tạo thêm hoặc dọn task.

| Kịch bản | Kết quả cần đạt |
|---|---|
| Chạy test và tạo report | Có đủ bug, ảnh hợp lệ và ghi chú phần thiếu. |
| QC chọn 2–3 bug, chạy thử | Chỉ liệt kê bug đã chọn. Không thay đổi Task. |
| Duyệt mã và ghi | Đúng số lượng, parent, người nhận, người duyệt, nội dung, ảnh và link. |
| Chạy lại hoặc gặp bug đã đóng | Không tạo trùng cùng run. Run mới chỉ đề xuất tái phát khi đủ điều kiện. |
| Đổi report, ảnh hoặc đích sau duyệt | Từ chối ghi, yêu cầu lập lại kế hoạch. |
| Upload lỗi hoặc mất kết nối | Ghi nhận phần thiếu, đối soát trước khi thử lại. |
| Dọn staging | Chỉ xử lý task thử đã xác minh tác giả, run và đích, sau khi QC xác nhận. Giữ bug mẫu. |

### E. Nghiệm thu production DEMO

- [ ] E01 — Cấu hình BOT hoặc tài khoản admin DEMO tạm thời theo thiết kế. Xác minh đúng tổ chức và quyền.
- [ ] E02 — Mở trình duyệt có giao diện để QC xác minh Cloudflare thủ công nếu được yêu cầu.
- [ ] E03 — Chạy thử trên [task function production DEMO](https://tasks.haraworks.vn/task/me/6ad5e2e99f15fd8dc479b174).
- [ ] E04 — Sau khi QC duyệt mã, tạo đúng một bug và dừng để QC đối chiếu trên UI.
- [ ] E05 — Lập và duyệt kế hoạch mới nếu tiếp tục. Không chạy cleanup trên production.
- [ ] E06 — Ghi nhận kết quả nghiệm thu và cập nhật hướng dẫn sử dụng.

## 5. Lệnh vận hành

### Dùng được ngay

Tạo báo cáo từ kết quả có sẵn trước khi chạy test lần tiếp theo. Với Platform, đặt `PLATFORM_RUN` trỏ tới thư mục có `results.json` và `artifacts/`. Chọn đúng môi trường nguồn, đặc biệt với báo cáo cũ thiếu tên project.

```sh
npm run bug:report -- --run test-results --env staging
npm run bug:report -- --run "$PLATFORM_RUN" --env staging
```

Để thu ảnh, đặt `HRW_STEP_SHOTS=1` khi chạy test đã tích hợp helper. Biến này không bổ sung ảnh cho kết quả cũ. QC sửa report, điền mức độ, giữ nguyên bug-key và đánh dấu `[x]`.

### Sau khi hoàn thành tích hợp API

Đặt `REPORT` bằng đường dẫn report, `PARENT` bằng link task function. Sau khi xem bảng chạy thử, đặt `CODE` bằng mã QC đã duyệt.

```sh
npm run bug:log -- --report "$REPORT" --parent "$PARENT"
npm run bug:log -- --report "$REPORT" --parent "$PARENT" --yes --plan "$CODE"
```

## 6. Tài liệu liên quan

- [Thiết kế đã duyệt](../specs/2026-12-17-bot-log-bug-design.md)
- [Kế hoạch triển khai 10 tác vụ ban đầu](2026-12-17-bot-log-bug.md)
- [Kết quả kiểm chứng API và các giới hạn](../specs/2026-12-17-bot-log-bug-api.md)
- [README và hướng dẫn cấu hình](../../../README.md)
