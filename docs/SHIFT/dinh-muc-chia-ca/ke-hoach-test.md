# Kế hoạch kiểm thử cảnh báo giờ công vượt ngưỡng khi chia ca

**Trạng thái** — Đã cập nhật theo review. Chưa chạy test, chưa chỉnh cấu hình hoặc lịch staging.

**Phạm vi chạy bổ sung** — Bỏ qua các biến thể cần tạo kỳ chia ca mới. Giữ kết quả đã thực hiện trên các kỳ hiện có. Trạng thái từng case được ghi trong [báo cáo staging](ket-qua-staging.md).

**Căn cứ** — [Tài liệu Xếp ca](../xep-ca.md) mục 5.2, 7.2, 10, [báo cáo staging gần nhất](../bao-cao-test-xep-ca.md) và ba hình thiết kế trong yêu cầu. Tham khảo chỉ đọc bằng browser tích hợp Orca ngày 15/12/2026 tại staging THL. Mục **Cấu hình → Chia ca → Cảnh báo giờ công vượt ngưỡng** đã xuất hiện, có nút **Chỉnh sửa** và ô giờ đang khóa hiển thị **8**. Giá trị mặc định **48** theo Hình 1 cần dữ liệu chưa từng lưu cấu hình để kiểm chứng.

## Test data đề xuất

- **Tài khoản** — Admin staging theo biến `ZUIZUI_USERNAME` / `ZUIZUI_PASSWORD`. Mở `/shift/setting` và `/shift/campaign/list` bằng browser tích hợp Orca.
- **Đơn vị/kỳ** — Ưu tiên DP-AITEST-1 (14208), vị trí JOB-AITEST-1 (8214). Báo cáo ngày 13/12 ghi nhận đơn vị đã mở được kỳ. Kiểm tra lại trong browser rằng kỳ được chọn có đơn vị này, có thể chỉnh sửa và có đủ bốn nhân viên test với lịch trống hoặc lịch có thể phục hồi. Ưu tiên kỳ tuần có cửa sổ chia ca phù hợp, ghi mã kỳ, ngày và trạng thái trước khi tạo ca. HRW00946 và HRW00959 là ứng viên theo tài liệu, chốt bốn mã nhân viên theo danh sách thực tế. Nếu thiếu điều kiện, đánh dấu case phụ thuộc là Blocked.
- **Ca 8 giờ công thực** — Dùng khung cố định có sẵn nếu số giờ công hiển thị đúng 8. Chọn ca 4 giờ công thực cho NV-C khi cần. Xác nhận giờ công thực trên bảng chia ca vì giờ công có thể khác chênh lệch vào/ra do nghỉ giữa ca. Mỗi ngày tối đa một ca trong bộ dữ liệu chính, các ngày còn lại để trống.

| Nhân viên test | Lịch dự kiến | Tổng | Kết quả tại ngưỡng 48 |
|---|---|---:|---|
| NV-A | T2–CN mỗi ngày 8 giờ | 56 | Vượt 8 giờ |
| NV-B | T2–T7 mỗi ngày 8 giờ, CN 4 giờ | 52 | Vượt 4 giờ |
| NV-C | T2–T7 mỗi ngày 8 giờ | 48 | Không cảnh báo |
| NV-D | T2–T5 mỗi ngày 8 giờ | 32 | Không cảnh báo |

Tổng bốn nhân viên là **188 giờ**. Dùng ngưỡng **56** để kiểm tra toàn bộ nằm trong ngưỡng và ngưỡng **52** để NV-B chuyển về đúng ngưỡng. Khi cần kiểm tra cộng dồn qua kỳ, dùng cùng một nhân viên với **8 giờ** ở kỳ liền kề nếu kỳ đó đủ điều kiện test.

## Test case

Tất cả case đang ở trạng thái **Chưa chạy**. P0 là tính năng chính. P1 là kiểm tra bổ sung.

| ID | Ưu tiên | Bước chạy | Kết quả mong đợi |
|---|---|---|---|
| CFG-01 | P0 | Mở trang cấu hình, kiểm tra chế độ xem rồi bấm Chỉnh sửa. | Hiển thị tiêu đề, mô tả, toggle, nhãn và đơn vị giờ. Chế độ xem khóa sửa. Chế độ sửa có Lưu và Thoát chỉnh sửa. |
| CFG-02 | P0 | Mở cấu hình trong ngữ cảnh test chưa từng lưu. | Toggle bật, ngưỡng 48. Blocked nếu thiếu ngữ cảnh phù hợp. |
| CFG-03 | P0 | Khi bật toggle, nhập 0 rồi kiểm tra nút Lưu. | Ô báo lỗi “Vui lòng nhập giá trị lớn hơn 0.” và không lưu được. |
| CFG-04 | P0 | Thử riêng từng giá trị trống, -1, 1.5, chữ và 1e2 bằng gõ/dán. | Giá trị không hợp lệ bị từ chối hoặc báo lỗi. Khi toggle bật, chỉ lưu được nếu giá trị cuối trong ô là số nguyên hợp lệ từ 1 trở lên. |
| CFG-05 | P0 | Lưu lần lượt 1 và 48 khi toggle bật. Tải lại sau mỗi lần. | Lưu được cả giá trị tối thiểu và 48, giữ đúng giá trị và trạng thái bật sau tải lại. |
| CFG-06 | P1 | Từ cấu hình đã lưu, đổi sang 52 rồi chọn Thoát chỉnh sửa. Mở lại trang. | Giữ giá trị đã lưu. |
| CFG-07 | P0 | Lưu trạng thái tắt rồi tải lại. Sau WARN-05, bật lại và lưu với 48. | Giữ đúng trạng thái qua tải lại. Khi bật lại với 48, cảnh báo áp dụng trở lại. |
| WARN-01 | P0 | Bật cảnh báo, đặt 48, xếp bốn lịch chính và mở Xem theo kỳ. | Banner nêu 2 nhân viên, ngưỡng 48 giờ/kỳ và đúng NV-A +8 giờ, NV-B +4 giờ. Hai dòng tương ứng hiển thị tổng 56/52 và nhãn vượt, có đánh dấu theo Hình 3. NV-C và NV-D không bị đánh dấu. |
| WARN-02 | P0 | Giảm 8 giờ của NV-A xuống 48. Bấm Lưu ca và quan sát ngay khi lưu thành công, trước khi tải lại. | Ngay sau khi lưu, chỉ NV-B còn trong banner (+4 giờ) và dòng NV-A hết đánh dấu, không cần tải lại. Sau case, khôi phục NV-A về 56. |
| WARN-03 | P0 | Giữ nguyên lịch, đổi ngưỡng sang 52 rồi 56, mở lại cùng kỳ sau mỗi lần. | Tại 52 chỉ NV-A vượt 4 giờ. Tại 56 banner và đánh dấu vắng mặt. Khôi phục 48. |
| WARN-04 | P1 | Với banner đang hiện, bấm dấu ×. | Banner đóng. Ghi nhận hành vi của đánh dấu trên dòng và việc banner có xuất hiện lại khi tải lại. |
| WARN-05 | P0 | Tắt cảnh báo, giữ nguyên lịch 56/52/48/32, tải lại cùng kỳ. | Không còn banner và đánh dấu vượt. Tổng giờ của bốn nhân viên giữ nguyên. |
| WARN-06 | P0 | Dùng kỳ riêng đang chia có NV-A 56 giờ và NV-B 52 giờ tại ngưỡng 48. Quan sát banner và dấu vượt trước khi bấm **Hoàn tất chia ca**. Bấm nút, ghi lại mọi cảnh báo/hộp thoại lúc bấm, sau khi hoàn tất thành công và sau khi mở lại kỳ. Nếu kỳ cho phép **Chỉnh sửa**, mở lại chế độ chia ca và quan sát. | Trước khi hoàn tất có cảnh báo, kỳ vẫn chuyển sang **Hoàn tất chia ca** dù còn hai người vượt. Khi ở trạng thái đã hoàn tất, banner và dấu vượt tiếp tục hiển thị nếu còn vượt ngưỡng, kể cả khi tải lại và mở Xem theo kỳ. Nếu quay lại chế độ chia ca và giờ vẫn vượt, cảnh báo hiển thị lại. Ghi nhận riêng cảnh báo/hộp thoại phát sinh tại thời điểm bấm Hoàn tất và liệu nó có chặn thao tác. |
| WARN-07 | P1 | Với NV-C đang có 48 giờ, thêm 8 giờ đúng nhân viên ở kỳ liền kề, quay lại kỳ chính. | NV-C vẫn có 48 giờ và không cảnh báo ở kỳ chính. |
| WARN-08 | P1 | Nếu có dữ liệu phù hợp, giữ NV-C ở 48 và xếp thêm ca có 30 phút giờ công thực trong kỳ. | NV-C được tính là vượt. Banner và dòng phải thể hiện đúng mức vượt 30 phút theo định dạng sản phẩm. |

## Trình tự sau khi duyệt

1. Kiểm tra browser đang đăng nhập đúng Admin và đúng THL. Chụp cấu hình trước test (trạng thái toggle và ngưỡng đang lưu), danh sách ca, tổng giờ và trạng thái kỳ/đơn vị. Cấu hình ở trang chung của THL nên chọn thời điểm test phù hợp trước khi đổi ngưỡng.
2. Chạy các case cấu hình, chuẩn bị lịch theo bảng và chạy cảnh báo. Tách bằng chứng ngay sau thao tác và sau tải lại để phân biệt độ trễ giao diện với dữ liệu đã lưu. Lưu ảnh, mã kỳ/đơn vị, ngưỡng, tổng giờ, bước tái hiện và kết quả từng case.
3. Xóa riêng các ca do lượt test tạo hoặc khôi phục ca test đã sửa; trả toggle và ngưỡng về đúng giá trị chụp trước test. Chỉ chạy thao tác Hoàn tất nếu có kỳ test phù hợp và đã thống nhất cách xử lý trạng thái sau chạy. Tải lại để đối chiếu cấu hình và lịch với ảnh ban đầu.

## Cách ghi nhận kết quả Hoàn tất chia ca

Theo tiêu chí nghiệm thu cập nhật, cảnh báo không chặn hoàn tất. Banner và nhãn vượt vẫn hiển thị trên kỳ đã hoàn tất, kể cả khi tải lại và mở Xem theo kỳ. WARN-06 ghi nhận hành vi trước khi bấm, khi bấm, sau khi hoàn tất và khi mở lại kỳ.
