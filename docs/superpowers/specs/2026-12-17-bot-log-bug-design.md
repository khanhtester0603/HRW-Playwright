# Thiết kế: BOT log bug vào task function

Ngày: 17/12/2026 · Trạng thái: đã duyệt ngày 17/12/2026

## 1. Mục đích

Sau mỗi round test, QC không phải nhập tay từng bug. BOT gom kết quả chạy Playwright, viết bug report dạng markdown. QC đọc, sửa, đánh dấu bug nào được log. Sau khi QC xác nhận, BOT đăng nhập bằng tài khoản riêng và tạo mỗi bug thành một **task con** trong task **[QC]** của **task function** mà QC đưa link trong prompt giao việc.

Task function đổi theo từng đợt, nên link luôn là tham số đầu vào, không lưu cố định trong code.

## 2. Mục tiêu / Không làm / Thất bại dù chạy được

**Mục tiêu**
- Một lệnh tạo bug report markdown từ một lần chạy test, có ảnh theo từng bước.
- Một lệnh log bug: mặc định chạy thử và lưu kế hoạch cục bộ, chỉ ghi lên Task khi có cờ xác nhận và mã kế hoạch QC đã duyệt.
- Chạy được trên staging (`zuizui.io`) và production (`haraworks.vn`, org DEMO).
- Chạy lại không tạo trùng.

**Không làm**
- Không dùng `POST /api/internal/tasks`: API này không gắn task con vào task có sẵn và `follower_Ids` đang lỗi.
- Không tự quyết bug nào là thật: QC luôn là người xác nhận cuối.
- Không đổi trạng thái, không đóng hay xoá task do người khác tạo.

**Thất bại dù chạy được** (anti-goals)
- Tạo bug lên production khi QC chưa xác nhận.
- Tạo trùng bug khi chạy lại.
- Log bug vào nhầm task function, nhầm người thực hiện hoặc người duyệt.
- Lộ mật khẩu, cookie hoặc token trong report, log hay ảnh.
- Dựa vào lỗi phân quyền đã biết (user không xem được task nhưng vẫn ghi được qua API). BOT phải là thành viên thật của dự án.

## 3. Ràng buộc đã biết

- Trên app Task, đăng nhập là phiên cookie. Mọi API đi qua BFF `/call/ta_api/...`. GraphQL ở `/call/ta_api/graphql`; một số API REST cần query `_hid` lấy từ request của trang.
- Đã kiểm chứng trên staging: `createTask(task:{parent_Id, project_Id, name, content, assignTo_Id, priority, plan_Start_At, plan_End_At}, project_Id)` tạo task con đúng chỗ; `setApproverUserOfTask(id, approverId)` gán người duyệt; `deleteTask(id, reason, noteReason)` xoá mềm (`is_Deleted`).
- `getSubTaskById(id, is_get_all:true)` trả danh sách task con (id, name).
- Task tạo qua API có `assignToEntity = null`, nên ô "Đ.TƯỢNG T.HIỆN" trên UI trống dù `assignTo` đúng. Task tạo tay trên staging cũng bị vậy. Đây là giới hạn hiện có của hệ thống, ghi nhận nhưng không xử lý trong phạm vi này.
- Production: đăng nhập `haraworks.vn` qua `id.hrws.cloud`, có bước nhập mã tổ chức và có thể gặp Cloudflare (`environments/production/pages/login-page.js`). Origin Task đã được QC xác nhận ở mục 7.
- Playwright hiện chỉ chụp ảnh khi fail (`playwright.config.js`). Test chia bước bằng `test.step` và có annotation `checklist(...)`.
- Thư mục `test-results/` bị Git bỏ qua, mỗi lần chạy sẽ bị ghi đè.

## 4. Các phương án đã cân nhắc

| | Phương án | Đánh đổi |
|---|---|---|
| **1 (đã chọn)** | Đăng nhập bằng trình duyệt, tạo task qua API GraphQL của chính app | Nhanh, ổn định khi giao diện đổi, dễ chống trùng, chạy với đúng quyền của BOT. Rủi ro: API không có tài liệu, dev đổi API thì phải sửa script |
| 2 | Thao tác hoàn toàn trên UI | Giống người làm, chèn ảnh chắc chắn được; nhưng chậm, dễ hỏng, khó chống trùng |
| 3 | Kết hợp: API để tạo, UI để chèn ảnh | Chỉ đáng làm nếu API không chèn được ảnh; phức tạp gấp đôi |

QC chọn phương án 1 (17/12/2026). Nếu không chèn được ảnh vào mô tả qua API thì đưa ảnh vào "File đính kèm", đánh số theo bước; không chuyển sang phương án 3 khi chưa được yêu cầu.

## 5. Luồng sử dụng

```
1. Chạy test trên terminal hoặc Platform, bật HRW_STEP_SHOTS=1 nếu cần ảnh từng bước.
2. npm run bug:report -- --run <thư mục kết quả> [--env staging|production]
      → tạo .bug-reports/<runId>/report.md + ảnh
3. QC mở report.md, sửa nội dung, đánh dấu [x] ở bug muốn log
4. Giao việc cho BOT kèm link task function
   npm run bug:log -- --report .bug-reports/<runId>/report.md --parent <link task function>
      → in bảng dự kiến, lưu plan.json cục bộ và in mã SHA-256 của kế hoạch
5. QC duyệt đúng mã kế hoạch → chạy lại lệnh bước 4 kèm --yes --plan <mã đã duyệt>
      → kiểm tra lại kế hoạch, tạo task, cập nhật state.json và report.md
```

## 6. Thiết kế chi tiết

### 6.1 Chụp ảnh theo bước

- Mở rộng `fixtures/platform-test.js` cho cả chế độ thường và `HRW_KEEP_BROWSER=1`. Dùng helper `stepWithShot(page, title, fn, { role })` bọc `test.step` cấp ngoài cùng. Chuyển các bước cần thu thập sang helper, truyền đúng Page của người thao tác, kể cả phiên riêng từ `openTestSession`. Không suy đoán từ tab cuối hay mặc định dùng page đầu tiên.
- Khi bắt lỗi, lấy URL ngay trước khi chuyển trang hoặc đóng phiên, rồi ném lại lỗi gốc. Trong `finally`, đính kèm JSON qua `testInfo.attach` gồm project, testId, retry, stepIndex, stepTitle, role, URL đã lọc, kết quả và tên ảnh nếu có. Chỉ chụp PNG khi `HRW_STEP_SHOTS=1`, kể cả bước lỗi. Dùng tên theo số bước trong từng lần thử. Giới hạn thời gian chụp, lỗi thu thập không thay đổi kết quả test.
- Report lấy bước đã chạy từ JSON reporter và ghép bằng metadata của lần thử cuối. Nếu test cũ, timeout hoặc trang đã đóng khiến thiếu dữ liệu, ghi rõ phần thiếu để QC bổ sung. Không dùng URL của phiên khác hoặc coi checklist dự kiến là bằng chứng đã chạy.
- Dùng chung `sanitize()` trước khi lưu metadata, xuất report, ghi log, lưu lỗi hoặc gửi nội dung lên Task. Chỉ giữ origin và path an toàn của URL, lọc đoạn chứa bí mật, bỏ userinfo, query và fragment. Lọc mật khẩu, cookie, Authorization, token, `_hid`, dữ liệu cá nhân nhạy cảm cả trong assertion, call log và nội dung QC sửa. Bỏ đoạn không thể lọc an toàn, không ghi response thô.
- Kiểm tra URL và DOM để bỏ qua màn hình đăng nhập, xác minh và khôi phục tài khoản, kể cả khi bước fail. Mask trường bí mật kể cả khi hiện mật khẩu và vùng dữ liệu cá nhân. Nếu không đảm bảo che được thì bỏ ảnh. Chỉ dùng ảnh đã qua quy trình này, loại ảnh fail tự động của Playwright khỏi đầu vào BOT. QC xem ảnh trước khi chọn bug.

### 6.2 Thông tin bug khai trong test

Mỗi test có thể khai thêm annotation để report đủ thông tin (bổ sung vào `fixtures/checklist.js`):

| Annotation | Ví dụ | Dùng cho |
|---|---|---|
| `case` | `DEPL-E16` | Mã case duy nhất trong project; dùng trong tên task và để chống trùng |
| `expected` | `Hệ thống chặn, báo không có quyền` | Kết quả mong đợi |
| `severity` | `Critical` / `High` / `Major` / `Minor` | Mức độ nghiêm trọng (thang giống `docs/DEPL/bug-report-...md`) |
| `data` | `NV: HRW00946 · JOB-AITEST-1 · DP-AITEST-1` | Data test |

Thiếu trường mô tả thì để `<!-- QC điền -->`. Thiếu `case` thì dùng khoá tự sinh ở mục 7b. Bug được chọn phải có tiêu đề và severity hợp lệ trước khi lập kế hoạch.

### 6.3 Bug report markdown

Lưu tại `.bug-reports/<runId>/report.md`, ảnh tại `.bug-reports/<runId>/img/`. Thêm `.bug-reports/` vào `.gitignore`, vì ảnh có thể chứa dữ liệu thật của production.

Mỗi test đủ điều kiện ở mục 7b tạo một mục bug. Mỗi run và project có thư mục riêng, dùng runId có thành phần project. Cả terminal và Platform đều đọc JSON reporter của lần chạy và các attachment tương ứng. Sao chép ngay ảnh hợp lệ vào thư mục report trước khi kết quả nguồn bị ghi đè.

| File | Vai trò |
|---|---|
| `manifest.json` | Metadata đã lọc của lần chạy, ánh xạ test với bug-key và ảnh gốc được phép dùng |
| `report.md` | Nội dung QC sửa, checkbox và trạng thái hiển thị |
| `img/` | Ảnh theo từng bug và bước |
| `plan.json` | Kế hoạch của lần chạy thử gần nhất |
| `state.json` | Trạng thái thực thi chính theo origin, tổ chức, ID task [QC] và bug-key |

Ghi file qua file tạm rồi đổi tên nguyên tử. Khi tạo lại cùng report, giữ nội dung QC sửa, checkbox, ảnh và trạng thái, chỉ thêm mục mới. Nếu nguồn khác nhưng trùng runId thì dừng. Khi state hỏng hoặc mất sau khi đã ghi, dừng để đối soát. Không suy ra quyền tạo lại từ dòng trạng thái Markdown.

Mẫu một bug

```markdown
## [ ] BUG-01 · DEPL-E16 · Người duyệt vòng 1 ban hành thẳng chương trình
<!-- bug-key: DEPL-E16 -->
Mức độ nghiêm trọng: Critical

### Mô tả lỗi
<tiêu đề test + thông báo lỗi rút gọn>

### URL
https://... (URL trang lúc fail)

### Các bước tái hiện lỗi
1. <tên bước 1>
   ![](img/BUG-01-step-1.png)
2. ...

### Kết quả mong đợi
<annotation expected>

### Kết quả thực tế
<thông báo lỗi của assertion>

### Data test
<annotation data>

Trạng thái log: chưa log
```

- QC chọn bằng `[x]` và sửa nội dung mô tả. Giữ nguyên bug-key, cấu trúc mục và thông tin nguồn. Đối chiếu với manifest, từ chối key lạ, thiếu hoặc trùng. Chỉ nhận ảnh thuộc manifest của bug và có đường dẫn thực nằm trong `img/`.
- Đầu report ghi môi trường test, project, runId, thời gian, tổng pass/fail và đích log nếu đã có. Trạng thái hiển thị lấy từ state, không dùng để quyết định ghi.

### 6.4 Log bug

#### 6.4.1 Xác định đích và quyền

1. Đọc các bug được chọn theo mục 6.3. Không có bug được chọn thì thoát trước khi đăng nhập. Chỉ nhận HTTPS với đúng hai origin ở bước 2 và hai mẫu path ở mục 7. Từ chối URL có thông tin đăng nhập hoặc cổng lạ.
2. Đăng nhập bằng role `bot` của **môi trường chứa task function**: `ZUIZUI_BOT_*` khi link là `tasks.zuizui.io`, `HARAWORKS_BOT_*` khi link là `tasks.haraworks.vn`. Origin lạ thì dừng. Môi trường log bug **được phép khác** môi trường chạy test (ví dụ test trên staging nhưng log vào task function trên production); bảng chạy thử hiển thị rõ cả hai. Trong giai đoạn chạy thử, role `bot` của production trỏ tạm tới tài khoản `admin` org DEMO (khai báo `HARAWORKS_BOT_*` bằng chính tài khoản đó trong `.env.haraworks.local`).
   - **Xác minh thủ công:** production có bước Cloudflare "Thực hiện xác minh bảo mật" ở `id.hrws.cloud`, trình duyệt tự động không qua được. BOT mở **trình duyệt có giao diện**, tự điền mã tổ chức, tên đăng nhập và mật khẩu; khi gặp trang xác minh thì in thông báo "Cần xác minh thủ công trên cửa sổ trình duyệt" và chờ tối đa 5 phút để QC tự bấm xác minh. Quá thời gian thì dừng, không ghi gì. BOT không tìm cách tự vượt qua bước này.
   - Lưu storageState ngoài repo trong thư mục tạm riêng quyền 700, file quyền 600, tách theo môi trường, tổ chức và user ID. Kiểm tra lại danh tính mỗi lần dùng, hết hạn thì đăng nhập lại. Sai tài khoản hoặc tổ chức thì dừng. `--logout` xoá phiên tương ứng.
3. Cấu hình trước ID tài khoản BOT và tổ chức dự kiến, production thử nghiệm chỉ cho phép DEMO. Đọc danh tính từ phiên hiện hành, đối chiếu ID kể cả khi dùng admin tạm. Mở UI đúng task, xác nhận tải thành công và đọc được task cùng ID qua API. Đối chiếu projectId trong link nếu có. Xác nhận user ID nằm trong danh sách thành viên project. Thiếu bằng chứng, redirect sai đích hoặc không có quyền thì dừng.
4. Đọc đầy đủ task con còn hiệu lực. Phải có đúng một task bắt đầu bằng `[QC]` và một task bắt đầu bằng `[DEV]`, cùng project và đúng parent. Lấy ID người thực hiện từ assignTo của [DEV], ID người duyệt từ assignTo của [QC]. Thiếu hoặc không xác định được user thì dừng.

#### 6.4.2 Chạy thử và xác nhận

- Mặc định chỉ đọc trên hệ thống Task. Đối chiếu state và danh sách con theo mục 7b. In môi trường test và log, org, BOT, project, link task function, [QC], [DEV], tên và ID hai người phụ trách. Mỗi dòng bug ghi key, tiêu đề, severity, số ảnh, hành động tạo mới, tái phát, bỏ qua hoặc cần kiểm tra, kèm link và lý do nếu có.
- Lưu vào plan các ID và origin trên, runId, SHA-256 của report và từng ảnh được chọn, danh sách key, nội dung dự kiến đã lọc, priority, hành động, ID và trạng thái task trùng, thời điểm tạo và hết hạn. In SHA-256 của JSON chuẩn hoá. Đề xuất hiệu lực 30 phút. Không lưu bí mật trong plan.
- Chỉ ghi khi có cả `--yes` và `--plan` khớp mã QC đã duyệt. Khoá độc quyền theo origin, org và ID [QC] trong thư mục chung trên máy, giữ đến khi lưu xong kết quả. Trong khoá, kiểm tra hạn, đọc lại đầu vào, quyền và dữ liệu đích, tính lại các trường nghiệp vụ và so với plan. Nếu khác, thiếu plan hoặc có tiến trình đang giữ khoá thì dừng. Không tự duyệt kế hoạch mới. Mỗi plan chỉ dùng cho một lượt ghi, chạy lại phải lập plan mới.
- Trước từng lần tạo, kiểm tra lại quyền, đích, người phụ trách và trùng key. Nếu thay đổi thì dừng phần còn lại. Dùng bản nội dung và ảnh đã kiểm tra hash. Không ghi đè chỉnh sửa Markdown phát sinh trong lúc chạy.

#### 6.4.3 Ghi và phục hồi

1. Ghi bền vững trạng thái `creating` trước khi gửi `createTask`. Dùng project đã xác minh, parent là [QC], tên `[BUG] <tiêu đề>`, mã nằm ở dòng `Mã test case: <bug-key>` đầu mục Mô tả lỗi, nội dung theo mục 6.3, assignTo_Id của [DEV]. Dùng mapping và quy tắc ngày đã kiểm chứng ở mục 8. Nếu API hỗ trợ idempotency key, lưu và dùng cùng mã cho cùng một lần tạo, cấp mã mới cho lần tái phát đã duyệt.
2. Khi nhận ID, lưu ngay ID và link với trạng thái `created`. Nếu timeout, mất kết nối, phản hồi mơ hồ hoặc phát hiện `creating` khi khởi động lại, đọc lại đầy đủ task con để đối soát. So với danh sách trước khi tạo, kiểm tra key, parent, tác giả và mã thao tác nếu có. Chỉ liên kết khi xác định chắc chắn đúng task. Nếu chưa rõ, kể cả chưa thấy task do dữ liệu cập nhật chậm, ghi `unknown`, chặn tạo lại đến khi QC đối soát. Không tự retry createTask. Chỉ lỗi xác định chưa tạo mới được đưa vào kế hoạch thử lại.
3. Gọi `setApproverUserOfTask` với ID người duyệt [QC]. Nếu lỗi, đọc lại và chỉ thử thêm một lần khi xác nhận chưa gán. Tải ảnh theo thứ tự bước, chèn vào mô tả hoặc dùng File đính kèm đánh số nếu không chèn được.
4. Đọc lại project, parent, assignTo, approverEntity, priority, nội dung và ảnh dự kiến. Đúng đủ thì ghi `logged`. Nếu đã có ID nhưng lỗi bước sau, sai dữ liệu hoặc thiếu ảnh dự kiến thì ghi `needs_review` cùng link, bước lỗi và ảnh thiếu. Khi khởi động lại, đối soát cả `created` chưa hoàn tất. Không tạo lại task đang xử lý hoặc cần kiểm tra.
5. Sau mỗi bug, lưu state trước rồi đồng bộ Markdown với trạng thái, link, thời gian và lỗi đã lọc. Nếu cập nhật Markdown lỗi, khôi phục từ state ở lần sau. Lỗi riêng của bug không chặn bug khác. Mất quyền, mất khoá hoặc không lưu được state thì dừng toàn bộ. Cuối lượt in kết quả từng bug và lý do.
6. Luồng log không xoá task. Lệnh riêng `bug:cleanup` chỉ chạy trên staging, kiểm tra đúng [QC], tiền tố [BUG], ID trong state của lượt thử và tác giả là BOT. Mặc định chỉ liệt kê, cần xác nhận riêng để xoá.

### 6.5 Cách chạy thử

- Staging trước: một task function giả có [DEV]/[QC] trên project Test 3, log 2–3 bug, kiểm tra trên UI rồi dọn.
- Production org DEMO: QC cho phép chạy thử bằng tài khoản `admin` org DEMO. Task function chạy thử: `https://tasks.haraworks.vn/task/me/6ad5e2e99f15fd8dc479b174`. Lần đầu chỉ log 1 bug, QC xem trên UI rồi mới log cả report. QC có mặt để xác minh thủ công lúc đăng nhập.

## 7. Quyết định của QC

- Phương án 1 (đăng nhập trình duyệt + API GraphQL của app).
- Link task function đưa trong mỗi prompt giao việc.
- Bug là task con của task [QC]; người thực hiện = user của [DEV], người duyệt = user của [QC].
- Nội dung bug: Mô tả lỗi, URL, Các bước tái hiện kèm ảnh, Kết quả mong đợi, Mức độ nghiêm trọng, Data test.
- BOT tự viết report markdown, QC xác nhận rồi BOT mới log.
- Được chạy thử trên org DEMO, dùng tạm tài khoản `admin` org DEMO cho đến khi có tài khoản BOT riêng.
- Task function thật nằm trên app Task production (`tasks.haraworks.vn`); link dạng `/task/me/<id>` hoặc `/task/project/<projectId>/<id>`, lấy id ở đoạn cuối của path.
- Bước xác minh Cloudflare khi đăng nhập production do QC làm thủ công.

## 7b. Lựa chọn của người thiết kế (QC kiểm tra lại)

- **Thế nào là bug:** test có trạng thái `failed` hoặc `timedOut` ở lần chạy cuối. Không tính `flaky` (fail rồi pass khi retry), `interrupted`, và test đánh dấu `test.fail()`; các test `flaky` được liệt kê riêng ở cuối report để QC xem. Mỗi project Playwright (staging/production) ra một report riêng.
- **Khoá chống trùng** dùng `case` đã chuẩn hoá nếu có. Nếu thiếu, dùng `AUTO-<SHA-256>` của cặp đường dẫn spec tương đối từ gốc repo (dấu /) và fullTitle gồm các describe và tên test, mã hoá thành mảng JSON UTF-8. Không dùng tiêu đề QC sửa. Cấm key chứa xuống dòng hoặc dấu phân cách tên task.
- **So khớp** đọc mã chính xác ở đầu mục Mô tả lỗi của task có tiền tố `[BUG] `. Với task cũ, tách mã giữa `[BUG] ` và ` – `. Đọc hết các trang, bỏ task đã xoá. Có bất kỳ task mở cùng key thì bỏ qua và ghi link, kể cả khi có task đã đóng. Chỉ khi tất cả bản trùng đã đóng hoặc hoàn thành mới đề xuất tạo thêm với hậu tố `(tái phát)` cho lần chạy mới. Không xác định được trạng thái thì chặn key đó.
- **Chạy lại** cùng report đã logged thì bỏ qua dù task đã đóng. Trước khi lập plan và trong khoá ghi, kiểm tra cả state các run trước cho cùng đích và key. Trạng thái chưa rõ hoặc cần kiểm tra luôn chặn tạo mới, kể cả khi đổi report. Giữ các state chưa xử lý cho đến khi QC đối soát và ghi nhận ID task hoặc xác nhận chưa tạo. Khoá cục bộ không ngăn hai máy ghi đồng thời. Khi chưa có bảo đảm chống trùng từ server, chỉ vận hành một máy ghi cho mỗi đích.
- **Platform** dùng biến môi trường để bật ảnh, chưa thêm tuỳ chọn trên giao diện.

## 8. Kiểm chứng trên staging trước khi triển khai ghi

| Hạng mục | Cần xác nhận |
|---|---|
| Danh tính và quyền | Nguồn user ID, org ID và danh sách thành viên project |
| Task con | Phân trang, giới hạn, tác giả, trạng thái đóng, hoàn thành và is_Deleted |
| Tạo task | Hỗ trợ idempotency key, ngày kế hoạch bắt buộc và quy tắc điền ngày |
| Priority | Kiểm tra trên UI giả định Critical→1, High→2, Major→3, Minor→4 |
| Mô tả | Quan sát request lưu trên UI để xác định HTML hay rich text, cách cập nhật và đọc lại |
| Ảnh | API upload, định dạng, dung lượng, liên kết ảnh nội tuyến và file đính kèm, cách kiểm tra sau ghi |

Ghi lại kết quả và các field thực tế trước khi bật chức năng tương ứng. Chưa xác minh được điều kiện bắt buộc thì chặn ghi. Đặt CLI trong `scripts/bug-bot/`, dùng lại `fixtures/role-accounts.js` và trang login hiện có. Chỉ retry có giới hạn với thao tác đọc, các mutation tuân theo mục 6.4.3.

## 9. Tiêu chí nghiệm thu

Dùng test tự động với JSON mẫu của cả hai nguồn và API giả lập. Kiểm tra số lần gọi mutation, payload, state và Markdown sau mỗi tình huống.

| Tình huống | Kết quả bắt buộc |
|---|---|
| Không chọn bug | Không đăng nhập |
| Dry-run, thiếu cờ hoặc sai mã duyệt | Không gọi mutation Task |
| Plan hết hạn, đổi report, ảnh, parent hoặc người phụ trách | Dừng và yêu cầu chạy thử lại |
| Domain lạ, sai user, sai org, thiếu membership, UI trắng hoặc Cloudflare timeout | Không ghi |
| Thiếu hoặc trùng [QC]/[DEV], sai project, thiếu assignTo | Không ghi |
| Hai key E1 và E10, key trùng trong report | So khớp chính xác, từ chối report trùng key |
| Task mở ở trang sau, đồng thời có task đóng | Bỏ qua, trả đúng link task mở |
| Chỉ có task đóng từ run trước hoặc chỉ có task đã xoá | Lần lượt đề xuất tái phát hoặc tạo mới |
| Timeout sau khi server tạo, crash trước khi lưu ID | Đối soát hoặc unknown, không gọi tạo lần hai |
| Hai tiến trình cùng máy, chạy lại report đã log | Tối đa một lần tạo cho mỗi key |
| Gán duyệt lỗi, ảnh nội tuyến lỗi, cả hai cách tải ảnh lỗi | Lần lượt cần QC kiểm tra, dùng file đính kèm, báo thiếu ảnh kèm link |
| Đã lưu state nhưng ghi Markdown lỗi | Phục hồi hiển thị, không tạo lại |
| Tạo lại report đã sửa | Giữ nội dung QC, checkbox, ảnh và state |
| Retry pass, interrupted, test.fail(), timedOut cuối | Chỉ timedOut thông thường được chọn log, flaky liệt kê riêng |
| Nhiều phiên, bước lỗi, ảnh tắt hoặc chụp thất bại | Đúng phiên và URL nếu có, giữ lỗi gốc, ghi rõ bằng chứng thiếu |
| Bí mật giả trong URL, lỗi, form đăng nhập và nội dung QC sửa | Không xuất bí mật vào ảnh BOT, report, log, file trạng thái hay payload |
| Cleanup trên production hoặc task người khác tạo | Từ chối xoá |

## 10. Thứ tự triển khai

1. Kiểm chứng các API ở mục 8 trên staging.
2. Thu thập bằng chứng, tạo report từ terminal và Platform.
3. Kiểm tra quyền, chống trùng, lập và xác nhận kế hoạch.
4. Kiểm thử tự động mục 9 và chạy thử ghi, phục hồi, dọn dữ liệu trên staging theo mục 6.5.
5. Sau khi đạt nghiệm thu staging, thử một bug trên production DEMO theo mục 6.5. Phần còn lại cần kế hoạch mới được QC duyệt sau khi xem UI.
