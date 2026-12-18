# Module Triển khai chương trình (DEPLOY) – Tổng hợp tính năng

- **URL:** https://tasks.zuizui.io/deploy (vào sẽ chuyển tới `/deploy/doing`)
- **Môi trường:** Staging (org THL), tài khoản quyền ADMIN
- **Ngày khảo sát:** 04/12/2026 (lần 1, chỉ đọc) và 05/12/2026 (lần 2, có tạo dữ liệu test)
- **Cách khảo sát:** dùng Playwright.
  - Lần 1 (04/12/2026): chỉ đọc. Mở các trang trong menu, form tạo chương trình (không lưu), chi tiết chương trình, chi tiết công việc và các mục cấu hình.
  - Lần 2 (05/12/2026): tạo dữ liệu test **AITEST** (tên bắt đầu bằng `AITEST`), cửa hàng áp dụng là đơn vị test `DP-AITEST-1`, người duyệt và người thực hiện cá nhân là chính tài khoản admin. Đã đi hết luồng Nháp → Chờ duyệt → Từ chối → Sửa → Gửi lại → Duyệt 2 vòng → Ban hành, xác nhận đã hiểu, làm công việc cá nhân theo 3 cách hoàn thành, nhập công việc từ file, nhân bản, sửa sau ban hành, điều chỉnh thời gian kết thúc và xoá. Có ghi lại request API của từng thao tác. Cuối buổi đã xoá toàn bộ dữ liệu test (xem mục 11). Không đổi Cấu hình (`/deploy/config`) và không thao tác trên chương trình không phải AITEST.

> Số liệu trong tài liệu là dữ liệu staging lúc khảo sát, chỉ để minh hoạ.

---

## 1. Mục đích

Module dùng để **ban hành chương trình** từ văn phòng xuống **cửa hàng** và các kênh khác, ví dụ chương trình khuyến mãi, mua 1 tặng 1, banner POS, mở cửa hàng mới. Mỗi chương trình đi kèm danh sách **công việc** mà cửa hàng hoặc cá nhân phải thực hiện, nộp kết quả và được duyệt.

Luồng chính:

```
Tạo chương trình (Nháp) → Gửi duyệt (Chờ duyệt) → Người duyệt Ban hành / Từ chối
   → Đã ban hành: nhân viên nhận thông báo, đọc và "Xác nhận đã hiểu rõ"
   → Cửa hàng/cá nhân thực hiện công việc, nộp kết quả
   → Người duyệt công việc: Hoàn thành / Từ chối / Yêu cầu xử lý lại
   → Hết thời gian triển khai: Đã kết thúc
```

---

## 2. Cấu trúc menu

| Nhóm menu | Trang | Đường dẫn |
|---|---|---|
| Danh sách chương trình | Danh sách chương trình triển khai | `/deploy/doing` |
| Công việc của tôi | Danh sách công việc của tôi | `/deploy/mytask` |
| Cửa hàng của tôi | Công việc của cửa hàng tôi | `/deploy/mydepartmenttask` |
| **Quản lý chương trình** | Chương trình đã tạo | `/deploy/setting/owner` |
| | Chương trình tôi duyệt | `/deploy/setting/approval` |
| Công việc cần duyệt | Danh sách công việc chờ duyệt | `/deploy/program/approvaltaskslist` |
| **Báo cáo** | Theo chương trình | `/deploy/report/implemented-deploy` |
| | Theo công việc | `/deploy/report/implemented-task` |
| | Theo cửa hàng | `/deploy/report/implemented-store` |
| Cấu hình | Cấu hình chương trình triển khai | `/deploy/config` |

Các đường dẫn khác:
- Tạo chương trình: `/deploy/create`
- Chi tiết chương trình: `/deploy/doing/detail/:programId`
- Chi tiết công việc (mở popup trên trang chương trình): `/deploy/doing/detail/:programId/:taskId`

Ở góc trang có nút **"Đóng góp ý kiến"** để gửi feedback.

---

## 3. Khái niệm chính

| Khái niệm | Ý nghĩa |
|---|---|
| **Chương trình triển khai** | Gồm thời gian triển khai, kênh áp dụng, loại, độ ưu tiên, nội dung, file đính kèm, người duyệt, người hỗ trợ và danh sách công việc. |
| **Trạng thái chương trình** | Nháp → Chờ duyệt → Đã ban hành → Đã kết thúc. Người duyệt có thể **Từ chối**, khi đó chương trình ở trạng thái **Bị từ chối**. Trên danh sách, chương trình đã kết thúc hiện hai nhãn "Đã kết thúc" và "Đã ban hành". Mã trạng thái trong API: 0 = Nháp, 1 = Chờ duyệt, 2 = Bị từ chối, 3 = Đã ban hành. |
| **Kênh áp dụng** | **Cửa hàng** (chọn danh sách cửa hàng) và các kênh cấu hình thêm: Online (WEBB/APP), Văn phòng, Web. |
| **Giai đoạn** | Nhóm các công việc trong chương trình, ví dụ "Giai đoạn 1". |
| **Công việc** | Việc cần làm, có người thực hiện (cửa hàng hoặc cá nhân), thời gian thực hiện, mô tả, file, công việc con và điều kiện hoàn thành. Công việc giao cho **cửa hàng** và yêu cầu file kết quả có thêm phần **Duyệt kết quả của cửa hàng** (mục 6.2). |
| **Trạng thái công việc** | Chưa thực hiện, Đã hoàn thành, Bị từ chối, Yêu cầu xử lý lại, chờ duyệt. Công việc quá hạn có thêm nhãn **Trễ hạn** hoặc **hết hạn**. Công việc giao cho nhiều cửa hàng hiện tiến độ "Hoàn thành x/y". |
| **Xác nhận hiểu** | Người nhận phải đọc chương trình và bấm **"Xác nhận đã hiểu rõ"**. Hệ thống thống kê số người đã đọc và đã xác nhận hiểu. |

---

## 4. Danh sách chương trình (`/deploy/doing`)

Đây là trang chính cho người nhận chương trình.

- **Tab:** Đang diễn ra, Đã kết thúc.
- **Bộ lọc:** Thời gian ban hành, Kênh áp dụng (Cửa hàng, Online (WEBB/APP), Văn phòng, Web), Loại chương trình (Chương trình khuyến mãi, Thu cũ - đổi mới, Mua 1 tặng 1, Banner khuyến mãi POS, Mở mới cửa hàng). Có ô tìm theo tên hoặc mô tả chương trình.
- **Danh sách chia 2 nhóm:**
  - **Chưa xác nhận (n):** chương trình người dùng chưa bấm xác nhận đã hiểu.
  - **Đã xác nhận (n).**
  - Mỗi thẻ ghi tên, thời gian triển khai, số lượng công việc, loại, kênh áp dụng và số cửa hàng.
- **Khung "Các công việc triển khai"** bên phải gồm:
  1. **Công việc hôm nay:** tên, trạng thái, người thực hiện, thời gian, chương trình.
  2. **Công việc sắp tới.**

### 4.1 Chi tiết chương trình (`/deploy/doing/detail/:id`)
- **Header:**
  - Tên chương trình, người và thời điểm ban hành (hoặc tạo).
  - Nút **"…"** ở góc phải mở menu: **Chỉnh sửa**, **Xuất dữ liệu công việc**, **Nhân bản**, **Điều chỉnh thời gian kết thúc**, **Xem báo cáo triển khai**, **Xoá**, **Tải kết quả công việc CH** (thấy với người tạo là admin; chi tiết ở mục 6.4).
  - Chương trình bị từ chối: khung đỏ "Chương trình bị từ chối vào lúc … bởi …" kèm **Lý do**. Trang không có nút sửa riêng, phải sửa qua menu "…" → Chỉnh sửa.
  - Chương trình nháp: mở `/deploy/doing/detail/:id` sẽ tự chuyển sang form `/deploy/create/:id` để sửa tiếp.
  - Thời gian triển khai, người chịu trách nhiệm chính, loại, độ ưu tiên, kênh áp dụng kèm số cửa hàng.
  - Khi chương trình **chờ duyệt** và người xem là người duyệt của vòng hiện tại: thông báo "Chương trình đang chờ duyệt bởi …" cùng hai nút **Từ chối** và **Duyệt** (các vòng trước vòng cuối) hoặc **Ban hành chương trình** (vòng cuối).
- **Nội dung** chương trình và file đính kèm.
- **Các công việc cần thực hiện (n):**
  - Bảng có các cột Công việc, Người thực hiện, Trạng thái, nhóm theo giai đoạn.
  - Mỗi dòng có thời gian, nhãn "hết hạn" nếu quá hạn, và người thực hiện (n cửa hàng hoặc tên cá nhân).
  - Trạng thái: CHƯA THỰC HIỆN, ĐÃ HOÀN THÀNH, hoặc tiến độ "HOÀN THÀNH x/y" (công việc giao cửa hàng: số cửa hàng; công việc có việc con: số việc con).
  - Công việc của chính mình có biểu tượng đánh dấu (bookmark vàng). Lần 2 **không thấy nút "Làm ngay"** trên trang chi tiết; bấm tên công việc để mở popup và thực hiện ở đó (mục 4.2).
  - Nhãn "hết hạn" hiện ở cột ngày cả khi chương trình **chưa ban hành** (ví dụ công việc có hạn 03/12 trong chương trình chờ duyệt).
- **Xác nhận hiểu chương trình:** "…ơi, bạn đã hiểu rõ nội dung chương trình và các công việc cần thực hiện chưa?" kèm nút **Xác nhận đã hiểu rõ**. Bấm nút sẽ mở hộp xác nhận "Xác nhận bạn đã hiểu rõ về: + Nội dung chương trình, + Các công việc cần thực hiện trong chương trình" (Đóng / Xác nhận). Sau khi xác nhận, trang ghi "Bạn đã xác nhận hiểu rõ chương trình triển khai lúc …" và chương trình chuyển từ nhóm "Chưa xác nhận" sang "Đã xác nhận" ở `/deploy/doing`. Khung này chỉ hiện khi chương trình đã ban hành.
- **Bình luận:** viết bình luận, trả lời, thích, nhắc tên người khác.
- **Liên hệ hỗ trợ giải đáp thắc mắc:** tên và số điện thoại người hỗ trợ.
- **Thông tin chương trình:**
  1. Thông tin người tạo: chức danh, số điện thoại, thời gian tạo.
  2. Thông tin người duyệt theo **từng vòng duyệt**, kèm thời gian duyệt.
  3. Người nhận thông báo về chương trình.
- **Thống kê số lượng đọc, hiểu**, tách theo 3 nhóm:
  - Nhân viên thuộc cửa hàng áp dụng.
  - Quản lý thuộc cửa hàng áp dụng.
  - Người nhận thông báo.
  - Mỗi nhóm ghi Tất cả, Đã đọc (%) và Đã xác nhận hiểu (%). Có link **Xem báo cáo triển khai**.
- **Lịch sử cập nhật:** ai làm gì, vào lúc nào. Các dòng đã thấy: "đã tạo chương trình" (ghi lúc gửi duyệt, không phải lúc lưu nháp), "đã từ chối chương trình. Lý do: "…"", "đã chỉnh sửa chương trình", "đã duyệt chương trình", "đã ban hành chương trình", "đã chỉnh sửa và đánh dấu lại là chưa đọc/hiểu với tất cả mọi người.".
  - Duyệt 2 vòng chỉ sinh **1 dòng "đã duyệt"** (vòng 1) và **1 dòng "đã ban hành"** (vòng cuối), không ghi tên vòng.
  - **Điều chỉnh thời gian kết thúc** và **xác nhận đã hiểu** không tạo dòng lịch sử.

### 4.2 Chi tiết công việc (popup)
- Đường dẫn: `/deploy/doing/detail/:programId/:taskId`; việc con: `/deploy/doing/detail/:programId/:parentTaskId/:subTaskId` (tiêu đề popup "Việc cha >> Việc con").
- Tên công việc, người thực hiện, thời gian thực hiện (nhãn **Chưa đến hạn** / Hết hạn), trạng thái (ví dụ "Hoàn thành 2/3"), mô tả.
- **Kết quả**, tuỳ cách hoàn thành:
  - *Chỉ cần nhấn nút:* "Nhấn nút bên dưới để xác nhận công việc đã được thực hiện." + nút **Đánh dấu hoàn thành**.
  - *Yêu cầu file:* "Vui lòng đính kèm file kết quả để hoàn thành công việc này" + **+ Thêm file kết quả**. Nút **Đánh dấu hoàn thành** bị khoá cho tới khi có file.
  - *Hoàn thành tất cả việc con:* "Công việc này sẽ được hoàn thành nếu tất cả các công việc con được hoàn thành" + bảng việc con. Không có nút; việc cha tự chuyển "Đã hoàn thành" khi việc con cuối cùng xong.
  - *Công việc cửa hàng:* "Công việc này yêu cầu cửa hàng đính kèm kết quả và đánh dấu hoàn thành".
- Bấm **Đánh dấu hoàn thành** mở hộp "Xác nhận hoàn thành công việc này?" có ô **Nhập ghi chú** (không bắt buộc) → Đồng ý. Sau đó popup ghi "Công việc đã được thực hiện vào … bởi …", ghi chú và file đính kèm.
- Với **công việc cá nhân**, kết quả **hoàn thành ngay**, không qua bước duyệt (cả khi yêu cầu file). Sau khi hoàn thành không còn nút sửa hay huỷ kết quả.
- **Kết quả triển khai của các cửa hàng:** "x/y cửa hàng đã hoàn thành công việc này. **Xem chi tiết**".
  - Xem chi tiết mở bảng có tab **Tất cả / Chờ duyệt**, cột Cửa hàng, Kết quả, Ghi chú, Người thực hiện, Người duyệt, Trạng thái.
  - Bấm một cửa hàng mở chi tiết: Cửa hàng, Người thực hiện (nhân viên của cửa hàng theo vị trí đã chọn), Người duyệt, Hạn hoàn thành, Cách thức hoàn thành ("Yêu cầu nhập hình ảnh hoặc tài liệu"), Chương trình, Bình luận, Lịch sử cập nhật kết quả.
- Mỗi popup có **Bình luận** và **Lịch sử cập nhật kết quả**, cùng thông tin liên hệ hỗ trợ.

---

## 5. Công việc của tôi (`/deploy/mytask`) và Cửa hàng của tôi (`/deploy/mydepartmenttask`)

| | Công việc của tôi | Cửa hàng của tôi |
|---|---|---|
| Phạm vi | Công việc giao cho cá nhân tôi hoặc cho vị trí của tôi | Công việc giao cho cửa hàng hoặc đơn vị của tôi |
| Tab | Cần thực hiện, Đã thực hiện, Tất cả | Cần thực hiện, Đã thực hiện, Tất cả |
| Cột | Công việc, Chương trình, Thời gian thực hiện, Người thực hiện, Trạng thái | Như bên trái, thêm cột **Cửa hàng** |
| Tìm kiếm | Tên công việc | Tên công việc |

- **Bộ lọc mặc định:** Trạng thái và **Hạn hoàn thành**. Khoảng hạn mặc định lấy theo mục Cấu hình chung (mục 9), ví dụ 01/12–11/12 nghĩa là 3 ngày trước đến 7 ngày tới. Có nút **Đặt lại**. Bộ lọc được lưu trong URL (`statuss`, `assign_person_type`, `from_end`, `to_end`, `page`, `page_size`).
- Cột người thực hiện hiện avatar và "+N" khi có nhiều người. Chương trình đã hết hạn có nhãn "Đã kết thúc" hoặc "Trễ hạn".
- Lần 2 đã kiểm: công việc cá nhân (kể cả việc con) hiện trong **Công việc của tôi** ngay sau khi chương trình ban hành; tab Cần thực hiện lọc mặc định Trạng thái (2) và hạn 02/12–12/12 (ngày 05/12: 3 ngày trước → 7 ngày tới). Sau khi hoàn thành, công việc chuyển sang tab **Đã thực hiện**. Bấm một dòng mở popup chi tiết công việc.
- Admin chỉ thuộc cửa hàng HP-432 nên **Cửa hàng của tôi** không hiện công việc giao cho `DP-AITEST-1`.

---

## 6. Quản lý chương trình

### 6.1 Chương trình đã tạo (`/deploy/setting/owner`)
- Danh sách chương trình do tôi tạo, cột: Tên chương trình (kèm loại), Độ ưu tiên, Người tạo, Thời gian tạo, Trạng thái (Nháp, Chờ duyệt, **Bị từ chối**, Đã ban hành, Đã kết thúc). Tìm theo tên hoặc mô tả.
- Chương trình nháp có Thời gian tạo "-". Sau khi gửi duyệt, cột này hiện thời điểm **lưu nháp lần đầu**, không phải lúc gửi.
- Nút **Tạo mới** mở `/deploy/create`. Bấm một dòng sẽ mở chi tiết chương trình (nháp thì vào form sửa).
- Sau khi gửi duyệt, hệ thống chuyển về trang này.

### 6.2 Tạo chương trình triển khai (`/deploy/create`)

Các đường dẫn của form: tạo mới `/deploy/create`; sửa nháp `/deploy/create/:id` (nút Lưu nháp / Tạo); sửa chương trình đã gửi `/deploy/update/:id` (chỉ có nút **Cập nhật**, tiêu đề "Chỉnh sửa chương trình triển khai").

**Bước 1 – Thông tin chương trình**

| Trường | Ghi chú (đã kiểm ngày 05/12/2026) |
|---|---|
| Tên chương trình\* | Ô lớn trên cùng "Nhập tên chương trình". |
| Thời gian bắt đầu\* / Thời gian kết thúc\* | Bộ chọn ngày có ô gõ `dd/mm/yyyy` và công tắc **Thêm thời gian** (giờ). **Cho chọn ngày trong quá khứ** (ngày 1–4/12 không bị khoá khi hôm nay là 05/12). Bắt đầu lưu lúc 00:00, kết thúc lúc 23:59 giờ VN. |
| Kênh áp dụng\* | Chọn nhiều: Cửa hàng, Online (WEBB/APP), Văn phòng, Web. **Tick "Cửa hàng" sẽ chọn sẵn tất cả cửa hàng (170/170)**. Bấm "x/170 cửa hàng" để mở hộp chọn (xem dưới). |
| Loại chương trình\* | Lấy từ Cấu hình. Trên form tên là "Chương trình thu cũ - đổi mới" (bộ lọc ở `/deploy/doing` ghi "Thu cũ - đổi mới"). |
| Độ ưu tiên | Không bắt buộc. Cấp 1, Cấp 2. |
| Nội dung\* | Trình soạn thảo CKEditor, có **Thêm file đính kèm**. |
| Người duyệt chương trình\* | Ban đầu **chưa có vòng nào**, phải bấm **+ Thêm vòng duyệt**. Mỗi vòng ("Vòng duyệt 1\*", "Vòng duyệt 2\*"…) chọn **1 nhân viên** (tìm theo mã hoặc tên), có nút xoá vòng. **Cho phép cùng một người ở nhiều vòng** và cho phép người tạo tự duyệt. |
| Người hỗ trợ giải đáp thông tin | Chọn nhiều nhân viên, có link **Sắp xếp**. Bỏ trống thì khi lưu hệ thống tự điền **người tạo** (thấy ngay khi mở lại form). |
| Vị trí công việc thực hiện tại cửa hàng | Mặc định lấy từ Cấu hình (staging: JOB-AITEST-N8-261112-J1, Cửa hàng trưởng, Nhân Viên IT). **+ Thêm thiết lập riêng** mở hộp "Thiết lập vị trí công việc xử lý tại cửa hàng": Chọn cửa hàng + Chọn vị trí công việc xử lý → Thêm. |
| Người nhận thông báo | **+ Thêm người nhận thông báo** mở hộp "Thêm người nhận thông báo", có tuỳ chọn **"Tất cả nhân viên công ty đều nhận thông báo này"**. Lần 2 để trống. |

Hộp **Chọn cửa hàng áp dụng**:
- Bên trái: **Lọc cửa hàng** (tìm theo tên, **Lọc theo** Vùng miền / Khu vực / "Bao gồm cửa hàng chưa khai trương", nút tải danh sách), bảng Cửa hàng – Khu vực có checkbox, **Bỏ chọn tất cả / Chọn tất cả**.
- Bên phải: **Cửa hàng đã chọn (n)**, **Xoá tất cả**, Xoá từng dòng.
- Thanh trên: **Đối tượng nhận thông báo khi chương trình được ban hành**, mặc định "Tất cả nhân viên thuộc cửa hàng". **Tùy chỉnh** mở "Thiết lập người nhận thông báo": Tất cả nhân viên / Tuỳ chỉnh (chọn vị trí công việc).
- Nút **Đồng ý** bị khoá khi chưa chọn cửa hàng nào.

**Bước 2 – Danh sách công việc**
- Các nút **Thêm giai đoạn** (ô "Tên giai đoạn"), **Thêm công việc**, **Nhập từ file**, **Thu gọn tất cả**. Giai đoạn và công việc **đánh số chung** (giai đoạn 1, công việc 2, 3…), kéo thả để đổi thứ tự. Mỗi thẻ có nút Xoá, Nhân bản, Thêm (+).
- Thẻ thu gọn hiện: ngày, tên, cách hoàn thành (Nhấn xác nhận / Upload file kết quả / Hoàn thành công việc con), người thực hiện.
- Mỗi công việc có:
  - Tên, **Mô tả**, **Thêm file đính kèm**, **Thêm công việc con**.
  - **Người thực hiện**: **Chỉ định 1 người thực hiện** (ô "Chọn nhân viên thực hiện", chỉ 1 người) hoặc **Triển khai cho các cửa hàng** (giao luôn cho tất cả cửa hàng của chương trình, hiện "1/170 cửa hàng").
  - **Thời gian thực hiện**: mặc định 1 ngày (hạn), có công tắc **Thêm thời gian** và **Chọn khoảng ngày** (từ – đến). **Cho chọn ngày quá khứ và ngày nằm ngoài thời gian chương trình.**
  - **Hoàn thành công việc**, chọn 1 trong 3 cách (API: `is_Quickly`, `is_Require_File`, `is_Completed_Parent`):
    - Chỉ cần nhấn nút xác nhận đã hoàn thành công việc (mặc định).
    - Yêu cầu thêm file kết quả đính kèm.
    - Hoàn thành tất cả các công việc con (bị khoá khi chưa có việc con).
  - **Duyệt kết quả của cửa hàng**: chỉ hiện khi công việc giao **cửa hàng** và chọn **Yêu cầu thêm file kết quả**. Ba lựa chọn (API `storeApproveType`):
    - **Không bắt buộc duyệt kết quả** (mặc định, 0).
    - **Duyệt bởi quản lý đơn vị cha của cửa hàng**.
    - **Tùy chỉnh** (2): mở "Thiết lập người duyệt" (danh sách cửa hàng, lọc "Chỉ hiển thị cửa hàng chưa có người duyệt", **Gán người duyệt** cho từng cửa hàng, tick "Gửi thông báo đến người duyệt khi trạng thái công việc được thay đổi"). Sau khi lưu, thẻ hiện tên người duyệt và link **Chỉnh sửa**.
  - Công việc **cá nhân không có phần duyệt kết quả**.
- **Công việc con**: thẻ lồng trong công việc cha, có tên, mô tả, người thực hiện, thời gian và cách hoàn thành riêng (chỉ "nhấn nút" hoặc "yêu cầu file").
- Nút cuối trang: **Hủy**, biểu tượng **Xoá** (khi sửa nháp), **Lưu nháp**, **Tạo**.
  - Lưu nháp và Tạo **bị khoá** khi chưa đủ điều kiện. Lưu nháp mở khoá ngay khi có tên; Tạo mở khoá khi đủ các trường \* và có người duyệt. Không có thông báo lỗi từng trường.
  - **Lưu nháp** hỏi "Bạn có chắc chắn muốn lưu nháp chương trình triển khai này?". Nháp lưu được khi **chưa có ngày và chưa có công việc**. Sau khi lưu nháp trang vẫn ở form.
  - **Tạo** hỏi "Bạn có chắc chắn muốn tạo Chương trình triển khai này?" → trạng thái **Chờ duyệt**, chuyển về Chương trình đã tạo.
  - **Không có kiểm tra** thời gian công việc so với thời gian chương trình hay ngày hiện tại: chương trình 05/12–20/12 có công việc hạn 03/12 vẫn gửi duyệt và ban hành được.

**Nhập từ file** (hộp "Nhập công việc từ file"):
- Hướng dẫn trong hộp: tải file mẫu, nhập ở sheet "Danh sách công việc"; mỗi dòng là 1 giai đoạn hoặc 1 công việc theo thứ tự, công việc thuộc giai đoạn ngay phía trên; ngày dạng `dd/MM/yyyy` (thêm được `HH:mm`); cá nhân nhập mã nhân viên; mã cửa hàng phải thuộc chương trình; tối đa 500 dòng, file .xlsx/.xls/.csv tối đa 5MB; ảnh mẫu, công việc con, người duyệt tuỳ chỉnh phải cấu hình trên màn hình sau khi nhập.
- File mẫu `Mau_nhap_cong_viec_trien_khai.xlsx` có 3 sheet: **Danh sách công việc**, **Hướng dẫn**, **Danh mục cửa hàng** (lấy theo cửa hàng đã chọn của chương trình; chưa chọn cửa hàng thì báo "Chương trình chưa chọn cửa hàng…").
- Cột: **Loại (\*)** ("Giai đoạn"/"Công việc"), **Tên (\*)** (≤255 ký tự), **Mô tả**, **Ngày bắt đầu** (không giờ = 00:00), **Ngày kết thúc** (bắt buộc với công việc, không giờ = 23:59, phải sau ngày bắt đầu), **Hình thức giao** ("Cửa hàng"/"Cá nhân", trống = Cửa hàng), **Mã nhân viên thực hiện** (bắt buộc khi Cá nhân, 1 người), **Mã cửa hàng** (nhiều mã cách dấu phẩy, trống = tất cả cửa hàng của chương trình), **Cách hoàn thành** ("Xác nhận"/"Đính kèm file", trống = Xác nhận).
- Chọn file xong hộp hiện bảng xem trước (Dòng, Loại, Tên, Thời gian, Thực hiện). File lỗi: "Có 2/3 dòng bị lỗi. Vui lòng sửa file và tải lên lại để nhập.", có **Tải file lỗi**, **Chỉ hiện dòng lỗi**, nút nhập bị khoá. Lỗi đã thấy: "Ngày kết thúc phải sau ngày bắt đầu", "Giao Cá nhân cần nhập Mã nhân viên thực hiện".
- File hợp lệ: "Dữ liệu hợp lệ: 1 giai đoạn, 2 công việc." và nút **Nhập 3 dòng**. Sau khi nhập có thông báo "Đã nhập 1 giai đoạn, 2 công việc. Nhấn Lưu chương trình để hoàn tất." kèm **Hoàn tác**. File .csv (UTF-8) nhập được.

### 6.3 Chương trình tôi duyệt (`/deploy/setting/approval`)
- Tab: **Chờ duyệt** và **Đã duyệt**. Cột giống mục Chương trình đã tạo.
- Bấm một dòng sẽ mở chi tiết chương trình, có hai nút **Từ chối** và **Duyệt** / **Ban hành chương trình** (vòng cuối).
- Chương trình **bị từ chối không hiện ở tab nào** của trang này.

### 6.4 Vòng đời chương trình (đã kiểm ngày 05/12/2026)

| Bước | Thao tác | Kết quả |
|---|---|---|
| Lưu nháp | Lưu nháp → Đồng ý | Trạng thái **Nháp** (0). API `POST deployment/checklist/add`. |
| Gửi duyệt | Mở nháp → Tạo → Đồng ý | **Chờ duyệt** (1). API `checklist/update?isSendNoti=true`. |
| Từ chối | Từ chối → nhập **Lý do từ chối\*** (tối đa 300 ký tự, ví dụ "Sai thời gian triển khai"; nút Từ chối khoá khi trống) | **Bị từ chối** (2). Chi tiết hiện khung đỏ có lý do. API `changestatus?status=2&reason=…`. |
| Sửa và gửi lại | Menu "…" → Chỉnh sửa (`/deploy/update/:id`) → Cập nhật. Hộp hỏi: "Bạn có chắc chắn muốn cập nhật chương trình triển khai này? Chương trình sẽ được chuyển sang trạng thái chờ duyệt." | Về **Chờ duyệt**, quay lại từ vòng 1. |
| Duyệt vòng 1 | Duyệt → "Bạn có chắc chắn muốn duyệt chương trình triển khai này?" → Đồng ý | Vẫn Chờ duyệt, vòng 1 có "Thời gian duyệt". API `checklist/approve?id=…&roundId=…`. |
| Duyệt vòng cuối | **Ban hành chương trình** → cùng hộp xác nhận | **Đã ban hành** (3). API `changestatus?status=3`. |
| Sửa sau ban hành | Chỉnh sửa → Cập nhật (nút khoá khi chưa đổi gì) | Hộp hỏi có 2 tuỳ chọn: **Đánh dấu lại là chưa đọc/hiểu với tất cả mọi người**, **Gửi thông báo cho mọi người** (tick sẵn; khi tick phải nhập **Nội dung thông báo**, tối đa 300 ký tự). Vẫn **Đã ban hành**. Người duyệt bị khoá, không sửa được. |
| Điều chỉnh thời gian kết thúc | Menu "…" → hộp có ô ngày giờ (ví dụ 20/12/2026 23:59) và lưu ý "Người thực hiện không thể cập nhật, thay đổi các kết quả công việc của chương trình đã kết thúc." | Không chọn được ngày trước ngày bắt đầu (nút Đồng ý khoá). Chọn được hôm nay. Thời gian triển khai đổi thành "05/12". |
| Nhân bản | Menu "…" → hộp "Nhân bản chương trình" có tuỳ chọn **Nhân bản thời gian** (tự gán thời gian công việc theo ngày bắt đầu) → Xác nhận | Tạo ngay một **bản nháp trên server** và mở `/deploy/create/:idMới`. Bản sao giữ nội dung, kênh, loại, độ ưu tiên, người duyệt, công việc, người duyệt tuỳ chỉnh; **tên, thời gian chương trình và thời gian công việc để trống**. |
| Xoá | Nháp: biểu tượng xoá ở chân form → "Bạn có chắc chắn muốn xoá chương trình này?". Đã ban hành: menu "…" → Xoá → bắt buộc **Lý do xóa\*** (tối đa 300 ký tự). | Chương trình và công việc biến mất khỏi mọi danh sách và báo cáo. API `DELETE checklist/delete?id=…(&reason=…)`. |


---

## 7. Công việc cần duyệt (`/deploy/program/approvaltaskslist`)

- Duyệt **kết quả công việc** mà cửa hàng hoặc cá nhân đã nộp.
- Tab: Chờ duyệt, Đã hoàn thành, Tất cả. Bộ lọc gồm Trạng thái và khoảng hạn hoàn thành, có nút Đặt lại.
- Cột: Công việc, Cửa hàng, **Kết quả**, **Ghi chú**, Người thực hiện, Trạng thái.
- Người duyệt có thể duyệt hoàn thành, từ chối hoặc **yêu cầu xử lý lại**. Lý do xử lý lại cấu hình ở mục "Loại yêu cầu xử lý lại".
- Tab **Tất cả** liệt kê cả công việc cửa hàng **chưa nộp** mà tôi là người duyệt (trạng thái "Chưa thực hiện", Kết quả "Công việc chưa được đính kèm kết quả và đánh dấu hoàn thành").
- Chỉ công việc **cửa hàng + yêu cầu file + có người duyệt** mới vào đây. Công việc cá nhân hoàn thành ngay, không vào danh sách này.
- Lần 2 **chưa kiểm được** Duyệt / Từ chối / Yêu cầu xử lý lại, vì kết quả phải do nhân viên của cửa hàng nộp (mục 10).

---

## 8. Báo cáo

| Báo cáo | Bộ lọc | Cột / nội dung |
|---|---|---|
| **Theo chương trình** (`implemented-deploy`) | Khoảng thời gian (mặc định 6 tháng), tìm theo tên | Chương trình (kèm số công việc), Thời gian triển khai, Tình trạng (Đang diễn ra, Đã kết thúc), Độ ưu tiên, Loại, Kênh áp dụng, **Cửa hàng đã hoàn thành tất cả công việc** (x / tổng). Có **Xuất dữ liệu**. |
| **Theo công việc** (`implemented-task`) | Tab: Thuộc chương trình đang diễn ra, Đã kết thúc, Tất cả. Lọc theo thời gian bắt đầu (mặc định 6 tháng trước → hôm nay), tìm theo tên công việc. | Công việc, Chương trình, Thời gian thực hiện (kèm Trễ hạn), Người thực hiện (n cửa hàng hoặc cá nhân), Trạng thái (Hoàn thành x/y hoặc Chưa thực hiện). Có **Xuất dữ liệu**. |
| **Theo cửa hàng** (`implemented-store`) | Tình trạng chương trình, khoảng thời gian (mặc định 7 ngày trước → hôm nay) | Cửa hàng (kèm khu vực), Số công việc được giao. **Chưa hoàn thành:** Tổng, Còn hạn, Trễ hạn. **Đã hoàn thành:** Tổng, Đúng hạn, Trễ hạn. |

Kiểm với chương trình AITEST ngày 05/12/2026 (trước khi xoá):
- **Theo chương trình:** dòng "AITEST Chương trình 01 / 4 công việc / 05/12 - 20/12 / Đang diễn ra / Cấp 2 / Mua 1 tặng 1 / Cửa hàng / 0 / 1". Số công việc đếm **không tính giai đoạn và việc con**.
- **Theo công việc:** với bộ lọc mặc định chỉ thấy công việc cửa hàng CV4 (03/12 - 15/12, 1 cửa hàng, Hoàn thành 0/1). Ba công việc cá nhân bắt đầu sau 05/12 nên nằm ngoài bộ lọc thời gian bắt đầu (suy luận; chưa đổi bộ lọc để kiểm).
- **Theo cửa hàng:** DP-AITEST-1 có 1 công việc được giao, Chưa hoàn thành 1 (Còn hạn 1). Chỉ đếm công việc giao cửa hàng.
- Sau khi xoá chương trình, dòng của nó biến mất khỏi báo cáo theo chương trình.

---

## 9. Cấu hình (`/deploy/config`)

| Mục | Nội dung |
|---|---|
| **Cấu hình chung** | Tuỳ chọn **cho phép người thực hiện chỉnh sửa kết quả công việc khi đang chờ duyệt**. **Thời gian lọc Hạn hoàn thành mặc định** cho các màn Cần thực hiện và Chờ duyệt, chọn một trong: Hôm nay → 7 ngày tới; 3 ngày trước → 14 ngày tới; 3 ngày trước → 30 ngày tới; 7 ngày trước → 30 ngày tới; 30 ngày trước → 30 ngày tới; hoặc **Tùy chỉnh** (từ N ngày trước đến M ngày tới). |
| **Loại chương trình** | Danh sách loại và **Đối tượng phụ trách** (nhân viên hoặc phòng ban). Staging có: Chương trình khuyến mãi, Thu cũ - đổi mới, Mua 1 tặng 1, Banner khuyến mãi POS, Mở mới cửa hàng. Nút Thêm mới. |
| **Kênh áp dụng** | Đánh dấu chương trình áp dụng ở đâu, ví dụ Online (WEBB/APP), Văn phòng, Web. "Cửa hàng" là kênh mặc định. |
| **Vị trí công việc thực hiện tại cửa hàng** | Vị trí được gán mặc định để làm công việc ở cửa hàng, ví dụ Cửa hàng trưởng, Nhân viên IT. Có thể thiết lập lại cho từng cửa hàng ở màn tạo chương trình. |
| **Độ ưu tiên** | Danh sách mức ưu tiên (Cấp 1, Cấp 2…). Mức ưu tiên giảm dần theo vị trí, có **Chỉnh sửa vị trí** để sắp xếp. |
| **Loại yêu cầu xử lý lại** | Danh sách lý do khi yêu cầu xử lý lại công việc. Staging hiện **chưa thiết lập**. |

---

## 10. Ghi nhận và điểm cần lưu ý khi test

1. **Duyệt nhiều vòng (đã kiểm):** chương trình chỉ ban hành sau khi duyệt đủ các vòng, theo thứ tự vòng 1 → vòng cuối. Vòng giữa có nút **Duyệt**, vòng cuối có nút **Ban hành chương trình**. Cho phép cùng một người ở 2 vòng và cho phép người tạo tự duyệt; khi đó người này phải bấm duyệt 2 lần. Bị từ chối rồi sửa và gửi lại thì bắt đầu lại từ vòng 1. Chưa kiểm: từ chối ở vòng 2 sau khi vòng 1 đã duyệt.
2. **Ngày quá khứ (đã kiểm, xác nhận):** form **không chặn** thời gian chương trình trong quá khứ, cũng không chặn thời gian công việc nằm ngoài thời gian chương trình hoặc đã qua. Chương trình 05/12–20/12 có công việc hạn 03/12 vẫn gửi duyệt và ban hành; công việc hiện nhãn "hết hạn" ngay khi đang chờ duyệt. **Điều chỉnh thời gian kết thúc** về 05/12 cũng không kiểm tra các công việc có hạn 10/12–15/12 nằm sau ngày kết thúc mới. Nên xem là lỗi hoặc thiếu validate (suy luận theo nghiệp vụ).
3. **Tiến độ "Hoàn thành x/y" giữa các màn:** cùng công việc "Tưới hoa" hiện "Đã hoàn thành" ở khung công việc hôm nay (góc nhìn cá nhân), nhưng "Hoàn thành 2/3" ở trang chương trình (tổng các cửa hàng). Với việc có việc con, "HOÀN THÀNH x/y" đếm việc con, kể cả khi việc cha là công việc cá nhân.
4. **Thống kê đọc, hiểu (đã kiểm một phần):** admin mở trang → nhóm "Người nhận thông báo" Đã đọc 1/9 (11,11%); bấm xác nhận → Đã xác nhận hiểu 1/9. Hai nhóm cửa hàng (8 nhân viên, 1 quản lý) giữ 0 vì admin không thuộc DP-AITEST-1. Điểm lạ: "Người nhận thông báo" Tất cả = 9 = 8 + 1 người của cửa hàng, nhưng lượt đọc của admin (không thuộc cửa hàng, không có trong danh sách người nhận) lại được tính vào nhóm này (suy luận: tổng và tử số lấy từ hai tập khác nhau). Sửa sau ban hành có tick "Đánh dấu lại là chưa đọc/hiểu" thì Đã xác nhận hiểu về 0 và chương trình quay lại nhóm "Chưa xác nhận".
5. **Bộ lọc hạn hoàn thành mặc định** trên màn Cần thực hiện và Chờ duyệt phụ thuộc Cấu hình chung. Đổi cấu hình thì danh sách sẽ khác.
6. **Loại yêu cầu xử lý lại** đang rỗng. **Chưa kiểm được** luồng "Yêu cầu xử lý lại" (xem mục 7).
7. **Duyệt kết quả công việc (đã xác nhận ghi chú cũ):** trường người duyệt kết quả **có tồn tại** nhưng chỉ hiện với công việc giao **cửa hàng** + **yêu cầu file kết quả**. Lựa chọn trên form: Không bắt buộc duyệt kết quả / Duyệt bởi quản lý đơn vị cha của cửa hàng / Tùy chỉnh. Tên công việc mẫu cũ trên staging có "Duyệt bởi quản lý cấp trên", nhưng form hiện tại **không có** lựa chọn này (có thể đã bị bỏ hoặc đổi tên, suy luận). Công việc cá nhân không có duyệt: nộp là xong.
8. **Nhân bản tạo bản ghi ngay:** bấm Xác nhận ở hộp Nhân bản là server đã tạo một bản nháp **không có tên** (không hiện trong "Chương trình đã tạo" cho tới khi đặt tên và lưu). Nếu người dùng thoát form, bản nháp rỗng này có thể còn lại trong hệ thống (suy luận).
9. **"Chịu trách nhiệm chính"** ở header chi tiết luôn trống với chương trình tạo mới; form không có trường tương ứng (có thể lấy từ "Đối tượng phụ trách" của Loại chương trình, suy luận).
10. **Thông báo:** chưa xem được hộp thông báo của người nhận. Request gửi duyệt dùng `isSendNoti=true`; sửa sau ban hành có thể tắt gửi thông báo (`isSendNoti=false`).
11. **Chưa khảo sát / chưa kiểm được:**
    - Nộp kết quả công việc **cửa hàng**, rồi Duyệt / Từ chối / **Yêu cầu xử lý lại** ở "Công việc cần duyệt", nộp lại, nhãn Trễ hạn và trạng thái "Chờ duyệt" của từng cửa hàng. Lý do: admin không thuộc cửa hàng test `DP-AITEST-1` (cửa hàng duy nhất của admin là HP-432 có hơn 60 nhân viên, không dùng để tránh gửi thông báo rộng), và lần này không đăng nhập bằng tài khoản nhân viên cửa hàng.
    - Tuỳ chọn Cấu hình "cho phép người thực hiện chỉnh sửa kết quả công việc khi đang chờ duyệt": không kiểm vì không đổi cấu hình và không có kết quả nào ở trạng thái chờ duyệt.
    - Xuất dữ liệu (báo cáo, "Xuất dữ liệu công việc", "Tải kết quả công việc CH"): không bấm theo yêu cầu.
    - Thiết lập riêng vị trí theo cửa hàng và Người nhận thông báo: chỉ mở hộp, không lưu.
    - Từ chối ở vòng duyệt 2; chương trình chuyển "Đã kết thúc" sau khi hết hạn.

## 11. Dữ liệu test đã tạo

Ngày 05/12/2026, tài khoản admin staging. Cửa hàng áp dụng: `DP-AITEST-1` (đơn vị có sẵn, không tạo mới).

| Loại | Tên | ID | Trạng thái cuối | Ghi chú |
|---|---|---|---|---|
| Chương trình | AITEST Chương trình 01 | 6b137bc4ba15d99c1eb164c7 | **Đã xoá** (lý do "AITEST dọn dữ liệu test") | Đã đi qua Nháp → Chờ duyệt → Bị từ chối → sửa → Chờ duyệt → duyệt 2 vòng → Đã ban hành; sửa sau ban hành; kết thúc đổi về 05/12. 2 vòng duyệt đều là admin. |
| Công việc (thuộc CT 01) | AITEST Giai đoạn 1; AITEST CV1 nhấn nút; AITEST CV2 file kết quả; AITEST CV3 có việc con + AITEST CV3.1 việc con; AITEST CV4 cửa hàng hạn quá khứ | CV1 6b137de2ba15d99c1eb164cf, CV2 …164d1, CV3 …164d3, CV3.1 …164d5, CV4 …164d7 | Xoá cùng chương trình | CV1–CV3.1 giao admin, đã hoàn thành (CV2 có file `aitest_ketqua.txt`). CV4 giao DP-AITEST-1, yêu cầu file, người duyệt tuỳ chỉnh = admin, chưa nộp. |
| Chương trình | AITEST Chương trình 02 | 6b138059ba15d99c1eb164ef | **Đã xoá** (khi còn là nháp) | Dùng để kiểm Nhập từ file (1 giai đoạn, 2 công việc). |
| Chương trình | AITEST Chương trình 03 nhân bản | 6b1380d4ba15d99c1eb164f5 | **Đã xoá** (khi còn là nháp) | Do "Nhân bản" CT 01 tạo ra, ban đầu không có tên; đã đặt tên AITEST rồi xoá. |

Còn lại trên staging: không còn chương trình AITEST nào do lần 2 tạo (đã kiểm "Chương trình đã tạo", "Công việc cần duyệt", báo cáo theo chương trình). File kết quả CV2 đã tải lên CDN staging có thể vẫn còn (không xoá được từ giao diện). Thông báo gửi cho nhân viên DP-AITEST-1 khi ban hành CT 01 (nếu có) không thu hồi được.
