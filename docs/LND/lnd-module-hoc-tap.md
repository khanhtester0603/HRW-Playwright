# Module Học Tập (LnD) – Tổng hợp tính năng

- **URL:** https://ic.zuizui.io/lnd (vào là chuyển tới `/lnd/dashboard`)
- **Môi trường:** Staging, công ty Tiên Học Lễ (THL). Lượt 1–3 dùng ADMIN, chưa ghi nhận trình duyệt. Lượt 4 dùng Playwright với Chromium 145.0.7632.6, tài khoản `default` (ADMIN) và `nv_b` (NV-B).
- **Ngày khảo sát:** 04–06/12/2026 và 19/12/2026. Các kết quả có ghi ngày phản ánh dữ liệu tại thời điểm kiểm tra.
- **Cách khảo sát:**
  - Lượt 1: Playwright chỉ đọc. Đã mở mọi trang trong menu, các form tạo mới (không lưu) và một số trang chi tiết.
  - Lượt 2 (05/12/2026): tạo **dữ liệu test có tiền tố `AITEST`** trên staging (môn học, đề thi, lượt học, đánh giá, chứng nhận), dùng chính tài khoản admin làm người phụ trách và học viên. Đã đi luồng ghi chính của một môn **Tự học**:
    1. Tạo môn, thêm bài học và đề thi, xuất bản.
    2. Tạo phiên bản mới.
    3. Tạo lượt học, học, thi, thi lại, đánh giá.
    4. Kiểm tra báo cáo.
    5. Dọn dẹp **một phần**: một số dữ liệu không xoá được và vẫn còn trên staging (xem đầu mục 12).
  - Lượt 3 (06/12/2026): chạy script Playwright của Emnis-AutoQC (`tests/staging/lnd/`, branch `LND-Script-Test`) gồm smoke chỉ đọc và luồng học viên end-to-end trên môn AITEST mới tạo.
  - Không sửa dữ liệu không phải AITEST, không gán học viên khác. Danh sách dữ liệu đã tạo ở mục 12; các luồng chưa làm ở mục 13.
  - Lượt 4 (19/12/2026): khảo sát menu, lớp học, người hướng dẫn, form môn học và đề thi, phiên bản và báo cáo. Không nhập mã hay tên môn mới, không bấm lưu, không học hoặc thi. Đối chiếu kết quả Playwright ở mục 12.

> Các con số (số môn, số lớp…) trong tài liệu là dữ liệu staging tại thời điểm khảo sát, chỉ để minh hoạ quy mô.

### Quy ước nhãn

Các khẳng định về **hành vi hệ thống** được gắn nhãn mức độ chắc chắn (mô tả cột, nút, trường thì không gắn):

| Nhãn | Ý nghĩa |
|---|---|
| **[KC]** | Đã kiểm chứng bằng thao tác thật với dữ liệu AITEST ở lượt 2. |
| **[KC, script 06/12/2026]** | Đã kiểm chứng khi chạy script Playwright ngày 06/12/2026 (lượt 3). |
| **[KC 19/12]** | Quan sát trực tiếp trên staging ngày 19/12/2026. Với form, chỉ xác nhận các trường hiển thị. |
| **[UI]** | Đọc từ giao diện, nhãn hoặc dòng hướng dẫn (hint) trên form, **chưa thử** thao tác. |
| **[SL]** | Suy luận, chưa có bằng chứng trực tiếp. |
| **Cần kiểm lại** | Thông tin cần mở lại staging để xác nhận. |

Tham chiếu chéo dạng "mục 11.1.2" nghĩa là mục 11.1, ý thứ 2.

---

## 1. Cấu trúc menu

[KC 19/12] Bảng dưới mô tả 8 nhóm menu của ADMIN. Trên cùng trang Tổng quan, NV-B chỉ thấy **Học viên** và **Người hướng dẫn**. Trang Người hướng dẫn của NV-B có hai tab Tổng quan và Người hướng dẫn, không hiện Thiết lập. Chưa xác định điều kiện cấp từng quyền. Việc ẩn menu chưa đủ để kết luận về quyền truy cập qua URL.

| Nhóm menu | Trang | Đường dẫn |
|---|---|---|
| **Học viên** | Tổng quan | `/lnd/dashboard` |
| | Danh mục môn học | `/lnd/category` |
| | Môn học | `/lnd/subjects/me` |
| | Lớp học | `/lnd/classes/me` |
| | Lộ trình học | `/lnd/learning-path/me` |
| | Lượt học | `/lnd/me/learning_turn` |
| | Kỳ thi | `/lnd/exam/me` |
| | Chứng nhận | `/lnd/certificates/me` |
| **Quản lý trực tiếp** | Chỉ định nhân viên tham gia lớp học | `/lnd/direct-manager/assign` |
| | Báo cáo nhân viên | `/lnd/direct-manager/report` |
| **Giảng viên** | Tổng quan giảng viên | `/lnd/dashboard/lecturer` |
| | Lớp của tôi | `/lnd/classes/lecturer` |
| | Môn phụ trách giảng dạy | `/lnd/subjects/lecturer` |
| | Kỳ thi tôi phụ trách | `/lnd/exam/lecturer` |
| **Người hướng dẫn** | (một trang có 3 tab) | `/lnd/mentor?tabId=0..2` |
| **Quản lý đào tạo** | Quản lý môn học | `/lnd/manager/list` |
| | Quản lý lớp học | `/lnd/class/manager` |
| | Quản lý lộ trình học | `/lnd/learning-path/manager` |
| | Quản lý lượt học | `/lnd/manager/learning_turn` |
| | Quản lý chứng nhận | `/lnd/certificate` |
| | Quản lý đề thi | `/lnd/exam/manager` |
| | Quản lý kỳ thi | `/lnd/exam/test/manager` |
| | Quản lý giảng viên | `/lnd/lecturer/list` |
| | Quản lý danh mục | `/lnd/manager/categories` |
| | Quản lý đánh giá | `/lnd/manager/rating` |
| | Quản lý banner | `/lnd/banner` |
| **Báo cáo** | Báo cáo tổng quan | `/lnd/report/overview` |
| | Báo cáo học viên | `/lnd/report/student` |
| | Báo cáo giảng viên | `/lnd/report/lecture` |
| | Báo cáo môn học | `/lnd/report/subject` |
| | Báo cáo chứng nhận | `/lnd/report/certificate` |
| | Báo cáo người hướng dẫn | `/lnd/report/mentor` |
| **Phân quyền** | Nhóm quyền | `/lnd/role/manager` |
| **Thiết lập** | Cấu hình chung | `/lnd/system/setting` |
| | Nhóm môn học | `/lnd/setting/subject` |
| | Phân loại chứng nhận | `/lnd/setting/certificate` |
| | Cấu hình phòng học | `/lnd/setting/location-class` |
| | Tự động hoá | `/lnd/auto-create-learning-turn` |

---

## 2. Khái niệm chính

| Khái niệm | Ý nghĩa |
|---|---|
| **Môn học** | Đơn vị nội dung đào tạo, gồm các bài học và đề thi, có điểm tối thiểu để đạt. Có **phiên bản**: mỗi lượt học gắn với một phiên bản môn. Trạng thái môn học gồm 3 chiều độc lập (xem bảng dưới). |
| **Hình thức học** | **Tự học**: học viên tự học online. **Cần mở lớp**: phải được xếp vào một lớp có giảng viên và lịch học. |
| **Lớp học** | Lớp mở cho môn "Cần mở lớp". Gồm học viên, tiết học (lịch, Online hoặc phòng học), giảng viên và điểm danh. |
| **Lượt học** | Một lần học một môn của một học viên. Trạng thái: Chưa bắt đầu, Đang học, Đã hoàn thành, Bị đình chỉ, Hết hạn. Kết quả: Đạt hoặc Không đạt. |
| **Lộ trình học** | Chuỗi môn học chia theo giai đoạn, có môn bắt buộc hoặc tự chọn và thời hạn hoàn thành. Có thể cấp chứng nhận, gửi nhắc nhở và tự thêm học viên. Có phiên bản. |
| **Đề thi** | Bộ câu hỏi có điểm đạt, thời gian làm bài và cấu hình thi lại hay chống gian lận. |
| **Kỳ thi** | Một lần tổ chức thi theo đề thi, có thời gian mở thi và danh sách người thi. Nguồn là **Kỳ thi độc lập** hoặc **Từ lớp học**. |
| **Chứng nhận** | Cấp khi học viên đạt các môn học hoặc đề thi yêu cầu. Có phân loại và mẫu chứng nhận. |
| **Người hướng dẫn (Mentor)** | Người kèm cặp và đánh giá học viên theo môn, có theo dõi SLA (đúng hạn hay trễ hạn). |

**Trạng thái môn học** gồm 3 chiều:

| Chiều | Giá trị | Hiển thị ở đâu |
|---|---|---|
| Nhãn nội dung | Bản nháp (môn chưa xuất bản lần nào), Có bản nháp (môn đã xuất bản và đang có chỉnh sửa chưa tạo phiên bản) | Nhãn bên cạnh cột Tên ở Quản lý môn học |
| Xuất bản | Chưa xuất bản, Đã xuất bản | Trạng thái của môn và của từng phiên bản |
| Hiển thị | Hiển thị, Ẩn | Cột Trạng thái ở Quản lý môn học; công tắc ở trang chi tiết môn |

Ví dụ [KC]: môn vừa tự lưu nháp có đồng thời Bản nháp / Chưa xuất bản / Ẩn (mục 7.1).

**Thuật ngữ trong tài liệu:** "hộp thoại" là cửa sổ bật lên (popup); "hộp xác nhận" là hộp thoại hỏi xác nhận trước khi thực hiện.

---

## 3. Học viên

### 3.1 Tổng quan (`/lnd/dashboard`)
- **Banner "Môn học nổi bật"** dạng trình chiếu (carousel), cấu hình ở mục Quản lý banner, có nút "Xem chi tiết".
- **Thống kê môn học của bạn:** Cần học, Không đạt, Đã hoàn thành, Chứng nhận đã đạt. Mỗi ô dẫn tới danh sách tương ứng.
- **Tiến độ lộ trình học đang tham gia:** số môn bắt buộc đã hoàn thành, giai đoạn hiện tại, thời hạn, môn tiếp theo, và các nút "Tiếp tục học" hoặc "Xem lộ trình".
- **Môn đang học:** bảng gồm Môn học, hình thức, Đã hoàn thành (x/y bài), % hoàn thành và nút "Tiếp tục bài N".
- **Dành cho bạn:** thẻ môn học lọc theo danh mục (#Xu hướng và các danh mục khác). Mỗi thẻ ghi hình thức học, thời lượng ước tính, số lượt học, số nội dung và điểm đánh giá.
- **Lịch trong ngày:** lịch học và lịch thi hôm nay.

### 3.2 Danh mục môn học (`/lnd/category`)
- Duyệt môn theo cây danh mục (danh mục cha và con).
- Lọc theo trạng thái học: Tất cả, Đang học, Đã hoàn thành, Không đạt, Chưa học. Tìm theo tên môn.

### 3.3 Môn học của tôi (`/lnd/subjects/me`)
- Các tab có đếm số lượng: Tất cả, Đang học, Mới, Đã hoàn thành, Không đạt.
- Mỗi thẻ môn ghi % tiến độ, hình thức, số bài đã hoàn thành, tổng số lượt học và nút "Tiếp tục".
- Tìm theo mã hoặc tên môn.

### 3.4 Chi tiết môn học, góc nhìn học viên (`/lnd/course/subject/:id`)
- Thông tin môn: mã, tên, người phụ trách, số lượt học, mô tả, nội dung khoá học (bài học hoặc đề thi kèm thời lượng ước tính).
- **Đánh giá môn học:** điểm trung bình, phân bố 1 đến 5 sao, các đánh giá khác.
- **Câu hỏi/Thắc mắc:** thảo luận có Thích và Phản hồi.
- **Thông tin lượt học:** trạng thái, lớp học, ngày bắt đầu, phiên bản môn, tổng thời gian học.
- **Thông tin môn học:** đối tượng cần học, hình thức, nhóm, phiên bản mới nhất, điểm trung bình cần đạt.
- URL chi tiết theo lượt học: `/lnd/course/:learningTurnId`. Nút **Tiếp tục học** mở trang học bài. Nếu môn đã có phiên bản mới hơn, có link **Xem phiên bản mới nhất**.
- [KC 19/12] Từ lượt học cũ của AITEST-MH-01, liên kết trên mở `/lnd/course/latest_version/6b1f74b8f74615480c51ee29`. Trang đích ghi “Bạn đang xem phiên bản mới nhất”, thời điểm 14/12/2026 11:46:48 và có Bài 3. Chi tiết lượt học cũ vẫn không có Bài 3.
- **Cần kiểm lại:** `:id` trong `/lnd/course/subject/:id` là ID môn gốc hay ID phiên bản (liên quan mục 11.3.4), và khi nào hệ thống dẫn vào URL theo môn, khi nào vào URL theo lượt học.
- **Trang học bài** (`/lnd/course/learn?learningTurnId=...&lessonId=...` hoặc `&examId=...`) [KC]:
  - Cột trái là danh sách bài học và đề thi. Bài đã xong có dấu tick xanh.
  - Thanh dưới có Trở về trang môn học, Bài trước, Bài tiếp, Toàn màn hình, **Hoàn thành bài học**. Bấm Hoàn thành sẽ hiện hộp "Bạn xác nhận đã hiểu rõ nội dung bài học?" (Xem lại bài học / Xác nhận), sau đó tự chuyển sang bài kế tiếp.
  - Bài PDF dùng trình xem pdf.js nhúng (`libs.hrws.cloud/pdfjs`), nhưng **hiện không hiển thị được nội dung** (lỗi, xem mục 11.1.1).
  - **Đề thi trong môn:** màn chờ hiện số câu, thời gian làm bài, "Tỉ lệ bài thi đối với kết quả môn học" (100% khi môn chỉ có 1 đề). Bấm **Bắt đầu làm bài thi** sẽ hiện hộp "Nhắc nhở" (nút "Bắt đầu làm bài" [KC, script 06/12/2026]): có N phút, mất kết nối thì vào lại để làm tiếp, hệ thống tự lưu và tự nộp khi hết giờ. Mỗi lần chọn đáp án được lưu ngay lên server. [KC, script 06/12/2026] Nội dung câu hỏi hiển thị trong ô chỉ đọc; đáp án Đúng/Sai hiển thị dạng "A. Đúng", "B. Sai". Bấm **Nộp bài** là nộp luôn, không hỏi xác nhận (xem mục 11.2.2).
  - **Kết quả:** số câu đúng ("Số câu trả lời đúng x/y câu"), điểm ("Điểm đạt được x/100"), giờ vào làm, giờ nộp. [KC, script 06/12/2026] Màn kết quả bài thi trong môn **không có nút "Xem bài thi"** (lượt 2 ghi có nút này; script không thấy). Nếu không đạt, hiện "BẠN CHƯA ĐẠT MÔN HỌC NÀY… BẠN CẦN <điểm tối thiểu> ĐIỂM" (với môn AITEST là 50) và nút **Thi lại**. Bấm Thi lại sẽ hỏi xác nhận "Kết quả của bài thi trước đó sẽ bị huỷ". Nếu đạt thì hiện "CHÚC MỪNG BẠN ĐÃ ĐẠT MÔN HỌC" và không còn nút Thi lại.
  - Sau khi nộp bài lần đầu, hệ thống hiện hộp thoại **đánh giá môn học** (1–5 sao, nhận xét, tuỳ chọn **Đánh giá ẩn danh**). Đánh giá xuất hiện ngay ở Quản lý đánh giá và Báo cáo tổng quan. Phạm vi kiểm chứng: môn có đề thi; chưa thử với môn không có đề thi.
    - [KC, script 06/12/2026] Hộp thoại có nút "Đóng" và nút X; bấm Đóng thì tắt, không gửi đánh giá. Hộp thoại tự mở lại mỗi lần vào màn đề thi cho tới khi học viên gửi đánh giá. Gửi đánh giá: chọn sao, nhập ô "Nhập đánh giá...", bấm "Gửi đánh giá" (API `lnd/rating/comment`).

### 3.5 Lớp học của tôi (`/lnd/classes/me`)
- [KC 19/12] ADMIN thấy tiêu đề nhóm **Đã học**, thẻ lớp có trạng thái **Đã kết thúc**. Đây là hai cấp thông tin khác nhau. Có ô tìm theo tên lớp. NV-B thấy “Chưa có dữ liệu lớp học”.
- Mỗi thẻ lớp ghi tên lớp, môn học, thời gian học và nút "Vào lớp".

### 3.6 Lộ trình của tôi (`/lnd/learning-path/me`)
- Nhóm **Đang học**: lộ trình gần hạn nhất xếp trước. Mỗi lộ trình ghi hạn hoàn thành (còn hoặc quá bao nhiêu ngày), cách được giao (ví dụ "Được quản lý giao trực tiếp"), người phụ trách, tiến độ môn bắt buộc và mục "TIẾP THEO" với hạn đề xuất.
- Nhóm **Đã hoàn thành**: ngày hoàn thành, số môn và người phụ trách.
- **Chi tiết lộ trình** (`/lnd/learning-path/me/:id`):
  - Chứng nhận sẽ nhận và "Việc cần làm tiếp theo" kèm nút "Học ngay".
  - Danh sách môn theo **giai đoạn**: môn bắt buộc hoặc tự chọn, hình thức, khoảng thời gian đề xuất học, điểm so với điểm cần đạt, trạng thái và nút "Xem lại".
  - Thông báo nhắc nhở trước hạn và vào ngày hết hạn.

### 3.7 Lượt học của tôi (`/lnd/me/learning_turn`)
- [KC] Lượt học **Tự học** do admin tạo vào thẳng trạng thái **Đang học**, thời gian bắt đầu học là lúc tạo (không qua "Chưa bắt đầu"). Phạm vi: một lượt học.
- [KC] Thi trượt thì lượt học chuyển ngay sang **Đã hoàn thành / Không đạt** (với AITEST: 0 điểm), kể cả khi còn lượt thi lại. Thi lại và đạt thì **cùng lượt học đó** được cập nhật thành Đạt, điểm mới (với AITEST: 100) và thời gian hoàn thành mới. Không sinh lượt học mới (xem mục 11.2.3).
- Các tab: Đang học, Chưa bắt đầu, Đã hoàn thành, Bị đình chỉ, Hết hạn, Tất cả. [KC, script 06/12/2026] Chỉ có bộ lọc, không có ô tìm kiếm.
- Cột: Môn học (kèm phiên bản), Hình thức học, Lớp học, Giảng viên, TG bắt đầu học, TG hoàn thành, Điểm TB, Kết quả, Trạng thái.

### 3.8 Kỳ thi của tôi (`/lnd/exam/me`)
- Cột: Kỳ thi (kèm thời lượng), Nguồn (Kỳ thi độc lập hoặc Từ lớp học), Thời gian mở thi, Giờ vào làm, Giờ nộp bài, Điểm, Trạng thái (Đã hoàn thành, Không làm bài thi…).

### 3.9 Chứng nhận của tôi (`/lnd/certificates/me`)
- **Đã đạt được**: chứng nhận đã nhận.
- **Gợi ý cho bạn**: chứng nhận có thể đạt.
- Tìm theo tên chứng nhận.

---

## 4. Quản lý trực tiếp

### 4.1 Chỉ định nhân viên tham gia lớp học (`/lnd/direct-manager/assign`)
- Liệt kê các lớp đang mở cho phép chỉ định học, để quản lý đưa nhân viên vào lớp. Tìm theo tên lớp.
- Trên staging lúc khảo sát: "Không có lớp đang mở chỉ định học".

### 4.2 Báo cáo nhân viên (`/lnd/direct-manager/report`)
- Bảng nhân viên trực thuộc với các cột: Tên học viên, Đơn vị, Môn được gán, Tổng thời gian học (h), Môn chưa học, Môn đang học, Môn đã hoàn thành, Môn không đạt, Tất cả môn đã hoàn thành.
- Nút **Xuất dữ liệu**.
- Nút **Chỉ định học** mở hộp thoại để gán môn cho nhân viên. Hộp thoại gồm Môn học\*, Học viên\*, Thời hạn học, Đơn vị. [UI] Hệ thống không tạo lượt học mới cho học viên đang học hoặc đã hoàn thành môn đó (chưa thử; xem câu hỏi ở mục 11.3.2).

---

## 5. Giảng viên

| Trang | Nội dung |
|---|---|
| **Tổng quan giảng viên** (`/lnd/dashboard/lecturer`) | Số liệu: Môn phụ trách, Lớp đang dạy, Kỳ thi đang phụ trách. Danh sách lớp đang dạy và môn phụ trách. Mục **Kỳ thi có câu tự luận chưa chấm** ghi số bài chưa chấm trên tổng số bài, kèm nút **Chấm ngay**. Mục **Lịch dạy sắp tới**. |
| **Lớp của tôi** (`/lnd/classes/lecturer`) | [KC 19/12] ADMIN thấy các nhóm **Đang dạy**, **Đã dạy**, **Đã hủy**. Nhóm Đang dạy có cả thẻ lớp **Chưa bắt đầu**. Mỗi thẻ có tên lớp, môn học, thời gian và nút “Vào lớp”. |
| **Môn phụ trách giảng dạy** (`/lnd/subjects/lecturer`) | Thẻ môn gồm hình thức, số lượt học, đánh giá và nút "Xem chi tiết". |
| **Kỳ thi tôi phụ trách** (`/lnd/exam/lecturer`) | Tab Chờ thi, Đang mở thi, Hết thời gian mở thi, Đã kết thúc, Tất cả. Cột: Kỳ thi, Đề thi, Nguồn, Thời gian tạo, Thời gian mở thi, Số học viên, Trạng thái (có trạng thái "Chưa tạo" cho kỳ thi từ lớp). |

---

## 6. Người hướng dẫn (`/lnd/mentor`)

Với ADMIN, trang có 3 tab (đối chiếu NV-B tại mục 1):

1. **Tổng quan** (`tabId=0`): đang hiện "Chức năng đang phát triển" (mục 11.4.1).
2. **Người hướng dẫn** (`tabId=1`), là "vai trò của tôi":
   - Thẻ đếm: Sắp diễn ra, Đang diễn ra, Chờ đánh giá, Hoàn thành.
   - Bảng cột: Học viên, Môn học, Thời gian đào tạo (phút), Thời gian hướng dẫn, Trạng thái, Kết quả (ĐẠT hoặc KHÔNG ĐẠT), SLA (Đúng hạn hoặc Trễ hạn). Dòng đang chờ có nút **Đánh giá**.
3. **Thiết lập** (`tabId=2`): danh sách người hướng dẫn với môn đang hướng dẫn và trạng thái hoạt động, nút **Thêm người hướng dẫn**, tìm theo mã hoặc tên.

---

## 7. Quản lý đào tạo

### 7.1 Quản lý môn học (`/lnd/manager/list`)
- Cột: Mã, Tên (kèm nhãn Bản nháp hoặc Có bản nháp), Nhóm, Hình thức học, Phiên bản mới nhất, Người phụ trách, Ngày tạo, Cập nhật lần cuối, Trạng thái (Hiển thị hoặc Ẩn). Staging có 418 môn. [KC, script 06/12/2026] Có ô tìm kiếm.
- Cột "Phiên bản mới nhất" có 2 khoảng trắng giữa ngày và giờ (mục 11.1.12).
- Bấm một dòng sẽ mở chi tiết ở tab mới (`/lnd/manager/detail/:id`). Trang chi tiết có 2 tab:
  - **Thiết lập chung** (nút "Chỉnh sửa thông tin chung").
  - **Thiết lập nội dung** (nút "Chỉnh sửa nội dung"): liệt kê bài học và đề thi đã thiết lập, cùng điểm tối thiểu để hoàn thành môn.
- **Tạo môn học** (`/lnd/create`) qua 2 bước:
  1. **Thiết lập chung:** Mã môn học\* (tối đa 20 ký tự, [KC, script 06/12/2026]), Tên môn học\*, Ảnh đại diện\* (.jpeg/.png, 352×198, có bước cắt ảnh), Người phụ trách\* (mặc định là người tạo), Hình thức học\* (Tự học hoặc Cần mở lớp), Nhóm, Đối tượng cần học, Danh mục, Mô tả\*, File đính kèm (tổng dung lượng tối đa 100MB).
     - **Cấu hình** khi chọn Tự học: Môn tiên quyết, Giới hạn thời gian học, Khoá chức năng học lại nếu không đạt, Hiển thị thông tin mở rộng khi hoàn thành môn học, Mở khóa toàn bộ bài học, Cho phép cấp quản lý chỉ định môn học này cho nhân viên cấp dưới.
     - **Cấu hình** khi chọn Cần mở lớp: [KC 19/12] Khi chọn hình thức này trên form mới, phần Cấu hình hiện **Môn tiên quyết** và **Hiển thị thông tin mở rộng khi hoàn thành môn học**.
     - **Tự lưu nháp** [KC]: chỉ cần nhập Mã và Tên là bản ghi đã được tạo (Bản nháp / Chưa xuất bản / Ẩn), URL chuyển sang `/lnd/edit/:id`, nút Hủy đổi thành **Xóa**. [KC, script 06/12/2026] Bấm Xóa ở môn nháp xoá thật (API DELETE trả 200, môn biến mất khỏi danh sách). Bấm Tiếp tục, thêm hay xoá bài cũng lưu nháp (API `lnd/subject/post`). Rủi ro để lại môn nháp rác: mục 11.2.1.
  2. **Thiết lập nội dung:** các nút **Thêm phân loại** (nhóm bài), **Thêm bài học**, **Thêm đề thi**. [UI] Phải có ít nhất 1 bài học hoặc 1 đề thi mới xuất bản được. Khi chưa có đề thi, hệ thống ghi "Học viên sẽ tự động đạt 100 điểm khi hoàn thành tất cả bài học". Khi đã có đề thi thì có ô **Điểm tối thiểu để hoàn thành môn học** (/100) và tổng **Thời lượng học** tự cộng.
     - Mỗi bài/đề có 4 nút: Chỉnh sửa, Nhân bản, Xóa (có xác nhận), Thêm nội dung (chèn phân loại/bài/đề ngay sau).
  - Nút cuối trang: Xóa, Lưu nháp, Trở về, Xem trước, **Xuất bản** (hộp xác nhận: sau khi xuất bản học viên sẽ thấy và học được môn). Bấm Xuất bản đúng lúc đang tự lưu nháp thì môn không được xuất bản (lỗi, mục 11.1.11).
- **Tạo bài học** (màn hình toàn trang): Tên bài học, Mô tả ngắn (≤200 ký tự), **Nội dung học** chọn 1 trong 5 loại:

  | Loại | Thiết lập | Mã `contentType` (API) |
  |---|---|---|
  | Video | Nhập liên kết (ví dụ YouTube, có xem trước) hoặc Tải lên từ máy | 1 |
  | File PDF | Tải file (tối đa 100MB) | 2 |
  | Trình soạn thảo | Soạn nội dung văn bản định dạng (rich text) | 3 |
  | Powerpoint | Tải file (tối đa 100MB) | Chưa ghi nhận (chưa tạo bài loại này) |
  | File âm thanh | Ảnh nền\* (.jpeg/.png 1600×900) và file .mp3/.wav\* (≤100MB) | 5 |

  - Không có loại SCORM hay liên kết web tổng quát.
  - Mỗi bài chỉ có 1 loại nội dung. Đổi loại sẽ hỏi "dữ liệu đã thiết lập của nội dung học hiện tại sẽ bị xóa".
  - Thời lượng học (phút) và công tắc **Thời gian tối thiểu để hoàn thành bài học**.
  - **Bài tập** trong bài học: Thêm câu hỏi thủ công (Trắc nghiệm, Đúng/Sai, Điền từ, Ghép đôi, Tự luận/Nêu cảm nghĩ) hoặc Thêm câu hỏi từ Excel.
  - Nút: Hủy, Lưu nháp, Tạo bài học.
  - [KC] Với bài Video dạng link, thời lượng gửi lên là 10 phút dù đã nhập 1 phút. [SL] Hệ thống tự lấy theo độ dài video. **Cần kiểm lại** độ dài thực của video test: nếu không phải 10 phút thì đây là lỗi (mục 11.1.7).
- **Đề thi trong môn** (Thêm đề thi): tạo trực tiếp trong môn, không chọn từ ngân hàng đề.
  - Gồm tên, mô tả, thời gian làm bài, chia điểm tự động, cấu hình thi lại / xem kết quả / chống gian lận như mục 7.6.
  - **Không có Mã đề, Điểm đạt và câu Tự luận.** Điểm đạt lấy theo "Điểm tối thiểu để hoàn thành môn học".
  - [KC, script 06/12/2026] Đề thi trong môn tự lưu nháp (khác form Tạo đề thi ở Quản lý đề thi, mục 7.6).
  - Loại câu hỏi: Trắc nghiệm, Trắc nghiệm nhiều đáp án, Đúng/Sai, Điền từ, Ghép đôi. Cách thêm và cấu trúc: thêm câu hỏi từ Excel, thêm phân đoạn, thêm nhóm câu hỏi ngẫu nhiên.
  - Có **Xem trước** (đáp án đúng tô xanh).
- **Phiên bản** [KC]:
  - Với môn đã xuất bản, bấm **Chỉnh sửa nội dung** sẽ mở `/lnd/edit/:id?tab=2`, danh sách hiện nhãn **Có bản nháp** ngay khi lưu. Nút cuối trang là Trở về, Lưu nháp, **Xóa bản nháp**, **Tạo phiên bản mới**.
  - [KC, script 06/12/2026] Thêm bài học mới khi chỉnh sửa nội dung môn đã xuất bản: bấm "Tạo bài học" chưa lưu đủ nội dung bài, phải mở lại bài và bấm "Cập nhật bài học" (lỗi, mục 11.1.10).
  - Hộp **Xác nhận tạo phiên bản mới** gồm:
    - Ghi chú phiên bản (bắt buộc).
    - Tuỳ chọn "Gửi thông báo & tạo lượt học cập nhật kiến thức đến học viên đã đạt".
    - Tuỳ chọn "Cập nhật phiên bản mới nhất đến các học viên ĐANG học môn này (lượt học đang học sẽ bị xóa và thay bằng lượt học mới)". Chưa thử tuỳ chọn này (rủi ro: mục 11.2.4).
    - Mặc định, các điều chỉnh chỉ áp dụng cho lượt học phát sinh sau đó.
  - Lượt học tạo trên phiên bản 1 vẫn giữ nội dung phiên bản 1 (không có bài mới thêm ở phiên bản 2), trừ khi chọn tuỳ chọn cập nhật cho học viên ĐANG học.
  - Cột "Phiên bản mới nhất" hiển thị bằng ngày giờ xuất bản.
- **Trang chi tiết môn**, menu `⋯`: Sao chép liên kết môn học, **Xem lịch sử phiên bản** (ngày xuất bản, người xuất bản, ghi chú), Nhân bản môn học, **Xóa môn học**.
  - [KC] Môn đã phát sinh lượt học thì **không xoá được** (hệ thống gợi ý chuyển trạng thái). [UI] Môn nằm trong lớp cũng không xoá được (chưa thử vì chưa tạo lớp).
  - Công tắc **Trạng thái: Hiển thị/Ẩn** nằm dưới ảnh đại diện, có hộp xác nhận "Xác nhận Ẩn môn học".

### 7.2 Quản lý lớp học (`/lnd/class/manager`)
- Tab: Đang diễn ra, Chưa bắt đầu, Đã kết thúc, Đã hủy, Nháp, Tất cả.
- Cột: Lớp học, Môn học, Thời gian mở lớp, SL học viên, Thời gian dạy (h), Người phụ trách, Ngày tạo, Cập nhật lần cuối, Trạng thái.
- **Tạo lớp học** (`/lnd/class/create`) qua 3 bước:
  1. **Thiết lập chung:** Tên lớp\*, Người phụ trách\*, Mô tả, File đính kèm (tối đa 100MB), Thông tin môn học (Môn học, Giảng viên, nút "Thêm môn học"; một lớp có thể có nhiều môn).
  2. **Thiết lập danh sách học viên:** thêm hoặc xoá học viên.
  3. **Thiết lập danh sách tiết học:** thêm hoặc xoá tiết học.
  - Nút: Hủy hoặc Xóa bản nháp, Lưu nháp, Tiếp tục.
- **Chi tiết lớp** (`/lnd/class/manager/:id`) có các tab Thông tin chung, Học viên, Quản lý thi cử, Kết quả học tập, Thảo luận/Câu hỏi.
  - Thông tin chung gồm người phụ trách, thời gian, số học viên đã đăng ký trên sĩ số tối đa, **thời gian đóng đăng ký/chỉ định**, môn học kèm giảng viên và phiên bản.
  - **Lịch học** theo tiết: thời gian, môn, hình thức (Online…), ghi chú, trạng thái, **Điểm danh** (x/y) và nút "Quản lý".

#### Cảnh báo trùng lịch học viên

Ghi nhận trên staging Tiên Học Lễ ngày 19/12/2026 với các lớp QA B9 và STATUS.

- Khi cập nhật lịch, lớp nguồn **Chưa bắt đầu** có học viên chung và trùng giờ sẽ xuất hiện trong cảnh báo. Người đã bị gỡ khỏi danh sách học viên và chỉ còn phụ trách lớp nguồn không tạo cảnh báo trong tình huống đã thử.
- Hộp thoại xếp học viên theo số buổi trùng giảm dần. Dòng học viên hiển thị buổi sớm nhất. Bấm **1 buổi khác** để xem buổi còn lại. Rê chuột chưa mở chi tiết như kỳ vọng của TL-04. Cần xác nhận thiết kế cho thao tác này.
- **Quay lại chỉnh sửa** giữ thay đổi trong biểu mẫu. **Tiếp tục** cho phép lưu dù trùng lịch.
- NV-B mở được lịch và biểu mẫu chỉnh sửa từ liên kết trực tiếp tới lớp B9 do mình phụ trách. Đường dẫn danh sách quản lý lớp chuyển sang `/permission` với tài khoản này.

### 7.3 Quản lý lộ trình học (`/lnd/learning-path/manager`)
- Tab: Tất cả, Nháp, Đang sử dụng, Ngưng sử dụng.
- Cột: Lộ trình, Người phụ trách, Trạng thái, Số môn học, Cập nhật lần cuối, Ngày tạo.
- **Tạo lộ trình** (`/lnd/learning-path/create`) qua 3 bước:
  1. **Thiết lập chung:**
     - Ảnh bìa\* (JPG/PNG tối đa 5MB, khuyến nghị 1280×720), Tên lộ trình\* (tối đa 120 ký tự), Người phụ trách\*, Mô tả.
     - **Hoàn thành lộ trình:** Thời hạn hoàn thành\* (số ngày, tính từ ngày học viên được thêm vào) và tuỳ chọn "Cho phép hoàn thành sau thời hạn". [UI] Nếu tắt, học viên hết hạn chuyển sang "Không hoàn thành". Nếu bật, học viên vẫn học tiếp và được ghi nhận hoàn thành trễ hạn.
     - **Chứng nhận:** [UI] tự động cấp khi hoàn thành tất cả môn bắt buộc, kể cả trễ hạn.
     - **Nhắc nhở:** [UI] gửi lúc 8:00 sáng. Nhắc vào ngày hết hạn luôn được gửi; chỉ chọn người nhận (Học viên, Quản lý trực tiếp, Người nhận khác). Có thể thêm tối đa 5 lần nhắc trước hạn.
  2. **Xây dựng lộ trình:** chia giai đoạn, chọn môn bắt buộc hoặc tự chọn, đặt khoảng thời gian đề xuất.
  3. **Thiết lập tự động:** tự thêm học viên, ví dụ khi nhân viên đảm nhận một vị trí.
- **Chi tiết lộ trình** (`/lnd/learning-path/manager/:id`):
  - Số liệu: Học viên, Đang trong lộ trình, Hoàn thành, Không hoàn thành, Tỷ lệ hoàn thành.
  - Tab: Tổng quan, Nội dung lộ trình, Học viên.
  - **Dòng thời gian đề xuất** (môn theo khoảng ngày, bắt buộc, tự chọn hoặc vượt thời hạn).
  - **Lịch sử phiên bản** kèm lý do cập nhật và số học viên theo từng phiên bản. [UI] Học viên giữ phiên bản tại thời điểm được thêm vào.
  - Tuỳ chọn "Không thêm lại nhân viên đã được gán lộ trình này trước đó".

### 7.4 Quản lý lượt học (`/lnd/manager/learning_turn`)
- Tab theo trạng thái lượt học. Có các nút **Xuất dữ liệu** và **Tạo lượt học**. [KC, script 06/12/2026] Chỉ có bộ lọc, không có ô tìm kiếm.
- Cột: Môn học, Hình thức học, Học viên, TG bắt đầu học, TG hoàn thành, Điểm TB, Kết quả, Lớp học, Giảng viên, **Là lượt học cuối**, Trạng thái. Staging có khoảng 2.700 lượt.
- **Tạo lượt học** (hộp thoại): Môn học\*, Học viên\* (chọn nhiều, tìm theo mã nhân viên), Thời hạn học (số) + Đơn vị (Ngày…), và tuỳ chọn "Vẫn tạo lượt học mới dù học viên đã đạt môn học" (API `learning_turn/custom`, cờ `isComplete`). [UI] Hệ thống không tạo lượt học mới cho học viên đang học môn đó.
- [KC] Đã thử bật tuỳ chọn "Vẫn tạo…" cho học viên đã đạt: API trả về thành công (`data: 1`) nhưng không thấy lượt học mới ở Quản lý lượt học và Lượt học của tôi (lỗi, xem mục 11.1.3).

### 7.5 Quản lý chứng nhận (`/lnd/certificate`)
- Cột: Tên chứng nhận, Phân loại, Các môn học/đề thi cần đạt, Người cập nhật, Ngày cập nhật, Trạng thái (Đang sử dụng hoặc Ngưng sử dụng).
- **Thêm chứng nhận** (khung bên phải): Tên\*, **Chứng nhận dành cho\*** (Môn học, Kỳ thi hoặc Lộ trình học), Các môn học cần đạt\*, Phân loại, Mô tả\*, công tắc Đang hoạt động (mặc định bật), **Mẫu chứng nhận** (có nút Chỉnh sửa, mẫu lưu dạng canvas). **Cần kiểm lại:** nhãn trường "Các môn học cần đạt" có đổi theo lựa chọn Kỳ thi / Lộ trình học không.
- [KC, script 06/12/2026] Mẫu chứng nhận **không bắt buộc** chỉnh sửa, lưu được ngay với mẫu mặc định.
- [KC, script 06/12/2026] **Không chọn được môn đang Ẩn** ở "Các môn học cần đạt" (môn AITEST Môn học 01 đang Ẩn nên không chọn được).
- Cột cuối của mỗi dòng có menu **Xóa** (hỏi xác nhận). [KC] Đã xoá được chứng nhận AITEST.
- **Chứng nhận không được cấp cho admin** [KC về hiện tượng, chưa rõ nguyên nhân]: admin đã đạt môn AITEST trước khi tạo chứng nhận và không được cấp. Báo cáo chứng nhận ghi Đã đạt 0 và "Nhân viên có thể đạt ở thời điểm hiện tại" là 0; môn AITEST chưa có đối tượng cần học. Nguyên nhân chưa tách được, xem các giả thuyết ở mục 11.3.1.

### 7.6 Quản lý đề thi (`/lnd/exam/manager`)
- Cột: Mã, Tên, Thời gian làm bài (phút), Người phụ trách, Ngày tạo, Cập nhật lần cuối. [KC, script 06/12/2026] Có ô tìm kiếm.
- **Tạo đề thi** (hộp thoại lớn). [KC, script 06/12/2026] Form **không tự lưu**: điền rồi đóng thì không có request ghi nào.
  - Mã đề thi\*, Điểm đạt\* (/100), Thời gian làm bài, Người phụ trách\* ([KC, script 06/12/2026] không điền sẵn, phải chọn). [KC 19/12] Phần đầu form có ô **Tên đề thi** và **Mô tả ngắn (không quá 200 ký tự)** trước ô thời gian làm bài.
  - Có **Chia điểm tự động** và bộ đếm số câu hỏi và điểm đã thiết lập (x/100).
  - Nội dung thi: **Thêm phân đoạn**, **Thêm câu hỏi**, **Thêm nhóm câu hỏi ngẫu nhiên**.
  - **Loại câu hỏi:** Trắc nghiệm, Trắc nghiệm nhiều đáp án, Đúng/Sai, Tự luận, Điền từ, Ghép đôi (có đáp án nhiễu). Có thể **thêm câu hỏi từ Excel**.
  - Cấu hình: **Cho phép thi lại** (điểm thi lại, số lần thi lại tối đa), **Cho phép xem kết quả sau khi thi**, **Chế độ chống gian lận**.
  - Nút: Xem trước, Tạo đề thi (có hộp xác nhận "Bạn có muốn tạo đề thi này?"). Xem đề đã có thì có nút "Chỉnh sửa".
  - [KC, script 06/12/2026] Ở màn Xem đề thi, menu "⋯" **có mục "Xóa đề thi"** (lượt 1 và 2 ghi không có chức năng xoá; đã sửa). Chưa thử xoá thật.
- Chi tiết đã kiểm chứng khi tạo đề AITEST [KC]:
  - Thanh công cụ bên phải có nút thêm nhanh từng loại câu hỏi.
  - Câu **Tự luận** chỉ có ở đề thi tạo tại Quản lý đề thi (đề trong môn học không có). Tuỳ chọn: "Cho phép học viên đính kèm file".
  - **Trắc nghiệm nhiều đáp án:** checkbox Đáp án đúng, được chọn nhiều hơn 1.
  - **Trắc nghiệm** và **Đúng/Sai:** radio Đáp án đúng. Có tuỳ chọn "Sắp xếp lựa chọn ngẫu nhiên", đính kèm ảnh, nhân bản, xoá câu.
  - **Điền từ:** mỗi đáp án đúng 1 dòng, không phân biệt hoa thường, nút "Thêm đáp án đúng".
  - **Ghép đôi:** các cặp Câu hỏi → Đáp án đúng, nút "Thêm câu hỏi", công tắc "Hiển thị đáp án nhiễu".
  - **Nhóm câu hỏi ngẫu nhiên:** Số lượng câu lấy ngẫu nhiên\*, Điểm trên từng câu\*, Tổng điểm\* (đều phải lớn hơn 0), nút "Thêm câu hỏi trong nhóm này".
  - **Chia điểm tự động:** hộp xác nhận "Tổng điểm tối đa 100, chia đều cho tất cả câu (kể cả tự luận)". Với 6 câu, mỗi câu 16,67 điểm (tổng 100,02; mục 11.1.8).
  - **Cho phép thi lại:** Điểm thi lại\* và Số lần thi lại tối đa\*. [KC, script 06/12/2026] Điểm thi lại bắt buộc (bỏ trống báo "Vui lòng nhập điểm thi lại"); học viên được thi lại nếu điểm thi thấp hơn hoặc bằng điểm này.
  - **Cho phép xem kết quả:** chọn "Chỉ hiển thị đúng/sai, không hiện đáp án" hoặc "Hiển thị đúng sai và cả đáp án".
  - **Chống gian lận:** hỏi xác nhận khi bật. API gửi `maxOutOfFocusCount: 3`. [SL] Đây là số lần rời màn hình tối đa.
  - **Mã đề thi** bị lọc ký tự: gõ `AITEST-DT-01` thành `AITESTDT01`, dán `ab_12.x` thành `AB 12 X` (tự viết hoa, ký tự đặc biệt bị bỏ hoặc đổi thành khoảng trắng). Đề AITEST được lưu với mã `AITEST DT`. **Cần kiểm lại** thao tác đã dùng khi tạo đề AITEST (gõ hay dán, chuỗi gốc là gì), vì mã lưu khác cả hai kết quả trên (mất "01", có khoảng trắng). Mã môn học thì vẫn nhận dấu `-`. Xem mục 11.1.6.

### 7.7 Quản lý kỳ thi (`/lnd/exam/test/manager`)
- Tab: Chờ thi, Đang mở thi, Hết thời gian mở thi, Đã kết thúc, Tất cả.
- Cột: Kỳ thi, Đề thi, Nguồn, Thời gian tạo, Thời gian mở thi, Số học viên, Trạng thái.
- **Tạo kỳ thi** (màn hình toàn trang): Đề thi, Tên kỳ thi (tự điền "<tên đề> - <ngày>"), Thời gian mở thi (bật **Mở thi ngay** thì ô Từ thành "Từ lúc kỳ thi được tạo", hoặc chọn Từ/Đến bằng lịch có "Thêm thời gian"), Người phụ trách (mặc định người tạo), Danh sách người thi (Thêm học viên, tìm kiếm, nhập từ file). [UI] Học viên chỉ bắt đầu làm bài được trong thời gian mở thi.
- **Ràng buộc** [KC]: "Người phụ trách không được tham gia kỳ thi". Vì vậy admin không thể vừa phụ trách vừa thi, và lượt 2 không tạo được kỳ thi chỉ có admin (xem mục 11.2.5).
- **Chi tiết kỳ thi:** thông tin chung (đề, điểm đạt, thời gian, lớp học nguồn) và danh sách người thi gồm giờ vào làm, giờ nộp bài, điểm, kết quả, trạng thái. Có thể thêm học viên.

### 7.8 Quản lý giảng viên (`/lnd/lecturer/list`)
- Cột: Giảng viên, Chuyên môn, Môn phụ trách giảng dạy, Người cập nhật, Ngày cập nhật, Trạng thái. Lọc theo trạng thái.
- Nút **Nhập dữ liệu** để import.
- **Thêm giảng viên:** chọn loại **Giảng viên trong công ty** hoặc **Giảng viên không thuộc công ty**, rồi nhập Chuyên môn, Môn phụ trách giảng dạy, Mô tả (trình độ, kinh nghiệm) và trạng thái hoạt động.

### 7.9 Quản lý danh mục (`/lnd/manager/categories`)
- Cây danh mục (cha và con) với các cột Tên danh mục, **Hiển thị đến đối tượng** (nhân viên, phòng ban…) và các môn thuộc danh mục. Nút "Chỉnh sửa".

### 7.10 Quản lý đánh giá (`/lnd/manager/rating`)
- Cột: Người tạo, Thời gian tạo, Số sao, Nội dung, Loại (Đánh giá môn học hoặc giảng viên), Đối tượng được đánh giá. Hỗ trợ đánh giá **ẩn danh**. Tìm theo nội dung ([KC, script 06/12/2026] có ô tìm kiếm).

### 7.11 Quản lý banner (`/lnd/banner`)
- Danh sách môn nổi bật hiện trên Tổng quan của học viên, theo thứ tự ưu tiên. Cột: Thứ tự, Môn học, Ảnh banner, Trạng thái.
- **Tạo banner:** chọn môn học, nhập câu chủ đề (tối đa 120 ký tự), chọn ảnh (tối thiểu 896×341px), bật hoặc tắt "Hiển thị banner ở tổng quan", có nút Xem trước.

---

## 8. Báo cáo

| Báo cáo | Nội dung |
|---|---|
| **Tổng quan** (`/lnd/report/overview`) | Lọc theo Tuần, Tháng, Quý, Năm hoặc Giai đoạn. Chỉ số: Lượt học mới, Môn học mới, Lớp học mới. Biểu đồ số lượt học theo thời gian (Tạo mới, Đạt, Không đạt). Đánh giá môn học và giảng viên. Top 10 học viên chăm học. Top 10 môn được học nhiều nhất ([KC] môn AITEST hiện ngay với 1 lượt học, đánh giá 4, **khi môn còn Hiển thị**). [SL, nghi vấn từ script 06/12/2026] Môn đang Ẩn không xuất hiện trong Top 10. |
| **Học viên** (`/lnd/report/student`) | Theo từng nhân viên: đơn vị, môn được gán, tổng thời gian học, số môn chưa học, đang học, đã hoàn thành, không đạt. Có Xuất dữ liệu. |
| **Giảng viên** (`/lnd/report/lecture`) | Chuyên môn, số lớp giảng dạy, tổng giờ dạy, số lượt học viên, đánh giá trung bình, ngày phát sinh lớp cuối, trạng thái. |
| **Môn học** (`/lnd/report/subject`) | Người phụ trách, trạng thái, ngày tạo và cập nhật, số lượt học phát sinh, **tỉ lệ đạt**, đánh giá trung bình, ngày tạo lượt học cuối. |
| **Chứng nhận** (`/lnd/report/certificate`) | Phân loại, môn cần đạt, số nhân viên có thể đạt hiện tại, Đã đạt (%) và Chưa đạt (%). Có giá trị Đã đạt vượt 100% (mục 11.1.5). |
| **Người hướng dẫn** (`/lnd/report/mentor`) | Trên staging trang **hiển thị trống**, không có nội dung. [KC 19/12] Vùng nội dung chính vẫn trống sau 10 giây với ADMIN. |

---

## 9. Phân quyền (`/lnd/role/manager`)

- Danh sách nhóm quyền với các cột Đối tượng áp dụng (nhân viên), Người cập nhật, Ngày cập nhật, Trạng thái (Đang sử dụng hoặc Ngưng sử dụng).
- **Thêm/Sửa nhóm quyền** gồm tên nhóm quyền\*, trạng thái, hai tab **Quyền truy cập** và **Đối tượng áp dụng**. Các quyền có thể cấp:

| Nhóm | Quyền |
|---|---|
| Quản lý môn học | Quản lý tất cả môn học / Quản lý môn được phụ trách / Tạo môn học |
| Quản lý lớp học | Quản lý tất cả lớp / Quản lý lớp được phụ trách / Tạo lớp học |
| Quản lý lộ trình | Quản lý tất cả lộ trình / Quản lý lộ trình được phụ trách / Tạo lộ trình |
| Quản lý lượt học | Tạo lượt học (loại tự học) / Xem tất cả lượt học |
| Quản lý đề thi | Quản lý tất cả đề thi / Quản lý đề được phụ trách / Tạo đề thi |
| Quản lý kỳ thi | Quản lý tất cả kỳ thi / Quản lý kỳ thi được phụ trách / Tạo kỳ thi |
| Quản lý khác | Chứng nhận / Giảng viên / Danh mục / Đánh giá / Banner |
| Xem báo cáo | Tổng quan / Học viên / Giảng viên / Môn học / Chứng nhận / Lộ trình học |
| Người hướng dẫn | Gán học viên cho người hướng dẫn / Thêm người hướng dẫn / Báo cáo người hướng dẫn |

> Nhận xét: nhóm Xem báo cáo có quyền **"Lộ trình học"** nhưng menu Báo cáo không có trang báo cáo lộ trình học (mục 11.3.3).

**Chưa rõ** (đã đối chiếu menu ở mục 1, còn kiểm tra quyền thực tế ở mục 13):
- Quyền nào cho phép truy cập menu **Thiết lập** và **Phân quyền**: bảng quyền trên không có mục tương ứng.
- Nhóm menu **Học viên**, **Quản lý trực tiếp**, **Giảng viên** hiển thị theo điều kiện gì (ví dụ theo cơ cấu tổ chức hay theo phân công giảng viên); bảng quyền không có các mục này.

---

## 10. Thiết lập

| Trang | Nội dung |
|---|---|
| **Cấu hình chung** (`/lnd/system/setting`) | **Thông báo cho Quản lý trực tiếp** về việc cấp hoặc thu hồi chứng nhận, lịch học và lịch thi của nhân viên trực thuộc. **Thông báo tự động cho Học viên**: nhắc hoàn thành môn tự học, số ngày nhắc trước khi kết thúc thử việc. **Trang mặc định trên app di động**: Tổng quan hoặc Danh mục môn học. **Mẫu ghi chú của giảng viên** (Vắng không lý do, Trễ không lý do, Trễ có lý do, Thay đổi lịch học…), có nút "Thêm mẫu ghi chú". |
| **Nhóm môn học** (`/lnd/setting/subject`) | Danh sách và thêm nhóm môn (tên, người cập nhật, ngày cập nhật). |
| **Phân loại chứng nhận** (`/lnd/setting/certificate`) | Danh sách và thêm phân loại chứng nhận. |
| **Cấu hình phòng học** (`/lnd/setting/location-class`) | Tạo phòng học: Tên\*, Địa chỉ\*, Tài nguyên liên kết, **IP wifi**, trạng thái Sử dụng. [SL] IP wifi có thể dùng để điểm danh tại chỗ. |
| **Tự động hoá** (`/lnd/auto-create-learning-turn`) | Tự động **tạo lượt học** cho một môn mục tiêu khi thoả điều kiện: (1) **Khi nhân viên bắt đầu làm việc**, áp dụng cho nhân viên mới, kích hoạt ngay hoặc sau N ngày; (2) **Khi đảm nhận vị trí công việc cụ thể**, bao gồm khi chuyển vị trí; (3) **Khi hoàn thành môn học chỉ định**. Có nút "Xem nhật ký sinh lượt". |

---

## 11. Ghi nhận và điểm cần lưu ý khi test

Chia 4 nhóm: 11.1 Lỗi, 11.2 UX và rủi ro thao tác, 11.3 Cần xác nhận nghiệp vụ, 11.4 Chưa phát triển. Trong mỗi nhóm, sắp theo mức độ giảm dần; các ý thêm sau (từ lượt 3) đánh số nối tiếp để giữ nguyên tham chiếu cũ. Khi báo lỗi cần bổ sung ảnh chụp và request/response đã loại bỏ thông tin nhạy cảm.

### 11.1 Lỗi

**11.1.1 [Cao] Bài học PDF không hiển thị cho học viên** [KC]
- Dữ liệu: Bài 2 PDF của môn AITEST-MH-01, lượt học `6b137ba57765e72de23ea4ad`.
- Bước: học viên mở trang học bài, chọn bài PDF.
- Thực tế: trình xem pdf.js hiện "0 of 0" và trang xám. URL file truyền vào viewer bị cắt mất tham số ký (`l=…&verify=…`), chỉ còn `?t=300`; gọi trực tiếp URL đó trả về **HTTP 403**. Học viên vẫn bấm "Hoàn thành bài học" được dù không xem được nội dung.
- Mong đợi: hiển thị nội dung PDF; URL giữ đủ tham số ký.

**11.1.2 [Trung bình] Bài học rỗng được tạo ngầm** [KC]
- Bước: trong form Tạo bài học, bấm sang tab **File âm thanh**.
- Thực tế: hệ thống gọi `lesson/add` tạo một bài nháp không tên (có ảnh nền mặc định). Đóng form thì bài "Tên bài học" (viền đỏ) vẫn nằm trong môn và phải xoá tay. Dữ liệu: bài `6b137909d353dd20cdacd8f7` (đã xoá).
- Mong đợi: chỉ tạo bài khi người dùng bấm Lưu nháp hoặc Tạo bài học.

**11.1.3 [Trung bình] "Vẫn tạo lượt học mới dù học viên đã đạt" không tạo lượt học** [KC]
- Bước: Quản lý lượt học → Tạo lượt học, chọn môn AITEST Môn học 01, học viên admin (đã đạt), bật tuỳ chọn "Vẫn tạo…". Đã gửi 2 lần.
- Thực tế: API `learning_turn/custom` trả thành công (`data: 1`) nhưng sau vài phút không thấy lượt học mới ở Quản lý lượt học và Lượt học của tôi.
- Mong đợi: có lượt học mới. Cần kiểm tra lại: có thể xử lý bất đồng bộ hoặc lỗi.

**11.1.4 [Trung bình] Báo cáo người hướng dẫn trống** [KC]
- Bước: mở `/lnd/report/mentor` bằng tài khoản admin.
- Thực tế: trang trống, không có tiêu đề hay nội dung, dù có trong menu và có quyền tương ứng. [KC 19/12] Mở trực tiếp đường dẫn, sau 10 giây phần nội dung chính vẫn trống. Bộ smoke bỏ qua trang này.
- Mong đợi: hiển thị báo cáo, hoặc ẩn menu nếu tính năng chưa sẵn sàng.

**11.1.5 [Trung bình] Báo cáo chứng nhận: tỉ lệ "Đã đạt" vượt 100%** [KC 19/12]
- Tái hiện trên trang đầu của `/lnd/report/certificate` với ADMIN. Đối chiếu hai cột “Nhân viên có thể đạt ở thời điểm hiện tại” và “Đã đạt” thấy 4/3 (133%), 12/1 (1200%) và 6/1 (600%). Cả ba dòng đều ghi 0 chưa đạt. Cần xác nhận tử số có gồm người từng đạt nhưng hiện ngoài phạm vi xét hay không.
- Thực tế: có dòng 4 trên 3 người là 133%, 12 trên 1 là 1.200%, vì số đã đạt lớn hơn số "nhân viên có thể đạt ở thời điểm hiện tại".
- Mong đợi: tỉ lệ ≤100%, hoặc công thức được định nghĩa rõ. Cần làm rõ công thức hoặc báo lỗi.
- Kiểm tra với dữ liệu AITEST ngày 05/12/2026: chứng nhận mới tạo ghi 0 có thể đạt, 0 đã đạt, nên riêng mẫu này chưa tái hiện được hiện tượng.

**11.1.6 [Thấp] Mã đề thi bị lọc ký tự, lưu ra mã khác ý người nhập** [KC]
- Thực tế: ô Mã đề thi tự lọc ký tự đặc biệt (`-`, `_`, `.`) và viết hoa, khác Mã môn học (cho phép `-`). Gõ thì ký tự đặc biệt bị bỏ, dán thì ký tự đặc biệt thành khoảng trắng. Đề AITEST lưu thành `AITEST DT` (chi tiết và điểm **Cần kiểm lại**: mục 7.6).
- Mong đợi: báo rõ ký tự không hợp lệ thay vì tự đổi; thống nhất quy tắc với Mã môn học.

**11.1.7 [Thấp] Bài Video link: thời lượng gửi lên khác giá trị nhập** [KC hiện tượng, **Cần kiểm lại** nguyên nhân]
- Thực tế: nhập 1 phút, request gửi 10 phút.
- [SL] Hệ thống tự lấy theo độ dài video. Nếu video test không dài 10 phút thì đây là lỗi.

**11.1.8 [Thấp] Chia điểm tự động cho tổng khác 100** [KC]
- Thực tế: khi 100 không chia hết cho số câu, điểm mỗi câu được làm tròn và tổng lệch: 6 câu × 16,67 = 100,02 điểm.
- Mong đợi: tổng đúng 100 (ví dụ dồn phần lệch vào một câu).

**11.1.9 [Thấp] Tham số `isManagerView=true` ở góc nhìn học viên** [KC hiện tượng]
- Thực tế: sau khi bấm "Hoàn thành bài học", URL tự chuyển sang bài kế tiếp với tham số `isManagerView=true`, dù đang ở góc nhìn học viên.
- [SL] Tham số sai; chưa thấy ảnh hưởng trên giao diện.

**11.1.10 [Trung bình] Thêm bài học vào môn đã xuất bản không lưu đủ nội dung** [KC, script 06/12/2026]
- Bước: môn đã xuất bản → "Chỉnh sửa nội dung" → "Thêm bài học" → nhập nội dung → bấm "Tạo bài học".
- Thực tế: chỉ gọi `lesson/add`, nội dung bài chưa được lưu đủ; phải mở lại bài và bấm "Cập nhật bài học".
- Mong đợi: bấm "Tạo bài học" lưu đủ nội dung bài.

**11.1.11 [Trung bình] Bấm Xuất bản trong lúc tự lưu nháp thì không xuất bản được** [KC, script 06/12/2026]
- Bước: ở form môn học, bấm "Xuất bản" đúng lúc app đang tự lưu nháp.
- Thực tế: môn không được xuất bản, nút Xuất bản bị khoá đến khi tải lại trang.
- Mong đợi: chờ tự lưu xong rồi xuất bản, hoặc báo người dùng thử lại; nút không bị khoá.

**11.1.12 [Thấp] Cột "Phiên bản mới nhất" có 2 khoảng trắng giữa ngày và giờ** [KC, script 06/12/2026]
- Thực tế: Quản lý môn học, cột "Phiên bản mới nhất" hiển thị ngày và giờ cách nhau 2 khoảng trắng.
- Mong đợi: 1 khoảng trắng.

### 11.2 UX và rủi ro thao tác

**11.2.1 Tự lưu nháp môn học để lại môn rác** [KC]: chỉ cần nhập Mã và Tên ở `/lnd/create` là môn nháp đã được tạo trong danh sách, kể cả khi người dùng chưa bấm Lưu nháp. Người dùng bỏ dở sẽ để lại môn nháp rác (mục 7.1). [KC, script 06/12/2026] Môn nháp xoá được bằng nút Xóa.

**11.2.2 Nộp bài không hỏi xác nhận** [KC]: bấm "Nộp bài" là nộp ngay, không có hộp xác nhận. Dễ nộp nhầm khi còn câu chưa làm.

**11.2.3 Thi lại ghi đè kết quả** [KC]: lượt học đã "Đã hoàn thành / Không đạt" được chuyển thành "Đạt" khi thi lại đạt (cùng một lượt học). [SL] Báo cáo tỉ lệ đạt có thể thay đổi ngược thời gian, cần lưu ý khi đối soát.

**11.2.4 Cập nhật phiên bản cho học viên ĐANG học sẽ xoá lượt học** [UI, chưa thử]: tuỳ chọn "Cập nhật phiên bản mới nhất đến các học viên ĐANG học" xoá lượt học đang học và thay bằng lượt mới. Cần test kỹ việc mất tiến độ (mục 13).

**11.2.5 Kỳ thi: người phụ trách không được là người thi** [KC]: người phụ trách mặc định là người tạo. Muốn tự thi thử phải đổi người phụ trách sang người khác. **Cần kiểm lại:** trên form không xoá trống được người phụ trách, nhưng có thay bằng người khác được không.

### 11.3 Cần xác nhận nghiệp vụ

**11.3.1 Chứng nhận không được cấp cho người đã đạt môn** (mục 7.5). Hiện tượng [KC]: admin đạt môn AITEST trước khi tạo chứng nhận và không được cấp. Nguyên nhân chưa tách được, có ít nhất 3 giả thuyết [SL]:
1. Chứng nhận không cấp hồi tố cho người đạt trước khi tạo chứng nhận.
2. Chứng nhận chỉ xét nhân viên thuộc "đối tượng cần học" của môn; môn AITEST chưa có đối tượng cần học, nên số "có thể đạt" là 0.
3. Chứng nhận được cấp theo tác vụ định kỳ, chưa chạy tại thời điểm kiểm tra.
- Cần test bổ sung: môn có đối tượng cần học chứa học viên test, và học viên đạt **sau** khi tạo chứng nhận. Sau đó xác nhận với nghiệp vụ hành vi nào là thiết kế.

**11.3.2 Quy tắc trùng lượt học khác nhau giữa hai nơi:**
- *Tạo lượt học* (admin): [UI] không tạo cho học viên đang học; có tuỳ chọn tạo lại dù học viên đã đạt (đang lỗi, mục 11.1.3).
- *Chỉ định học* (quản lý trực tiếp): [UI] không tạo cho học viên đang học **hoặc đã hoàn thành**.
- Câu hỏi: "đã hoàn thành" có bao gồm "Đã hoàn thành / Không đạt" không? Theo mục 3.7, thi trượt cũng chuyển lượt học sang Đã hoàn thành, nên quy tắc này có thể chặn chỉ định học lại cho người không đạt.

**11.3.3 Quyền "Báo cáo lộ trình học"** có trong phân quyền nhưng menu Báo cáo không có trang này (mục 9).

**11.3.4 Đánh giá gắn với ID phiên bản** [KC hiện tượng]: đánh giá môn học gửi kèm `subjectId` là **ID phiên bản** môn (không phải ID môn gốc). [SL] Điểm đánh giá có thể bị tách theo phiên bản.

**11.3.5 Xoá đề thi và môn đã có lượt học:** đề thi có mục "Xóa đề thi" trong menu "⋯" ở màn Xem đề thi [KC, script 06/12/2026], chưa thử xoá thật (lượt 1 và 2 ghi nhầm là không có). Môn học đã có lượt học **không xoá được**, chỉ ẩn được [KC]. Cần xác nhận đây là thiết kế và cách dọn dữ liệu test.

**11.3.6 Hiển thị % ở Báo cáo chứng nhận làm tròn về 0%:** có dòng "3 đã đạt (0%)" trong khi số có thể đạt là 946. 3/946 ≈ 0,32%. [KC 19/12] Cũng thấy 3/953 hiển thị 0%. [SL] Có thể do làm tròn đến phần trăm nguyên. Không phải lỗi tính toán; nên cân nhắc hiển thị 1 chữ số thập phân.

### 11.4 Chưa phát triển

**11.4.1 Người hướng dẫn, tab Tổng quan** (`/lnd/mentor?tabId=0`): hiện "Chức năng đang phát triển".

---

## 12. Dữ liệu test đã tạo

### Cách chọn mẫu hiện tại cho R-01 đến R-06

Bộ [test đọc](../../tests/staging/lnd/read-aitest.spec.js) tự chọn dữ liệu khi chạy và đối chiếu giao diện với phản hồi API theo ID. R-03 so sánh lượt học cũ với bản mới nhất của cùng môn. R-06 dùng bộ lọc Năm và tra báo cáo chi tiết theo mã của một môn trong Top 10. Xem [điều kiện dữ liệu](../../README.md#bộ-test-học-tập-lnd-staging). Các ID, số liệu và kết quả bên dưới chỉ dùng để tra cứu lịch sử.

### Đối chiếu ngày 19/12/2026 trước khi chuyển sang chọn mẫu động

Chạy `npx playwright test tests/staging/lnd/smoke.spec.js tests/staging/lnd/read-aitest.spec.js --project=staging --workers=1` với ADMIN. **44/46 đạt** gồm 40/40 smoke và R-02 đến R-05. Hai ca còn lại dùng dữ liệu cố định trong [lnd-data.js](../../fixtures/lnd-data.js).

| Ca | Kỳ vọng trước khi sửa [read-aitest.spec.js](../../tests/staging/lnd/read-aitest.spec.js) | Quan sát trên staging |
|---|---|---|
| R-01 | Môn Ẩn, 2 phiên bản | Dừng ở kiểm tra trạng thái vì môn **Hiển thị**. Mở lịch sử riêng thấy **3 phiên bản**, thêm bản 14/12/2026 11:46. |
| R-06 | Môn không nằm trong Top 10 giai đoạn 01–07/12 | ID môn có trong kết quả Top 10 và tên môn xuất hiện trên giao diện. Ca dừng ở bước kiểm tra ID. Mở Báo cáo môn học riêng và tìm theo mã thấy 2 lượt phát sinh, tỉ lệ đạt 66,7%, đánh giá trung bình 4. |

Hai ca thất bại khi dữ liệu mẫu đã khác giả định. Chưa thể kết luận cách hệ thống lọc môn Ẩn khỏi Top 10. Để kiểm tra giả thuyết này, cần đối chiếu cùng kỳ báo cáo với một môn có thứ hạng đã biết trước và sau khi ẩn.

**Sau khi cập nhật script ngày 19/12/2026**, chạy lại riêng nhóm đọc AITEST đạt **6/6**. R-01 kiểm tra “Hiển thị” và đủ 3 mốc xuất bản. R-06 kiểm tra ID và tên môn trong API Top 10, tên môn trên giao diện, sau đó xác nhận nhãn “Hiện”, 2 lượt học và đánh giá trung bình 4 trong Báo cáo môn học. Không thay đổi dữ liệu staging.

### Lịch sử dữ liệu ngày 05–06/12/2026

Các trạng thái dưới đây là ảnh chụp tại thời điểm khảo sát cũ. Riêng AITEST-MH-01 xem đối chiếu mới ở trên.

Tạo ngày 05/12/2026 trên staging, tài khoản admin (vừa là người phụ trách vừa là học viên).

**Dữ liệu AITEST còn lại trên staging ngày 06/12/2026** (không xoá được hoặc chưa xoá):
- Từ lượt 2: môn AITEST-MH-01 (đã ẩn) cùng 2 phiên bản, lượt học của admin trên môn đó, đánh giá 4 sao "AITEST đánh giá thử nghiệm", đề thi "AITEST Đề thi 01" (mã `AITEST DT`).
- Từ lượt 3 (script 06/12/2026): môn AITEST-E202612061501 và AITEST-E202612061516 (đều Ẩn) cùng lượt học và đánh giá của từng môn.

**Script tự động:** nằm ở `tests/staging/lnd/` (branch `LND-Script-Test`). Luồng học viên D2 (`e2e-learner.spec.js`, `@persistent`) mỗi lượt chạy để lại 1 môn Ẩn, 1 lượt học, 1 đánh giá; các môn tạm và chứng nhận tạm được xoá trong lượt chạy.

| Loại | Tên/Mã | ID | Trạng thái cuối | Ghi chú |
|---|---|---|---|---|
| Môn học (Tự học) | AITEST-MH-01 – AITEST Môn học 01 | `6b137828d353dd20cdacd8d9` | **Ẩn**, 2 phiên bản (09:45 và 09:51 ngày 05/12) | Không xoá được vì đã có lượt học. Phiên bản 1 gồm Bài 1 Văn bản, Bài 2 PDF, đề "AITEST Đề trong môn 01" (2 câu, thi lại 2 lần). Phiên bản 2 thêm Bài 3 Video link. Điểm tối thiểu 50. |
| Phiên bản môn (v1) | 05/12/2026 09:45 | `6b137ab2d353dd20cdacd929` | Đã xuất bản | Lượt học admin gắn với phiên bản này |
| Phiên bản môn (v2) | 05/12/2026 09:51 | **Cần kiểm lại** | Đã xuất bản | Chưa ghi nhận ID |
| Bài học rỗng (sinh ngầm) | "Tên bài học" | `6b137909d353dd20cdacd8f7` | **Đã xoá** | Do lỗi ở mục 11.1.2 |
| Lượt học | AITEST Môn học 01 – admin | `6b137ba57765e72de23ea4ad` | Đã hoàn thành, **Đạt 100** | Lần thi 1 được 0 điểm, thi lại được 100 |
| Lượt học (tạo lại dù đã đạt) | AITEST Môn học 01 – admin | — | Không thấy được tạo | Gửi 2 lần, API báo thành công (mục 11.1.3) |
| Đánh giá môn học | 4 sao, "AITEST đánh giá thử nghiệm" | — | Còn | Hiện ở Quản lý đánh giá. Chưa xoá; **Cần kiểm lại** giao diện có chức năng xoá đánh giá hay không |
| Đề thi (Quản lý đề thi) | AITEST Đề thi 01, mã lưu là `AITEST DT` | — | Còn | Có mục "Xóa đề thi" trong menu ⋯ (chưa thử xoá). 6 câu (nhiều đáp án, trắc nghiệm, đúng/sai, tự luận, điền từ, ghép đôi), điểm đạt 50, 10 phút, thi lại 1 lần, bật chống gian lận. Chưa dùng trong kỳ thi nào |
| Chứng nhận | AITEST Chứng nhận 01 (yêu cầu AITEST Môn học 01) | `6b138317d353dd20cdacda0a` | **Đã xoá** | Không được cấp cho admin (mục 11.3.1) |
| Kỳ thi | AITEST Kỳ thi 01 | — | **Không tạo** | Bị chặn vì người phụ trách không được là người thi (mục 11.2.5) |

Dữ liệu tạo ngày 06/12/2026 bởi script (lượt 3):

| Loại | Tên/Mã | ID | Trạng thái cuối | Ghi chú |
|---|---|---|---|---|
| Môn học (Tự học) | AITEST-E202612061501 | `6b15168cd353dd20cdacfe8a` | **Ẩn**, 2 phiên bản | Không xoá được vì đã có lượt học |
| Lượt học | AITEST-E202612061501 – admin | `6b1516b17765e72de23ebebc` | Đã hoàn thành, **Đạt 100** | |
| Môn học (Tự học) | AITEST-E202612061516 | `6b1519e9d353dd20cdacfee2` | **Ẩn**, 2 phiên bản | Không xoá được vì đã có lượt học |
| Lượt học | AITEST-E202612061516 – admin | `6b151a117765e72de23ebec8` | Đã hoàn thành, **Đạt 100** | |
| Đánh giá môn học | 2 đánh giá 5 sao "AITEST đánh giá E2E <RUN>" (1 cho mỗi môn trên) | — | Còn | |
| Môn tạm | AITEST-T/U/V/C<RUN> | — | **Đã xoá** | |
| Chứng nhận tạm | — | — | **Đã xoá** | |

---

## 13. Chưa làm (chưa kiểm chứng)

Các mục dưới đây còn thiếu bằng chứng cho một phần hoặc toàn bộ luồng. Việc mở trang và xem form chưa xác nhận được kết quả sau khi lưu.

1. **Phân quyền:** đã đối chiếu menu ADMIN và NV-B (mục 1). Còn kiểm tra điều kiện cấp quyền theo vai trò, phạm vi dữ liệu, quyền truy cập Thiết lập và Phân quyền.
2. **Luồng cấp chứng nhận thành công:** chưa thấy một chứng nhận nào được cấp (mục 11.3.1).
3. **Tuỳ chọn khi tạo phiên bản mới:** "Cập nhật phiên bản mới nhất đến các học viên ĐANG học" (rủi ro mất tiến độ, mục 11.2.4) và "Gửi thông báo & tạo lượt học cập nhật kiến thức đến học viên đã đạt".
4. **Lớp học** (môn Cần mở lớp), tiết học, **điểm danh**.
5. **Lộ trình học:** tạo, gán học viên, nhắc nhở, hoàn thành trễ hạn.
6. **Kỳ thi độc lập:** tạo và thi (cần một người phụ trách khác admin); **giảng viên chấm câu tự luận**.
7. **Chỉ định học** của quản lý trực tiếp (thao tác ghi).
8. **Người hướng dẫn:** thêm người hướng dẫn, gán học viên, đánh giá, SLA.
9. **Các loại bài học khác:** Video tải lên từ máy, Powerpoint (chưa biết `contentType`), File âm thanh (thao tác tạo đầy đủ).
10. **Tự động hoá tạo lượt học.**
11. **Thao tác ghi ở:** banner, danh mục, giảng viên, phòng học, cấu hình chung, nhóm môn học, phân loại chứng nhận.
12. **Xuất dữ liệu** ở các báo cáo và danh sách.
13. **Ứng dụng di động** (trang mặc định trên app).
14. **Xoá đề thi thật** bằng mục "Xóa đề thi" (mục 7.6) và xoá đánh giá.
