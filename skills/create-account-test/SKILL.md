---
name: create-account-test
description: Dùng khi cần tạo dữ liệu/account test trên staging zuizui.io (org THL) cho một test case — tạo vị trí công việc JOB-AITEST, đơn vị DP-AITEST, nhân viên test và đặt mật khẩu đăng nhập cho nhân viên đó, bằng script Playwright scripts/aitest.js hoặc thao tác trình duyệt. Chỉ dùng cho staging, không dùng cho production.
---

# Tạo account test trên zuizui.io (staging)

Ưu tiên dùng script Playwright `scripts/aitest.js` (chạy từ gốc dự án). Script tự đăng nhập
bằng tài khoản admin, mở cửa sổ Chrome để người dùng theo dõi, và **mặc định chỉ chạy thử**:
điền form, chụp ảnh vào `test-results/aitest/`, không lưu. Chỉ thêm `--save` sau khi đã xem
ảnh chạy thử. Không có Playwright thì làm tay bằng trình duyệt theo đúng các bước dưới.

Chỉ làm những bước test case cần. Thứ tự khi có phụ thuộc:
**Vị trí công việc → Đơn vị → Nhân viên → Mật khẩu** (form đơn vị bắt buộc chọn
"Quản lý bởi vị trí công việc", nên vị trí phải có trước).

## Đầu vào cần có từ test case

| Thông tin | Dùng ở bước |
| --- | --- |
| Cấp bậc, vị trí công việc cha | 1 |
| Loại đơn vị, cấp đơn vị, đơn vị cha (Khu vực/Phòng ban), vị trí quản lý | 2 |
| Ngày bắt đầu làm việc, đơn vị/vị trí gán cho nhân viên | 3 |
| Có cần đăng nhập bằng nhân viên mới không | 4 |

Thiếu thông tin nào thì hỏi lại người dùng, không tự đoán. Có thể mở form (không lưu) để
lấy danh sách lựa chọn thật rồi hỏi.

## 0. Tài khoản admin staging

Script và thao tác tay đều lấy thông tin từ biến môi trường hoặc tệp `.env.zuizui.local`
ở gốc dự án (đã được Git bỏ qua — **không** chép mật khẩu vào skill, chat hay báo cáo):

| Biến | Ý nghĩa |
| --- | --- |
| `ZUIZUI_COMPANY` | (Tùy chọn) Tên công ty chọn ở trang `/account/selectorg`, mặc định "Tiên Học Lễ". Không còn bước nhập mã tổ chức |
| `ZUIZUI_USERNAME` | Tài khoản admin |
| `ZUIZUI_PASSWORD` | Mật khẩu admin |
| `ZUIZUI_AITEST_EMPLOYEE_PASSWORD` | Mật khẩu đặt cho nhân viên test ở bước 4 |

Đăng nhập thất bại (sai mật khẩu, bị khoá, bị buộc tạo mật khẩu mới, Cloudflare chặn) → dừng và báo người dùng,
không thử lại nhiều lần.

## Lấy số thứ tự (STT)

```sh
node skills/create-account-test/scripts/aitest.js next
```

Lệnh chỉ đọc: tìm `DP-AITEST-<số>` ở cả ba trạng thái (Đang kích hoạt, Ngưng kích hoạt, Ẩn)
và `JOB-AITEST-<số>`, in STT tiếp theo. Các lệnh tạo đều kiểm tra tên đã tồn tại chưa và
bỏ qua nếu có, nên chạy lại không tạo trùng.

## 1. Tạo vị trí công việc

```sh
node skills/create-account-test/scripts/aitest.js job \
  --name JOB-AITEST-5 --level "Nhân viên 2" --parent "Cửa hàng trưởng"        # chạy thử
# xem ảnh, rồi chạy lại y hệt kèm --save
```

- Trang: https://hr.zuizui.io/settingsnew/jobtitles_v2 → **Thêm mới**.
- **Mã vị trí** do hệ thống gợi ý (VTCV…), giữ nguyên.
- **Chức danh** tự điền theo cấp bậc và bị khoá (Nhân viên 2 → Nhân viên).
- Các JOB-AITEST cũ dùng: cấp bậc Nhân viên 2, vị trí cha Cửa hàng trưởng.

## 2. Tạo đơn vị

```sh
node skills/create-account-test/scripts/aitest.js department \
  --name DP-AITEST-7 --type "Cửa hàng" --level "Cửa hàng/ Nhóm" \
  --manager JOB-AITEST-5 --parent "Khu vực Hồ Chí Minh"                        # thêm --save để lưu
```

- Trang: https://hr.zuizui.io/settingsnew/departments_v2 → **Thêm mới**.
- **Mã đơn vị** đặt trùng tên (`DP-AITEST-<số>`), như các DP-AITEST cũ.
- Bắt buộc: Quản lý bởi vị trí công việc, Cấp đơn vị (Trọng số tự điền).
- Trong **Thông tin mở rộng** có hai trường tuỳ chỉnh bắt buộc: **Khu vực nộp thuế** và
  **Test bắt buộc** — điền `AITEST` (script làm mặc định; đổi bằng `--extra "Nhãn=Giá trị"`).
  Thiếu chúng hệ thống báo "Vui lòng nhập Khu vực nộp thuế" và không lưu.
- Script mới kiểm chứng với loại **Cửa hàng**; loại khác có thể khác nhãn — chạy thử và xem ảnh.

## 3. Tạo nhân viên

```sh
node skills/create-account-test/scripts/aitest.js employee \
  --department DP-AITEST-7 --job JOB-AITEST-5 --start 03/12/2026             # thêm --save để lưu
```

- Họ tên (`Nguyễn Văn AI {Tên}`), SĐT, CCCD sinh ngẫu nhiên bằng
  `scripts/random-employee.js` (không tự nghĩ số); ngày sinh `06/03/1994`. Ghi đè bằng
  `--name`, `--phone`, `--cccd`, `--dob` nếu test case yêu cầu.
- Trang: https://hr.zuizui.io/hrws/employees/create.
- **Mã nhân viên** hệ thống tự cấp (HRW…); script in ra trước khi lưu.
- Ô ngày là bộ chọn ngày tự viết: bấm vào ô, gõ `dd/mm/yyyy` vào ô trong lịch.
- CCCD nhập vào ô **"Số \*"** dưới "Thẻ CMND/Thẻ căn cước" (đừng nhầm "Nơi cấp" hay
  "Số" của Hộ chiếu).
- Trường tuỳ chỉnh bắt buộc hiện có: **VTCV chi tiết** = `AITEST`, **Nhóm máu** = `O`,
  **Cửa hàng tuyển vào test** = `1` (chỉ có 1/2/3). Script tự điền mọi ô bắt buộc còn trống
  (ô chữ → `AITEST`, ô chọn → lựa chọn đầu) và in ra danh sách đã tự điền.
- Nút lưu là **Lưu hồ sơ**; sau khi lưu trang vẫn ở `/create`. Kiểm tra kết quả ở
  Admin/Accounts (trang danh sách nhân viên và ô TÌM NHANH không tìm được nhân viên mới):

  ```sh
  node skills/create-account-test/scripts/aitest.js verify --query HRW00955
  ```

- Báo trùng SĐT/CCCD → chạy lại lệnh (dữ liệu ngẫu nhiên mới). Lưu xong mà chưa thấy
  tài khoản → **không** chạy lại `--save`; dùng `verify` trước để tránh tạo trùng.

## 4. Đặt mật khẩu cho nhân viên vừa tạo

Chỉ làm khi test case cần đăng nhập bằng nhân viên mới.

Bước này chưa có trong script, làm bằng trình duyệt.

1. Bằng tài khoản admin, mở https://id.zuizui.io/Admin/Accounts.
2. Tìm theo **mã nhân viên** vừa ghi ở bước 3 và kiểm tra họ tên khớp.
3. **Chỉnh sửa → Đặt lại mật khẩu**, dùng giá trị `ZUIZUI_AITEST_EMPLOYEE_PASSWORD`.

## Giới hạn an toàn

- Chỉ chạy trên staging (`zuizui.io`); không nhập thông tin này vào site nào khác.
- Chỉ tạo mới; chỉ sửa dữ liệu có tiền tố `AITEST` **hoặc** nhân viên chính tay tạo
  trong lần chạy này. Không sửa/xoá dữ liệu khác, không đổi mật khẩu tài khoản admin.
- Tài khoản admin có quyền cao: không đổi cấu hình hệ thống trừ khi được yêu cầu rõ ràng.

## Báo cáo khi kết thúc

Trả về một bảng dữ liệu đã tạo (không ghi mật khẩu):

| Loại | Tên | Mã | Ghi chú |
| --- | --- | --- | --- |
| Vị trí | JOB-AITEST-… | VTCV… | cấp bậc, chức danh, vị trí cha |
| Đơn vị | DP-AITEST-… | DP-AITEST-… | loại, cấp, đơn vị cha, quản lý bởi |
| Nhân viên | Nguyễn Văn AI … | HRW… | SĐT, CCCD, ngày bắt đầu, trường tự điền, đã đặt mật khẩu: có/không |

Tài khoản nhân viên mới có thể dùng cho test Playwright bằng cách khai báo role trong
`.env.zuizui.local` (ví dụ `ZUIZUI_EMPLOYEE_USERNAME`, `ZUIZUI_EMPLOYEE_PASSWORD`) —
xem phần Zuizui trong README.
