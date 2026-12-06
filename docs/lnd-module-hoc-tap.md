# Module Học Tập (LnD) – Tổng hợp tính năng

- **URL:** https://ic.zuizui.io/lnd (vào là chuyển tới `/lnd/dashboard`)
- **Môi trường:** Staging (org THL), tài khoản quyền ADMIN
- **Ngày khảo sát:** 04/12/2026 (lượt 1, chỉ đọc) và 05/12/2026 (lượt 2, có ghi dữ liệu)
- **Cách khảo sát:**
  - Lượt 1: Playwright chỉ đọc. Đã mở mọi trang trong menu, các form tạo mới (không lưu) và một số trang chi tiết.
  - Lượt 2 (05/12/2026): tạo **dữ liệu test có tiền tố `AITEST`** trên staging (môn học, đề thi, lượt học, đánh giá, chứng nhận), dùng chính tài khoản admin làm người phụ trách và học viên, rồi đi hết luồng ghi: tạo môn → thêm bài học/đề thi → xuất bản → tạo phiên bản mới → tạo lượt học → học, thi, thi lại, đánh giá → kiểm tra báo cáo → dọn dẹp. Không sửa dữ liệu không phải AITEST, không gán học viên khác. Danh sách dữ liệu đã tạo ở mục 12.

> Các con số (số môn, số lớp…) trong tài liệu là dữ liệu staging tại thời điểm khảo sát, chỉ để minh hoạ quy mô.

---

## 1. Cấu trúc menu

Menu trái chia theo **vai trò** người dùng. Mỗi tài khoản chỉ thấy những nhóm menu mà mình có quyền.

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
| **Môn học** | Đơn vị nội dung đào tạo, gồm các bài học và đề thi, có điểm tối thiểu để đạt. Có **phiên bản**: mỗi lượt học gắn với một phiên bản môn. Trạng thái gồm Bản nháp, Có bản nháp, Chưa xuất bản, Hiển thị và Ẩn. |
| **Hình thức học** | **Tự học**: học viên tự học online. **Cần mở lớp**: phải được xếp vào một lớp có giảng viên và lịch học. |
| **Lớp học** | Lớp mở cho môn "Cần mở lớp". Gồm học viên, tiết học (lịch, Online hoặc phòng học), giảng viên và điểm danh. |
| **Lượt học** | Một lần học một môn của một học viên. Trạng thái: Chưa bắt đầu, Đang học, Đã hoàn thành, Bị đình chỉ, Hết hạn. Kết quả: Đạt hoặc Không đạt. |
| **Lộ trình học** | Chuỗi môn học chia theo giai đoạn, có môn bắt buộc hoặc tự chọn và thời hạn hoàn thành. Có thể cấp chứng nhận, gửi nhắc nhở và tự thêm học viên. Có phiên bản. |
| **Đề thi** | Bộ câu hỏi có điểm đạt, thời gian làm bài và cấu hình thi lại hay chống gian lận. |
| **Kỳ thi** | Một lần tổ chức thi theo đề thi, có thời gian mở thi và danh sách người thi. Nguồn là **Kỳ thi độc lập** hoặc **Từ lớp học**. |
| **Chứng nhận** | Cấp khi học viên đạt các môn học hoặc đề thi yêu cầu. Có phân loại và mẫu chứng nhận. |
| **Người hướng dẫn (Mentor)** | Người kèm cặp và đánh giá học viên theo môn, có theo dõi SLA (đúng hạn hay trễ hạn). |

---

## 3. Học viên

### 3.1 Tổng quan (`/lnd/dashboard`)
- **Banner "Môn học nổi bật"** dạng carousel, cấu hình ở mục Quản lý banner, có nút "Xem chi tiết".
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
- **Trang học bài** (`/lnd/course/learn?learningTurnId=...&lessonId=...` hoặc `&examId=...`), đã kiểm chứng với dữ liệu AITEST:
  - Cột trái là danh sách bài học và đề thi. Bài đã xong có dấu tick xanh.
  - Thanh dưới có Trở về trang môn học, Bài trước, Bài tiếp, Toàn màn hình, **Hoàn thành bài học**. Bấm Hoàn thành sẽ hiện hộp "Bạn xác nhận đã hiểu rõ nội dung bài học?" (Xem lại bài học / Xác nhận), sau đó tự chuyển sang bài kế tiếp.
  - Bài PDF hiển thị bằng trình xem pdf.js nhúng (`libs.hrws.cloud/pdfjs`).
  - **Đề thi trong môn:** màn chờ hiện số câu, thời gian làm bài, "Tỉ lệ bài thi đối với kết quả môn học" (100% khi môn chỉ có 1 đề). Bấm **Bắt đầu làm bài thi** sẽ hiện nhắc nhở: có N phút, mất kết nối thì vào lại để làm tiếp, hệ thống tự lưu và tự nộp khi hết giờ. Mỗi lần chọn đáp án được lưu ngay lên server. Bấm **Nộp bài** là nộp luôn, không hỏi xác nhận.
  - **Kết quả:** số câu đúng, điểm, giờ vào làm, giờ nộp, nút **Xem bài thi**. Nếu không đạt, hiện "BẠN CHƯA ĐẠT MÔN HỌC NÀY… BẠN CẦN 50 ĐIỂM" và nút **Thi lại**. Bấm Thi lại sẽ hỏi xác nhận "Kết quả của bài thi trước đó sẽ bị huỷ". Nếu đạt thì hiện "CHÚC MỪNG BẠN ĐÃ ĐẠT MÔN HỌC" và không còn nút Thi lại.
  - Sau khi nộp bài lần đầu, hệ thống hiện popup **đánh giá môn học** (1–5 sao, nhận xét, tuỳ chọn **Đánh giá ẩn danh**). Đánh giá xuất hiện ngay ở Quản lý đánh giá và Báo cáo tổng quan.

### 3.5 Lớp học của tôi (`/lnd/classes/me`)
- Lọc Đã học hoặc Đã kết thúc. Tìm theo tên lớp.
- Mỗi thẻ lớp ghi tên lớp, môn học, thời gian học và nút "Vào lớp".

### 3.6 Lộ trình của tôi (`/lnd/learning-path/me`)
- Nhóm **Đang học**: lộ trình gần hạn nhất xếp trước. Mỗi lộ trình ghi hạn hoàn thành (còn hoặc quá bao nhiêu ngày), cách được giao (ví dụ "Được quản lý giao trực tiếp"), người phụ trách, tiến độ môn bắt buộc và mục "TIẾP THEO" với hạn đề xuất.
- Nhóm **Đã hoàn thành**: ngày hoàn thành, số môn và người phụ trách.
- **Chi tiết lộ trình** (`/lnd/learning-path/me/:id`):
  - Chứng nhận sẽ nhận và "Việc cần làm tiếp theo" kèm nút "Học ngay".
  - Danh sách môn theo **giai đoạn**: môn bắt buộc hoặc tự chọn, hình thức, khoảng thời gian đề xuất học, điểm so với điểm cần đạt, trạng thái và nút "Xem lại".
  - Thông báo nhắc nhở trước hạn và vào ngày hết hạn.

### 3.7 Lượt học của tôi (`/lnd/me/learning_turn`)
- Lượt học **Tự học** do admin tạo vào thẳng trạng thái **Đang học**, TG bắt đầu học là lúc tạo (không qua "Chưa bắt đầu").
- Thi trượt thì lượt học chuyển ngay sang **Đã hoàn thành / Không đạt** (điểm 0). Thi lại và đạt thì **cùng lượt học đó** được cập nhật thành Đạt, điểm 100, TG hoàn thành mới. Không sinh lượt học mới.
- Các tab: Đang học, Chưa bắt đầu, Đã hoàn thành, Bị đình chỉ, Hết hạn, Tất cả.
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
- Nút **Chỉ định học** mở popup để gán môn cho nhân viên. Popup gồm Môn học\*, Học viên\*, Thời hạn học, Đơn vị. Hệ thống không tạo lượt học mới cho học viên đang học hoặc đã hoàn thành môn đó.

---

## 5. Giảng viên

| Trang | Nội dung |
|---|---|
| **Tổng quan giảng viên** (`/lnd/dashboard/lecturer`) | Số liệu: Môn phụ trách, Lớp đang dạy, Kỳ thi đang phụ trách. Danh sách lớp đang dạy và môn phụ trách. Mục **Kỳ thi có câu tự luận chưa chấm** ghi số bài chưa chấm trên tổng số bài, kèm nút **Chấm ngay**. Mục **Lịch dạy sắp tới**. |
| **Lớp của tôi** (`/lnd/classes/lecturer`) | Lọc Đã dạy hoặc Đã kết thúc. Thẻ lớp gồm môn học, thời gian và nút "Vào lớp". |
| **Môn phụ trách giảng dạy** (`/lnd/subjects/lecturer`) | Thẻ môn gồm hình thức, số lượt học, đánh giá và nút "Xem chi tiết". |
| **Kỳ thi tôi phụ trách** (`/lnd/exam/lecturer`) | Tab Chờ thi, Đang mở thi, Hết thời gian mở thi, Đã kết thúc, Tất cả. Cột: Kỳ thi, Đề thi, Nguồn, Thời gian tạo, Thời gian mở thi, Số học viên, Trạng thái (có trạng thái "Chưa tạo" cho kỳ thi từ lớp). |

---

## 6. Người hướng dẫn (`/lnd/mentor`)

Trang có 3 tab:

1. **Tổng quan** (`tabId=0`): đang hiện "Chức năng đang phát triển".
2. **Người hướng dẫn** (`tabId=1`), là "vai trò của tôi":
   - Thẻ đếm: Sắp diễn ra, Đang diễn ra, Chờ đánh giá, Hoàn thành.
   - Bảng cột: Học viên, Môn học, Thời gian đào tạo (phút), Thời gian hướng dẫn, Trạng thái, Kết quả (ĐẠT hoặc KHÔNG ĐẠT), SLA (Đúng hạn hoặc Trễ hạn). Dòng đang chờ có nút **Đánh giá**.
3. **Thiết lập** (`tabId=2`): danh sách người hướng dẫn với môn đang hướng dẫn và trạng thái hoạt động, nút **Thêm người hướng dẫn**, tìm theo mã hoặc tên.

---

## 7. Quản lý đào tạo

### 7.1 Quản lý môn học (`/lnd/manager/list`)
- Cột: Mã, Tên (kèm nhãn Bản nháp hoặc Có bản nháp), Nhóm, Hình thức học, Phiên bản mới nhất, Người phụ trách, Ngày tạo, Cập nhật lần cuối, Trạng thái (Hiển thị hoặc Ẩn). Staging có 418 môn.
- Bấm một dòng sẽ mở chi tiết ở tab mới (`/lnd/manager/detail/:id`). Trang chi tiết có 2 tab:
  - **Thiết lập chung** (nút "Chỉnh sửa thông tin chung").
  - **Thiết lập nội dung** (nút "Chỉnh sửa nội dung"): liệt kê bài học và đề thi đã thiết lập, cùng điểm tối thiểu để hoàn thành môn.
- **Tạo môn học** (`/lnd/create`) qua 2 bước:
  1. **Thiết lập chung:** Mã môn học\*, Tên môn học\*, Ảnh đại diện\* (.jpeg/.png, 352×198, có bước cắt ảnh), Người phụ trách\* (mặc định là người tạo), Hình thức học\* (Tự học hoặc Cần mở lớp), Nhóm, Đối tượng cần học, Danh mục, Mô tả\*, File đính kèm (tổng dung lượng tối đa 100MB).
     - **Cấu hình** khi chọn Tự học: Môn tiên quyết, Giới hạn thời gian học, Khoá chức năng học lại nếu không đạt, Hiển thị thông tin mở rộng khi hoàn thành môn học, Mở khóa toàn bộ bài học, Cho phép cấp quản lý chỉ định môn học này cho nhân viên cấp dưới.
     - **Tự lưu nháp:** chỉ cần nhập Mã và Tên là bản ghi đã được tạo (trạng thái Bản nháp / Chưa xuất bản / Ẩn), URL chuyển sang `/lnd/edit/:id`, nút Hủy đổi thành **Xóa**. Bấm Tiếp tục, thêm/xoá bài cũng lưu nháp (API `lnd/subject/post`).
  2. **Thiết lập nội dung:** các nút **Thêm phân loại** (nhóm bài), **Thêm bài học**, **Thêm đề thi**. Phải có ít nhất 1 bài học hoặc 1 đề thi mới xuất bản được. Khi chưa có đề thi, hệ thống ghi "Học viên sẽ tự động đạt 100 điểm khi hoàn thành tất cả bài học". Khi đã có đề thi thì có ô **Điểm tối thiểu để hoàn thành môn học** (/100) và tổng **Thời lượng học** tự cộng.
     - Mỗi bài/đề có 4 nút: Chỉnh sửa, Nhân bản, Xóa (có xác nhận), Thêm nội dung (chèn phân loại/bài/đề ngay sau).
  - Nút cuối trang: Xóa, Lưu nháp, Trở về, Xem trước, **Xuất bản** (hộp xác nhận: sau khi xuất bản học viên sẽ thấy và học được môn).
- **Tạo bài học** (màn hình toàn trang): Tên bài học, Mô tả ngắn (≤200 ký tự), **Nội dung học** chọn 1 trong 5 loại:

  | Loại | Thiết lập | Mã `contentType` (API) |
  |---|---|---|
  | Video | Nhập liên kết (ví dụ YouTube, có xem trước) hoặc Tải lên từ máy | 1 |
  | File PDF | Tải file (tối đa 100MB) | 2 |
  | Trình soạn thảo | Soạn nội dung rich text | 3 |
  | Powerpoint | Tải file (tối đa 100MB) | — |
  | File âm thanh | Ảnh nền\* (.jpeg/.png 1600×900) và file .mp3/.wav\* (≤100MB) | 5 |

  - Không có loại SCORM hay liên kết web tổng quát.
  - Mỗi bài chỉ có 1 loại nội dung. Đổi loại sẽ hỏi "dữ liệu đã thiết lập của nội dung học hiện tại sẽ bị xóa".
  - Thời lượng học (phút) và công tắc **Thời gian tối thiểu để hoàn thành bài học**.
  - **Bài tập** trong bài học: Thêm câu hỏi thủ công (Trắc nghiệm, Đúng/Sai, Điền từ, Ghép đôi, Tự luận/Nêu cảm nghĩ) hoặc Thêm câu hỏi từ Excel.
  - Nút: Hủy, Lưu nháp, Tạo bài học.
  - Với bài Video dạng link, thời lượng gửi lên là 10 phút dù đã nhập 1 (suy luận: hệ thống tự lấy theo độ dài video).
- **Đề thi trong môn** (Thêm đề thi): tạo trực tiếp trong môn, không chọn từ ngân hàng đề. Gồm tên, mô tả, thời gian làm bài, chia điểm tự động, cấu hình thi lại / xem kết quả / chống gian lận như mục 7.6. **Không có Mã đề, Điểm đạt và câu Tự luận** (chỉ có Trắc nghiệm, Trắc nghiệm nhiều đáp án, Đúng/Sai, Điền từ, Ghép đôi, Excel, phân đoạn, nhóm ngẫu nhiên). Điểm đạt lấy theo "Điểm tối thiểu để hoàn thành môn học". Có **Xem trước** (đáp án đúng tô xanh).
- **Phiên bản:**
  - Với môn đã xuất bản, bấm **Chỉnh sửa nội dung** sẽ mở `/lnd/edit/:id?tab=2`, danh sách hiện nhãn **Có bản nháp** ngay khi lưu. Nút cuối trang là Trở về, Lưu nháp, **Xóa bản nháp**, **Tạo phiên bản mới**.
  - Hộp **Xác nhận tạo phiên bản mới** gồm: ghi chú phiên bản (bắt buộc), tuỳ chọn "Gửi thông báo & tạo lượt học cập nhật kiến thức đến học viên đã đạt", tuỳ chọn "Cập nhật phiên bản mới nhất đến các học viên ĐANG học môn này (lượt học đang học sẽ bị xóa và thay bằng lượt học mới)". Mặc định, các điều chỉnh chỉ áp dụng cho lượt học phát sinh sau đó.
  - Đã kiểm chứng: lượt học tạo trên phiên bản 1 vẫn giữ nội dung phiên bản 1 (không có bài mới thêm ở phiên bản 2).
  - Cột "Phiên bản mới nhất" hiển thị bằng ngày giờ xuất bản.
- **Trang chi tiết môn**, menu `⋯`: Sao chép liên kết môn học, **Xem lịch sử phiên bản** (ngày xuất bản, người xuất bản, ghi chú), Nhân bản môn học, **Xóa môn học**. Môn đã phát sinh lượt học hoặc nằm trong lớp thì **không xoá được** (hệ thống gợi ý chuyển trạng thái). Công tắc **Trạng thái: Hiển thị/Ẩn** nằm dưới ảnh đại diện, có hộp xác nhận "Xác nhận Ẩn môn học".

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

### 7.3 Quản lý lộ trình học (`/lnd/learning-path/manager`)
- Tab: Tất cả, Nháp, Đang sử dụng, Ngưng sử dụng.
- Cột: Lộ trình, Người phụ trách, Trạng thái, Số môn học, Cập nhật lần cuối, Ngày tạo.
- **Tạo lộ trình** (`/lnd/learning-path/create`) qua 3 bước:
  1. **Thiết lập chung:**
     - Ảnh bìa\* (JPG/PNG tối đa 5MB, khuyến nghị 1280×720), Tên lộ trình\* (tối đa 120 ký tự), Người phụ trách\*, Mô tả.
     - **Hoàn thành lộ trình:** Thời hạn hoàn thành\* (số ngày, tính từ ngày học viên được thêm vào) và tuỳ chọn "Cho phép hoàn thành sau thời hạn". Nếu tắt, học viên hết hạn chuyển sang "Không hoàn thành". Nếu bật, học viên vẫn học tiếp và được ghi nhận hoàn thành trễ hạn.
     - **Chứng nhận:** tự động cấp khi hoàn thành tất cả môn bắt buộc, kể cả trễ hạn.
     - **Nhắc nhở:** gửi lúc 8:00 sáng. Nhắc vào ngày hết hạn luôn được gửi; chỉ chọn người nhận (Học viên, Quản lý trực tiếp, Người nhận khác). Có thể thêm tối đa 5 lần nhắc trước hạn.
  2. **Xây dựng lộ trình:** chia giai đoạn, chọn môn bắt buộc hoặc tự chọn, đặt khoảng thời gian đề xuất.
  3. **Thiết lập tự động:** tự thêm học viên, ví dụ khi nhân viên đảm nhận một vị trí.
- **Chi tiết lộ trình** (`/lnd/learning-path/manager/:id`):
  - Số liệu: Học viên, Đang trong lộ trình, Hoàn thành, Không hoàn thành, Tỷ lệ hoàn thành.
  - Tab: Tổng quan, Nội dung lộ trình, Học viên.
  - **Dòng thời gian đề xuất** (môn theo khoảng ngày, bắt buộc, tự chọn hoặc vượt thời hạn).
  - **Lịch sử phiên bản** kèm lý do cập nhật và số học viên theo từng phiên bản. Học viên giữ phiên bản tại thời điểm được thêm vào.
  - Tuỳ chọn "Không thêm lại nhân viên đã được gán lộ trình này trước đó".

### 7.4 Quản lý lượt học (`/lnd/manager/learning_turn`)
- Tab theo trạng thái lượt học. Có các nút **Xuất dữ liệu** và **Tạo lượt học**.
- Cột: Môn học, Hình thức học, Học viên, TG bắt đầu học, TG hoàn thành, Điểm TB, Kết quả, Lớp học, Giảng viên, **Là lượt học cuối**, Trạng thái. Staging có khoảng 2.700 lượt.
- **Tạo lượt học** (popup): Môn học\*, Học viên\* (chọn nhiều, tìm theo mã nhân viên), Thời hạn học (số) + Đơn vị (Ngày…), và tuỳ chọn "Vẫn tạo lượt học mới dù học viên đã đạt môn học" (API `learning_turn/custom`, cờ `isComplete`). Hệ thống không tạo lượt học mới cho học viên đang học môn đó.
- Đã thử bật tuỳ chọn "Vẫn tạo…" cho học viên đã đạt: API trả về thành công (`data: 1`) nhưng không thấy lượt học mới ở Quản lý lượt học và Lượt học của tôi (xem mục 11).

### 7.5 Quản lý chứng nhận (`/lnd/certificate`)
- Cột: Tên chứng nhận, Phân loại, Các môn học/đề thi cần đạt, Người cập nhật, Ngày cập nhật, Trạng thái (Đang sử dụng hoặc Ngưng sử dụng).
- **Thêm chứng nhận** (panel bên phải): Tên\*, **Chứng nhận dành cho\*** (Môn học, Kỳ thi hoặc Lộ trình học), Các môn học cần đạt\*, Phân loại, Mô tả\*, công tắc Đang hoạt động (mặc định bật), **Mẫu chứng nhận** (có nút Chỉnh sửa, mẫu lưu dạng canvas).
- Cột cuối của mỗi dòng có menu **Xóa** (hỏi xác nhận). Đã xoá được chứng nhận AITEST.
- **Không cấp hồi tố:** học viên đã đạt môn trước khi tạo chứng nhận thì không được cấp. Báo cáo chứng nhận ghi Đã đạt 0 và "Nhân viên có thể đạt ở thời điểm hiện tại" là 0 với môn chưa có đối tượng cần học.

### 7.6 Quản lý đề thi (`/lnd/exam/manager`)
- Cột: Mã, Tên, Thời gian làm bài (phút), Người phụ trách, Ngày tạo, Cập nhật lần cuối.
- **Tạo đề thi** (popup lớn):
  - Mã đề thi\*, Điểm đạt\* (/100), Thời gian làm bài, Người phụ trách\*.
  - Có **Chia điểm tự động** và bộ đếm số câu hỏi và điểm đã thiết lập (x/100).
  - Nội dung thi: **Thêm phân đoạn**, **Thêm câu hỏi**, **Thêm nhóm câu hỏi ngẫu nhiên**.
  - **Loại câu hỏi:** Trắc nghiệm, Trắc nghiệm nhiều đáp án, Đúng/Sai, Tự luận, Điền từ, Ghép đôi (có đáp án nhiễu). Có thể **thêm câu hỏi từ Excel**.
  - Cấu hình: **Cho phép thi lại** (điểm thi lại, số lần thi lại tối đa), **Cho phép xem kết quả sau khi thi**, **Chế độ chống gian lận**.
  - Nút: Xem trước, Tạo đề thi (có hộp xác nhận "Bạn có muốn tạo đề thi này?"). Xem đề đã có thì có nút "Chỉnh sửa". **Không có nút xoá đề thi** trên giao diện.
- Chi tiết đã kiểm chứng khi tạo đề AITEST:
  - Thanh công cụ bên phải có nút thêm nhanh từng loại câu hỏi.
  - Câu **Tự luận** chỉ có ở đề thi tạo tại Quản lý đề thi (đề trong môn học không có). Tuỳ chọn: "Cho phép học viên đính kèm file".
  - **Trắc nghiệm nhiều đáp án:** checkbox Đáp án đúng, được chọn nhiều hơn 1.
  - **Trắc nghiệm** và **Đúng/Sai:** radio Đáp án đúng. Có tuỳ chọn "Sắp xếp lựa chọn ngẫu nhiên", đính kèm ảnh, nhân bản, xoá câu.
  - **Điền từ:** mỗi đáp án đúng 1 dòng, không phân biệt hoa thường, nút "Thêm đáp án đúng".
  - **Ghép đôi:** các cặp Câu hỏi → Đáp án đúng, nút "Thêm câu hỏi", công tắc "Hiển thị đáp án nhiễu".
  - **Nhóm câu hỏi ngẫu nhiên:** Số lượng câu lấy ngẫu nhiên\*, Điểm trên từng câu\*, Tổng điểm\* (đều phải lớn hơn 0), nút "Thêm câu hỏi trong nhóm này".
  - **Chia điểm tự động:** hộp xác nhận "Tổng điểm tối đa 100, chia đều cho tất cả câu (kể cả tự luận)". Với 6 câu, mỗi câu 16.67 điểm (tổng 100.02).
  - **Cho phép thi lại:** Điểm thi lại\* và Số lần thi lại tối đa\*.
  - **Cho phép xem kết quả:** chọn "Chỉ hiển thị đúng/sai, không hiện đáp án" hoặc "Hiển thị đúng sai và cả đáp án".
  - **Chống gian lận:** hỏi xác nhận khi bật. API gửi `maxOutOfFocusCount: 3` (suy luận: số lần rời màn hình tối đa).
  - **Mã đề thi** bị lọc ký tự: gõ `AITEST-DT-01` thành `AITESTDT01`, dán `ab_12.x` thành `AB 12 X` (tự viết hoa, ký tự đặc biệt bị bỏ hoặc đổi thành khoảng trắng). Đề AITEST được lưu với mã `AITEST DT`. Mã môn học thì vẫn nhận dấu `-`.

### 7.7 Quản lý kỳ thi (`/lnd/exam/test/manager`)
- Tab: Chờ thi, Đang mở thi, Hết thời gian mở thi, Đã kết thúc, Tất cả.
- Cột: Kỳ thi, Đề thi, Nguồn, Thời gian tạo, Thời gian mở thi, Số học viên, Trạng thái.
- **Tạo kỳ thi** (màn hình toàn trang): Đề thi, Tên kỳ thi (tự điền "<tên đề> - <ngày>"), Thời gian mở thi (bật **Mở thi ngay** thì ô Từ thành "Từ lúc kỳ thi được tạo", hoặc chọn Từ/Đến bằng lịch có "Thêm thời gian"), Người phụ trách (mặc định người tạo), Danh sách người thi (Thêm học viên, tìm kiếm, nhập từ file). Học viên chỉ bắt đầu làm bài được trong thời gian mở thi.
- **Ràng buộc:** "Người phụ trách không được tham gia kỳ thi". Vì vậy admin không thể vừa phụ trách vừa thi, và lượt này không tạo được kỳ thi chỉ có admin (xem mục 11).
- **Chi tiết kỳ thi:** thông tin chung (đề, điểm đạt, thời gian, lớp học nguồn) và danh sách người thi gồm giờ vào làm, giờ nộp bài, điểm, kết quả, trạng thái. Có thể thêm học viên.

### 7.8 Quản lý giảng viên (`/lnd/lecturer/list`)
- Cột: Giảng viên, Chuyên môn, Môn phụ trách giảng dạy, Người cập nhật, Ngày cập nhật, Trạng thái. Lọc theo trạng thái.
- Nút **Nhập dữ liệu** để import.
- **Thêm giảng viên:** chọn loại **Giảng viên trong công ty** hoặc **Giảng viên không thuộc công ty**, rồi nhập Chuyên môn, Môn phụ trách giảng dạy, Mô tả (trình độ, kinh nghiệm) và trạng thái hoạt động.

### 7.9 Quản lý danh mục (`/lnd/manager/categories`)
- Cây danh mục (cha và con) với các cột Tên danh mục, **Hiển thị đến đối tượng** (nhân viên, phòng ban…) và các môn thuộc danh mục. Nút "Chỉnh sửa".

### 7.10 Quản lý đánh giá (`/lnd/manager/rating`)
- Cột: Người tạo, Thời gian tạo, Số sao, Nội dung, Loại (Đánh giá môn học hoặc giảng viên), Đối tượng được đánh giá. Hỗ trợ đánh giá **ẩn danh**. Tìm theo nội dung.

### 7.11 Quản lý banner (`/lnd/banner`)
- Danh sách môn nổi bật hiện trên Tổng quan của học viên, theo thứ tự ưu tiên. Cột: Thứ tự, Môn học, Ảnh banner, Trạng thái.
- **Tạo banner:** chọn môn học, nhập câu chủ đề (tối đa 120 ký tự), chọn ảnh (tối thiểu 896×341px), bật hoặc tắt "Hiển thị banner ở tổng quan", có nút Xem trước.

---

## 8. Báo cáo

| Báo cáo | Nội dung |
|---|---|
| **Tổng quan** (`/report/overview`) | Lọc theo Tuần, Tháng, Quý, Năm hoặc Giai đoạn. Chỉ số: Lượt học mới, Môn học mới, Lớp học mới. Biểu đồ số lượt học theo thời gian (Tạo mới, Đạt, Không đạt). Đánh giá môn học và giảng viên. Top 10 học viên chăm học. Top 10 môn được học nhiều nhất (đã kiểm chứng: môn AITEST hiện ngay với 1 lượt học, đánh giá 4). |
| **Học viên** (`/report/student`) | Theo từng nhân viên: đơn vị, môn được gán, tổng thời gian học, số môn chưa học, đang học, đã hoàn thành, không đạt. Có Xuất dữ liệu. |
| **Giảng viên** (`/report/lecture`) | Chuyên môn, số lớp giảng dạy, tổng giờ dạy, số lượt học viên, đánh giá trung bình, ngày phát sinh lớp cuối, trạng thái. |
| **Môn học** (`/report/subject`) | Người phụ trách, trạng thái, ngày tạo và cập nhật, số lượt học phát sinh, **tỉ lệ đạt**, đánh giá trung bình, ngày tạo lượt học cuối. |
| **Chứng nhận** (`/report/certificate`) | Phân loại, môn cần đạt, số nhân viên có thể đạt hiện tại, Đã đạt (%) và Chưa đạt (%). |
| **Người hướng dẫn** (`/report/mentor`) | Trên staging trang **hiển thị trống**, không có nội dung. Kiểm tra lại ngày 05/12/2026 vẫn trống (xem mục 11). |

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

> Nhận xét: quyền có **"Báo cáo lộ trình học"** nhưng menu Báo cáo không có trang báo cáo lộ trình học.

---

## 10. Thiết lập

| Trang | Nội dung |
|---|---|
| **Cấu hình chung** (`/system/setting`) | **Thông báo cho Quản lý trực tiếp** về việc cấp hoặc thu hồi chứng nhận, lịch học và lịch thi của nhân viên trực thuộc. **Thông báo tự động cho Học viên**: nhắc hoàn thành môn tự học, số ngày nhắc trước khi kết thúc thử việc. **Trang mặc định trên app di động**: Tổng quan hoặc Danh mục môn học. **Mẫu ghi chú của giảng viên** (Vắng không lý do, Trễ không lý do, Trễ có lý do, Thay đổi lịch học…), có nút "Thêm mẫu ghi chú". |
| **Nhóm môn học** (`/setting/subject`) | Danh sách và thêm nhóm môn (tên, người cập nhật, ngày cập nhật). |
| **Phân loại chứng nhận** (`/setting/certificate`) | Danh sách và thêm phân loại chứng nhận. |
| **Cấu hình phòng học** (`/setting/location-class`) | Tạo phòng học: Tên\*, Địa chỉ\*, Tài nguyên liên kết, **IP wifi** (có thể dùng để điểm danh tại chỗ), trạng thái Sử dụng. |
| **Tự động hoá** (`/auto-create-learning-turn`) | Tự động **tạo lượt học** cho một môn mục tiêu khi thoả điều kiện: (1) **Khi nhân viên bắt đầu làm việc**, áp dụng cho nhân viên mới, kích hoạt ngay hoặc sau N ngày; (2) **Khi đảm nhận vị trí công việc cụ thể**, bao gồm khi chuyển vị trí; (3) **Khi hoàn thành môn học chỉ định**. Có nút "Xem nhật ký sinh lượt". |

---

## 11. Ghi nhận và điểm cần lưu ý khi test

1. **Báo cáo người hướng dẫn** (`/lnd/report/mentor`): trang trống, không có tiêu đề hay nội dung, dù có trong menu và có quyền tương ứng. Kiểm tra lại ngày 05/12/2026: **vẫn trống**.
2. **Người hướng dẫn, tab Tổng quan:** hiện "Chức năng đang phát triển".
3. Quyền **"Báo cáo lộ trình học"** có trong phân quyền nhưng menu Báo cáo không có trang này.
4. **Báo cáo chứng nhận:** tỉ lệ "Đã đạt" có giá trị vượt 100% (ví dụ 4 trên 3 người là 133%, 12 trên 1 là 1200%), vì số đã đạt lớn hơn số "nhân viên có thể đạt ở thời điểm hiện tại". Cần làm rõ công thức hoặc báo lỗi.
   - Kiểm tra với dữ liệu AITEST ngày 05/12/2026: chứng nhận mới tạo ghi 0 có thể đạt, 0 đã đạt, nên **chưa tái hiện được** trường hợp >100%.
   - Thêm một điểm lệch: có dòng "3 đã đạt (0%)" trong khi số có thể đạt là 946 (suy luận: làm tròn xuống 0%).
5. **Phiên bản môn học: đã kiểm chứng.**
   - Sửa nội dung môn đã xuất bản tạo nhãn "Có bản nháp". Tạo phiên bản mới bắt buộc ghi chú.
   - Lượt học cũ giữ nguyên phiên bản cũ, trừ khi chọn "Cập nhật phiên bản mới nhất đến học viên ĐANG học". Lựa chọn này **xoá lượt học đang học và thay bằng lượt mới**, cần test kỹ mất tiến độ.
6. Quy tắc trùng lượt học khác nhau giữa hai nơi:
   - *Tạo lượt học* (admin) có tuỳ chọn tạo lại dù học viên đã đạt.
   - *Chỉ định học* (quản lý trực tiếp) không tạo cho học viên đang học **hoặc đã hoàn thành**.
7. **[Lỗi] Bài học PDF không hiển thị** cho học viên: trình xem pdf.js hiện "0 of 0" và trang xám. URL file truyền vào viewer bị cắt mất tham số ký (`l=…&verify=…`), chỉ còn `?t=300`. Gọi trực tiếp URL đó trả về **HTTP 403**. Học viên vẫn bấm "Hoàn thành bài học" được dù không xem được nội dung.
8. **[Lỗi/UX] Bài học rỗng được tạo ngầm:** trong form Tạo bài học, chỉ cần bấm sang tab **File âm thanh** là hệ thống gọi `lesson/add` tạo một bài nháp không tên (có ảnh nền mặc định). Đóng form thì bài "Tên bài học" (viền đỏ) vẫn nằm trong môn và phải xoá tay.
9. **Tự lưu nháp môn học:** chỉ cần nhập Mã và Tên ở `/lnd/create` là môn nháp đã được tạo trong danh sách, kể cả khi người dùng chưa bấm Lưu nháp. Người dùng bỏ dở sẽ để lại môn nháp rác.
10. **Nộp bài không hỏi xác nhận:** bấm "Nộp bài" là nộp ngay, không có hộp xác nhận. Dễ nộp nhầm khi còn câu chưa làm.
11. **Thi lại ghi đè kết quả:** lượt học đã "Đã hoàn thành / Không đạt" được chuyển thành "Đạt" khi thi lại đạt (cùng một lượt học). Báo cáo tỉ lệ đạt có thể thay đổi ngược thời gian, cần lưu ý khi đối soát.
12. **"Vẫn tạo lượt học mới dù học viên đã đạt"** (Quản lý lượt học): API trả thành công (`data: 1`) nhưng không thấy lượt học mới sau vài phút. Cần kiểm tra lại (có thể xử lý bất đồng bộ hoặc lỗi).
13. **Kỳ thi:** người phụ trách không được là người thi. Không xoá được người phụ trách mặc định (là người tạo) trên form. Muốn tự thi thử phải đổi người phụ trách sang người khác.
14. **Mã đề thi** tự lọc ký tự đặc biệt (`-`, `_`, `.`) và viết hoa, khác với Mã môn học (cho phép `-`). Dán chuỗi thì ký tự đặc biệt thành khoảng trắng, nên có thể lưu ra mã khác ý người nhập (ví dụ `AITEST DT`).
15. **Chia điểm tự động** với số câu không chia hết cho 100 cho tổng 100.02 điểm (6 × 16.67).
16. **Chứng nhận không cấp hồi tố** cho người đã đạt môn trước khi tạo chứng nhận (đã kiểm chứng). Cần xác nhận đây là thiết kế.
17. Sau khi bấm "Hoàn thành bài học", URL tự chuyển sang bài kế tiếp với tham số `isManagerView=true`, dù đang ở góc nhìn học viên (suy luận: tham số sai, chưa thấy ảnh hưởng trên giao diện).
18. Đánh giá môn học gửi kèm `subjectId` là **ID phiên bản** môn (không phải ID môn gốc). Suy luận: điểm đánh giá có thể bị tách theo phiên bản.
19. Đề thi **không có chức năng xoá** trên giao diện. Môn học đã có lượt học **không xoá được**, chỉ ẩn được.

---

## 12. Dữ liệu test đã tạo

Tạo ngày 05/12/2026 trên staging, tài khoản admin (vừa là người phụ trách vừa là học viên).

| Loại | Tên/Mã | ID | Trạng thái cuối | Ghi chú |
|---|---|---|---|---|
| Môn học (Tự học) | AITEST-MH-01 – AITEST Môn học 01 | `6b137828d353dd20cdacd8d9` | **Ẩn**, 2 phiên bản (09:45 và 09:51 ngày 05/12) | Không xoá được vì đã có lượt học. Phiên bản 1 gồm Bài 1 Văn bản, Bài 2 PDF, đề "AITEST Đề trong môn 01" (2 câu, thi lại 2 lần). Phiên bản 2 thêm Bài 3 Video link. Điểm tối thiểu 50. |
| Phiên bản môn (v1) | 05/12/2026 09:45 | `6b137ab2d353dd20cdacd929` | Đã xuất bản | Lượt học admin gắn với phiên bản này |
| Bài học rỗng (sinh ngầm) | "Tên bài học" | `6b137909d353dd20cdacd8f7` | **Đã xoá** | Do lỗi ở mục 11.8 |
| Lượt học | AITEST Môn học 01 – admin | `6b137ba57765e72de23ea4ad` | Đã hoàn thành, **Đạt 100** | Lần thi 1 được 0 điểm, thi lại được 100 |
| Lượt học (tạo lại dù đã đạt) | AITEST Môn học 01 – admin | — | Không thấy được tạo | Gửi 2 lần, API báo thành công (mục 11.12) |
| Đánh giá môn học | 4 sao, "AITEST đánh giá thử nghiệm" | — | Còn | Hiện ở Quản lý đánh giá. Không xoá |
| Đề thi (Quản lý đề thi) | AITEST Đề thi 01, mã lưu là `AITEST DT` | — | Còn | Không có nút xoá. 6 câu (nhiều đáp án, trắc nghiệm, đúng/sai, tự luận, điền từ, ghép đôi), điểm đạt 50, 10 phút, thi lại 1 lần, bật chống gian lận. Chưa dùng trong kỳ thi nào |
| Chứng nhận | AITEST Chứng nhận 01 (yêu cầu AITEST Môn học 01) | `6b138317d353dd20cdacda0a` | **Đã xoá** | Không được cấp cho admin (đạt trước khi tạo chứng nhận) |
| Kỳ thi | AITEST Kỳ thi 01 | — | **Không tạo** | Bị chặn vì người phụ trách không được là người thi |

Chưa làm trong lượt này: lớp học (Cần mở lớp), điểm danh, lộ trình học, chấm tự luận của giảng viên, thi trong kỳ thi độc lập (cần một người phụ trách khác admin).
