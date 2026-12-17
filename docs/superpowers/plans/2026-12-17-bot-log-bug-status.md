# BOT log bug — Tiến độ và kế hoạch triển khai tiếp theo

**Cập nhật ngày 17/12/2026** · Nhánh `feature/bug-bot` · Chưa merge vào `main`

**Chưa sẵn sàng merge.** Đã hoàn thành R01–R15 cục bộ ([R11–R15](#premerge) và ba lỗi review sau đó có regression test, 106/106 test BOT đạt). Cần review lại trước khi đề xuất merge và nghiệm thu D khi được phép. B02 chờ theo yêu cầu. Chỉ dùng tài khoản ZUIZUI mặc định để xem trước trên staging khi có kết nối được phép. Lượt này không chạy test nghiệp vụ trên staging, ghi Task, cleanup hay truy cập production. Các số liệu trên staging ở mục 3 thuộc các lượt trước. Xem [checklist sau review](#review).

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
| Bằng chứng theo bước | Đã có cho TNB, 8 case DEPL và các case ưu tiên LND, ANNOUNCEMENT, SHIFT. Chỉ che có chọn lọc (ảnh/video, ô email/tel/password, chữ giống email, số điện thoại, dãy số dài); chữ, nút và tên task vẫn đọc được. Chạy riêng từng case thì chụp đủ ảnh. Chạy cả bộ DEPL 121 test thì một số bước bị thiếu ảnh; đã nới thời gian chờ và ghi lý do bỏ qua vào metadata, chưa kiểm lại trên một lượt chạy cả bộ. |
| Phân quyền, duyệt kế hoạch, chống trùng | Đã kiểm thử cục bộ với API giả, gồm thay đổi report sau khi duyệt, chạy đồng thời và chạy lại. |
| Tạo task và phục hồi | Đã log thật qua CLI trên staging (2 bug AITEST, 8 bug DEPL), có đọc lại và chạy lại cho kết quả `skip`. Timeout và crash mới kiểm bằng API giả. |
| Kiểm thử tự động | 86/86 kiểm thử cục bộ của bug-bot đạt. Bộ DEPL (121 test) đã chạy đầy đủ 2 lượt trên staging THL; mỗi lượt tự dọn hết chương trình AITEST. |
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

Lần thử đầu xác nhận thao tác đính kèm qua UI. Các lượt sau đã thử ảnh nội tuyến qua CLI. Luồng tự chuyển sang file đính kèm khi chèn ảnh lỗi vẫn cần nghiệm thu riêng ở R05.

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

**Ghi nhận trước khi sửa script (xem kết quả mới ở mục 4.2)**
- Một số bước thiếu ảnh khi chạy cả bộ. Cần một lượt chạy cả bộ để kiểm lại sau khi đã nới thời gian chờ (commit `8a58290`).
- Bản H11 ở file 04 chưa chụp ảnh theo bước, mà lại là bản được đưa vào report.
- 14 mục thất bại do lỗi script (không tìm thấy phần tử, hết thời gian chờ…) cần sửa; danh sách nằm trong report của lượt `C03R21548`, ở các mục chưa log.
- Kết quả mong đợi của H09 sai theo bug report (BUG-08 đã rút lại), cần sửa test case.

## 4. Kế hoạch triển khai tiếp theo

<a id="review"></a>

### 4.1. Checklist sau review ngày 17/12/2026

Mốc đối chiếu là commit `556a0bd`. Có 66/66 kiểm thử BOT đạt. Playwright liệt kê 390 test trong 35 file. Lần review chỉ chạy kiểm thử cục bộ và liệt kê test. Số liệu staging ở mục 3 là kết quả các lượt trước.

**P0 — Đã kiểm thử cục bộ**

- [x] **R01 · Tách lệnh chạy DEPL.** `npm test` chỉ chạy file giỏ hàng, đã đạt 3/3. `npm run test:depl -- --list --reporter=list` liệt kê 121 test có tag `@depl` trong 9 file. Chạy thật bằng `DEPL_ALLOW_WRITE=1 npm run test:depl`. Fixture chặn trước đăng nhập nếu thiếu cờ hoặc cấu hình khác một worker.
- [x] **R02 · Sửa kết quả sai khi retry.** Tách kết quả từng lần thử khỏi gom bug trong `results.js`. Test cô lập xác nhận hai lần failed cho lỗi kéo dài, mã thoát 1, flaky khi lần sau thực sự đạt, H11 ở hai file chỉ có một mục bug. Đã lặp lại cùng DEPL_RUN và dữ liệu bugCases cũ. Ưu tiên lần có nhiều ảnh hơn, sau đó nhiều bước hơn.
- [x] **R03 · Bảo vệ phiên DEPL.** Cache mới nằm ngoài repo, thư mục 0700 và file 0600. Loại phiên quá 60 phút khi truy cập cache và đăng nhập lại nếu cookie đã hết hạn. Đã dọn 20 file phiên cũ quá hạn và xác nhận 7 thư mục cũ có quyền 0700. Kiểm thử phiên mới dùng dữ liệu giả.

**P1 — Đã kiểm thử cục bộ, chờ nghiệm thu D**

- [x] **R04 · Báo rõ ảnh thiếu.** H11, J08 và I04 không có ảnh trong state của 8 bug đã ghi. Tách trạng thái bằng chứng khỏi `logged`. Hiển thị số ảnh có trên số bước cần ảnh và lý do thiếu trong Markdown và dry-run. Kiểm thử đủ ảnh, thiếu một phần, thiếu toàn bộ, tắt chụp và bỏ qua vì dữ liệu nhạy cảm.
- [x] **R05 · Kiểm chứng file dự phòng.** Đối chiếu mutation `updateAttachmentOfTask` với request đã xác minh, tái sử dụng file upload thành công và đọc lại `attachments`. Khi chèn nội tuyến lỗi nhưng file đã đính kèm đúng, BOT phải nhận diện đủ ảnh. Nếu cả hai cách lỗi, ghi rõ bước thiếu và link task.
- [x] **R06 · Kiểm tra ảnh thực tế.** Thay kiểm tra chỉ dựa vào `alt` bằng xác minh ảnh tải được từ nguồn cho phép và đối chiếu nội dung khi có thể. Thử URL hỏng, sai ảnh và ảnh đúng. Hai trường hợp đầu phải cảnh báo dù `alt` vẫn đúng.
- [x] **R07 · Che bí mật trên ảnh.** Bổ sung quy tắc cho token, cookie, Authorization và dữ liệu trong ô nhập hoặc component đặc biệt tại `evidence.js`. Dùng dữ liệu giả để kiểm tra cả ảnh xuất ra. Nếu không thể che an toàn thì bỏ ảnh và ghi lý do.
- [x] **R08 · Chặn trạng thái chưa rõ.** Trong `task-operations.js`, coi inactive hoặc status 5 là đóng. Chỉ xác nhận mở khi active và status thuộc 0, 1, 2. Trường hợp còn lại phải chặn key liên quan. Trong `session.js`, yêu cầu `qc.closed === false`. Kiểm thử status 3, 4, 6, 7 và thiếu field, bảo đảm không tạo task khi chưa rõ trạng thái [QC].
- [x] **R09 · Xác nhận kết quả cleanup.** Kiểm tra giá trị trả về của `deleteTask` và đối soát trạng thái xoá. Nếu API trả false, mất quyền hoặc chưa xác nhận được thì không đưa ID vào danh sách xoá thành công. Thử trước bằng API giả.

**P2 — Đồng bộ tài liệu**

- [x] **R10 · Cập nhật hướng dẫn vận hành.** README mô tả lệnh DEPL, xem trước bằng tài khoản mặc định, thao tác ghi thật và giới hạn ảnh. A06 ghi rõ phần đã đối chiếu và phần dùng API giả.

### 4.2. Kết quả triển khai và việc tiếp theo

Dấu chọn trong R04–R10, A06, B04–B06 và C đánh dấu phạm vi triển khai cục bộ. Nghiệm thu với hệ thống thật theo dõi riêng ở D và E.

- Đã sửa script cho 14 case của C03R21548 ở commit `41e93ab` gồm L03, B03, B13, C01, C03, C12, C09, I11, E06, H09, H02, I03, F13, I09. C02 dùng chung phần chọn người thực hiện với C01 và không nằm trong 14 case lỗi. Đã điều chỉnh H09 theo BUG-08 đã rút, thêm ảnh H11 file 04. Commit `956a9ea` yêu cầu thấy CV5 ở Đã hoàn thành trước khi đánh dấu H11 và bỏ qua H04.
- `node --test scripts/bug-bot/test/*.test.js` đạt 86/86. Ba test giỏ hàng cục bộ đạt 3/3. Playwright `--list` nhận 390 test trong 35 file, trong đó DEPL có 121 test trong 9 file. Chưa xác nhận 14 case hết lỗi trên THL.
- Chạy lại hàm lập kế hoạch với report và state cũ, giả lập danh sách task con rỗng. Cả 8 bug đều `skip` nhờ lịch sử cục bộ. H11, J08 và I04 vẫn không có ảnh. Report cũ thiếu metadata nên chưa thể suy ra tổng số bước cần ảnh.
- B07 đã thử timeout, mất quyền và dừng tiến trình sau tạo bằng API giả. Sau khi đối soát không tạo trùng. C05 có kiểm thử Chromium cục bộ với hai phiên và retry.

<a id="premerge"></a>

### 4.3. Bàn giao cho Emnis-Script-Claude trước khi merge

Mốc code `66bc2b6` trên `feature/bug-bot`. Review so với `main` tại `c875341`. Chỉ kiểm thử cục bộ. Không chạy staging, production, ghi Task hoặc dọn dữ liệu thật. B02 vẫn chờ. Giữ nguyên thay đổi ngoài phạm vi đang có trong working tree.

- [x] **Tiêu đề BUG** — Commit `66bc2b6` đổi `[BUG] DEPL-B02 – Lưu nháp chỉ với tên` thành `[BUG] Lưu nháp chỉ với tên`. Mã nằm đầu mục Mô tả lỗi. Dry-run hiển thị tên mới. Chống trùng, tái phát, đối soát và cleanup vẫn nhận diện tiêu đề cũ. Không đổi task đã ghi. Đã đạt 86/86 test BOT.
- [x] **R11 · P1 · Xoá đúng lượt DEPL** — Trong `tests/staging/depl/08-delete-cleanup.spec.js` và `fixtures/depl/depl-api.js`, so khớp đầy đủ mã lượt kèm dấu cách và kiểm tra lại trước khi xoá. Giả lập QA1 và QA12, bảo đảm không xoá nhầm kể cả khi tên đổi sau truy vấn. Giữ riêng quy tắc dọn lượt cũ và nháp không tên.
  *Kết quả:* `isRunName` nhận `AITEST DEPL <RUN>` hoặc `AITEST DEPL <RUN> …`. `runPrograms(RUN)` thay `paging` khi dọn, kiểm sót và J08. `remove(id, {run})` đọc lại tên bằng `getbyid` ngay trước khi xoá và từ chối nếu tên không còn thuộc lượt. Dọn lượt cũ (01) vẫn chọn mã 12 chữ số quá một ngày, nay xoá với đúng mã đó. Nháp không tên chỉ xoá khi có `allowUnnamed`. Kiểm tra UI sau dọn dùng `runNamePattern`, không khớp `QA12`. Test `depl-cleanup.test.js` (4) dùng API giả.
- [x] **R12 · P1 · Che dữ liệu bị chia giữa các phần tử** — Trong `scripts/bug-bot/evidence.js`, kiểm tra cả văn bản hiển thị tổng hợp. Đã tái hiện email tách giữa hai span cho ảnh giống hệt ảnh gốc. Kiểm thử Chromium với email, số điện thoại tách node và nội dung thường. Bỏ ảnh có lý do nếu không thể che an toàn.
  *Kết quả:* So số lần khớp dữ liệu cá nhân trong `innerText` của mỗi phần tử với tổng của các phần tử con đang hiển thị. Phần tử có nhiều lần khớp hơn sẽ bị che. Nếu phần tử đó là `<body>` thì bỏ ảnh với lý do `sensitive-text`. Test Chromium trong `evidence.test.js` kiểm pixel của PNG đã lưu: email tách một/hai span, số điện thoại tách ba node, dãy số dài tách node và dòng trộn đều bị phủ. Chữ thường và nút `script` ẩn không bị che. Hai trường hợp chỉ `<body>` chứa trọn giá trị đều bỏ ảnh. Test này fail với `evidence.js` cũ.
- [x] **R13 · P1 · Fixture DEPL trên checkout sạch** — `fixtures/depl/depl-data.js` tham chiếu `docs/DEPL/data` chưa được Git theo dõi. Dùng fixture giả có thể tái tạo hoặc tài liệu hoá `DEPL_DOCS_DIR` và kiểm tra đủ file trước mọi thao tác ghi, kể cả dọn lượt cũ. Không đưa tài liệu riêng hay dữ liệu thật vào Git. Thử cả trường hợp thiếu file.
  *Kết quả:* `REQUIRED_DOCS` gồm test data, test case và 10 file `data/`. `assertDocs()` chạy trong fixture tự động `storeGuard` ngay sau cờ ghi, trước `secureLegacy`, đăng nhập, kiểm nhân viên và DEPL-00. Thiếu file, file rỗng hoặc thư mục thay cho file đều dừng, có danh sách file thiếu và gợi ý `DEPL_DOCS_DIR`. README đã ghi cách dùng. `docs/DEPL` vẫn không đưa vào Git. Test `depl-docs.test.js` (3) dùng fixture giả tạo trong thư mục tạm. Thư mục rỗng dừng trước khi dùng trình duyệt hoặc chạy dọn. Đủ file giả thì đi tiếp tới bước đăng nhập, nơi trình duyệt giả chặn lại. `--list` không cần tài liệu.
- [x] **R14 · P2 · Kiểm tra đủ nhân viên** — `fixtures/depl/depl-test.js` chỉ đọc 50 người đầu. Đọc hết các trang hoặc dừng nếu không chứng minh được danh sách đầy đủ. Chỉ cache thành công sau khi kiểm tra toàn bộ. Test người thứ 51 ngoài nhóm AITEST, trang lỗi và danh sách hợp lệ.
  *Kết quả:* Tách sang `fixtures/depl/store-guard.js`. Fixture đọc từng trang 50 người tới khi gặp trang ngắn hoặc đủ tổng số server báo (nếu có), tối đa 100 trang. Dừng mà không lưu cache khi trang lỗi, sai cấu trúc, lặp nhân viên, tổng số đổi hoặc lệch, quá số trang hay lỗi kết nối/đăng nhập. Có người ngoài AITEST hoặc danh sách rỗng thì lưu `ok:false` và dừng. Chỉ lưu `ok:true` sau khi đọc hết. Phiên admin chỉ mở khi cache 30 phút hết hạn. Test `depl-store-guard.test.js` (3). Chưa xác minh tên trường tổng số của HR API trên staging, nên điều kiện dừng chính là trang ngắn.
- [x] **R15 · P2 · Ảnh nằm cùng dòng văn bản** — Đồng bộ `scripts/bug-bot/report.js` và `task-operations.js`. Parser nhận `Evidence ![](img/BUG-01-step-1.png)` nhưng HTML giữ nguyên văn bản. Hỗ trợ đúng hoặc từ chối trước duyệt. Test cả ảnh đứng riêng và ảnh trong câu, bảo đảm không âm thầm mất ảnh khi ghi.
  *Kết quả:* Hỗ trợ: `report.js` tách mỗi ảnh trong câu ra dòng riêng, giữ chữ trước và sau, trước khi lập kế hoạch. Ảnh đứng riêng giữ nguyên. Phòng thủ: `toHtml` ném lỗi khi một dòng còn ảnh không đứng riêng, và `plan.js` gọi kiểm tra này khi chạy thử nên từ chối trước khi cấp mã duyệt. Test `report-inline-image.test.js` (4) gồm ảnh đứng riêng, ảnh trong câu, hai ảnh liền nhau, HTML có đủ `<img>` với `fromHtml` khớp `canonical`, và chạy thử bị từ chối, không lưu `plan.json`.

- [x] **Sửa sau review R11/R14** — Đã tái hiện hai lỗi. (1) `store-guard.js` chấp nhận cache cũ `{ok:true}` chưa kiểm nhiều trang mà không gọi `fetchPage`. (2) `runPrograms` trả `[]` khi HTTP 503 `{"message":"error"}`, và bước dọn ở 08 có thể ghi `cleaned` khi đọc hoặc xoá lỗi.
  *Kết quả (commit `96eb585`):* Cache có `version`. Cache không có version, khác version hoặc mốc thời gian ở tương lai đều buộc đọc lại mọi trang. `depl-api.js` chỉ chấp nhận HTTP 200 với JSON object có `data` và không có cờ lỗi. Danh sách phải là mảng. Trường hợp khác ném lỗi, không coi là rỗng hay đã xoá. `remove` kiểm phản hồi xoá, đọc lại `getbyid` và chỉ trả `confirmed` khi server xác nhận không còn. Thêm `exists(id)` thay cho các chỗ `!body?.data` ở 02, 07, 08. Logic dọn chuyển sang `fixtures/depl/depl-cleanup.js`: state của lượt (08), quét sót (08) và dọn lượt cũ (01). Cả ba chỉ ghi `cleaned` sau khi xác nhận. Lỗi khi quét sót hoặc dọn lượt cũ thì dừng. Bước dọn state thử hết danh sách rồi fail nếu còn id lỗi. Thêm 4 regression test, cả 4 fail trên code trước đó. Test fixture R13 chặn cứng mọi lần đọc `.env` trong tiến trình con.

- [x] **Sửa sau review `96eb585`: hợp đồng DELETE** — Đã tái hiện: GET đầu có chương trình đúng lượt, `DELETE` trả HTTP 200 với body `false`, GET sau trả `data: null` mà `remove` vẫn báo `confirmed`. Body HTML và `{message:"error"}` cũng lọt qua.
  *Kết quả:* `deleteSucceeded` trong `fixtures/depl/depl-api.js` từ chối mọi phản hồi `DELETE` lỗi hoặc không xác định, kể cả khi đọc lại trả `null`. `confirmed` chỉ trả về khi có đủ hai điều kiện: `DELETE` thành công theo hợp đồng dưới đây và `getbyid` đọc lại xác nhận không còn. Regression test mới fail trên code trước đó. Test phủ body `false`, HTML, `{message:"error"}`, body rỗng (200 và 204), `{}`, `{data:null}`, `{data:"ok"}`, mảng, `null`, cờ lỗi đi kèm `data:true`, `success:true` đi kèm `isSuccess:false`, HTTP 500/302, và ba dạng hợp lệ. Bước dọn state ghi `cleaned:false`, còn quét sót thì dừng.
  **Giả định hợp đồng DELETE `checklist/delete` (chưa đối chiếu body thật trên THL):** chỉ chấp nhận HTTP 200, body là JSON object, không có `error`/`errors` và không có `success`, `isSuccess` hay `data` bằng `false`. Body phải có ít nhất một dấu hiệu thành công rõ ràng: `data === true`, `success === true` hoặc `isSuccess === true`. Nếu THL trả dạng khác (ví dụ 204 rỗng hoặc chỉ có `message`), mọi bước dọn sẽ dừng an toàn. Khi đó cần ghi lại body thật và cập nhật hợp đồng trước khi dọn. Giả định đọc lại tương tự: chương trình đã xoá trả HTTP 200 với `data: null`. Kết quả chạy ngày 10/12 ghi nhận `getbyid` báo "Dữ liệu không tồn tại". Nếu thông báo này đi kèm cờ lỗi thì `exists` cũng dừng, và cần đối chiếu trên THL.

**Kết quả kiểm thử cục bộ R11–R15 (17/12/2026)** — `node --test scripts/bug-bot/test/*.test.js` đạt 106/106 (86 cũ + 15 của R11–R15 + 5 sửa sau review). `npm test -- --reporter=list` đạt 3/3. `npx playwright test --list --reporter=list` nhận 390 test trong 35 file. `npm run test:depl -- --list --reporter=list` nhận 121 test trong 9 file. `git diff --check main...HEAD` sạch. Đã chạy lại trên worktree tách từ commit, không có `docs/DEPL`. Không chạy staging, production, ghi Task hay cleanup thật. Chưa xác minh trên THL: dọn theo `runPrograms` và dạng phản hồi thật của `getbyid` sau khi xoá (đang giả định HTTP 200 với `data: null`), đọc nhiều trang HR API và che ảnh trên trang DEPL thật. B02 vẫn chờ.

**Điều kiện bàn giao lại** — Thêm regression test cho từng mục. Kiểm tra từ checkout sạch với `node --test scripts/bug-bot/test/*.test.js`, `npm test -- --reporter=list` (giỏ hàng cục bộ), `npx playwright test --list --reporter=list`, `npm run test:depl -- --list --reporter=list` và `git diff --check main...HEAD`. Cập nhật kết quả, commit và phần chưa xác minh. Review lại trước khi đề xuất merge. Không push hoặc merge.

### 4.4. Nghiệm thu sau khi được phép

**Thứ tự tiếp tục khi mở lại phạm vi kiểm thử**

1. Giữ B02 chờ. Để xem trước trên staging, đối chiếu và cấu hình `ZUIZUI_USER_ID` và `ZUIZUI_ORG_ID` ngoài Git. Hiện chưa thấy hai biến này. Dùng `--staging-default` ở mục 5.
2. Khi được phép chạy bộ DEPL có ghi dữ liệu, chạy đủ 121 test với ảnh theo bước. Đối chiếu 14 case (gồm H09), kiểm tra hồi quy C02 và ảnh H11, J08, I04 và xác nhận mức độ lỗi với QC.
3. Khi có BOT riêng, kiểm tra quyền B02. Nghiệm thu B07 và D với kế hoạch QC duyệt, gồm ảnh dự phòng, trạng thái chưa rõ và phục hồi sau gián đoạn. Cleanup cần xác nhận riêng.
4. Chỉ thực hiện E sau khi D đạt và có phép riêng. Xác minh CDN production trước khi mở tạo task có ảnh.

### A. Xác minh các API còn thiếu trên staging

- [x] A01 — Xác định nguồn user ID và org ID của phiên, đối chiếu với cấu hình BOT và danh sách thành viên. Kiểm tra ý nghĩa của `project.active_Status=false` trên Test 3. *Kết quả: dùng `document.user.Id`/`OrgId` trên trang app Task; `active_Status` của project không phải tín hiệu quyền ghi.*
- [x] A02 — Đối chiếu trạng thái mở, hoàn thành, đóng và xoá với UI. *0/1/2/5 = Mới/Đang thực hiện/Tạm ngưng/Hoàn thành; task con kế thừa trạng thái đóng của cha → dừng nếu [QC] đóng. Phân trang với tập lớn chưa kiểm.*
- [x] A03 — Xác minh đủ bốn mức Critical, High, Major và Minor. *1–4 lưu và hiển thị đúng; trên panel 1 và 2 cùng cờ đỏ.*
- [x] A04 — Kiểm chứng định dạng mô tả, ảnh nội tuyến, giới hạn upload và cách đọc lại ảnh. *HTML qua `updateTaskContent`/`createTask.content`; ảnh nội tuyến hiển thị được; giới hạn upload 15–30 MB.*
- [x] A05 — Kiểm tra hỗ trợ idempotency key, lỗi GraphQL trong HTTP 200 và dấu hiệu phiên hết hạn. *Đã xong phần chỉ đọc (401 `authorization`, 302 `/Account/Login`, lỗi `Field` trong HTTP 200). Server không chống trùng, không có idempotency key.*
- [x] A06 — Cập nhật tài liệu API và mẫu dữ liệu giả. Loại bỏ cookie, token, thông tin cá nhân và URL ký.

**Điều kiện hoàn thành** — Có căn cứ xác minh đúng phiên, phân loại trạng thái và dựng payload. Chức năng chưa xác minh tiếp tục bị chặn.

### B. Tích hợp API thật vào CLI

- [x] B01 — Hoàn thiện bộ kết nối GraphQL và upload trong `scripts/bug-bot/` dựa trên các thao tác đã kiểm chứng.
- [ ] B02 — **Tạm chờ theo yêu cầu.** Cấu hình tài khoản BOT riêng ngoài Git. Kiểm tra user ID, org ID, membership và quyền đọc task trên UI.
- [x] B03 — Nối `bug:log` với truy vấn đọc. Chạy thử phải hiển thị cả môi trường test và đích ghi, không gọi mutation.
- [x] B04 — **Đã kiểm thử cục bộ.** Nối tạo task, gán duyệt, upload ảnh và file dự phòng. Chỉ ghi khi có `--yes --plan` đúng mã đã duyệt.
- [x] B05 — **Đã kiểm thử cục bộ.** Kiểm tra trùng theo key chính xác, bỏ qua task mở và đề xuất tái phát khi tất cả bản trùng đã đóng ở lần chạy trước.
- [x] B06 — **Đã kiểm thử cục bộ.** Đọc lại các trường, lưu state trước khi cập nhật Markdown. Giữ khoá theo đích và thư mục run.
- [ ] B07 — Đối soát trường hợp timeout hoặc crash. Chặn tạo lại nếu chưa rõ kết quả, dừng khi mất quyền.

**Điều kiện hoàn thành** — CLI có thể thực thi trên staging với đích, danh sách bug, nội dung và ảnh trùng kế hoạch QC đã duyệt.

**Kết quả 17/12/2026:** `bug:log` chạy thật trên staging bằng tài khoản `ZUIZUI` mặc định (B02 tạm, chưa có BOT riêng). Ghi 2 bug vào `[QC] test` của "Task cha": [AITEST-B01](https://tasks.zuizui.io/task/me/6b238ec2eb26056109ba7c06) (Major, 1 ảnh nội tuyến) và [AITEST-B02](https://tasks.zuizui.io/task/me/6b238ec8eb26056109ba7c09) (Minor). Đọc lại đúng parent, người thực hiện, người duyệt, nội dung, ảnh; report cập nhật `logged` kèm link; chạy lại cho `skip`. B07 (timeout/crash thật) mới kiểm bằng API giả.

### C. Hoàn thiện chất lượng báo cáo

- [x] C01 — **Đã kiểm thử cục bộ.** Che dữ liệu nhạy cảm có chọn lọc để giữ lại chữ cần đối chiếu. Bỏ ảnh nếu không thể bảo đảm an toàn. *Giữ chữ và giá trị ô nhập thường (tên task); che ảnh/video, ô email/tel/password, phần tử riêng tư và chữ/giá trị giống email, số điện thoại, dãy số ≥ 9 chữ số. Đã kiểm trên trang Task staging.*
- [x] C02 — Đã thêm annotation cho các case ưu tiên DEPL, LND, ANNOUNCEMENT và SHIFT. Bốn đường dẫn SHIFT-R05 có mã riêng. Mức độ là đề xuất để QC duyệt.
- [x] C03 — Đã thêm `stepWithShot` cho nhóm ưu tiên và rà lại TNB. Bước API của ANN-C02 ghi URL thay vì ảnh trang không liên quan. Lỗi `expect.soft` được tính vào bước phát sinh. Các test ngoài nhóm ưu tiên chưa phủ hết.
- [x] C04 — Chuẩn hoá mô tả, URL, bước tái hiện, kết quả mong đợi, kết quả thực tế và dữ liệu test. *Thêm mục "Mức độ nghiêm trọng" trước Data test; ảnh trong mô tả cao tối đa 480px; bảng chạy thử hiện tên người thực hiện/duyệt.*
- [x] C05 — Kiểm tra đa tài khoản, nhiều phiên, retry và bước thiếu bằng chứng.

**Điều kiện hoàn thành** — QC nhận diện được đúng phiên và bước lỗi, biết phần nào cần bổ sung và có thể duyệt báo cáo mà không lộ bí mật.

### D. Nghiệm thu toàn bộ luồng trên staging

**Đã nghiệm thu một phần.** CLI đã ghi 2 bug AITEST và 8 bug DEPL, chạy lại cho kết quả `skip`. Còn kiểm tra các trường hợp lỗi và bằng chứng thiếu. Các lượt ghi mới cần mã kế hoạch QC duyệt. Cleanup cần xác nhận riêng.

| Kịch bản | Kết quả cần đạt |
|---|---|
| Chạy test và tạo report | Có đủ bug, ảnh hợp lệ và ghi chú phần thiếu. |
| QC chọn 2–3 bug, chạy thử | Chỉ liệt kê bug đã chọn. Không thay đổi Task. |
| Duyệt mã và ghi | Đúng số lượng, parent, người nhận, người duyệt, nội dung, ảnh và link. |
| Chạy lại hoặc gặp bug đã đóng | Không tạo trùng cùng run. Run mới chỉ đề xuất tái phát khi đủ điều kiện. |
| Đổi report, ảnh hoặc đích sau duyệt | Từ chối ghi, yêu cầu lập lại kế hoạch. |
| Upload lỗi hoặc mất kết nối | Ghi nhận phần thiếu, đối soát trước khi thử lại. |
| Dọn staging | Chỉ xử lý task thử đã xác minh tác giả, run và đích, sau khi QC xác nhận. Không dọn các bug DEPL thật. |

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

### Xem trước bằng tài khoản mặc định trên staging

Lệnh này có kết nối staging, chỉ đọc Task và không lưu mã duyệt. Dùng tài khoản mặc định cùng hai ID đã xác minh trong `.env.zuizui.local`.

```sh
npm run bug:log -- --report "$REPORT" --parent "$PARENT" --staging-default
```

### Chạy thử và ghi bằng BOT riêng sau B02

Đặt `REPORT` bằng đường dẫn report, `PARENT` bằng link task function. Lệnh đầu chỉ chạy thử. Lệnh thứ hai ghi thật lên Task, chỉ chạy sau khi QC duyệt đúng mã `CODE` của lượt này.

```sh
npm run bug:log -- --report "$REPORT" --parent "$PARENT"
npm run bug:log -- --report "$REPORT" --parent "$PARENT" --yes --plan "$CODE"
```

## 6. Tài liệu liên quan

- [Thiết kế đã duyệt](../specs/2026-12-17-bot-log-bug-design.md)
- [Kế hoạch triển khai 10 tác vụ ban đầu](2026-12-17-bot-log-bug.md)
- [Kết quả kiểm chứng API và các giới hạn](../specs/2026-12-17-bot-log-bug-api.md)
- [README và hướng dẫn cấu hình](../../../README.md)
