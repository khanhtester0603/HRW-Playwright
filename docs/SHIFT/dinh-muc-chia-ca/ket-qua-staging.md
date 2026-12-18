# Kết quả kiểm thử staging — Cảnh báo giờ công vượt ngưỡng

Ngày 15/12/2026 · THL · phiên Admin · browser tích hợp Orca.

## Kết quả cuối cùng để gửi dev

**15 case · 11 Pass · 0 Fail · 4 Bỏ qua.** Kết quả trên staging THL, kiểm tra bằng Admin qua browser tích hợp Orca.

| Kết quả | Số case | Case |
|---|---:|---|
| Pass | 11 | CFG-01, CFG-03–CFG-07, WARN-03–WARN-06, WARN-08 |
| Fail | 0 | — |
| Bỏ qua | 4 | CFG-02, WARN-01, WARN-02, WARN-07 |

- **CFG-04:** Pass theo tiêu chí chỉ cho lưu số nguyên từ 1 trở lên.
- **WARN-06:** DP-AITEST-1 Tuần 51 hoàn tất thành công với 10 giờ so với ngưỡng 8. Banner và nhãn **Vượt 2 giờ** vẫn hiển thị ngay sau hoàn tất và sau tải lại, đúng tiêu chí đã chốt. [Ảnh ngay sau hoàn tất](evidence/03-pass-canh-bao-sau-hoan-tat.png) · [Ảnh sau tải lại](evidence/04-pass-canh-bao-sau-tai-lai.png)
- **WARN-03, WARN-05:** Pass theo dữ liệu hiện có. **WARN-08:** Pass cho nhãn trên dòng khi vượt 30 phút. Phần hiển thị phút trên banner chưa được xác minh.
- **CFG-02:** Bỏ qua vì THL đã có cấu hình lưu. **WARN-01, WARN-02, WARN-07:** Bỏ qua bước còn thiếu cần tạo kỳ mới. Các quan sát đã ghi nhận trên kỳ hiện có được giữ ở phần chi tiết.

## Cảnh báo ở kỳ đã hoàn tất

**Pass theo tiêu chí nghiệm thu cập nhật.** Một kỳ Tuần 50 ở trạng thái **Hoàn tất chia ca** vẫn hiện banner và nhãn vượt giờ khi mở lại tab **Xem theo kỳ**.

1. Bật cảnh báo và đặt ngưỡng 1 giờ/kỳ. Dùng lịch có sẵn, không sửa ca.
2. Tải lại [kỳ Tuần 50 đã hoàn tất](https://hr.zuizui.io/shift/campaign/detail/6b104f47e276290150c4226d), mở **Xem theo kỳ**.
3. Header hiển thị **Hoàn tất chia ca**. Banner báo **2 nhân viên vượt giờ công tối đa (1 giờ/kỳ)**. Hai người có 8 giờ và 7 giờ, tương ứng nhãn **Vượt 7 giờ** và **Vượt 6 giờ**.
4. Trả cấu hình về bật, 8 giờ/kỳ. Tải lại cả cấu hình và kỳ. Hai dòng vẫn có 8 giờ và 7 giờ, banner và nhãn vượt biến mất.

**Lượt đầu bị chặn tại thời điểm bấm Hoàn tất.** DP-AITEST-1 ở cả Tuần 50 và Tuần 51 có trạng thái **Đang Thiết lập**, chỉ có **Mở đăng ký**, chưa có nút **Hoàn tất chia ca**. Chưa xác minh thao tác hoàn tất có thành công khi còn vượt hoặc có hiện hộp thoại ngay khi bấm. Cần một kỳ DP-AITEST-1 đã chuyển sang bước **Chia ca** để kiểm tra chuyển trạng thái. Đối chiếu sau hoàn tất ở trên dùng kỳ đã hoàn tất sẵn và không thay đổi trạng thái hay lịch của kỳ đó.

## Kết quả cấu hình và cảnh báo ở lượt đầu

| Case | Kết quả | Quan sát |
|---|---|---|
| CFG-01 | Pass | Ô giờ bị khóa khi xem, sửa được sau Chỉnh sửa; có Lưu và Thoát chỉnh sửa. |
| CFG-02 | Blocked | Không có ngữ cảnh cấu hình mới để xác minh mặc định bật và 48. |
| CFG-03 | Pass | Nhập 0, Lưu bị khóa và hiện lỗi “Vui lòng nhập giá trị lớn hơn 0.” |
| CFG-04 | Pass | Ô chỉ giữ chữ số, nên khi dán `-1`, `1.5` và `1e2`, giá trị cuối lần lượt là `1`, `15` và `12`. Nút Lưu bật vì cả ba đều là số nguyên từ 1 trở lên. Khi dán chữ, ô trống, hiện lỗi và nút Lưu bị khóa. |
| CFG-05 | Chạy một phần | Lưu được 1 và xác nhận sau tải lại. Lưu được 48 ở chế độ xem; chưa ghi nhận riêng giá trị 48 sau tải lại. |
| CFG-06 | Pass một phần | Đổi từ 8 sang 48 rồi Thoát chỉnh sửa. Chế độ xem trở lại 8; chưa mở lại trang ở riêng bước này. |
| CFG-07 | Chạy một phần | Lưu tắt và xác nhận toggle tắt sau tải lại. Bật lại và xác nhận trạng thái bật, 8 giờ sau tải lại. Kiểm tra ảnh hưởng khi tắt trên màn hình chia ca còn chờ WARN-05. |
| WARN-01, WARN-03 | Chạy một phần | Đối chứng với kỳ hoàn tất, hai người được liệt kê đúng tại ngưỡng 1. Tại ngưỡng 8, người đúng ngưỡng và người dưới ngưỡng đều không bị đánh dấu. Chưa chạy bộ bốn nhân viên trong kỳ đang chia. |
| WARN-02, WARN-04, WARN-05, WARN-07, WARN-08 | Chưa chạy | Chưa có kỳ test đang chia để kiểm tra lưu ca, đóng banner và các biến thể dữ liệu. |
| WARN-06 | Pass khi mở lại kỳ đã hoàn tất; thao tác hoàn tất được xác nhận Pass ở lượt chạy lại | Xem bằng chứng và điều kiện ở trên. |

Đã xác nhận sau tải lại rằng cấu hình THL trở về **bật, 8 giờ/kỳ**. Không tạo, sửa hoặc xóa ca, không thay đổi trạng thái kỳ.

## Kiểm tra bổ sung — Bấm Hoàn tất trên DP-AITEST-1

Kết quả dưới đây bổ sung cho trạng thái Blocked tại thời điểm bấm nút ở lượt đầu.

- Dùng bản ghi [DP-AITEST-1, Tuần 51](https://hr.zuizui.io/shift/campaign/detail/6b1d8c0491113a1bb159916c) có sẵn và trống. Form **Sinh kỳ thủ công** chỉ có mã tuần/tháng, không có bộ chọn đơn vị. Dùng **Chia ca ngay** trên riêng bản ghi DP-AITEST-1 để chuyển từ Thiết lập sang Chia ca.
- Tạo hai ca nháp 2 giờ và 8 giờ cho HRW00946. Ca đầu tiên không kích hoạt cảnh báo. Ngay sau khi tạo ca thứ hai thành công, ở ngưỡng 8 giờ/kỳ, bảng hiển thị tổng 10 giờ, banner báo một nhân viên vượt và dòng nhân viên có nhãn **Vượt 2 giờ**. Quan sát trước khi tải lại.
- Bấm **Hoàn tất chia ca**. Hệ thống mở hộp thoại **Xác nhận hoàn tất chia ca** với nội dung chung về việc gửi hộp thư cho nhân viên có lịch. **Không có cảnh báo vượt ngưỡng trong hộp thoại.** Banner và nhãn vượt vẫn hiện trên màn hình chia ca phía sau hộp thoại.
- Dừng tại hộp thoại vì **Xác nhận** sẽ gửi hộp thư cho nhân viên. Đã chọn **Huỷ**, xóa hai ca nháp do lượt test tạo và kiểm tra tổng trở về **0 giờ**. Bản ghi DP-AITEST-1 Tuần 51 hiện ở bước **Chia ca**. Chưa xác minh thao tác sau khi bấm Xác nhận trên bản ghi này. Quan sát trên kỳ đã hoàn tất từ lượt đầu vẫn có giá trị.

## Chạy lại có xác nhận hoàn tất — DP-AITEST-1, Tuần 51

Chạy bằng browser tích hợp Orca ngày 15/12/2026. Tạo lại hai ca cho HRW00946 trong [bản ghi DP-AITEST-1](https://hr.zuizui.io/shift/campaign/detail/6b1d8c0491113a1bb159916c), tổng 10 giờ so với ngưỡng 8 giờ/kỳ. Lượt chạy này đã bấm **Xác nhận** theo yêu cầu của người dùng.

| Bước | Kết quả | Ảnh |
|---|---|---|
| Lưu ca thứ hai | **Pass.** Banner và nhãn “Vượt 2 giờ” hiển thị ngay sau khi lưu, trước khi tải lại. | [01 — Cảnh báo sau khi lưu ca](evidence/01-pass-canh-bao-sau-khi-luu-ca.png) |
| Bấm Hoàn tất chia ca | Hộp thoại xác nhận chỉ thông báo hệ thống sẽ gửi hộp thư. Banner vượt ngưỡng vẫn hiện phía sau hộp thoại. | [02 — Hộp thoại xác nhận](evidence/02-hop-thoai-xac-nhan.png) |
| Bấm Xác nhận | **Pass.** Hệ thống báo “Hoàn tất chia ca thành công.” dù có nhân viên vượt ngưỡng. **Pass.** Khi trạng thái đã đổi sang Hoàn tất chia ca, banner và nhãn “Vượt 2 giờ” vẫn hiển thị. | [03 — Ngay sau khi hoàn tất](evidence/03-pass-canh-bao-sau-hoan-tat.png) |
| Tải lại và mở Xem theo kỳ | **Pass.** Kỳ vẫn hoàn tất và tiếp tục hiện banner cùng nhãn vượt. | [04 — Sau khi tải lại](evidence/04-pass-canh-bao-sau-tai-lai.png) |

Giữ bản ghi test ở trạng thái **Hoàn tất chia ca** với hai ca test để có thể mở lại và đối chiếu kết quả. Ngưỡng staging giữ nguyên 8 giờ/kỳ trong lượt chạy này.

## Chạy tiếp các case — kết quả mới nhất

Kiểm tra trên staging THL bằng browser tích hợp Orca. Dùng dữ liệu đang có ở DP-AITEST-1 Tuần 51: HRW00946 có 10 giờ 30 phút và HRW00941 có 30 phút. Hai kỳ DP-AITEST-1 kiểm tra được là Tuần 51 đã hoàn tất và Tuần 50 hết hạn. Lượt này không ghi vào lịch hoặc trạng thái kỳ.

| Case | Trạng thái | Kết quả và ảnh |
|---|---|---|
| CFG-05 | Pass | Mức 1 đã được xác nhận ở lượt trước. Lưu 48 và tải lại trang, ô vẫn hiện 48 và công tắc bật. [Ảnh](evidence/07-pass-cfg-05-48-sau-tai-lai.png) |
| CFG-06 | Pass | Sửa 48 thành 52, bấm Thoát chỉnh sửa rồi tải lại. Giá trị vẫn là 48. [Ảnh](evidence/08-pass-cfg-06-thoat-chinh-sua.png) |
| CFG-07 | Pass | Tắt cảnh báo, lưu và mở lại, xác nhận công tắc vẫn tắt. Bật lại và lưu 48, mở lại kiểm tra. [Ảnh bật lại](evidence/11-pass-cfg-07-bat-lai-48.png) |
| WARN-03 | Pass với dữ liệu hiện có | Giữ nguyên lịch. Tại ngưỡng 10, dòng 10 giờ 30 phút hiện **Vượt 0 giờ 30 phút**. Tại ngưỡng 11, dòng hết đánh dấu. Bỏ qua biến thể 52/56 cần bộ dữ liệu bốn người trong kỳ mới. [Ảnh ngưỡng 10](evidence/09-pass-warn-08-phan-gio-le.png) · [Ảnh ngưỡng 11](evidence/13-pass-warn-03-ngung-canh-bao-o-11-gio.png) |
| WARN-04 | Pass | Dấu × đóng banner. Nhãn vượt trên dòng vẫn hiện. Sau tải lại banner vẫn đóng trong cùng browser. [Ảnh sau khi đóng](evidence/05-pass-warn-04-dong-banner.png) · [Ảnh sau tải lại](evidence/06-pass-warn-04-sau-tai-lai.png) |
| WARN-05 | Pass với dữ liệu hiện có | Tắt cảnh báo rồi tải lại Xem theo kỳ. Banner và nhãn vượt không hiển thị, HRW00946 vẫn có 10 giờ 30 phút. Đã xác nhận nhãn vượt hiển thị lại khi bật ở ngưỡng 8. [Ảnh khi tắt](evidence/10-pass-warn-05-tat-canh-bao.png) |
| WARN-08 | Pass phần hiển thị | Dòng có 10 giờ 30 phút ở ngưỡng 10 hiển thị **Vượt 0 giờ 30 phút**. Lượt này dùng ca đã có. Chưa kiểm tra phần lẻ trên banner vì banner đã được đóng ở WARN-04. [Ảnh](evidence/09-pass-warn-08-phan-gio-le.png) |
| CFG-02 | Blocked | Cần ngữ cảnh cấu hình chưa từng lưu để xác nhận mặc định bật và 48. Staging THL đã lưu cấu hình. |
| WARN-01 | Đã đối chiếu một phần, bỏ qua kỳ mới | Các lượt trước xác nhận cách tính số người và mức vượt, cả trường hợp bằng ngưỡng. Bỏ qua bộ bốn nhân viên 56/52/48/32 cần kỳ mới. |
| WARN-02 | Đã đối chiếu một phần, bỏ qua kỳ mới | Lượt trước xác nhận cảnh báo xuất hiện ngay sau khi thêm ca (ảnh 01). Bỏ qua nhánh giảm từ vượt xuống đúng ngưỡng cần kỳ mới. |
| WARN-07 | Bỏ qua | Kỳ liền kề Tuần 50 báo hết thời gian cho phép chia ca khi chuyển kỳ. Bỏ qua việc tạo kỳ mới để kiểm tra cách ly giữa hai kỳ. [Ảnh chặn](evidence/12-blocked-warn-07-ky-lien-ke-het-han.png) |

Đã xác nhận cấu hình THL trở về **bật, 8 giờ/kỳ** sau tải lại. Lượt chạy này không ghi nhận case Fail mới.
