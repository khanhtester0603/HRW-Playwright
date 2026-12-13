# Thông báo (ANNOUNCEMENT): khoảng trống so với tài liệu khảo sát + sửa review A1–A20

- Môi trường: chỉ staging `https://ic.zuizui.io`, org THL. Ngày: 13/12/2026.
- Branch: `khanhtester0603/announcement-gap` — PR #6, đã rebase lên `origin/main` sau khi PR #5 (SHIFT) merge; đã sửa review N1–N10 (mục 8).
- Tài liệu đối chiếu (chỉ đọc, không nằm trong repo): `docs/ANNOUNCEMENT/thong-bao.md`, `docs/ANNOUNCEMENT/test-cases-thong-bao.md`, `docs/ANNOUNCEMENT/test-data-thong-bao.md` (đường dẫn tương đối tính từ thư mục gốc của repo chính).

## 0. Nền branch: cách đưa thay đổi của Codex sang

Theo quyết định mới của owner, branch tách từ `khanhtester0603/announcement-hardening` chứ không phải `origin/main`.

1. Branch `announcement-hardening` chưa có commit riêng (HEAD = `106f01e`, trùng `origin/main`). Tạo branch: `git switch -c khanhtester0603/announcement-gap khanhtester0603/announcement-hardening`.
2. Đưa thay đổi chưa commit của Codex sang (chỉ ĐỌC workspace Codex, không sửa / stash / reset / commit ở đó):
   - `git -C <workspace Codex> diff --binary > codex.patch` rồi `git apply codex.patch` trong worktree này: 11 file đã sửa.
   - Chép 2 file chưa track: `docs/announcement-hardening.md`, `fixtures/announcement-cleanup.js`.
   - Kiểm: `cmp` từng file (13 file) giữa hai worktree trước khi sửa tiếp: khớp toàn bộ.
3. Mọi sửa đổi sau đó (phần bổ sung + A1–A20) nằm chồng lên trạng thái trên.

`.env.zuizui.local` trong worktree là symlink tới file gốc (đã gitignore), không sửa nội dung, không in mật khẩu.

## 1. Bảng khoảng trống (bước 1)

Đối chiếu từng mục của `thong-bao.md` với 98 case ANN-A01..H04 (code origin/main + hardening của Codex) và page object.
Kết luận: 98 case phủ gần hết quy tắc nghiệp vụ (BR-01..BR-15), nhưng còn **các màn / điều hướng / phần tử giao diện tài liệu mô tả mà chưa có test**, chủ yếu ở phía Quản lý và bộ chọn đối tượng. Đủ để viết thêm (bước 2).

| # | Mục tài liệu | Nội dung chưa phủ | Hiện trạng trong bộ 98 case / page object | Ưu tiên | Đề xuất | Xử lý |
|---|---|---|---|---|---|---|
| 1 | §2 Menu & đường dẫn | Sidebar 3 mục (route), breadcrumb từng trang, breadcrumb form tạo "Danh sách thông báo / Tạo thông báo" | `sidebar()` có trong page object nhưng không spec nào dùng; F01 chỉ kiểm redirect `/announcements/list` | P2 | Test đọc: bấm từng mục, kiểm URL + breadcrumb | **Đã viết ANN-I01** |
| 2 | §2.1 Dropdown tab Quản lý | 8 lựa chọn đúng thứ tự, mỗi lựa chọn đổi route | F01 chỉ phía người nhận; B04/B06/C01/C02 gọi API từng tab, không đi qua dropdown | P2 | Test đọc qua dropdown | **Đã viết ANN-I02** |
| 3 | §2.1 Quản lý: Đã đọc + Chưa đọc | Khảo sát 241 + 238 = 479 (= Tất cả) | F10 chỉ phía người nhận (lệch) | P3 | So `totalCount` 3 API | **Đã viết ANN-I03** |
| 4 | §5.1 Danh sách Quản lý | Nút **Tạo thông báo**; bộ lọc **Trạng thái mặc định trống** (khác người nhận); lựa chọn trạng thái quản lý | `createLink` có trong page object nhưng không dùng; F07 chỉ phía người nhận | P2 | Test đọc | **Đã viết ANN-I04** |
| 5 | §4 Bộ lọc "Tình trạng" | Lọc Chưa đọc / Đã đọc / Đánh dấu sao | F07 chỉ lọc Đơn vị + Loại | P3 | Lọc Chưa đọc, kiểm `isReaded` | **Đã viết ANN-I05** |
| 6 | §3.2 Bộ chọn đối tượng (cây) | Cây 3 chế độ (Theo đơn vị / vị trí công việc / nơi làm việc), gốc "Tất cả nhân viên (N)", công ty, ô tìm | `pickerPopovers()` có nhưng không dùng; tài liệu §9.3 ghi chưa khảo sát 2 chế độ sau | P2 | Mở cây trong form tạo, đổi chế độ, Hủy (không lưu) | **Đã viết ANN-I06** + locator mới `targetTree` |
| 7 | §7.2 Form tạo loại | Đối tượng tạo mặc định = user hiện tại; Trạng thái mặc định Hoạt động + mô tả 2 lựa chọn; popover **Thay đổi** vị trí duyệt (3 tab) — §9.3 chưa khảo sát | A03/A07 không kiểm các mặc định này | P3 | Mở form, kiểm, Hủy | **Đã viết ANN-I07** |
| 8 | §8 API | `announcement_type/departments` (ADMIN có HRW_QC; test data ghi người dùng thường nhận 403) | Chưa có | P3 | Gọi API đọc 2 vai trò | **Đã viết ANN-I08** |
| 9 | §5.2 Chi tiết quản lý theo trạng thái | Nút header Chờ duyệt (Chỉnh sửa / Từ chối / Duyệt) và Đã duyệt (không nút); khối Người liên quan (người tạo, người nhận, CC); Thống kê **chỉ có khi đã duyệt** | C04 chỉ kiểm Thống kê có sau duyệt; chưa kiểm trước duyệt, nút header, Người liên quan | P2 | Tạo TB T1 AITEST → kiểm → D1, D2 duyệt → kiểm → xóa | **Đã viết ANN-I09** |
| 10 | §5.2 Nháp | Header Nháp: Chỉnh sửa, không Duyệt/Từ chối, không Thống kê | H02 chỉ đọc khối vòng duyệt | P3 | Tạo nháp AITEST → kiểm → xóa | **Đã viết ANN-I10** |
| 11 | §4 Bộ lọc "Thời gian ban hành" | Chọn khoảng ngày | Chưa có | P3 | Cần chốt cột thời gian (H04/Q22) trước | Chưa viết (đề xuất) |
| 12 | §5.2 Lịch sử "Xem thêm" | Phân trang lịch sử (`logs/{id}/{page}`) | Locator `history.more` có, chưa dùng | P3 | Cần TB có > 1 trang lịch sử (nhiều thao tác) | Chưa viết (đề xuất) |
| 13 | §3.2 Popover "Tìm kiếm gần nhất" | Định dạng dòng "Tên • Mã / Vị trí • Đơn vị / Công ty" | Được dùng gián tiếp qua `pickTarget` (A12, F13) | P3 | Có thể thêm assert định dạng | Không viết (đã dùng gián tiếp) |
| 14 | §3.2, §9.2 Người nhận theo VTCV / nơi làm việc / đơn vị con / toàn công ty | Tạo TB gửi theo từng loại đối tượng | Chưa có (test case đã ghi "chưa cover") | P2 | Chờ PO chốt Q10 (`type` 2/777/999) + dữ liệu đơn vị con | **Bỏ qua**: chờ PO |
| 15 | §3, BR-12 Nhắc tự động 8:00 | Lời nhắc thực tế | F15 skip (thủ công) | P3 | Thủ công | Bỏ qua |
| 16 | §4 Màu badge | Cam = Chưa hiệu lực, xanh = Đang hiệu lực | Chưa assert màu | P3 | Giá trị thấp | Không viết |

Các mục còn lại của tài liệu (§3.1 trạng thái, §5.2 menu ⋯ và 4 modal, §6 form tạo, §7.1 danh sách loại, §9.1 các điểm bất thường, §9.2 kịch bản) đã có case trong A01..H04.

## 2. Case mới (bước 2)

Spec mới `tests/staging/announcement/i-gap.spec.js` (tag `@announcement @ann-gap`), page object mới `environments/staging/pages/ANNOUNCEMENT/announcement-extra.js`. I01–I08 chỉ đọc (form mở rồi Hủy, có kiểm không phát sinh request tạo). I09, I10 tạo thông báo `AITEST TB <RUN> I09/I10` rồi xóa trong `finally`.

| Case | Nội dung | Mục tài liệu | Loại | Kết quả (RUN 202612131452) | Nguyên nhân / ghi chú |
|---|---|---|---|---|---|
| ANN-I01 | Sidebar 3 mục + breadcrumb, breadcrumb form tạo | §2 | Đọc | Pass | Breadcrumb thực tế "Thông Báo", "Quản Lý Thông Báo", "Loại thông báo", "Danh sách thông báo / Tạo thông báo" |
| ANN-I02 | Dropdown tab Quản lý: 8 lựa chọn, route, nút Tạo thông báo ở mọi tab | §2.1 | Đọc | Pass | — |
| ANN-I03 | Quản lý: Đã đọc + Chưa đọc = Tất cả | §2.1 | Đọc (API) | Pass | Bằng nhau (khác phía người nhận, F10) |
| ANN-I04 | Nút Tạo thông báo, bộ lọc Trạng thái mặc định trống, lựa chọn trạng thái | §5.1 | Đọc | Pass | Lựa chọn Trạng thái phía quản lý: Nháp, Chờ duyệt, Đã từ chối, Đã duyệt, Đã thu hồi (không có Chưa/Đang/Hết hiệu lực) |
| ANN-I05 | Bộ lọc Tình trạng = Chưa đọc (NHAN) | §4 | Đọc | Pass | Lựa chọn: Chưa đọc, Đã đọc, Đánh dấu sao; kết quả không có dòng đã đọc. Q23 mới |
| ANN-I06 | Cây bộ chọn đối tượng 3 chế độ, gốc "Tất cả nhân viên (N)" | §3.2, §9.3 | Đọc, Hủy form | Pass | Ghi "Cần xác nhận": ô tìm trong cây không lọc theo mã NV (HRW00955) |
| ANN-I07 | Form tạo loại: Đối tượng tạo mặc định = ADMIN, Trạng thái mặc định Hoạt động + mô tả, popover Thay đổi (3 tab) | §7.2, §9.3 | Đọc, Hủy form | Pass | Quan sát: lần bấm "Thêm vòng duyệt" đầu chỉ thêm vòng #1 (QC Specialist tại HRW_QC), không thêm vòng #2 như tài liệu (A07 đã ghi) |
| ANN-I08 | API `announcement_type/departments` | §8 | Đọc (API) | Pass | ADMIN có HRW_QC; NHAN ghi lại HTTP (Q24 mới) |
| ANN-I09 | Chờ duyệt → Đã duyệt: nút header, Người liên quan, Thống kê | §5.2 | Ghi AITEST (tạo, D1/D2 duyệt, xóa) | Pass | ADMIN thấy Chỉnh sửa/Từ chối/Duyệt khi Chờ duyệt; sau duyệt không còn nút header; Thống kê chỉ có sau duyệt. Đã xóa trong `finally` |
| ANN-I10 | Nháp: không Duyệt/Từ chối, không Thống kê | §5.2 | Ghi AITEST (nháp, xóa) | Pass | Đã xóa nháp trong `finally` |

## 3. Sửa review Emnis-Review A1–A20

Được sửa cả file Codex đã sửa (trong branch này). Kiểm: `node --check` sạch mọi file ANN; `--list` 108 test (105 không `@persistent`); `npm test --list` không còn ca `@announcement`.

| Mã | Mức | Nội dung | Kết quả | Cách sửa |
|---|---|---|---|---|
| A1 | Cao | `npm test` chạy ca ANN ghi lên staging | Đã sửa | `package.json`: thêm `@announcement` vào `--grep-invert` của `test`; thêm script `test:announcement` (staging, bỏ `@persistent`, 1 worker, không retry) |
| A2 | Cao | C02 vừa là bước nền vừa `@bug` | Đã sửa | Bước D1 duyệt vòng 1 + kiểm kết quả duyệt chuyển vào `test.step` cuối C01 (assert phân quyền của C01 thành `expect.soft` để bước nền vẫn chạy). C02 chỉ còn assert tab Đã xử lý. C03/C04 skip khi state `flowT1Round1` không có |
| A3 | TB | Dọn dữ liệu nằm cuối test | Đã sửa | `try/finally` cho B05, B09, B10, B11, B21, B22, A12, H02 (và I09/I10). Thêm `globalTeardown` `fixtures/announcement-teardown.js` (sửa `playwright.config.js`): chạy `announcement-cleanup.js <RUN>` chỉ báo cáo; `ANN_CLEANUP_APPLY=1` để dọn. Chỉ chạy khi lượt có ANN_RUN + nhật ký |
| A4 | TB | B07/B08/A06 có thể tạo bản ghi không tên AITEST | Đã sửa | Helper `withWritesBlocked` (page.route abort request ghi, GET đi tiếp). Áp cho `tryAction` (B07, B08, B14, B15) và A06. Bỏ log `maybe-created`. A06 bỏ tag `@persistent` (không còn tạo loại) |
| A5 | TB | A11 assert CC bị ẩn | Đã sửa | Nếu CC hiện thì thử thêm NGOAI; assert "không thêm được NGOAI vào CC". Gửi đến giữ `expect.soft` |
| A6 | TB | A13 thiếu assert isTypeUsed | Đã sửa | `expect(detail.isTypeUsed).toBe(true)`. **Kết quả: Fail** (API trả `false` dù T1 đã có TB đã duyệt) → xem mục 4 |
| A7 | TB | F07 không chọn được Loại vẫn chạy | Đã sửa | `expect.soft(typeChosen)`: fail nhưng vẫn chạy phần Đặt lại |
| A8 | TB | ~29 `waitForTimeout` | Đã sửa | Helper `waitForOutcome` (chờ request ghi / toast / lỗi trường / modal, về sớm khi có tín hiệu). Thay bằng chờ response API (danh sách loại, tìm loại theo đơn vị, chi tiết), `expect.poll`, `waitForList`, trạng thái nút/URL. Ba vòng chờ đồng bộ thống kê 3 phút (F03, F13, F14) chuyển sang `expect.poll` có `intervals`. Còn 0 `waitForTimeout` trong spec/fixture/page object ANN |
| A9 | T | C14 `expect(result.admin).toBeTruthy()` luôn đúng | Đã sửa | Bỏ assert; gắn annotation `observe` |
| A10 | T | E05, G10 chỉ ghi nhận | Đã sửa | `caseDetails(..., { observe })` → annotation `observe` |
| A11 | T | C09 không kiểm lỗi gửi lại | Đã sửa | `expect((await resent.json())?.error).toBeFalsy()` |
| A12 | T | G07 dùng T1 | Đã sửa | Kiểm `t1` khác null; request cập nhật trái phép nhắm vào loại tạm AITEST của lượt (A05 lưu `tempTypeId` vào state), không nhắm T1. G07 vẫn `@persistent`, **không chạy** lượt này |
| A13 | T | G02/G03 requireAccounts muộn | Đã sửa | `as.requireAccounts('admin', role)` ở đầu test |
| A14 | T | STATE_FILE trong test-results | Đã sửa | `.aitest-logs/announcement-state-<RUN>.json` (quyền 600/700) |
| A15 | T | Ảnh/JSON người dùng đính vào report | Đã sửa | Bỏ ảnh F14; F12 chỉ ghi số người; H01 chỉ ghi số lượng theo `type` và số userName rỗng; G08 chỉ ghi các con số; B11 chỉ ghi tên + kích thước file. Giữ ảnh D06 |
| A16 | T | D1/D2 mặc định ZUIZUI_AITEST_PASSWORD | Không sửa | Đã đúng sẵn trong `announcement-data.js` (`passwordVar: 'ZUIZUI_AITEST_PASSWORD'`, override `ZUIZUI_ANN_D1_*`/`D2_*`). Không sửa `.env` |
| A17 | T | Locator theo nth() | Đã sửa | `announcement-list.js`: ô theo chỉ số cột lấy từ `<thead>` bằng XPath; `announcement-create.js`: radio thời gian theo nhãn / label chứa ô chọn ngày; `announcement-types.js`: dropdown lọc theo lựa chọn ("Ngưng hoạt động" / có ô tìm), ô dòng theo `.div-table-head` |
| A18 | T | Lẫn `cxn` và "Cần xác nhận" | Đã sửa | `cxn` = câu hỏi chờ xác nhận (gắn sẵn); `F.cxn()` lệch kỳ vọng ghi "Cần xác nhận"; thêm `observe`. Quy ước ghi ở đầu `caseDetails` và `docs/announcement-hardening.md` |
| A19 | T | F09 khi tổng ≤ 20 | Đã sửa | `test.skip(api.total <= 20)` trước phần đổi cỡ trang / trang 2 |
| A20 | T | storageState trong test-results | Đã sửa | `os.tmpdir()/hrw-playwright-auth/` (thư mục 700), xoá khi worker dừng |

## 4. Lượt chạy kiểm chứng

Lệnh: `ANN_RUN=202612131452 npx playwright test tests/staging/announcement --project=staging --workers=1 --retries=0 --grep-invert @persistent` (105 test; không chạy song song bộ khác).
Lượt đầu: 88 pass, 12 fail, 5 skip. Chạy lại riêng A09, E10, F14 (cùng RUN) sau khi sửa A09: cả 3 pass. **Kết quả cuối: 91 pass, 9 fail, 5 skip.**

| Case | Kết quả | Nguyên nhân |
|---|---|---|
| ANN-A08 | Fail (`@bug`) | Bug đã biết Q13: T1 hiện cho D1/NHAN ngoài đối tượng tạo |
| ANN-A11 | Fail (`@bug`) | Bug đã biết: T2 tắt "cho phép thêm" nhưng vẫn thêm được NGOAI vào Gửi đến |
| ANN-A13 | **Fail (mới)** | A6 thêm assert `isTypeUsed=true`; API `announcement/types/<T1>` trả `isTypeUsed=false` dù T1 đã có TB đã duyệt trong lượt. Nghi bug cờ `isTypeUsed` (hoặc cờ mang nghĩa khác) → cần owner/PO xác nhận (Q15) |
| ANN-A14 | Fail (`@bug`) | Bug chính tả đã biết "trị trí" |
| ANN-B01 | Fail (`@bug`) | Bug đã biết: hết hạn mặc định không phải "Chưa xác định thời hạn" |
| ANN-B21 | Fail (`@bug`) | Bug chính tả đã biết "đển" |
| ANN-B22 | Fail (`@bug`) | Bug đã biết: không chọn được "Không hiển thị" bình luận |
| ANN-C02 | Fail (`@bug`) | Bug đã biết: tab Đã xử lý của D1 trả HTTP 403. Sau A2, C02 chỉ còn đúng assert này |
| ANN-F07 | Fail (`@bug`) | Bug đã biết: Đặt lại bộ lọc đưa Trạng thái về "Chọn trạng thái". Thêm (A7): không chọn được Loại = T1 trong bộ lọc |
| ANN-A09 | Pass (sau sửa) | Lượt đầu fail như lượt Codex ("ADMIN không thấy T1"). Nguyên nhân là **test**: đọc dropdown Loại trước khi API tìm loại theo HRW_QC trả về (thấy danh sách loại cũ). Đã sửa chờ đúng response `announcement_type/search?departmentId=13533`. Không phải lỗi sản phẩm |
| ANN-E10 | Pass (chạy lại) | Lượt đầu: hết giờ khi chọn đơn vị HRW_QC trong form tạo (ô tìm chưa trả kết quả), lỗi chập chờn của staging |
| ANN-F14 | Pass (chạy lại) | Lượt đầu: nút "Xem chi tiết người đã đọc" chưa hiện sau 3 phút (thống kê chưa đồng bộ) |
| ANN-I01..I10 | Pass | Xem mục 2 |
| 77 case còn lại (không skip) | Pass | — |

## 5. File tạo / sửa

Tạo mới (phần bổ sung):
- `tests/staging/announcement/i-gap.spec.js` — 10 case ANN-I01..I10.
- `environments/staging/pages/ANNOUNCEMENT/announcement-extra.js` — breadcrumb, cây chọn đối tượng, lựa chọn bộ lọc (spec require trực tiếp, không sửa `announcement-pages.js`).
- `fixtures/announcement-teardown.js` — globalTeardown báo cáo / dọn (A3).
- `docs/announcement-gap.md` — báo cáo này.

Từ Codex (áp nguyên trạng, xem mục 0): `.gitignore`, `docs/announcement-hardening.md`, `fixtures/announcement-cleanup.js`, `fixtures/announcement-data.js`, `fixtures/announcement-flow.js`, `fixtures/announcement-test.js`, 7 spec a…h.

Sửa thêm trên file chung (do A1–A20; có thể xung đột khi gộp với workspace Codex nếu Codex tiếp tục sửa):
- `package.json` (A1), `playwright.config.js` (A3: `globalTeardown`) — file dùng chung toàn repo.
- `fixtures/announcement-flow.js` (A3/A4/A8/A10/A14/A18: `waitForOutcome`, `withWritesBlocked`, `observe`, STATE_FILE), `fixtures/announcement-test.js` (A20).
- Page object: `announcement-list.js`, `announcement-create.js`, `announcement-types.js` (A17), `announcement-detail.js` (A8).
- Spec: `a-types`, `b-create`, `c-approval`, `d-e-lifecycle`, `f-recipient`, `g-permission`, `h-observe` (A2–A15, A19).
- `docs/announcement-hardening.md`: cập nhật lệnh chạy, A06 không còn `@persistent`, teardown, quy ước annotation, Q23/Q24.

`.env.zuizui.local`: symlink tới file gốc (gitignore), không sửa nội dung.

## 6. Dữ liệu tồn dư

- Lượt `202612131452` (lượt đầy đủ + chạy lại): `node fixtures/announcement-cleanup.js 202612131452 --apply` đã xoá 22 TB AITEST còn tồn (B06, B13, C01, C06, C07, C09, C10, C13, D02, D03, D04, E01, E02, E03, E10, E11, F02, F04, F13, pendingG02, pendingG03, G04). Kế hoạch dọn của RUN này và của lượt i-gap đầu (`202612131441`, I09/I10 tự xoá trong `finally`) đều còn **0** bản ghi. Các nháp/TB tạo-và-xoá trong case (A12, B04/B05, B09–B11, B21, B22, E06, E08, E09, G06, H02, I09, I10) đã xoá ngay trong lượt.
- Không tạo loại thông báo mới (A05, A10, G07 `@persistent` không chạy; A06 đã chặn request). Loại tạm cũ từ các lượt trước (ngưng hoạt động) vẫn còn như ghi ở test data, không đổi. T1/T2/T3 không đổi cấu hình.
- Tác động phụ trên tài khoản AITEST: trạng thái đọc / sao của NHAN với các TB AITEST đã xoá; F05 bỏ sao lại sau khi đánh sao. H01 mở TB-00574 (không phải AITEST) ở góc nhìn quản lý, chỉ đọc.
- Nhật ký `.aitest-logs/announcement-<RUN>.jsonl` và state `.aitest-logs/announcement-state-202612131452.json` để lại cục bộ (gitignore).

## 7. Case bỏ qua và lý do

| Case | Lý do |
|---|---|
| ANN-A05, A10, G07 (`@persistent`) | Tạo / đổi trạng thái loại thông báo không xoá được: chưa có owner duyệt lượt này |
| ANN-B19, C12, E13, G09 | Chờ owner/PO xác nhận quyền tạo thông báo của TAO (giữ nguyên skip của Codex) |
| ANN-F15 | Thủ công: cần chờ 8:00 sáng hôm sau |
| Khoảng trống #11–#16 (mục 1) | Không viết: bộ lọc Thời gian ban hành và Lịch sử "Xem thêm" cần chốt kỳ vọng / dữ liệu nhiều log; người nhận theo VTCV / nơi làm việc / đơn vị con chờ PO (Q10); nhắc 8:00 thủ công; định dạng popover gần nhất và màu badge giá trị thấp |

## 8. Sửa review Emnis-Review 13/12 (N1–N10)

| # | Nội dung | Cách sửa |
|---|---|---|
| N1 | A13 luôn đỏ vì `isTypeUsed=false` | Gắn `@bug` + annotation `issue` Q15, giữ assert `isTypeUsed=true` |
| N2 | Ca ghi chạy được khi không chủ ý | Fixture `as` skip ca ghi nếu thiếu `ANN_ALLOW_WRITE=1` (chỉ ca `@ann-readonly`, I01–I08, chạy); `npm run test:announcement` đặt sẵn cờ |
| N3 | globalTeardown chạy sau mọi lệnh/project | Chỉ làm việc khi có marker `.aitest-logs/announcement-runner-<PID runner>.json` do worker của chính runner ghi, hoặc `ANN_CLEANUP_RUN === ANN_RUN` |
| N4 | `throw` khi nạp module nếu `ANN_RUN` sai | Không throw lúc nạp; fixture `as` báo lỗi `RUN_ERROR` |
| N5 | I03 nhãn `cxn` nhưng fail cứng | Dùng `F.cxn` cho tổng Đã đọc + Chưa đọc |
| N6 | I09/I10 `describe.serial` không cần | Bỏ serial |
| N7 | I09/I10 mất id nếu toast lỗi | `createAnnouncement({ onCreated })` báo id trước khi chờ toast, `finally` dọn khi có id |
| N8 | Đường dẫn tuyệt đối, trạng thái cũ | Mục đầu tài liệu này |
| N9 | Chú thích state sai thư mục | `.aitest-logs/announcement-state-<RUN>.json` |
| N10 | Cột không tìm thấy lặng lẽ thành cột 1 | XPath trả chỉ số 0 khi thiếu th; `listRow().expectColumns()` assert chỉ số > 0 (dùng ở F02) |
| A15 | Còn đính `innerText` vào ghi chú | F14, I06, I07 chỉ ghi đường dẫn / số lượng |

Lệnh chạy: `npm run test:announcement` (đặt `ANN_ALLOW_WRITE=1`). `npm test` loại `@shift` và `@announcement`.
