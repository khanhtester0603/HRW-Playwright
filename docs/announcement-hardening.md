# Chạy và dọn kiểm thử Thông báo trên staging

Dùng project `staging`, một worker và không retry. Mỗi lượt dùng một `ANN_RUN` mới theo định dạng `yyyyMMddHHmm` để dữ liệu AITEST và nhật ký thuộc đúng lượt. A05, A10 và G07 có tag `@persistent` vì có thể tạo hoặc đổi trạng thái một loại thông báo. A06 chặn (abort) request tạo loại ở trình duyệt nên không còn `@persistent` (lượt announcement-gap). A12 chỉ tạo nháp, A13 chỉ đọc loại T1. B19, C12, E13, G09 và F15 được bỏ qua trong bộ test.

```sh
npx playwright test tests/staging/announcement --project=staging --workers=1 --retries=0 --grep-invert @persistent --list
ANN_RUN=$(date +%Y%m%d%H%M) npm run test:announcement
```

`npm run test:announcement` chỉ hỗ trợ macOS/Linux (shell POSIX): script đặt biến theo cú pháp `ANN_ALLOW_WRITE=1 playwright ...`, không chạy được trên `cmd.exe`/PowerShell của Windows và repo không dùng `cross-env`. Trên Windows, dùng WSL hoặc Git Bash.

`npm test` không chạy ca `@announcement` (ghi lên staging); dùng `npm run test:announcement` (một worker, không retry, bỏ `@persistent`, đặt sẵn `ANN_ALLOW_WRITE=1`). Chạy trực tiếp `npx playwright test` mà không có `ANN_ALLOW_WRITE=1` thì fixture `as` skip mọi ca ghi, chỉ ca `@ann-readonly` (I01–I08) chạy; I04, I06 và I07 thao tác UI nên chạy trong `withAllWritesBlocked` (abort mọi request ghi của trang trừ truy vấn đọc và hạ tầng đăng nhập `/signin-oidc`, `/cdn-cgi/`, rồi assert không có request ghi nào bị chặn). B07, B08, B14, B15 và A06 chặn request tạo ở trình duyệt nên không tạo bản ghi thiếu tên AITEST. H01 chỉ đọc (góc nhìn quản lý) một thông báo có sẵn ngoài lượt AITEST.

Sau mỗi lượt mà worker của chính runner đó đã chạy ca Thông báo (marker `.aitest-logs/announcement-runner-<PID>.json`), hoặc khi đặt tường minh `ANN_CLEANUP_RUN` trùng `ANN_RUN`, `globalTeardown` (`fixtures/announcement-teardown.js`) in kế hoạch dọn của RUN đó (chỉ báo cáo); lệnh của bộ khác (shift, lnd, `--list`) không kích hoạt; đặt `ANN_CLEANUP_APPLY=1` để dọn luôn. Marker của runner bị kill (không tới được teardown) được teardown của lượt sau xoá khi PID không còn sống hoặc marker cũ hơn 24 giờ; runner đang chạy cập nhật mtime marker mỗi ca nên không bị xoá nhầm, và bước này chỉ xét file `announcement-runner-<PID>.json`. Trạng thái dùng chung giữa các case lưu ở `.aitest-logs/announcement-state-<RUN>.json`; storageState đăng nhập lưu trong thư mục tạm của hệ điều hành.

Cấu hình tài khoản qua môi trường hoặc `.env.zuizui.local`. Dùng `ZUIZUI_ANN_D1_USERNAME`, `ZUIZUI_ANN_D1_PASSWORD`, `ZUIZUI_ANN_D1_COMPANY` và các biến `ZUIZUI_ANN_D2_*` tương ứng để ghi đè riêng từng vòng. Hai vai trò dùng mã nhân viên cố định và `ZUIZUI_AITEST_PASSWORD` nếu chưa đặt giá trị ghi đè tương ứng. Test bỏ qua vai trò chưa đủ cấu hình và ghi tên biến còn thiếu vào kết quả.

## Nhật ký tồn dư

Nhật ký `.aitest-logs/announcement-<RUN>.jsonl` lưu kết quả tạo và xóa qua các lượt chạy Playwright. Xem kế hoạch cục bộ sau khi lượt đã kết thúc. Lệnh mặc định chỉ đọc nhật ký.

```sh
node fixtures/announcement-cleanup.js 202612121430
```

Chỉ thêm `--apply` cho lượt cần dọn trên `https://ic.zuizui.io`. Lệnh kiểm tra môi trường và RUN trong nhật ký, rồi đọc lại bản ghi theo ID và so khớp tên AITEST chính xác trước khi xóa thông báo hoặc chuyển loại sang Ngưng hoạt động. Lệnh bảo vệ ID cố định của T1, T2 và T3. Bản ghi thiếu ID, tên hoặc xác nhận từ staging được báo để kiểm tra thủ công. Kết quả dọn có mã thoát khác 0 khi còn bản ghi chưa xác minh hoặc thao tác thất bại.

## Câu hỏi cần xác nhận

Annotation: `issue` = bug đã biết (tag `@bug`); `cxn` = câu hỏi đang chờ owner/PO xác nhận; `observe` = case chỉ ghi nhận; ghi chú lúc chạy `Cần xác nhận` = kết quả lệch ở điểm đang chờ xác nhận. Các annotation `cxn` dùng Q1–Q15 từ tài liệu test case Thông báo. Các nhóm bổ sung trong lượt hardening dùng Q16 cho trường bắt buộc của loại, Q17 cho giới hạn tệp, Q18 cho xem trước, Q19 cho duyệt thay, Q20 cho quyền xem thống kê, Q21 cho số người nhận và Q22 cho trường thời gian. Lượt announcement-gap thêm Q23 (lựa chọn bộ lọc Tình trạng) và Q24 (endpoint đơn vị ban hành của người dùng thường).
