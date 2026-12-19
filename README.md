# HRW Playwright

Bộ kiểm thử mẫu cho giỏ hàng chạy bằng Chromium trên máy cục bộ.
Các case nằm trong `tests/staging/cart.spec.js` và dùng trang demo tại `fixtures/cart.html`.

## Cài đặt và chạy

Cài Node.js 22.12 trở lên, lấy mã nguồn dự án và mở terminal trong thư mục chứa
`package.json`. Bộ test giỏ hàng mẫu chạy được ngay. Để chạy HaraWorks hoặc
Zuizui, cấu hình tài khoản test theo các mục tương ứng bên dưới.

### macOS

Cài các gói của dự án và Chromium cho Playwright.

```sh
node --version
npm ci
npx playwright install chromium
npm run test:smoke
```

Để mở Platform web:

```sh
npm start
```

Mở [HRW Playwright](http://localhost:4173) trong trình duyệt. Cổng mặc định là
`4173`.

### Windows

Mở PowerShell trong thư mục dự án và chạy:

```powershell
node --version
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run test:smoke
```

Để xem trình duyệt trong lúc chạy, dùng một trong hai lệnh sau:

```powershell
# Chạy bộ smoke có cửa sổ trình duyệt
npm.cmd run test:smoke -- --headed

# Chạy riêng case giỏ hàng ở dòng 23
npx.cmd playwright test "cart.spec.js:23" --headed
```

Dùng `npm.cmd start` để mở giao diện web tại
[http://localhost:4173](http://localhost:4173). Hiện tại, hãy thực thi test từ
PowerShell vì bộ lọc đường dẫn của runner Platform chưa hỗ trợ đường dẫn Windows.

`npm test` trên macOS hoặc `npm.cmd test` trên Windows chạy cả ba case giỏ hàng.
Lệnh smoke chỉ chạy hai case kiểm tra giỏ trống và thêm sản phẩm.

## Tạo hai lần chạy để đối chiếu

Chạy baseline và lưu báo cáo JSON trước khi chạy bản mô phỏng lỗi tính tiền.

```sh
npm test
cp test-results/results.json /tmp/hrw-baseline.json
DEMO_REGRESSION=1 npm test
cp test-results/results.json /tmp/hrw-regression.json
npm run test:report
```

Lần chạy mô phỏng dự kiến có một case pass và hai case fail vì giá sản phẩm
tăng từ 50.000 ₫ lên 60.000 ₫. Lệnh Playwright trả mã thoát khác 0 khi có case fail.
Cả hai báo cáo JSON dùng cùng tên case để đối chiếu kết quả.

Terminal hiển thị tiến độ trong lúc chạy. Sau mỗi lần chạy, Playwright ghi
báo cáo JSON vào `test-results/results.json` và báo cáo HTML vào
`playwright-report/`. Mở case fail trong báo cáo HTML để xem lỗi, ảnh chụp
và trace. Báo cáo mặc định được ghi lại ở lần chạy tiếp theo.

## Platform regression

Các thao tác thực thi qua giao diện dưới đây áp dụng trên macOS. Với bản web,
mở [HRW Playwright](http://localhost:4173) sau khi chạy `npm start`. Nếu đã có
Google Chrome, có thể dùng `HRW_BROWSER_CHANNEL=chrome npm start` trên macOS.

1. Vào **Bộ test** để tạo, sửa hoặc xóa cấu hình chạy. Test case Playwright nằm
   trong thư mục `tests/`. Gán tag cho case trong mã nguồn, rồi nhập cùng tag
   vào cấu hình bộ test. Chọn Staging hoặc Production trước khi lưu. Để trống tag
   để chạy toàn bộ case trong môi trường đã chọn.
2. Vào **Thực thi**, chọn bộ test, nhập mã build và bắt đầu chạy. Nhật ký cập
   nhật trong lúc Playwright thực thi. Để chạy riêng một case, mở **Chi tiết**
   của Test Script, mở case trong checklist, chọn **Chạy case** rồi nhập mã build.
3. Trong trang chi tiết lần chạy, chọn **Dừng** khi trạng thái là **Đang chạy**.
   Platform gửi tín hiệu dừng ngay, cho runner tối đa 3 giây để thoát trước khi
   buộc dừng, rồi hiển thị **Đã dừng** và tiếp tục hàng đợi. Nhật ký đã ghi vẫn
   xem được. Các thao tác đã thực hiện trên ứng dụng đích vẫn có hiệu lực.
4. Sau khi chạy xong, mở test case có lỗi để xem lỗi, ảnh chụp và tải trace.
   Có thể mở trace đã tải bằng `npx playwright show-trace trace.zip`.
5. Vào **Báo cáo & so sánh** và chọn hai lần chạy hoàn tất của cùng Test Script
   và cùng phạm vi, toàn bộ script hoặc cùng một case. Màn hình hiển thị tổng số pass/fail, chênh lệch thời gian và các case đổi trạng thái,
   được thêm hoặc bị bỏ.

[Xem sơ đồ Platform](docs/platform-diagram.html).

Bật **Hiện trình duyệt** trước khi chạy Test Script hoặc test case để quan sát
Playwright trong cửa sổ thật trên máy chạy Platform. Từ trang kết quả, chọn
**Chạy lại có trình duyệt** để tạo một lần chạy mới cùng mã build và phạm vi.
Nếu mở Platform từ máy khác, cửa sổ xuất hiện trên máy chạy runner. Chế độ
này cần phiên giao diện đồ họa đang hoạt động trên máy đó. Cửa sổ giữ nguyên trang cuối
sau khi Platform ghi kết quả. Bạn có thể thao tác trên trang để kiểm chứng rồi
tự đóng cửa sổ. Một bộ test có thể mở nhiều cửa sổ để giữ riêng từng phiên đăng nhập.

Runner chạy lần lượt theo hàng đợi và lưu lịch sử, log, JSON và tệp đính kèm
trong `.platform-data/`. Chạy một instance cho mỗi thư mục dữ liệu. Có thể
đổi thư mục bằng `HRW_DATA_DIR` và đổi cổng bằng `PORT`. Mã build là nhãn
cho lần chạy. Playwright thực thi test từ checkout đang chạy platform.

### Thiết lập tuỳ chọn của bộ test

Hộp thoại Tạo/Sửa Test Script có thêm các ô tuỳ chọn. Để trống thì Platform
chạy đúng lệnh như trước.

| Ô | Giá trị | Tác dụng khi chạy |
| --- | --- | --- |
| Tag loại trừ | Một tag dạng `@persistent` | Thêm `--grep-invert` cho tag đó |
| Số worker | Số nguyên 1–8 | Thêm `--workers=<n>` |
| Số lần chạy lại | Số nguyên 0–3 | Thêm `--retries=<n>` |
| Ghi dữ liệu AITEST lên staging | Bật/tắt | Đặt `ANN_ALLOW_WRITE=1` cho tiến trình Playwright |

Thiết lập áp dụng cho cả chạy toàn bộ Test Script và **Chạy case**. Platform
không nhận biến môi trường tự do. Khi tắt ô ghi dữ liệu, Platform bỏ
`ANN_ALLOW_WRITE` khỏi môi trường của lần chạy, kể cả khi tiến trình Platform
được khởi động với biến này. Bộ test bật ô ghi dữ liệu hiển thị nhãn cảnh báo
**Ghi dữ liệu AITEST lên staging**, và Platform hỏi xác nhận trước mỗi lần chạy
bộ đó, gồm chạy toàn bộ, chạy một case và **Chạy lại có trình duyệt**.
Server cũng từ chối (HTTP 400) mọi `POST /api/runs` cho bộ này nếu JSON không
có `"confirmWrite": true`. Vì vậy mỗi lượt ghi staging phải được xác nhận riêng,
kể cả khi gọi API trực tiếp.

Ví dụ, bộ Thông báo đầy đủ tương đương `npm run test:announcement`: tag
`@announcement`, tag loại trừ `@persistent`, 1 worker, 0 lần chạy lại, bật ghi
dữ liệu.

### Kích hoạt sau build

CI chạy trên cùng máy có thể gửi yêu cầu HTTP sau khi bản build đã sẵn sàng
để kiểm thử. Dùng `GET /api/suites` để tìm ID bộ test.

```sh
curl http://localhost:4173/api/runs \
  -H 'Content-Type: application/json' \
  -d '{"suiteId":"regression","build":"build-142"}'
```

API trả HTTP 202 cùng ID lần chạy. Dùng `GET /api/runs/<id>` để theo dõi
đến khi trạng thái là `passed`, `failed`, `error` hoặc `stopped`. Dùng
`GET /api/suites/<suiteId>/cases` để lấy ID case và truyền thêm `caseId` trong
JSON của `POST /api/runs` khi muốn chạy riêng. Truyền thêm `"headed": true` để mở cửa sổ trình duyệt. Dùng `POST /api/runs/<id>/stop`
để dừng lần đang chạy. API trả HTTP 202 và chuyển trạng thái qua `stopping`
đến `stopped`. Runner lắng nghe trên loopback.

Bộ test bật **Ghi dữ liệu AITEST lên staging** bắt buộc có `"confirmWrite": true`
trong JSON của `POST /api/runs`. Thiếu trường này, API trả HTTP 400 và không tạo
lần chạy. Chỉ gửi `confirmWrite` khi người phụ trách đã duyệt lượt ghi đó; không
gắn sẵn vào lệnh CI chạy tự động.

### Bộ test đăng nhập Zuizui

Trong platform, chọn **Đăng nhập Zuizui** (tag `@zuizui`). Chạy riêng từ
terminal bằng `npm run test:zuizui`. Bộ test dùng Chrome có sẵn khi đặt
`HRW_BROWSER_CHANNEL=chrome`.

Cung cấp `ZUIZUI_USERNAME` và `ZUIZUI_PASSWORD` qua biến
môi trường hoặc trong tệp cục bộ `.env.zuizui.local` đã được Git bỏ qua.
Giới hạn quyền tệp cho tài khoản hiện tại (`chmod 600 .env.zuizui.local`).
Luồng đăng nhập staging (từ 10/12/2026) không còn bước nhập mã tổ chức: `zuizui.io`
mở thẳng form Tên đăng nhập/Mật khẩu; tài khoản thuộc nhiều công ty được đưa tới
`id.zuizui.io/account/selectorg` để chọn công ty rồi bấm **Tiếp tục**. Công ty mặc định
là "Tiên Học Lễ", đổi bằng `ZUIZUI_COMPANY` (tên hiển thị, khớp chính xác). Hàm
`login(page, account)` trong `environments/staging/pages/login-page.js` gói cả luồng.
Bộ test kiểm tra form đăng nhập, nút Tiếp tục bị khóa khi chưa chọn công ty và phiên
đăng nhập sau khi tải lại. Lưu ý: ca "Không thể tiếp tục khi chưa chọn công ty" cần
`ZUIZUI_USERNAME` là tài khoản thuộc nhiều công ty. Tài khoản chỉ thuộc một công ty được
chuyển thẳng vào app, không gặp trang `/account/selectorg`, nên ca này tự bỏ qua (skip). Nếu tài khoản
bị buộc tạo mật khẩu mới (`/account/reset_password`), `login()` báo lỗi ngay: đặt lại
mật khẩu cho tài khoản rồi chạy lại. Trace và video được tắt vì trace ghi lại cả mật khẩu đã điền; ảnh chụp
vẫn được lưu khi case fail (ô mật khẩu luôn bị che). `npm test` tiếp tục chỉ chạy các case giỏ hàng mẫu.

### Dùng tài khoản Zuizui theo role

Khai báo mỗi tài khoản test một lần trong `.env.zuizui.local` hoặc trong
biến môi trường của runner. Ví dụ với hai role do bộ test đặt tên:

```dotenv
ZUIZUI_COMPANY=Tiên Học Lễ
ZUIZUI_EMPLOYEE_USERNAME=your-employee-login
ZUIZUI_EMPLOYEE_PASSWORD=your-employee-password
ZUIZUI_MANAGER_USERNAME=your-manager-login
ZUIZUI_MANAGER_PASSWORD=your-manager-password
```

Skill `skills/create-account-test` đọc thêm `ZUIZUI_AITEST_EMPLOYEE_PASSWORD`: mật khẩu
đặt cho nhân viên test AITEST vừa tạo.

Role mặc định `default` dùng `ZUIZUI_USERNAME` và `ZUIZUI_PASSWORD`.
Đặt `ZUIZUI_<ROLE>_COMPANY` nếu role cần chọn công ty khác. `ZUIZUI_ORG_CODE` không còn
dùng cho staging (production vẫn dùng `HARAWORKS_ORG_CODE`). Tên role dùng
chữ thường, có thể kèm chữ số và dấu gạch dưới, ví dụ `hr_admin`.
Biến môi trường được ưu tiên hơn giá trị cùng tên trong tệp cục bộ.

```js
const { test, expect } = require('../../fixtures/zuizui-test');

test.describe('Nhân viên', () => {
  test.use({ role: 'employee' });

  test('Thấy mục Chấm công', { tag: '@zuizui' }, async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Chấm công', exact: true })).toBeVisible();
  });
});
```

Đặt `test.use({ role: 'employee' })` ở cấp file nếu cả file dùng cùng role,
hoặc trong từng `test.describe` nếu cần nhiều role. Fixture đăng nhập trước
khi giao `page` cho test. Mỗi test dùng phiên trình duyệt riêng, nhưng dữ liệu
phía máy chủ vẫn thuộc cùng tài khoản. Khi các case sửa cùng dữ liệu tài
khoản, chạy tuần tự với `npm run test:zuizui -- --workers=1`.

### Trùng lịch học viên LnD trên staging

```sh
node --test scripts/lnd-schedule.test.js
npx playwright test tests/staging/lnd/duplicate-schedule.spec.js --project=staging --workers=1
```

Nếu không đặt `LND_DUPLICATE_SCHEDULE_FIXTURE`, bộ test dùng các lớp QA B9 và STATUS của Tiên Học Lễ trên `https://ic.zuizui.io` theo [fixture tháng 1](fixtures/lnd-schedule.js). Từ 00 giờ ngày 12/01/2027 theo giờ Việt Nam, fixture tự ngừng chạy. Biến trên nhận đường dẫn file JSON riêng và thay thế toàn bộ fixture mặc định. Xem cấu trúc và điều kiện từng case trong [spec](tests/staging/lnd/duplicate-schedule.spec.js).

Chạy tuần tự và tránh sửa các lớp này trong lúc chạy. Với fixture mặc định, TL-06, TL-11 và TL-19 lưu thay đổi thật rồi đọc lại để khôi phục giờ ban đầu. Nếu tiến trình bị ngắt, kiểm tra B9-TARGET ngày 12/01/2027 (19:00–20:00) và STATUS-TARGET ngày 13/01/2027 (14:00–15:00). Các case cảnh báo dùng tài khoản admin `default`.

Fixture mặc định có lớp chưa bắt đầu và lớp đã gỡ học viên. TL-09 lớp nháp cần dữ liệu riêng. TL-14 chọn nhánh năm tương ứng ngày chạy. TL-20 cần lớp nguồn còn NV-A, lịch đối chứng B9 và cấu hình hộp thư.

- Role `nv_a` (học viên) dùng `ZUIZUI_NV_A_USERNAME`, `ZUIZUI_NV_A_PASSWORD` và tùy chọn `ZUIZUI_NV_A_COMPANY` để kiểm tra hộp thư trong TL-20.
- Role `nv_b` chỉ dùng cho case cần quyền của quản lý lớp không phải admin. Case cần role này sẽ được bỏ qua nếu thiếu `ZUIZUI_NV_B_USERNAME` hoặc `ZUIZUI_NV_B_PASSWORD`. Có thể đặt thêm `ZUIZUI_NV_B_COMPANY`.
- Khi không có `ZUIZUI_NV_A_COMPANY` / `ZUIZUI_NV_B_COMPANY`, cả hai role dùng `ZUIZUI_COMPANY` (mặc định "Tiên Học Lễ") để chọn công ty ở màn hình chọn công ty.

### Tài khoản HaraWorks theo role

Tài khoản test tại `https://haraworks.vn` thuộc tổ chức `DEMO` và được lưu
trong `.env.haraworks.local` đã được Git bỏ qua. Các role đã khai báo gồm
`admin` (Admin) và `store_manager` (Quản lý cửa hàng).

Dùng `accountForRole('admin')` hoặc `accountForRole('store_manager')`
từ `environments/production/accounts.js` để lấy `{ org, username, password }`.
Case đăng nhập HaraWorks sử dụng hàm này để lấy tài khoản theo role.

Trong platform, chọn **Trang chủ Haraworks** để chạy case đăng nhập bằng role
`admin`. Chạy riêng từ terminal bằng `npm run test:haraworks`.

### Bộ test Học tập (LnD) staging

Test nằm trong `tests/staging/lnd/`, đăng nhập bằng role `default` của
`.env.zuizui.local` (đổi bằng biến `LND_ROLE`). Helper chung ở
`environments/staging/pages/LND/lnd-pages.js`. Các ca ghi tạo dữ liệu có tiền tố `AITEST` và hậu tố
`RUN=yyyyMMddHHmm` (đặt cố định bằng biến `LND_RUN`).

Để dọn môn tạm còn sót trước nhóm D1 hoặc D3, đặt `LND_RUN` của lượt tạo môn,
`LND_TEMP_SUBJECT_CLEANUP_ORIGIN` trùng `LND_BASE_URL`, và
`LND_TEMP_SUBJECT_CLEANUP_IDS` là danh sách ID môn đã xác minh, phân cách bằng dấu phẩy.
Thiếu phạm vi này thì bước dọn môn còn sót tự bỏ qua.

#### Dọn môn tạm từ các RUN cũ

```bash
node fixtures/lnd-cleanup.js          # Mặc định chỉ kiểm tra và in báo cáo
node fixtures/lnd-cleanup.js --apply  # Xóa các môn đủ điều kiện đã xác minh
```

Công cụ chạy riêng trên staging `https://ic.zuizui.io`, dùng tài khoản Zuizui
role `default` từ `.env.zuizui.local`. Chế độ báo cáo chỉ cho phép đăng nhập
và đọc dữ liệu. Hãy chạy khi các lượt test LnD đã kết thúc.

- Chỉ xét môn có tên đúng mẫu `AITEST Môn tạm <12 chữ số>` và mã
  `AITEST-[TUVC]<12 chữ số>` hoặc `AITEST-MH-TMP-*`. RUN của mã rút gọn
  phải khớp với RUN trong tên. Công cụ bỏ qua RUN hiện tại, RUN tương lai
  và RUN được đặt qua `LND_RUN` với lý do `current-or-future-run`. RUN trong
  2 giờ trước thời điểm kiểm tra được bỏ qua với lý do `recent-run`.
- Công cụ đối chiếu mã, tên và ID với dữ liệu chi tiết lấy theo ID trên
  staging. ID môn AITEST cố định trong fixture luôn được loại trừ.
- Môn nháp chỉ được xóa qua trang `/lnd/edit/:id`. Môn đã xuất bản chỉ đủ
  điều kiện nếu mã thuộc loại `C`, lịch sử có lần xuất bản và dữ liệu chi
  tiết xác nhận cả `totalLearners` và `totalEnrollments` bằng số 0.
  Trường bị thiếu, dữ liệu mâu thuẫn hoặc thông tin chưa xác minh được sẽ
  được báo là `unresolved` và lệnh trả mã thoát 1.
- Trong chế độ báo cáo, `numericDetailFields` chỉ liệt kê tên các trường
  kiểu số trong dữ liệu chi tiết của môn loại `C` đã xuất bản.
- Công cụ chỉ báo `deleted` khi DELETE thành công, phản hồi không chứa
  lỗi và lần đọc lại chi tiết theo cùng ID trả về HTTP 404 hoặc phản hồi
  thành công có dữ liệu chi tiết `null` hay rỗng và không chứa lỗi.
  Phản hồi lỗi khác được báo là `unresolved` với lý do `deletion-unconfirmed`.

| Nhóm | File | Tag | Ghi chú |
| --- | --- | --- | --- |
| Smoke | `smoke.spec.js` | `@lnd-smoke` | Chỉ đọc |
| Đối chiếu dữ liệu hiện có | `read-aitest.spec.js` | `@lnd-read` | Chỉ đọc, tự chọn mẫu |
| Môn nháp tạm (D1) | `draft-subject.spec.js` | `@lnd-write` | Tạo rồi xoá |
| Chứng nhận (D3) | `certificate.spec.js` | `@lnd-write` | Tạo rồi xoá |
| Form đề thi (D4) | `exam-form.spec.js` | `@lnd-write` | Đóng không lưu |
| Học viên E2E (D2) | `e2e-learner.spec.js` | `@persistent`, `@lnd-persistent` | Để lại dữ liệu |

Chạy riêng R-01 đến R-06 bằng `npx playwright test tests/staging/lnd/read-aitest.spec.js --project=staging --workers=1`.
Các ca này chọn mẫu từ phản hồi mà giao diện tải trong lần chạy, không cần tạo sẵn môn hay đề thi có mã cụ thể.
Cần có môn nhiều phiên bản kèm bài học và đề thi, lượt đã đạt, lượt dùng bản cũ của môn đang hiển thị,
nhận xét môn học tìm được theo nội dung, đề thi có mã và dữ liệu Top 10 theo năm.
Nếu trang dữ liệu đang xét thiếu mẫu phù hợp, ca kiểm thử sẽ báo lỗi điều kiện dữ liệu.
ID được bảo vệ trong `fixtures/lnd-data.js` chỉ dùng khi dọn dữ liệu.

`npm test` không chạy LnD. Chạy riêng bằng `npm run test:lnd`, lệnh này bỏ
qua nhóm `@persistent`. Nhóm D2 tạo một môn và một lượt học không xoá được,
rồi chuyển môn đó sang Ẩn. Chỉ chạy thủ công, tối đa một lần mỗi tuần, bằng
`npm run test:lnd:persistent`.

`@persistent` cũng gắn cho một số ca Thông báo. Trên Platform, bộ LnD để lại
dữ liệu dùng tag `@lnd-persistent` (chỉ các ca LnD, gồm D2 và nhóm ghi của
`duplicate-schedule.spec.js`) để không chạy lẫn ca Thông báo.

Nếu một bước D2 bị lỗi giữa chừng, chạy tiếp trên đúng môn và lượt học đã tạo
để không sinh thêm dữ liệu: đặt `LND_RUN` giống lượt cũ, cùng với
`LND_E2E_SUBJECT_ID` (bỏ qua W-04) và `LND_E2E_LEARNING_TURN_ID` (bỏ qua W-05
đến W-07). Thêm `LND_E2E_FROM=retake` nếu lượt học đã thi trượt lần 1 và cần
chạy tiếp W-07 từ bước Thi lại.

### Bộ test Xếp ca (SHIFT) staging

Test nằm trong `tests/staging/shift/`, chạy trên `https://hr.zuizui.io` (đổi bằng
`SHIFT_BASE_URL`; `ic.zuizui.io` không phục vụ route `/shift`). Page object ở
`environments/staging/pages/SHIFT/`, dữ liệu và tài khoản ở `fixtures/shift-data.js`,
fixture `fixtures/shift-test.js` (`adminPage`, `managerPage`, `employeePage`, `as(role)`).

Tài khoản: Admin dùng role `default`. Quản lý đơn vị (hiện là HRW00945) và nhân viên (hiện là HRW00946)
chỉ dùng `ZUIZUI_SHIFT_MANAGER_USERNAME/PASSWORD` và `ZUIZUI_SHIFT_EMPLOYEE_USERNAME/PASSWORD`
(không dùng `ZUIZUI_AITEST_*` thay thế). Thiếu key thì test của vai trò đó tự skip.

Toàn bộ bộ test hiện tại chỉ đọc (P1): fixture chặn mọi POST/PUT/DELETE tới `/call/**`
trừ các truy vấn đọc đã xác minh (allowlist trong `fixtures/shift-data.js`). Lỗi đã biết
gắn `test.fail` kèm mã `SHIFT-BUG-xx`.

| Nhóm | File | Tag |
| --- | --- | --- |
| Điều hướng, phân quyền route | `a-navigation.spec.js` | `@shift-nav` |
| Cá nhân (lịch, form, phiếu) | `b-personal.spec.js` | `@shift-personal` |
| Kỳ chia ca | `c-campaign-read.spec.js` | `@shift-campaign` |
| Quản lý đơn vị | `d-supervisor.spec.js` | `@shift-supervisor` |
| Định biên, báo cáo | `e-norm-report.spec.js` | `@shift-norm-report` |
| Phân quyền, cấu hình | `f-settings-read.spec.js` | `@shift-settings` |

`npm test` không chạy SHIFT. Chạy riêng bằng `npm run test:shift` (1 worker; không chạy
song song với bộ test khác dùng cùng tài khoản AITEST).


### Cấu trúc theo môi trường

| Môi trường | URL chính | Test | Tài khoản theo role | Page Object |
| --- | --- | --- | --- | --- |
| Staging | https://zuizui.io | `tests/staging/` | `environments/staging/accounts.js`, cấu hình `.env.zuizui.local` | `environments/staging/pages/` |
| Production | https://haraworks.vn | `tests/production/` | `environments/production/accounts.js`, cấu hình `.env.haraworks.local` | `environments/production/pages/` |

Bộ giỏ hàng mẫu nằm trong nhóm Staging và dùng trang HTML cục bộ.
Mỗi môi trường là một project Playwright (`staging`, `production`) trong
`playwright.config.js`. `npm test` chỉ chạy project `staging`, nên test production
không bao giờ chạy nếu không chọn rõ `--project=production` (các lệnh `test:haraworks`,
`test:tnb`, `test:tnb:menu` đã chọn sẵn). Platform truyền `--project` theo môi trường
của Test Script trước khi áp dụng tag. Project `production` tắt trace nhưng vẫn lưu ảnh
chụp khi fail.

## Tài liệu nội bộ theo module

`docs/ANNOUNCEMENT`, `docs/CHECK`, `docs/DEPL` và `docs/LND` chứa tài liệu nội bộ: test case, test data, kết quả chạy, bug report và file dữ liệu. `.gitignore` bỏ qua các thư mục này, trừ một đặc tả được theo dõi trong mỗi thư mục: `docs/ANNOUNCEMENT/thong-bao.md`, `docs/CHECK/cham-diem.md`, `docs/DEPL/deploy-module-trien-khai-chuong-trinh.md` và `docs/LND/lnd-module-hoc-tap.md`. Kết quả chạy có thể chứa dump API, số điện thoại hoặc ID thật, nên không đưa vào Git.

Bộ Thông báo được dựng theo `docs/ANNOUNCEMENT/test-data-thong-bao.md` và `docs/ANNOUNCEMENT/test-cases-thong-bao.md` (chú thích trong `fixtures/announcement-data.js` và `tests/staging/announcement/` trỏ tới các file này). Test không đọc các file đó khi chạy, nên checkout sạch vẫn chạy được. Trên checkout sạch chỉ có đặc tả `thong-bao.md`; lấy bản đầy đủ của thư mục `docs/ANNOUNCEMENT` từ người phụ trách trước khi đối chiếu test case hoặc test data.

## DEPL — Triển khai chương trình

`npm test` chỉ chạy ba test giỏ hàng cục bộ. Để xem danh sách test DEPL mà không chạy staging, dùng `npm run test:depl -- --list --reporter=list`.

**DEPL có thể tạo, ban hành và xoá dữ liệu thử trên staging.** Bộ này dùng tài khoản theo vai trò, chạy tuần tự và chia sẻ trạng thái giữa các file. Khi đã sẵn sàng ghi dữ liệu thử, dùng lệnh sau trên macOS.

```sh
DEPL_ALLOW_WRITE=1 npm run test:depl
```

Lệnh chọn tag `@depl` và dùng một worker. Fixture chặn trước khi đăng nhập nếu thiếu cờ hoặc dùng nhiều worker. Phiên đăng nhập được lưu trong thư mục tạm riêng của hệ điều hành với quyền 0700, file 0600 và thời hạn tối đa 60 phút. Các kết quả trong `.depl-run/` vẫn dùng được khi tiếp tục cùng `DEPL_RUN`.

Bộ DEPL cần thư mục tài liệu `docs/DEPL` (test data, test case và 10 file trong `data/`). Thư mục này là tài liệu nội bộ, không theo dõi trong Git, trừ đặc tả `docs/DEPL/deploy-module-trien-khai-chuong-trinh.md` (fixture không đọc file này). Trên checkout sạch, đặt `DEPL_DOCS_DIR` trỏ tới bản đầy đủ. Fixture dừng trước khi đăng nhập hoặc ghi dữ liệu, kể cả bước dọn lượt cũ, nếu thiếu hoặc rỗng bất kỳ file nào và liệt kê các file thiếu. Không đưa tài liệu riêng hoặc dữ liệu thật vào Git.

Trước khi ghi, fixture đọc toàn bộ nhân viên DP-AITEST-1 qua mọi trang của HR API. Lượt chạy dừng nếu có người ngoài nhóm AITEST hoặc không chứng minh được danh sách đầy đủ (trang lỗi, trang lặp, tổng số lệch). Chỉ kết quả đạt sau khi đọc hết mới được giữ 30 phút. Khi dọn, BOT chỉ xoá chương trình có tên đúng `AITEST DEPL <RUN>` hoặc `AITEST DEPL <RUN> …` và đọc lại tên ngay trước khi xoá. Mã `QA1` không khớp `QA12`. Bản nháp không tên và lượt cũ quá một ngày giữ quy tắc riêng.

Mỗi lần thử ghi nhận kết quả riêng. Khi nhiều test cùng báo lỗi một mã DEPL, báo cáo BOT giữ một mục trong mỗi project và lượt chạy, ưu tiên lần có nhiều ảnh hơn rồi đến số bước. Số test thất bại có thể lớn hơn số bug.

## BOT ghi lỗi từ Playwright

`bug:report` xử lý dữ liệu cục bộ. `bug:log` kết nối Task thật. Chỉ dùng `--yes --plan` khi được phép ghi và QC đã duyệt mã tương ứng. Cleanup cần xác nhận riêng.

Đặt `HRW_STEP_SHOTS=1` khi chạy Playwright để thu ảnh các bước dùng `stepWithShot(page, title, fn, {role})`. BOT che có chọn lọc media, ô nhạy cảm và dữ liệu giống thông tin cá nhân. Dữ liệu bị chia giữa nhiều phần tử, ví dụ email tách hai thẻ `span`, được che theo phần tử chứa trọn giá trị. BOT bỏ ảnh nếu phát hiện bí mật hoặc không thể che an toàn. Bước chỉ kiểm tra API có thể dùng `apiPath` để ghi URL và bỏ ảnh giao diện. Kiểm tra bằng chứng trước khi duyệt, kể cả ảnh fail mặc định và trace Playwright nằm ngoài bộ lọc.

Báo cáo và bảng chạy thử hiển thị số ảnh theo bước cùng lý do bỏ qua. Báo cáo cũ có thể thiếu metadata. Kiểm tra riêng trạng thái ghi task và số bước thiếu ảnh trên Task. BOT kiểm tra từng PNG tối đa 15 MiB và đối chiếu SHA-256 khi đọc lại. BOT chỉ chấp nhận CDN HTTPS đúng môi trường, `cdn-staging-cf.hrws.cloud` cho staging và `cdn-cf.hrws.cloud` cho production. Trong report, ảnh gõ cùng dòng chữ (ví dụ `Evidence ![](img/BUG-01-step-1.png)`) được tách ra dòng riêng khi đọc để Task chèn đủ ảnh. Mô tả còn ảnh nằm trong câu bị từ chối ngay khi chạy thử.

Để xem trước bằng tài khoản ZUIZUI mặc định trên staging, cấu hình `ZUIZUI_USERNAME`, `ZUIZUI_PASSWORD`, `ZUIZUI_USER_ID`, `ZUIZUI_ORG_ID` và nếu cần `ZUIZUI_COMPANY` trong `.env.zuizui.local`. Chế độ này chỉ đọc, không lưu phiên, không cấp mã duyệt và không ghi đè `plan.json`. Đặt `REPORT` và `PARENT` như hướng dẫn dưới đây trước khi chạy.

```sh
npm run bug:log -- --report "$REPORT" --parent "$PARENT" --staging-default
```

### Quản lý phiên Task

Chọn môi trường theo **đích ghi bug**. Các lệnh dưới dùng chung phiên với `bug:log` và `bug:cleanup`. Thay `production` bằng `staging` cho BOT Zuizui. Chế độ `--staging-default` luôn tách riêng.

```sh
npm run auth:status -- --env production
npm run auth:login -- --env production
# Chỉ khi muốn xoá phiên trên máy
npm run auth:logout -- --env production
```

- `status` kiểm tra phiên bằng yêu cầu chỉ đọc tới Task khi có cache, không mở trình duyệt hay đăng nhập. Mã thoát 0 là hợp lệ, 2 là thiếu phiên hoặc cần đăng nhập lại, 1 là lỗi cần kiểm tra. Quyền dự án được kiểm tra riêng khi lập kế hoạch.
- `login` dùng lại phiên hợp lệ, nếu cần sẽ đăng nhập và lưu lại sau khi khớp user ID và org ID. Production mở Chromium để QC xác minh Cloudflare khi được yêu cầu trong tối đa 5 phút. Không tự động giải xác minh.
- Cache nằm ngoài Git trong thư mục tạm riêng của tài khoản hệ điều hành (0700), file 0600 tách theo origin, tổ chức và người dùng. `logout` xoá cache tương ứng trên máy, không thu hồi phiên ở máy khác. Không chuyển file phiên giữa các máy.

### Lập báo cáo và duyệt ghi

Chạy `node --test scripts/bug-bot/test/*.test.js` để kiểm tra cục bộ với Chromium. Tạo báo cáo từ một trong hai nguồn sau. Với Platform, đặt `PLATFORM_RUN` trỏ tới thư mục chứa `results.json` và `artifacts/`.

```sh
npm run bug:report -- --run test-results --env staging
npm run bug:report -- --run "$PLATFORM_RUN" --env staging
```

Đặt `REPORT` bằng đường dẫn `.bug-reports/<runId>/report.md` lệnh in ra và `PARENT` bằng URL task function có đúng một [QC] và một [DEV]. Kiểm tra nội dung, ảnh và thông tin nhạy cảm, điền mức độ, đánh dấu `[x]` cho từng lỗi cần ghi. Giữ nguyên mã lỗi và bug-key.

Cấu hình riêng trong `.env.zuizui.local` cho staging. Thay các giá trị mẫu và giữ file ngoài Git.

```dotenv
ZUIZUI_BOT_USERNAME=<username>
ZUIZUI_BOT_PASSWORD=<password>
ZUIZUI_BOT_COMPANY=<company>
ZUIZUI_BOT_USER_ID=<user-id>
ZUIZUI_BOT_ORG_ID=<org-id>
```

**Production SCF là đích chính thức để giao bug cho DEV.** Các lệnh auth production và bug:log với link HaraWorks mặc định dùng `HRW_TASK_ORG=SCF`. Cấu hình trong `.env.haraworks.local` theo [.env.haraworks.example](.env.haraworks.example). Đặt `HARAWORKS_BOTQC_ROLE=QC`, `HARAWORKS_BOTQC_ORG_CODE=SCF`, khai báo USERNAME, PASSWORD, USER_ID và ORG_ID cùng tiền tố `HARAWORKS_BOTQC_`. BOT vẫn đối chiếu hai ID, quyền thành viên, đúng task function, [QC] và [DEV]. Thiếu cấu hình thì dừng.

Để thử nghiệm DEMO khi được phép, đặt `HRW_TASK_ORG=DEMO` riêng cho từng lệnh auth và bug:log. DEMO dùng `HARAWORKS_BOT_*` với ORG_CODE=DEMO, có thể dùng ROLE=admin nếu được duyệt. Hai tổ chức dùng cache riêng. Không dùng chung mã duyệt. Xem [skill log-bug](skills/log-bug/SKILL.md).

```sh
npm run bug:log -- --report "$REPORT" --parent "$PARENT"
# QC đối chiếu đích, người nhận, người duyệt và từng lỗi trước khi đặt CODE bằng mã vừa duyệt
npm run bug:log -- --report "$REPORT" --parent "$PARENT" --yes --plan "$CODE"
npm run bug:log -- --parent "$PARENT" --logout
```

Mã duyệt dùng một lần trong 30 phút. Khi nội dung thay đổi, lập và duyệt lại kế hoạch. Logout xoá phiên lưu cục bộ của BOT cho đích tương ứng.

Nếu gặp `unknown`, dừng ghi và đối chiếu các task con [QC] theo bug-key, tác giả, thời gian và ID với `state.json` của lượt chạy. Nhờ QC xác minh trên UI trước khi xác nhận task đã tạo hoặc chắc chắn chưa tạo. Không xoá lịch sử để thử lại. Nếu state mất hoặc hỏng, giữ bản hiện tại để điều tra, phục hồi bản sao đã kiểm chứng đúng run và đích, rồi đối chiếu lại với Task. Nếu chưa xác minh được, tiếp tục chặn ghi. Khi còn lock, kiểm tra máy và tiến trình giữ lock. Chỉ gỡ đúng lock bị bỏ lại sau khi xác nhận tiến trình đã dừng và đã đối soát các thao tác dang dở.

Chỉ dọn dữ liệu thử staging. Xem danh sách ID trước, đối chiếu trên UI rồi xác nhận riêng. BOT kiểm tra lại ID theo run, tác giả, project, [QC] và tiền tố tên lỗi. Giữ lại state sau khi dọn.

```sh
npm run bug:cleanup -- --report "$REPORT" --parent "$PARENT"
npm run bug:cleanup -- --report "$REPORT" --parent "$PARENT" --yes
```
