---
name: log-bug
description: Dùng sau khi hoàn tất round test Playwright trong HRW-Playwright để tổng hợp test fail từ terminal hoặc Platform, phân loại bug, chuẩn bị bằng chứng cho QC, kiểm tra trùng và log bug cho DEV lên HaraWorks production SCF bằng BOTQC. Dùng cả khi kiểm tra phiên Task, đăng nhập lại BOT hoặc đối soát lượt ghi bị gián đoạn.
---

# Log bug sau vòng test

Chạy từ thư mục gốc HRW-Playwright. Dùng CLI có sẵn trong `scripts/bug-bot/`. Xem [hướng dẫn cấu hình BOT](../../README.md#bot-ghi-lỗi-từ-playwright) khi thiếu cấu hình. Không gọi mutation trực tiếp hay dùng trình duyệt để bỏ qua bước duyệt.

## Đích chính thức cho DEV

- Mặc định ghi lên **HaraWorks production, org SCF**, kể cả khi test chạy trên staging. Dùng tài khoản `botqc` với `HARAWORKS_BOTQC_ROLE=QC`. Giá trị QC là vai trò, không phải tên đăng nhập. Không dùng admin DEMO hoặc tài khoản cá nhân thay thế.
- Lấy URL task function của đúng đợt từ yêu cầu hoặc ngữ cảnh hiện tại. Nếu thiếu, hỏi QC. Không dùng lại task thử nghiệm của lượt trước. Đích SCF phải có host `tasks.haraworks.vn`. Nếu link khác với đích yêu cầu, dừng để làm rõ.
- Trong cùng phiên shell, đặt `export HRW_TASK_ORG=SCF` cho cả auth, xem trước và ghi. Nếu chạy lệnh ở các shell riêng, đặt lại biến này cho từng lệnh. Chỉ chọn `HRW_TASK_ORG=DEMO` khi được yêu cầu thử nghiệm DEMO rõ ràng. Staging Zuizui chỉ dùng khi được yêu cầu riêng.
- Trong `.env.haraworks.local`, kiểm tra sự hiện diện của `HARAWORKS_BOTQC_ORG_CODE=SCF`, `HARAWORKS_BOTQC_ROLE=QC`, `HARAWORKS_BOTQC_USERNAME`, `HARAWORKS_BOTQC_PASSWORD`, `HARAWORKS_BOTQC_USER_ID`, `HARAWORKS_BOTQC_ORG_ID`. Hai ID phải được xác minh trước. Thiếu cấu hình thì báo tên biến cần bổ sung. Không in bí mật, sao chép phiên hoặc dùng ID của DEMO.
- Việc chọn SCF mặc định không cấp quyền tự ghi. Phải duyệt mã riêng cho từng đích và lượt ghi. Không dùng lại mã duyệt hoặc trạng thái log của DEMO cho SCF.

## 1. Giữ kết quả đúng lượt

- Xác định thư mục run, thời gian, module và project từ lệnh vừa chạy hoặc thông tin Platform. Kiểm tra `results.json` và các attachment trước khi kết quả bị ghi đè. Nếu nhiều lượt phù hợp, hỏi người dùng chọn lượt. Không tự chạy lại test để lấy ảnh.
- Với terminal, thường dùng `RUN_DIR=test-results`. Với Platform, đặt `RUN_DIR` bằng thư mục của đúng lượt chứa `results.json` và `artifacts/`. Nếu đã có báo cáo cho lượt này, ưu tiên dùng lại bản QC đã sửa.
- Đặt `SOURCE_ENV` theo môi trường **chạy test**. Đích ghi do link task function quyết định riêng. Nếu JSON có nhiều project, xử lý từng project riêng. Không tự suy đoán môi trường từ URL đích.

Ví dụ với một lượt terminal trên staging, tạo báo cáo cục bộ bằng lệnh sau.

```sh
RUN_DIR=test-results
SOURCE_ENV=staging
npm run bug:report -- --run "$RUN_DIR" --env "$SOURCE_ENV"
```

Nếu cùng lượt đã log ở đích khác, tạo bản sao Markdown riêng cho SCF trong cùng thư mục run. Giữ manifest, ảnh, ID và state gốc, đối chiếu trạng thái theo đúng tổ chức và [QC]. Không chuyển link hoặc trạng thái của tổ chức cũ sang báo cáo SCF.

Đặt `REPORT` bằng đường dẫn `.bug-reports/<runId>/report.md` CLI vừa in hoặc bản sao SCF của lượt đó. Giữ nguyên thư mục run, `manifest.json`, `img/` và lịch sử `state.json`. Không commit báo cáo, ảnh hoặc phiên đăng nhập.

## 2. Phân loại và chuẩn bị cho QC

Đối chiếu kết quả cuối sau retry với đặc tả, test case và bằng chứng đúng vai trò. Phân biệt lỗi sản phẩm, lỗi script/selector, dữ liệu hoặc môi trường, và trường hợp chưa đủ căn cứ. Tách flaky, skipped, interrupted và lỗi kỳ vọng trước. Không suy ra số bug từ số test fail. Nếu không có bug cần ghi, báo lý do và dừng trước khi đăng nhập.

Trong `report.md`, giữ nguyên ID BUG, bug-key, cấu trúc mục và dòng trạng thái. Chỉ chọn `[x]` cho lỗi sản phẩm thuộc phạm vi QC đã chọn hoặc giao agent chọn. Nếu chưa rõ lựa chọn, gửi danh sách đề xuất. Kiểm tra cả các mục đã được tick từ trước. Không tự thay lựa chọn của QC.

- Viết tiêu đề ngắn mô tả hành vi sai, ví dụ `Lưu nháp lần hai tạo thêm bản nháp`. CLI thêm `[BUG]` và đưa mã test case vào mô tả. Không thêm mã vào tiêu đề Task.
- Điền mức độ `Critical`, `High`, `Major` hoặc `Minor` theo ảnh hưởng. Hoàn thiện mô tả, URL sạch, bước tái hiện theo vai trò, kết quả mong đợi, thực tế và dữ liệu test. Đánh dấu thông tin cần xác nhận, không bịa bước hoặc kết quả.
- Xem từng ảnh được chọn. Loại dữ liệu riêng tư, token, cookie, thông tin đăng nhập và URL ký. Nếu ảnh không an toàn, bỏ tham chiếu trong Markdown và báo bước thiếu. Chỉ dùng ảnh trong manifest đúng bug và bước, mỗi ảnh một dòng. Không đính kèm trace hoặc ảnh fail thô. Ảnh PNG tối đa 15 MiB mỗi file. `HRW_STEP_SHOTS=1` chỉ có tác dụng khi chạy test đã tích hợp `stepWithShot`.

## 3. Xem trước và xin duyệt

**Nếu chỉ được kiểm thử cục bộ, dừng ở báo cáo.** Cả hai lệnh dưới đều truy cập Task thật. Khi được phép, lấy `PARENT` từ URL task function của đúng đợt, không dùng lại đích của lượt khác. Phải có đúng một task con `[QC]` đang mở và một `[DEV]`. Bug nằm dưới `[QC]`, giao cho người nhận `[DEV]`, người nhận `[QC]` duyệt.

Chọn một chế độ phù hợp. Không in file môi trường hay hỏi mật khẩu trong chat.

**Tài khoản ZUIZUI mặc định** chỉ xem trước staging khi được cho phép, cần `ZUIZUI_USER_ID` và `ZUIZUI_ORG_ID` đã xác minh cùng cấu hình đăng nhập. Chế độ này không cấp mã ghi. Khi chưa có BOT riêng, dừng sau xem trước.

```sh
npm run bug:log -- --report "$REPORT" --parent "$PARENT" --staging-default
```

### Kiểm tra phiên trước khi dùng BOT

Nếu người dùng chỉ yêu cầu quản lý phiên, thực hiện đúng thao tác được yêu cầu rồi dừng. Không cần report cho lệnh auth. Bỏ qua nhóm lệnh này khi chỉ lập báo cáo cục bộ hoặc dùng `--staging-default`.

1. Chọn `TARGET_ENV` theo host của `PARENT` hoặc môi trường người dùng chỉ định. Dùng `production` cho `tasks.haraworks.vn`, `staging` cho `tasks.zuizui.io`. Chạy `npm run auth:status -- --env "$TARGET_ENV"` khi được phép truy cập Task. Lệnh chỉ đọc và dùng chung cache với `bug:log`.
2. Nếu `valid` (0), dùng lại phiên. Nếu `missing` hoặc `expired` (2) và được phép đăng nhập, chạy `npm run auth:login -- --env "$TARGET_ENV"`. Khi Chromium yêu cầu Cloudflare, báo QC xác minh thủ công trong cửa sổ đang mở trong 5 phút. Kiểm tra lại status sau khi đăng nhập. Nếu lỗi (1), kiểm tra cấu hình, quyền file hoặc kết nối. Không xoá phiên hay đổi tài khoản để thử tiếp khi danh tính không khớp.
3. Chỉ khi được yêu cầu đăng xuất, chạy `npm run auth:logout -- --env "$TARGET_ENV"`. Lệnh xoá phiên cục bộ. Không sao chép hay in cookie hoặc storageState. Phiên hợp lệ chưa xác nhận quyền dự án hay quyền ghi theo kế hoạch.

### Xem trước cho DEV trên SCF

Kiểm tra lại ảnh, URL và nội dung trước khi chuyển bằng chứng từ môi trường nguồn sang SCF. Loại thông tin riêng tư không cần thiết. Sau khi xác minh phiên, chạy từ thư mục gốc với `REPORT` và `PARENT` đã chọn.

```sh
HRW_TASK_ORG=SCF npm run bug:log -- --report "$REPORT" --parent "$PARENT"
```

Nếu thử trên DEMO, thay SCF bằng DEMO trong cả lệnh xem trước và ghi. Với BOT staging, bỏ tiền tố `HRW_TASK_ORG=SCF` và dùng link Zuizui cùng `ZUIZUI_BOT_*`.

Đối chiếu bảng với report, tài khoản, tổ chức, project, parent, người nhận và người duyệt. Trình QC từng key, tiêu đề, mức độ, ảnh có/thiếu, link trùng và hành động. `create` tạo mới, `skip` bỏ qua, `recur` tạo tái phát khi các bản trùng đã đóng ở lượt trước, `block` cần đối soát. Giữ nguyên key kể cả khi đổi tiêu đề. Không tạo thủ công để né chặn.

Nếu cần ghi, gửi đường dẫn report, đích, danh sách thao tác và **mã SHA-256 đầy đủ do CLI in**. Yêu cầu QC duyệt đúng mã và phạm vi. Duyệt chạy test hoặc xem trước không cấp quyền ghi. Không tự duyệt.

## 4. Ghi và đối soát

Chỉ sau khi QC duyệt đúng kế hoạch, đặt `CODE` bằng mã đã duyệt. Dùng lại đúng `REPORT` và `PARENT`. Mã dùng một lần trong 30 phút. Nếu hết hạn hoặc đầu vào, ảnh, quyền hay đích thay đổi, lập lại kế hoạch và xin duyệt mã mới.

```sh
HRW_TASK_ORG=SCF npm run bug:log -- --report "$REPORT" --parent "$PARENT" --yes --plan "$CODE"
```

- Đối chiếu từng key trong kết quả CLI, state và Markdown. Báo riêng trạng thái task và bằng chứng. Với `logged`, trả link và bước thiếu ảnh nếu có. Với `skip`, nêu lý do và link nếu có.
- Khi gặp `creating`, `created`, `unknown`, `needs_review`, timeout hoặc mất quyền, dừng thử ghi lại. So khớp ID, mã trong mô tả hoặc tiêu đề cũ, tác giả, thời gian và parent với lịch sử. Nếu chưa rõ, nhờ QC xác minh. Không xoá state, gỡ lock đang dùng, tạo lại task hay tự cleanup. Không cleanup trên production SCF hoặc DEMO.
- Kết thúc bằng tóm tắt lượt chạy, đường dẫn report, số lỗi được chọn, số tạo mới/tái phát/bỏ qua/chờ đối soát, link từng bug và việc QC còn cần kiểm tra. Nêu rõ nếu chỉ tạo báo cáo hoặc chỉ xem trước.
