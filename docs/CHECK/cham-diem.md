# Module Chấm điểm dịch vụ (SERVICEPOINT) – Tổng hợp tính năng

- **URL:** https://tasks.zuizui.io/servicepoint/checklist
- **Môi trường:** Staging (org THL), tài khoản quyền ADMIN
- **Ngày khảo sát:** 04/12/2026 (lượt 1, chỉ đọc) và 05/12/2026 (lượt 2, có ghi dữ liệu test)
- **Cách khảo sát:** dùng Playwright. Lượt 1 chỉ đọc: mở mọi trang trong menu, các bộ lọc, chi tiết phiếu, mẫu, lịch, nhóm quyền, form tạo/sửa (không lưu), vài API GET. Lượt 2 (**ngày 05/12/2026, có tạo dữ liệu test**): tạo dữ liệu tên `AITEST…` bằng chính tài khoản ADMIN (người chấm / xử lý / duyệt), đối tượng được chấm là đơn vị test **DP-AITEST-1**. Đã đi hết các luồng ghi: tạo mẫu (4 kiểu chấm, mọi thiết lập, nháp, autosave), nhân bản / đổi trạng thái / xoá mẫu, tạo và chấm phiếu chủ động, xử lý / từ chối / xử lý lại / duyệt / "Không trừ điểm" / "Đánh dấu không xử lý" phiếu không đạt, tạo lịch đủ 3 bước rồi ngưng và xoá, tạo rồi xoá nhóm quyền, đối chiếu báo cáo. Danh sách dữ liệu đã tạo ở §12. Không sửa Cấu hình, không đụng dữ liệu không phải AITEST, không xuất dữ liệu.

> Số liệu trong tài liệu là dữ liệu staging lúc khảo sát, chỉ để minh hoạ. Phần ghi **(suy luận)** là phần chưa kiểm chứng trên giao diện.

---

## 1. Mục đích

Module dùng để **chấm điểm chất lượng dịch vụ** cho **đơn vị** (cửa hàng, phòng ban) hoặc **nhân viên** theo một **mẫu chấm điểm**, tức một bộ tiêu chí. Nếu một tiêu chí không đạt, hệ thống sinh **phiếu không đạt**. Phiếu này giao cho đơn vị hoặc nhân viên xử lý, nộp bằng chứng, rồi người duyệt duyệt hoặc từ chối. Kết quả được tổng hợp ở các báo cáo.

Luồng chính:

```
Cấu hình chung (nhóm tiêu chí, VTCV xử lý, thời hạn duyệt…) + Phân quyền
   → Tạo Mẫu chấm điểm (phân đoạn, tiêu chí, kiểu chấm, điểm liệt, quyền chấm)
   → Sinh phiếu chấm điểm theo 1 trong 3 cách:
        • Lịch sinh kỳ (tự động theo chu kỳ) → Kỳ chấm điểm → nhiều phiếu (1 phiếu / đối tượng)
        • "Tạo phiếu" thủ công (Chấm điểm chủ động)
        • Tự đánh giá (lịch loại "Tự đánh giá")
   → Người chấm "Bắt đầu chấm điểm" (web hoặc app) → chấm từng tiêu chí, bằng chứng, IP/vị trí
   → Phiếu "Đã chấm điểm": tổng điểm; tiêu chí Không đạt → sinh Phiếu không đạt
   → Người xử lý xử lý phiếu không đạt (Mới → Chờ duyệt)
   → Người duyệt: Duyệt (Hoàn tất) / Từ chối (Bị từ chối → "Xử lý lại")
   → Báo cáo: Tổng quan, Chất lượng dịch vụ, Hiệu suất NV chấm, Tiêu chí, Đơn vị của tôi, NV vi phạm
```

---

## 2. Menu & đường dẫn

Sidebar mặc định thu gọn thành icon. Hai nhóm **Quản lý** và **Báo cáo** là collapse (`.hrv-collapse-header`), phải bấm thì mới hiện link con.

| Nhóm menu | Trang (tiêu đề) | Đường dẫn |
|---|---|---|
| Phiếu Chấm Điểm | Phiếu chấm điểm | `/servicepoint/checklist` |
| Phiếu Không Đạt | Phiếu không đạt | `/servicepoint/violate` |
| **Quản lý** | Kỳ Chấm Điểm | `/servicepoint/setting/gradingperiod` (**trang trắng**, xem §11) |
| | Mẫu chấm điểm | `/servicepoint/setting/templates` |
| | Lịch sinh kỳ chấm điểm | `/servicepoint/setting/schedule/list` |
| **Báo cáo** | Báo cáo vận hành tổng quan | `/servicepoint/dashboard/overall` |
| | Báo cáo chất lượng dịch vụ | `/servicepoint/dashboard/quality` |
| | Báo cáo hiệu suất nhân viên chấm điểm | `/servicepoint/dashboard/qc` |
| | Tiêu chí chấm điểm | `/servicepoint/dashboard/criteria` ("Bạn không có quyền xem báo cáo này") |
| | Báo cáo Đơn vị của tôi | `/servicepoint/dashboard/store` |
| | Báo cáo nhân viên vi phạm | `/servicepoint/dashboard/violator` |
| Cấu hình | Cấu hình | `/servicepoint/config` |
| Phân quyền | Phân quyền | `/servicepoint/permission` |

Các đường dẫn khác:
- Chi tiết phiếu chấm điểm: `/servicepoint/checklist/detail/:checklistId`
- Chi tiết phiếu không đạt: `/servicepoint/violate/detail/:issueId`. Breadcrumb: "Danh sách phiếu không đạt / Chi tiết phiếu #<mã>".
- Chi tiết mẫu, lịch sinh kỳ và nhóm quyền mở dạng **drawer** bên phải, URL không đổi. Form "Chỉnh sửa mẫu chấm điểm" mở toàn màn hình, URL cũng không đổi.
- Hầu hết các trang có nút nổi **"Đóng góp ý kiến"**.

API chính (prefix `https://tasks.zuizui.io/call/ta_api/`, kèm query `_hid`):

| Chức năng | API |
|---|---|
| Danh sách phiếu chấm | `GET v2/servicepoint/checklist/paging?tabId=&page=&sortType=&statusPoint=&statusExpired=&assignToIds=&entityIds=&isFollowing=` |
| Chi tiết phiếu chấm | `GET servicepoint/checklist/get?id=`, `GET servicepoint/issue/getbychecklist?checkListId=` |
| Danh sách / chi tiết phiếu không đạt | `GET v2/servicepoint/issue/paging?...`, `GET servicepoint/issue/getDetail?id=`, `GET servicepoint/issuehistory/get?issueid=` |
| Mẫu chấm điểm | `GET servicepoint/template/paging`, `template/get?id=`, `template/getall`, `template/getall/in_charge`, `template/currentuser/byjobtitle` |
| Lịch sinh kỳ / Kỳ | `GET servicepoint/schedule/paging`, `schedule/get?id=`, `GET servicepoint/campaign/paging?typeApplyTo=&timeStatus=` |
| Cấu hình | `GET servicepoint/setting/get`, `servicepoint/group/all` (nhóm tiêu chí), `servicepoint/reason_not_do_issue/all` |
| Phân quyền | `GET servicepoint/permission/all`, `servicepoint/member/all?status=1` |
| Báo cáo | `GET report/servicepoint/count`, `top_issue`, `by_department`, `qc_new`, `checklist_v2`, `v2/checklist*`, `v2/issue`, `checklistbydep`, `statisticsissues`, `avglastsixmonth`; `servicepoint/report/violator` |

API ghi (quan sát ở lượt 2, cùng prefix `ta_api/servicepoint/` trừ khi ghi khác):

| Thao tác | API |
|---|---|
| Mẫu: autosave nháp lần đầu / các lần sau, Lưu nháp | `POST template/add_draft` (status 3) / `PUT template/update_draft` |
| Mẫu: Tạo mẫu từ nháp, Cập nhật | `PUT template/update` (status 1) |
| Mẫu: Nhân bản (lưu bản sao) | `POST template/add` |
| Mẫu: bật/tắt trạng thái, Xoá | `PUT template/update_status/{id}`, `DELETE template/delete` |
| Tạo phiếu chủ động | `POST v2/servicepoint/checklist/generateondemandassigners` |
| Bắt đầu chấm, lưu tạm khi chấm | `PUT checklist/update/reasonNotFitIP`, `POST`/`PUT checklist/temp` |
| Hoàn tất chấm điểm | `PUT checklist/update/checklistitems` + `POST issue/deletebycodeall` |
| Xoá phiếu chấm | `DELETE checklist/delete` |
| Phiếu không đạt: đổi người xử lý / đổi thời hạn | `PUT issue/update/assigner`, `PUT issue/update/enddate` |
| Phiếu không đạt: xử lý (2), từ chối (3), duyệt (4), không xử lý (6) | `PUT issue/update/processingstatus` (field `status`, `rejectReason`, `reasonNotDoIssue`…) |
| Tạo / xoá phiếu không đạt thủ công | `POST v2/servicepoint/issue/add` (response không trả id) / `DELETE issue/deletebyid` |
| Lịch: tạo, ngưng, xoá | `POST schedule/validate` + `POST schedule/add`, `PUT schedule/updatestatus` (status 2), `DELETE schedule/delete` |
| Nhóm quyền: tạo, xoá | `POST permission/add`, `DELETE permission/delete` |
| Phụ: chọn người/đơn vị trong picker | `POST hr_api/searchindex` (lưu "tìm kiếm gần đây") |

---

## 3. Khái niệm chính

| Khái niệm | Ý nghĩa |
|---|---|
| **Mẫu chấm điểm** (template) | Bộ tiêu chí, chia theo **phân đoạn**, kèm thiết lập quyền chấm và cách xử lý phiếu không đạt. Trạng thái: Đang hoạt động / Ngưng hoạt động / Nháp. |
| **Loại đối tượng được chấm** | **Đơn vị** hoặc **Nhân viên** (`typeApplyTo` 1/2). |
| **Loại chấm điểm** | **Kiểm tra theo kỳ** (sinh từ lịch, người khác chấm), **Tự đánh giá** (đơn vị tự chấm, sinh từ lịch), **Chấm điểm chủ động** (tạo phiếu thủ công khi cần; mẫu phải bật "Cho phép chấm điểm chủ động"). |
| **Lịch sinh kỳ** | Lịch lặp lại (mỗi ngày / hàng tuần / hàng tháng, có thể nhiều giờ trong ngày) để tự sinh **kỳ chấm điểm** và phiếu cho từng đối tượng. |
| **Kỳ chấm điểm** (campaign) | Một lần sinh từ lịch. Tên dạng "<tên lịch> dd/mm/yyyy" và thêm "(2)", "(3)"… nếu sinh nhiều lần trong ngày. API trả `totalStore`/`completedStore` (số đơn vị đã chấm trên tổng). |
| **Phiếu chấm điểm** (checklist) | Một lần chấm cho một đối tượng. Tên dạng "<kỳ/mẫu> dd/mm/yyyy[ hh:mm] - <đối tượng>". Trạng thái: Chưa chấm điểm / Đã chấm điểm. Có cờ **Hết hạn**. |
| **Tiêu chí liệt** | "Điểm liệt trong phân đoạn" hoặc "Điểm liệt toàn bộ phiếu": nếu không đạt, các tiêu chí cùng phân đoạn hoặc cả phiếu không được tính điểm. |
| **Phiếu không đạt** (issue) | Sinh ra khi một tiêu chí không đạt, hoặc tạo thủ công / "tạo nhanh". Có người xử lý, người duyệt, thời hạn xử lý, hạn duyệt và điểm trừ. Trạng thái: **Mới → Chờ duyệt → Hoàn tất / Bị từ chối**, thêm **Không xử lý** (API `status` 1/2/4/3/6). |
| **Nhóm tiêu chí** | Phân loại tiêu chí (Đồng phục, Thái độ, Không gian…), khai báo trong Cấu hình. |
| **Người phụ trách** | Thiết lập trên mẫu để giới hạn phạm vi dữ liệu của người đã được phân quyền. |

---

## 4. Phiếu chấm điểm (`/servicepoint/checklist`)

Thanh trên cùng: các tab, ô tìm kiếm "Nhập tên phiếu để tìm kiếm...", nút **Xuất dữ liệu** và **Tạo phiếu**. Dòng dưới có "Bộ lọc đang áp dụng" (chip, nút "Đặt lại"), phân trang "1 - 39 trong số 39" và icon phễu (bộ lọc).

### 4.1 Tab

| Tab | `tabId` | Bộ lọc mặc định trên URL | Ghi nhận lúc khảo sát |
|---|---|---|---|
| Cần chấm (badge số) | 1 | `statusExpired=4&statusPoint=1&assignToIds=<tôi>`, chip "Trạng thái hết hạn" | 39 phiếu (04/12), còn 1 sau 0h ngày 05/12 vì phần lớn hết hạn lúc 23:59 |
| Đã chấm | 2 | `statusPoint=2&assignToIds=<tôi>` | có dữ liệu |
| Chấm cho tôi | 3 | `entityIds=<tôi>&statusPoint=2`, chip "Tình trạng chấm" | 0 |
| Chấm đơn vị của tôi | 4 | `entityIds=<các đơn vị của tôi>&statusPoint=2` | 7 |
| Đang theo dõi (badge) | 5 | `isFollowing=true` | 1 |
| Tất cả | 10 | không | 19.469 phiếu |

Cột: **Phiếu chấm điểm**, **Đối tượng được chấm** (icon cửa hàng/nhân viên), **Người chấm** (avatar, "+N"), **Thời hạn chấm** ("08:00 4 thg 12 - 23:59 4 thg 12"), **Điểm** ("Chưa chấm" hoặc "x/ tổng", kèm nhãn "Hết hạn"). Bấm dòng để mở chi tiết.

**Bộ lọc** (drawer): Thời gian tạo, Thời hạn chấm, Thời gian thực chấm, Tình trạng chấm, Trạng thái hết hạn, Mẫu chấm điểm. Ghi chú: "hệ thống chỉ hiển thị các phiếu được tạo trong 6 tháng gần nhất". Nút **Áp dụng**.

### 4.2 Modal "Tạo phiếu chấm điểm" (đã tạo thật ở lượt 2)

| Trường | Kiểu / giá trị |
|---|---|
| Loại đối tượng được chấm | Radio: Đơn vị / Nhân viên |
| Đối tượng được chấm điểm | Chọn đơn vị/nhân viên |
| Mẫu chấm điểm | Dropdown, chỉ các mẫu đang hoạt động có bật chấm chủ động mà user được phép chấm (38 lựa chọn; mẫu đã ngưng không có). **Modal chọn sẵn một mẫu** ("Mẫu chấm điểm làm báo cáo"), dễ tạo nhầm mẫu |
| Nút | Hủy / **Tạo phiếu** (disabled tới khi chọn đối tượng) |

Kết quả khi tạo (`generateondemandassigners`):
- Tên "<mẫu> dd/mm/yyyy HH:mm - <đối tượng>", "Loại chấm điểm: Chấm điểm chủ động", "Kỳ chấm điểm: -".
- Người chấm là người tạo. **Thời hạn chấm = thời điểm tạo + 30 ngày** (10:04 05/12 → 10:04 04/01/2027).
- Lịch sử: "… đã tạo phiếu chấm điểm".
- Menu "…" của phiếu chủ động chưa chấm chỉ có **Xóa** (không có đổi hạn / đổi người chấm như phiếu theo kỳ). Xoá hiện popup "Xóa phiếu chấm điểm … Lưu ý: tất cả các bằng chứng và phiếu không đạt sinh ra trong phiếu cũng sẽ bị xoá" → `DELETE checklist/delete`.

### 4.3 Màn hình chấm điểm (web)

- Bấm **Bắt đầu chấm điểm**: gọi `reasonNotFitIP` và tạo bản chấm tạm phía server (`checklist/temp`); mỗi thao tác chấm `PUT temp`.
- Thanh dưới: "Đã chấm x/7 | Tổng điểm y/145", nút **Hủy** và **Hoàn tất chấm điểm** (chỉ bật khi đã chấm đủ mọi tiêu chí). Tổng điểm cập nhật trực tiếp và áp dụng điểm liệt ngay.
- Giao diện theo kiểu chấm:
  | Kiểu | Giao diện |
  |---|---|
  | Đạt/Không đạt | 2 nút tròn ✓ / ✗ |
  | Linear Scale | dãy nút số (2/4/6/8/10), ghi "Tối thiểu 6 điểm để đạt" |
  | Nhập điểm | slider + ô số; nhập 150 bị kẹp về 100 (max) |
  | Thang điểm kèm quy chuẩn | các dòng radio "điểm – quy chuẩn", ghi "Điểm tối thiểu để đạt tiêu chí là 5" |
- Chọn **Không đạt** mở popup **"Bằng chứng không đạt"**:
  - Cảnh báo nếu là tiêu chí liệt ("Điểm của các tiêu chí trong cùng phân đoạn bằng 0…" / "Điểm của phiếu bằng 0 nếu…").
  - Hình ảnh/video* (tối đa 30Mb), Mô tả* (có chip gợi ý từ "Nội dung lỗi gợi ý"), Phân loại lỗi* (nếu tiêu chí bật).
  - "Thời hạn xử lý phiếu không đạt (Không bắt buộc)": **Khoảng thời gian** (1/2/4/8 tiếng, Hết hôm nay, Đến 12h trưa mai, Hết ngày mai; mặc định theo mẫu, 2 tiếng) hoặc **Ngày cố định**.
  - **Nhân viên vi phạm** (chỉ tiêu chí "Vi phạm thuộc cá nhân", không bắt buộc lúc chấm): Trong đơn vị / Trong công ty / Ngoài hệ thống (nhập tên tự do).
- Tiêu chí "Không tạo phiếu không đạt": chọn ✗ không mở popup. Tiêu chí "Không cần xử lý": popup ghi "Phiếu này không yêu cầu xử lý và nhập bằng chứng." Tiêu chí bắt buộc bằng chứng khi Đạt: chọn ✓ mở popup **"Bằng chứng đạt"**, Xác nhận chỉ bật khi có cả ảnh và mô tả.
- Mỗi bằng chứng đã nhập có link **Chỉnh sửa**.
- **Hoàn tất chấm điểm không có bước xác nhận**; toast "Hoàn tất phiếu chấm điểm thành công." Phiếu không đạt được sinh ngay.
- Mở lại phiếu đang chấm dở: popup **"Phiếu đang chấm"** — "Bạn có muốn chấm tiếp tục phiếu này?" với **Chấm lại từ đầu / Tiếp tục chấm** (xem lỗi §11.1 #17).

Kết quả kiểm chứng trên mẫu AITEST (tối đa 145 điểm):
- Phiếu 1: TC1 ✗ (liệt phân đoạn), TC2 = 8, TC3 = 50, TC4 = 2, TC5 ✗, TC6 ✗, TC7 ✓ → **57/145**, đúng kỳ vọng (TC2 bị liệt về 0). Sinh 3 phiếu không đạt (TC1, TC4, TC6); TC5 không sinh phiếu; TC3 = 50 ≥ 30 nên Đạt.
- Phiếu 2: mọi tiêu chí Đạt trừ TC7 ✗ (liệt toàn phiếu) → **0/145**, mọi `actualPoint` = 0. Đúng kỳ vọng.

### 4.4 Chi tiết phiếu (`/servicepoint/checklist/detail/:id`)

Header: tên phiếu, dòng "Tạo bởi <người> vào <ngày giờ>" và menu "…":
- Phiếu **chưa chấm**: Thay đổi ngày hết hạn / Thay đổi người chấm / Xóa.
- Phiếu **đã chấm** (đã hết hạn): chỉ có **Xóa**.

**Phiếu chưa chấm:** liệt kê tiêu chí theo phân đoạn ("Tiêu chí 1. Khu vực bãi xe…"). Mỗi tiêu chí con ghi số điểm, có thể có nhãn "Điểm liệt trong phân đoạn" hoặc "Cá nhân", và link "Xem hướng dẫn chấm điểm". Nút dưới cùng **"Bắt đầu chấm điểm"** (xem §4.3).

**Phiếu đã chấm:**
- Tab lọc tiêu chí: **Tất cả (n) / Không đạt (n) / Đạt (n)**.
- Thẻ tiêu chí: nhãn liệt, tên tiêu chí, điểm "8/9 điểm", icon đạt (✓ xanh), mục "Bằng chứng đạt" (nếu có) và "Xem hướng dẫn chấm điểm".
- "Bình luận liên quan": ô viết bình luận, đính kèm ảnh.
- Khung phải trên: **Tổng điểm**, Người chấm điểm, Thời gian chấm, **Thông tin IP**, **Thông tin vị trí** (lat;long, nếu có).
- Khung phải dưới gồm 2 tab:
  - **Thông tin phiếu**: Trạng thái (Đã chấm điểm / Chưa chấm điểm), Thời hạn chấm (+ "Hết hạn"), Đối tượng được chấm, Người chấm điểm, Kỳ chấm điểm, Mẫu chấm điểm, Loại chấm điểm, Mô tả.
  - **Lịch sử cập nhật phiếu**, ví dụ "Hệ thống đã tạo phiếu chấm điểm mẫu … theo lịch sinh Kỳ lúc …", "… đã hoàn tất phiếu chấm điểm. Điểm của phiếu: 13 điểm lúc …".
- Khối **Người theo dõi** có icon bút để sửa.
- Lượt 2 ghi nhận thêm: khung phải có "**Số phiếu không đạt phát sinh**: Tổng n, Chưa hoàn tất n"; lịch sử ghi từng lần tạo phiếu không đạt. Thông tin IP là `172.71.x.x` (suy luận: IP edge Cloudflare, không phải IP người chấm); **không có Thông tin vị trí** dù trình duyệt đã cấp quyền định vị. Tiêu chí bị liệt vẫn hiển thị điểm đã chọn ("8/10 điểm") dù API `actualPoint` = 0 (§11.1).

---

## 5. Phiếu không đạt (`/servicepoint/violate`)

Có ô tìm kiếm "Nhập tên phiếu để tìm kiếm...", nút **Xuất dữ liệu**, **Tạo phiếu** và icon phễu.

### 5.1 Tab

| Tab | `tabId` | Bộ lọc mặc định |
|---|---|---|
| Cần xử lý (badge) | 1 | `status=1,3` (Mới, Bị từ chối), `assignTo=<tôi>`, `expiredFrom/To` = khoảng **-1 tháng → +1 tháng** quanh hôm nay. Chip "Trạng thái phiếu (2)", "Thời hạn xử lý" |
| Cần duyệt (badge) | 2 | `status=2`, `resultApproved=<tôi>`, cùng khoảng thời hạn |
| Đơn vị của tôi | 3 | `entityIds=<đơn vị của tôi>`, khoảng thời hạn |
| Tất cả | 10 | không (79 phiếu) |

Cột: **Mã phiếu** (#1341), Phiếu không đạt, Thời gian tạo, Bằng chứng, Đối tượng được chấm, Người xử lý, **Thời hạn xử lý** (+ "Trễ hạn"), Kết quả xử lý, Ghi chú kết quả xử lý, Người duyệt, **Trạng thái** (Mới / Chờ duyệt / Hoàn tất / Bị từ chối).

**Bộ lọc:** Thời hạn xử lý, Thời gian tạo, Trạng thái, Tình trạng trễ hạn, Mẫu chấm điểm, Nhóm tiêu chí (ghi chú 6 tháng). Nút Áp dụng.

Cột "Kết quả xử lý" hiện "Không có" hoặc mô tả kết quả.

### 5.2 Modal "Tạo phiếu không đạt" (đã tạo thật ở lượt 2)

| Trường | Ghi chú |
|---|---|
| Loại đối tượng được chấm | Đơn vị / Nhân viên |
| Chấm cho | đối tượng |
| Mẫu chấm điểm | dropdown (mẫu bật "Cho phép tạo nhanh" mà user thuộc đối tượng được quyền; 23 lựa chọn) |
| Tiêu chí không đạt | mọi tiêu chí thuộc mẫu, **kể cả tiêu chí đặt "Không tạo phiếu không đạt"** |
| Hình ảnh/video bằng chứng | kéo thả / chọn file, tối đa 30Mb |
| Mô tả | text |
| Chọn thời hạn xử lý | datetime, mặc định thời điểm hiện tại + 2 giờ (đã kiểm chứng) |
| Nút | Đóng / **Xác nhận** |

Tạo → `POST v2/servicepoint/issue/add`. Phiếu có "Phiếu này không phát sinh từ phiếu chấm điểm"; với tiêu chí Linear 2/4/6/8/10, điểm trừ ghi **8** (suy luận: 10 − mức thấp nhất 2, cần xác nhận). Menu "…" có **Xóa** → popup "Xác nhận xóa phiếu không đạt" → `DELETE issue/deletebyid`.

### 5.3 Chi tiết phiếu không đạt (`/servicepoint/violate/detail/:id`)

- **Timeline bên trái:**
  - "Đã tạo phiếu": người tạo, thời gian, ảnh bằng chứng, Nội dung, Tiêu chí không đạt, Nhóm tiêu chí ("Chưa thiết lập" nếu trống).
  - "Đã xử lý phiếu": Kết quả xử lý, Mô tả, nhãn "Trễ hạn" nếu nộp muộn. Nếu phiếu đang Chờ duyệt và user là người duyệt thì có hai nút **Từ chối / Duyệt**.
  - Nếu đã từ chối: "Đã từ chối <giờ> bởi <người>, Lý do: …" và nút **Xử lý lại**.
  - Nếu tiêu chí đặt "Không cần xử lý phiếu không đạt": dòng "Phiếu không đạt này không yêu cầu xử lý và điền bằng chứng" và trạng thái đi thẳng tới Hoàn tất.
- **Tab:** Bình luận / Lịch sử cập nhật.
- **Thông tin phiếu:** badge trạng thái, **Hạn duyệt** (khi Chờ duyệt), Thời hạn xử lý ✎, Người xử lý ✎, Người duyệt ✎, **Điểm trừ**, Phiếu chấm điểm phát sinh (link, hoặc "Phiếu này không phát sinh từ phiếu chấm điểm"), Mẫu chấm điểm.
- **Thông tin cửa hàng:** Tên cửa hàng, Địa chỉ, Cửa hàng trưởng, Số điện thoại, Khu vực.
- Menu "…" ở header: **Chỉnh sửa** (popup "Chỉnh sửa phiếu không đạt": Hình ảnh không đạt, Mô tả, nút Cập nhật — mở, không lưu), **Đánh dấu không xử lý**, **Xóa** (phiếu thủ công).

**Thuộc tính phiếu sinh từ chấm điểm (kiểm chứng):**
- Tên phiếu = mô tả bằng chứng (không phải tên tiêu chí).
- Người xử lý mặc định = cửa hàng trưởng của đơn vị được chấm (`assignerType` 3); người duyệt = người chấm.
- Thời hạn xử lý = giờ chấm + thời hạn mặc định của mẫu (2 giờ).
- Điểm trừ = điểm tối đa − điểm chấm (TC4 thang 10, chấm 2 → điểm trừ 8).
- Tiêu chí "Không cần xử lý" sinh phiếu trạng thái **Không xử lý** (status 6), không có thời hạn.

**Luồng xử lý (đã chạy hết trên phiếu AITEST):**

| Bước | UI | Kết quả |
|---|---|---|
| Đổi người xử lý (✎) | Popup "Thay đổi người xử lý", chọn được bất kỳ nhân viên trong công ty, Đóng/Đồng ý | `issue/update/assigner`; lịch sử "đã thay đổi người xử lý từ … sang …" |
| Đổi thời hạn (✎) | Popup "Thay đổi thời hạn hoàn tất": lịch + công tắc "Thêm thời gian" | `issue/update/enddate` (giờ lưu kiểu hh:mm:59.999) |
| Đổi người duyệt (✎) | Popup "Thay đổi người duyệt kết quả" (mở, không đổi) | — |
| **Xử lý phiếu** | Form: Hình ảnh kết quả xử lý (bắt buộc để bật nút), **Nhân viên vi phạm** (bắt buộc với tiêu chí cá nhân; có lựa chọn Ngoài hệ thống), Mô tả (không bắt buộc, 2000 ký tự), nút **Hoàn tất** | status 2 **Chờ duyệt**; popup "Hoàn tất xử lý — Xử lý phiếu thành công. Kết quả sẽ được xét duyệt bởi <người duyệt>" / Đã hiểu. Hiện **Hạn duyệt** |
| **Từ chối** | Popup "Từ chối kết quả xử lý", Lý do* (2000 ký tự) | status 3 Bị từ chối; timeline "Đã từ chối … Lý do: …" và nút **Xử lý lại** |
| **Xử lý lại** | Cùng form xử lý | Timeline ghi "Kết quả xử lý lần 2" |
| **Duyệt** | Popup "Xác nhận duyệt kết quả xử lý … Lưu ý: không thể thay đổi kết quả duyệt phiếu!" + checkbox **"Không trừ điểm tiêu chí này"** | status 4 Hoàn tất. Có tick: Điểm trừ về 0, tiêu chí chuyển Đạt, điểm phiếu được tính lại |
| **Đánh dấu không xử lý** ("…") | Popup: Phân loại lý do* (danh sách từ Cấu hình), Ghi chú, checkbox "Không trừ điểm tiêu chí này" | status 6 Không xử lý; **timeline không hiển thị lý do / ghi chú** |

Tab Lịch sử cập nhật ghi "đã đổi trạng thái thành Chờ duyệt / Bị từ chối / Hoàn thành".

---

## 6. Mẫu chấm điểm (`/servicepoint/setting/templates`)

Danh sách gồm **283 mẫu**, 50 dòng/trang. Có ô tìm "Nhập tên mẫu chấm điểm để tìm kiếm...", nút **Tạo mới** và icon phễu.

Cột: Tên mẫu chấm điểm, Thời gian tạo (Bởi …), Cập nhật lần cuối (Bởi …), **Trạng thái** (chữ Đang hoạt động / Ngưng hoạt động / Nháp). Lượt 2 kiểm tra lại: **trên dòng không có switch**, chỉ có chữ trạng thái; đổi trạng thái phải vào drawer. Mẫu nháp hiện "-" ở Thời gian tạo/người tạo dù API có `createdAt`/`createdBy`. Bấm tên mẫu **nháp** mở thẳng form sửa (nút Xóa / Lưu nháp / Tạo mẫu), không mở drawer.

**Tạo mới:** bấm "Tạo mới" **không ghi gì ngay**, chỉ mở form "Tạo mẫu chấm điểm" (nút **Lưu nháp** / **Tạo mẫu**). Sau ~30 giây (ô autosave 30000 ms) form tự gọi `template/add_draft` tạo bản nháp (status 3), **kể cả khi phân đoạn/tiêu chí còn trống**; các lần sau `update_draft`. **Tạo mẫu** hiện xác nhận "Bạn có chắc chắn muốn tạo mẫu chấm điểm này?" (Đóng/Xác nhận) → `template/update` status 1.

Validation khi bấm Tạo mẫu lúc trống: "Vui lòng nhập tên mẫu chấm điểm", toast "Vui lòng nhập đủ các thông tin bắt buộc.", "Vui lòng nhập nhập tên phân đoạn" (lặp chữ "nhập"), "Vui lòng nhập tiêu chí". Không thêm được tiêu chí mới khi dòng "Nội dung lỗi gợi ý" đang để trống.

### 6.1 Drawer chi tiết mẫu (bấm tên mẫu)

- Header: tên mẫu, "Tạo bởi … vào …", badge trạng thái. Menu "…" gồm **Trạng thái hoạt động** (switch), **Chỉnh sửa**, **Nhân bản**, **Xóa**.
  - **Trạng thái hoạt động:** popup "Chuyển trạng thái — … được chuyển trạng thái sang ngưng hoạt động. Bạn có muốn tiếp tục?" → `template/update_status/{id}`. Badge trong drawer vẫn "Đang hoạt động" cho tới khi tải lại.
  - **Nhân bản:** mở form "Tạo mẫu chấm điểm" điền sẵn tên "<tên> nhân bản" và chép mọi tiêu chí/thiết lập; lưu → `template/add`.
  - **Xóa:** popup "Xóa mẫu chấm điểm — Bạn có chắc chắn muốn xóa mẫu chấm điểm <tên> ?" (Đóng/Xóa) → `DELETE template/delete`.
  - Mẫu ngưng hoạt động **không còn trong "Tạo phiếu"** nhưng **vẫn có trong dropdown mẫu của form Tạo lịch** (§11.1).
- Điều hướng trái: "Danh sách tiêu chí chấm điểm" và "Thiết lập".
- Mô tả (rich text). Danh sách tiêu chí theo **phân đoạn**, mỗi tiêu chí có icon ⚙ kèm số thiết lập và số điểm. Hiển thị **Tổng điểm tối đa**, ví dụ 140.
- Thiết lập (xem bảng 6.3) hiển thị ở chế độ chỉ đọc.

### 6.2 Form "Chỉnh sửa mẫu chấm điểm" / "Tạo mẫu chấm điểm"

Góc phải trên có ô **"Thời gian tự động lưu (ms), min = 2000"**, giá trị 30000. Lượt 2 kiểm chứng: autosave **chỉ chạy với mẫu nháp**. Sửa một mẫu đang hoạt động rồi chờ 35 giây: không có request ghi; đóng bằng X (không hỏi xác nhận) thì mất thay đổi. Phím **Esc** cũng đóng form ngay, không hỏi, mất dữ liệu đang nhập.

**Thông tin cơ bản**
| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| Tên mẫu | * | text |
| Mô tả | | CKEditor (định dạng, bảng, link, ảnh, media, timestamp, tìm/thay thế, preview) |

**Danh sách tiêu chí chấm điểm:** gồm các phân đoạn, nút **Thêm phân đoạn** và **Thêm tiêu chí**, và dòng **Tổng điểm tối đa**. Bấm vào một tiêu chí để mở dạng inline:

| Trường | Bắt buộc | Giá trị |
|---|---|---|
| Tiêu chí | * | text |
| Nhóm tiêu chí | | dropdown, lấy từ Cấu hình (Đồng phục, Thái độ, Không gian, `string-without-format`) |
| Kiểu chấm | | **Đạt/Không đạt**, **Linear Scale**, **Nhập điểm**, **Thang điểm kèm quy chuẩn** |
| Điểm | | với Đạt/Không đạt: dropdown 0, 5, 10, …, 50 (bước 5) |
| Linear Scale | | "Thang điểm" chọn 2–10 mức; mặc định 5 mức 2/4/6/8/10, mỗi mức có checkbox **Đạt** |
| Nhập điểm | | slider với **Tối thiểu** 0 / **Điểm đạt** 30 / **Tối đa** 100 |
| Thang điểm kèm quy chuẩn | | **Điểm tối đa*** (10), **Điểm tối thiểu đạt*** (5); mỗi dòng: điểm + **Quy chuẩn*** (≤300 ký tự), nhãn Đạt/Không đạt tự tính. Dòng đầu khoá bằng điểm tối đa; "Thêm thang điểm" thêm dòng mặc định max−1. Nhập 52 (> max 10) vẫn lưu nháp được |
| Thêm tệp đính kèm / Thêm hướng dẫn | | link |
| Icon bên phải | | Xoá, Nhân bản, Thêm |

**Thiết lập của tiêu chí** (mở rộng "Thiết lập"):
| Tuỳ chọn | Mô tả trên UI |
|---|---|
| Tiêu chí xét điểm liệt | Không đạt thì các tiêu chí cùng phân đoạn hoặc toàn bộ phiếu không được tính điểm. Chọn **Theo phân đoạn** / **Toàn bộ phiếu** |
| Vi phạm thuộc cá nhân | Yêu cầu người xử lý phiếu không đạt điền thông tin cá nhân gây lỗi |
| Phân loại lỗi | Phân loại lỗi khi không đạt |
| Nội dung lỗi gợi ý | Gợi ý nội dung lỗi |
| Thêm bằng chứng lúc chọn giá trị "Đạt" | Hiện popup thêm hình ảnh/mô tả |
| Không tạo phiếu không đạt | Chọn "Không đạt" thì không yêu cầu bằng chứng và không phát sinh phiếu |
| Không cần xử lý phiếu không đạt | Vẫn tạo phiếu không đạt nhưng không yêu cầu xử lý |

Khoá API tương ứng (kiểm chứng khi lưu): `is_critical` + `is_All_critical` (radio phân đoạn / toàn phiếu), `is_personal`, `is_show_common_issues` + `issues[]` (nút "Thêm lỗi thường gặp"), `issue_description_suggestion` + `issueDescriptionSuggestions[]` (nút "Thêm lỗi"), `is_required_picture` / `is_required_desscription` (dropdown "Bắt buộc nhập mô tả và hình ảnh"), `is_not_created_issue`, `is_not_need_approve_issue`. Số trên icon ⚙ **không tính** "Không cần xử lý" (tiêu chí chỉ bật mục này hiện 0). Lỗi: `is_not_created_issue` bị mất sau "Lưu nháp", phải bật lại trước khi Tạo mẫu.

**Cấu trúc kiểu chấm** (theo API `template/get`, `items[].typePoint`):
| typePoint | Kiểu chấm | Tham số |
|---|---|---|
| 0 | Đạt/Không đạt | `point` cố định |
| 2 | Linear Scale (đã kiểm chứng) | `settingPoints[]`: {stt, point, isCheckAchieved}, mỗi mức có cờ "tính là đạt" |
| 3 | Nhập điểm | `settingInputPoint`: minPoint, maxPoint, **minAchieve** (ngưỡng đạt) |
| 4 | Thang điểm kèm quy chuẩn | `settingScaleStandard`: maxPoint, minAchieve, items[{point, standard (vd "Xuất sắc", "Tốt"…), isCheckAchieved}] |

`items[].type` = 1 là dòng phân đoạn, = 2 là tiêu chí (suy luận). Các cờ thiết lập trong API: `is_personal`, `is_show_common_issues`, `is_required_picture`, `is_auto_check`…

### 6.3 Thiết lập cấp mẫu

| Nhóm | Thiết lập | Ghi chú |
|---|---|---|
| Quyền & hình thức chấm điểm | Mẫu chấm điểm áp dụng cho | Radio Đơn vị / Nhân viên |
| | Cho phép chấm điểm chủ động | Bật thì phải chọn **Đối tượng được quyền chấm*** (picker người/cây; API `isOnDemand`, `allowEntityServicePoint`) |
| | Chỉ cho phép chấm điểm bằng ứng dụng Haraworks trên điện thoại | Bắt chụp ảnh trực tiếp |
| | Chọn sẵn giá trị "Đạt" khi bắt đầu chấm điểm | |
| | Yêu cầu nhập bằng chứng lúc chọn giá trị "Đạt" | |
| | Xác thực vị trí khi chấm điểm | Kiểm tra người chấm đứng đúng địa điểm đơn vị |
| | Giới hạn người phụ trách | Giới hạn phạm vi dữ liệu của người đã được phân quyền. Mặc định hiển thị "Tất cả người dùng" |
| | Người theo dõi phiếu mặc định | Xem và nhận thông báo về phiếu phát sinh |
| Xử lý phiếu không đạt | Cho phép tạo nhanh phiếu không đạt | Bật thì phải chọn **Đối tượng được quyền tạo phiếu không đạt*** (API `isAllowIssue`, `allowIssue`) |
| | Cho phép xử lý phiếu không đạt đã hết hạn | Xử lý sau hạn bị ghi nhận trễ hạn |
| | Thời hạn xử lý phiếu không đạt mặc định | số + **Giờ/Phút***. Mẫu mới mặc định **2 Giờ**, lưu thành `defaultTimeToHandleIssueSetting={value:2,type:1}` và `defaultTimeToHandleIssue=120` (phút) |

Nút cuối form: **Cập nhật** (mẫu đang hoạt động) hoặc **Lưu nháp / Tạo mẫu** (nháp, tạo mới). Đóng form bằng nút X ở góc trái.

API mẫu còn có `settingIP`/`settingIPCondition` (chấm theo IP, có mẫu tên "Check chấm điểm theo IP") nhưng không thấy trên UI của mẫu đã mở (suy luận: chỉ hiện khi bật cấu hình nào đó).

---

## 7. Lịch sinh kỳ (`/servicepoint/setting/schedule/list`)

Danh sách **118 lịch**. Có ô tìm "Nhập tên lịch để tìm kiếm..." và nút **Tạo lịch**.

Cột: Tên lịch, Mẫu chấm điểm, Đối tượng được chấm (Đơn vị/Nhân viên), Loại chấm điểm (Kiểm tra theo kỳ / Tự đánh giá), **Chu kỳ lặp lại** ("Mỗi ngày", "Hàng tuần, vào ngày Thứ 2,Thứ 3…", "Hàng tháng, vào ngày 1,16"), Thời gian tạo, Cập nhật lần cuối, Trạng thái (HOẠT ĐỘNG / NGƯNG HOẠT ĐỘNG).

**Drawer chi tiết lịch** (ví dụ "Test cấu hình mẫu chấm điểm"): người tạo, trạng thái, "Loại đối tượng được chấm - Loại chấm điểm" (Đơn vị - Kiểm tra theo kỳ), Mẫu chấm điểm, chu kỳ (Mỗi ngày), Ngày bắt đầu, **Thời hạn chấm** (1 ngày), **Thời gian kỳ chấm điểm được tạo** (8:00, 15:15, 15:30, 16:00), bảng **Đơn vị được chấm (n)** gồm cột Đơn vị (kèm đơn vị cha) và Người chấm.

**Form "Tạo lịch"** (drawer, 3 bước: 1 Thông tin cơ bản → 2 Danh sách chấm điểm → 3 Chu kỳ). Đã đi hết 3 bước ở lượt 2:

Bước 1 – Thông tin cơ bản:
| Trường | Giá trị |
|---|---|
| Tên lịch | text |
| Đối tượng được chấm | chọn |
| Mẫu chấm điểm | chọn (222 lựa chọn, **gồm cả mẫu ngưng hoạt động**) |
| Loại chấm điểm | Kiểm tra theo kỳ / Tự đánh giá |
| Thời hạn xử lý phiếu không đạt | "Người chấm điểm tự thiết lập" / "Là ngày cố định, tính từ thời gian sinh kỳ" + số Ngày |
| Nút | Tiếp tục (disabled tới khi nhập đủ) |

Bước 2 – "Thiết lập đơn vị được chấm": nút **Thêm đơn vị** mở modal chọn **Đơn vị** + **Người chấm** → Lưu. Bảng có ô tìm, bộ lọc Người chấm, checkbox chọn dòng.

Bước 3 – "Thiết lập chu kỳ":
| Trường | Giá trị |
|---|---|
| Ngày bắt đầu | mặc định hôm nay |
| Lập lịch | mặc định "Hàng tháng, vào ngày <hôm nay>". Popup "Lặp lại": Chu kỳ **Tháng** (chọn ngày 1–31) hoặc **Tuần** (T2–CN) |
| Thời gian tạo lịch | giờ, bước 15 phút; "+ Thêm giờ" |
| Thời hạn của một kỳ | số + Ngày |
| Nút | **Tạo lịch** → xác nhận "Bạn có chắc chắn muốn tạo lịch này?" (Đóng/Đồng ý) → `schedule/validate` + `schedule/add` (status 1) |

Payload `schedule/add`: `assignerType`, `assigns[]`, `timesOfDate`, `repeatType` 1, `repeatDay` [28], `duration`, `durationType` 2, `durationExpiredType` 2, `durationExpired` 1, `startDate`.

Drawer lịch, menu "…": **Trạng thái hoạt động** / **Tạo kỳ chấm điểm bổ sung** (ẩn khi lịch ngưng) / **Chỉnh sửa** (form "Chỉnh sửa", cùng 3 bước) / **Nhân bản** / **Xoá**. Tắt trạng thái **không hỏi xác nhận** (`schedule/updatestatus` status 2). Xoá → `schedule/delete` thành công, nhưng là xoá mềm: `schedule/get` vẫn trả bản ghi với status 0, danh sách không còn.

---

## 8. Kỳ chấm điểm (`/servicepoint/setting/gradingperiod`)

**Không dùng được.** Trang trắng hoàn toàn, mất cả header và sidebar, dù vào bằng URL hay bấm menu. Console báo lỗi `Cannot read properties of null (reading 'toString')` và `(reading 'style')`, kèm nhiều resource 404. API `campaign/paging?page=1&page_size=20&typeApplyTo=1&timeStatus=1` vẫn trả 200 với 21 kỳ, gồm các trường name, endDate, status, totalStore, completedStore, lastUpdatedDate (null), completedDate (null), assignerType, typeApplyTo. Suy luận: trang liệt kê kỳ theo loại đối tượng và tình trạng thời gian, có tiến độ "đơn vị đã chấm / tổng". Lỗi có thể do field null như `lastUpdatedDate`.

---

## 9. Báo cáo

| Trang | Bộ lọc mặc định | Nội dung |
|---|---|---|
| **Tổng quan** (`/dashboard/overall`) | Mẫu chấm điểm, Đơn vị (cây). Tab **Tuần / Tháng / Quý / Tuỳ chỉnh**. "Thời gian lọc dữ liệu: 27/11/2026 - 03/12/2026" (Tuần, **không gồm hôm nay**) | Thẻ "Số phiếu chấm điểm được tạo" (588; Đã chấm 0, Chưa chấm 588, Hết hạn 64). Thẻ "Số phiếu không đạt phát sinh" (Đã hoàn tất/Chưa hoàn tất). "Thống kê phiếu chấm điểm theo loại" (tab Đơn vị/Nhân viên): 3 donut Kiểm tra theo kỳ (522), Chấm điểm chủ động (0), Tự đánh giá (84). "Thống kê theo thứ hạng" (Đơn vị/Nhân viên): 10 đơn vị có điểm dịch vụ cao nhất, Các đơn vị cần cải thiện, 10 tiêu chí thường vi phạm (đều trống) |
| **Chất lượng dịch vụ** (`/dashboard/quality`) | Chip ngày 27/11/2026–04/12/2026, Loại đối tượng | 80 đối tượng. Cột: Đối tượng được chấm, Số phiếu đã chấm, Số phiếu hết hạn, Điểm trung bình, Số phiếu không đạt phát sinh (Tổng / Đã hoàn tất / Chưa hoàn tất), Tổng số điểm trừ. Có dòng **Tổng** (0 / 361 / 0…). Nút Xuất dữ liệu |
| **Hiệu suất NV chấm điểm** (`/dashboard/qc`) | 04/11/2026–04/12/2026 | 329 nhân viên. Cột: Nhân viên (tên, chức danh), Phiếu chấm điểm đã hoàn tất, Phiếu chấm điểm chưa hoàn tất (Còn hạn / Hết hạn), Phiếu không đạt đã tạo, Phiếu không đạt đã duyệt (Đúng hạn / Trễ hạn). Nút Xuất dữ liệu |
| **Tiêu chí chấm điểm** (`/dashboard/criteria`) | — | Chỉ hiện text "Bạn không có quyền xem báo cáo này" (không style, không tiêu đề).<br>**Ghi chú phạm vi riêng lượt AITEST 08/12/2026** (không phải hành vi hệ thống): trang này nằm ngoài phạm vi xác minh quyền của lượt đó theo yêu cầu owner; owner sẽ kiểm tra thủ công lại sau. |
| **Đơn vị của tôi** (`/dashboard/store`) | Đơn vị (mặc định HRW_QC, chọn theo cây), Thời gian 1/6/2026–4/12/2026, Loại chấm điểm, Mẫu chấm điểm | **A. Báo cáo về điểm dịch vụ:** Điểm trung bình của đơn vị (73.4, 7 phiếu; Kiểm tra theo kỳ 0, Chấm điểm chủ động 17, Tự đánh giá 96); biểu đồ "Điểm trung bình trong 6 tháng gần nhất"; "Điểm trung bình trên toàn quốc" (xếp hạng đơn vị, "Chưa có dữ liệu"). **B. Thống kê về phiếu không đạt:** Tỷ lệ phân bổ theo tình trạng xử lý, Số điểm trừ, Top 5 tiêu chí phát sinh lỗi |
| **Nhân viên vi phạm** (`/dashboard/violator`) | 04/11/2026–04/12/2026, tìm "Nhập tên, mã nhân viên…" | Cột: Nhân viên, Đơn vị, Mẫu chấm điểm, Tiêu chí, Số lần vi phạm, Số điểm bị trừ (đang trống). Nút Xuất dữ liệu |

**Đối chiếu sau khi chấm (05/12/2026, gọi API với khoảng chỉ ngày 05/12):**
- Khoảng mặc định ngày 05/12: Tổng quan 28/11–04/12 (vẫn **không gồm hôm nay**), Chất lượng 28/11–05/12, Hiệu suất và NV vi phạm 05/11–05/12, Đơn vị của tôi 1/6–5/12.
- `count`: tổng 6 phiếu, **Đã chấm 2** (2 phiếu AITEST), Chấm chủ động 2, phiếu không đạt 2 (cả 2 Hoàn tất). Phiếu "Không xử lý" (#1344, #1345) không được đếm. Chưa chấm 4 và Hết hạn 4 vẫn chồng nhau như §11.1 #3.
- `top_issue`: TC1 và TC4 của mẫu AITEST, mỗi tiêu chí 1 lần.
- `qc_new` (Hiệu suất), dòng ADMIN: Đã hoàn tất 2, Phiếu không đạt đã tạo 2, Đã duyệt đúng hạn 2. Không đếm 3 phiếu không đạt khác (status 6 và phiếu thủ công đã xoá).
- `by_department` (Chất lượng): **rỗng** cho ngày 05/12, DP-AITEST-1 không xuất hiện dù đã có 2 phiếu chấm xong (suy luận: dữ liệu tổng hợp theo lô, hoặc chỉ tính phiếu theo kỳ).
- NV vi phạm (`report/violator`): rỗng. Phiếu #1342 có NV vi phạm "Ngoài hệ thống" nhưng được duyệt "Không trừ điểm" (suy luận: không đủ điều kiện xuất hiện).
- Đơn vị của tôi, DP-AITEST-1: `v2/checklist` trả `totalPoint 73, total 2` (73 + 0; suy luận UI hiện trung bình 36.5, chưa xem UI); `v2/issue` ghi Hoàn tất đúng hạn 2, top tiêu chí gồm TC6, TC4, TC1 (field tên là `templateName` nhưng chứa tên tiêu chí). `statisticsissues` lại toàn 0, không khớp `v2/issue`.

---

## 10. Cấu hình (`/servicepoint/config`) và Phân quyền (`/servicepoint/permission`)

### 10.1 Cấu hình

Mỗi khối có nút **Chỉnh sửa** riêng (không bấm).

| Khối | Giá trị hiện tại |
|---|---|
| VTCV xử lý phiếu không đạt tại đơn vị | Nhân Viên IT, Cửa hàng trưởng, Tư vấn bán hàng, Nhân viên C&B. Checkbox "Ưu tiên nhân viên đang trong ca" (tắt) |
| Nền tảng xử lý phiếu không đạt | Radio: "Chỉ cho phép xử lý … bằng ứng dụng Haraworks trên điện thoại" (chỉ chụp từ camera) / "Cho phép xử lý phiếu trên cả ứng dụng và website" (API `isHandleOnlyMobile=false`) |
| Duyệt nhắc nhở | "Cho phép duyệt nhắc nhở": thêm tuỳ chọn **[Không trừ điểm]** khi duyệt phiếu không đạt. Nếu chọn, tiêu chí tương ứng chuyển thành Đạt và điểm phiếu được tính lại (API `isNotMinusPointIssue=true`) |
| Phạm vi chọn nhân viên vi phạm | Đơn vị phát sinh phiếu / Trong công ty / **Ngoài hệ thống** (nhập tên text cho NV partime không có tài khoản). API `violatorSelectionScope=[1,2,3]` |
| Quyền xóa phiếu không đạt | Cho phép người tạo tự xoá phiếu do mình tạo |
| Danh sách các nhóm tiêu chí | Đồng phục, Thái độ, Không gian, `string-without-format` |
| Phân loại lý do không thực hiện phiếu không đạt | Nhân viên nghỉ việc, Đã tường trình với quản lý, `string-without-format` |
| Thời hạn duyệt phiếu không đạt | "Có thời hạn", tính từ lúc phiếu chuyển sang Chờ duyệt, đơn vị Giờ (API `periodTimeApproveIssue=12`) |

API setting còn có `roleApproval: ["ManagerStore"]`, `isManyViolator`, `isChangeAssignToInCompany`, `isLimitProcessingIssue`, `limitAcceptDate` nhưng không thấy tương ứng rõ trên UI.

### 10.2 Phân quyền

Danh sách nhóm quyền có cột Nhóm quyền, Mô tả, Người cập nhật (tên + chức danh), Ngày cập nhật (ngày + giờ), Trạng thái. Có ô tìm "Nhập tên nhóm quyền…" và nút **Tạo nhóm quyền**. Bấm dòng để mở drawer "Chi tiết nhóm quyền" gồm 2 tab **Quyền truy cập** và **Đối tượng áp dụng** (danh sách nhân viên).

**Form "Tạo nhóm quyền"** (drawer): Tên nhóm quyền, Mô tả, switch Đang hoạt động; tab Quyền truy cập / Đối tượng áp dụng; ghi chú "Phạm vi dữ liệu … còn phụ thuộc vào thiết lập Người phụ trách trên từng mẫu chấm điểm"; nút Hủy / **Tạo** (disabled khi chưa nhập).

Lượt 2 (tạo thật nhóm "AITEST nhóm quyền", chỉ quyền Báo cáo Tổng quan, đối tượng duy nhất là ADMIN):
- Tab Đối tượng áp dụng trống: "Danh sách trống / Chưa có đối tượng áp dụng" + nút **Thêm đối tượng** → modal "Thêm đối tượng" (picker "Chọn đối tượng áp dụng nhóm quyền", Hủy/Thêm). Lúc mở modal có toast lỗi "Xin lỗi, đã có lỗi khi thực hiện" (không rõ nguồn; không thấy API lỗi ngoài các avatar 404).
- Nút **Tạo** chỉ bật sau khi có ít nhất một đối tượng (suy luận từ lần thử đầu bị disabled). Tạo không hỏi xác nhận → `POST permission/add` với `status: 0` (đã tắt switch), `permissions: ["report_overall"]`, `accessEntities` 1 người.
- Sau khi tạo: drawer hiện switch **tắt** nhưng nhãn vẫn là chữ "Đang hoạt động"; **cột Trạng thái của danh sách cũng ghi "Đang hoạt động"** dù `status=0`. API `permission/all` trả `accessEntityDetails` gồm 5 dòng (có cả nhân viên khác, trùng lặp) trong khi `accessEntities` chỉ có 1 và UI chỉ hiện ADMIN.
- Drawer chi tiết có icon **Xoá** và **Sửa** ở header (không có menu "…"). Xoá → popup "Xóa nhóm quyền — Dữ liệu sau khi xoá sẽ không thể khôi phục…" (Hủy/Xóa) → `DELETE permission/delete`.

| Nhóm quyền (mỗi nhóm có "Chọn tất cả") | Quyền |
|---|---|
| Phiếu chấm điểm | Xuất dữ liệu, Thay đổi thời hạn chấm, Thay đổi người chấm, Chỉnh sửa kết quả chấm, Xóa phiếu, Xem phiếu (tất cả phiếu) |
| Phiếu không đạt | Xuất dữ liệu, Thay đổi người xử lý, Thay đổi thời hạn xử lý, Thay đổi người duyệt, Duyệt/Từ chối phiếu, Xóa phiếu tạo thủ công, Xem phiếu (tất cả phiếu) |
| Quản lý | Kỳ chấm điểm, Mẫu chấm điểm, Lịch sinh kỳ |
| Xem báo cáo | Báo cáo Tổng quan, Báo cáo Đối tượng được chấm, Báo cáo Nhân viên chấm điểm, Báo cáo Tiêu chí chấm điểm, Báo cáo Nhân viên vi phạm, Báo cáo Đơn vị của tôi |
| Nhận báo cáo tổng hợp hàng ngày | Tất cả đơn vị / Đơn vị quản lý |

---

## 11. Ghi chú cho test

### 11.1 Bất thường / nghi lỗi quan sát được

1. **Kỳ Chấm Điểm trắng trang** (`/servicepoint/setting/gradingperiod`). Lỗi JS `Cannot read properties of null (reading 'toString')` làm sập toàn bộ app, mất cả header và menu, trong khi API trả dữ liệu bình thường. Đây là lỗi nghiêm trọng nhất.
2. **Báo cáo Tiêu chí chấm điểm**: menu vẫn hiển thị cho ADMIN nhưng trang báo "Bạn không có quyền xem báo cáo này". Chữ hiển thị font mặc định, không có tiêu đề trang. Nên ẩn menu khi không có quyền, hoặc kiểm tra lại quyền của ADMIN.
3. **Báo cáo Tổng quan lệch số**: tổng "588 phiếu" nhưng 3 donut cộng lại 522 + 0 + 84 = 606. Header ghi "Chưa chấm (588)" và "Hết hạn (64)" cùng lúc, tức Chưa chấm đã bao gồm cả Hết hạn, trong khi donut "Kiểm tra theo kỳ" tách riêng (Chưa chấm 458 + Hết hạn 64). Đồng thời "Đã chấm 0" ở mọi chỗ. *Lượt 2:* "Đã chấm 0" là do khoảng đó không có phiếu chấm xong. Sau khi chấm 2 phiếu AITEST, API `count` cho ngày 05/12 trả Đã chấm 2, nên phần này **không phải lỗi**. Phần chồng lấn Chưa chấm/Hết hạn vẫn còn (6 phiếu: Chưa chấm 4, Hết hạn 4) — **xác nhận**.
4. **Khoảng ngày mặc định không thống nhất** giữa các báo cáo: Tổng quan 27/11–03/12 (không gồm hôm nay), Chất lượng 27/11–04/12, Hiệu suất/NV vi phạm 04/11–04/12, Đơn vị của tôi 1/6–4/12. Biểu đồ "6 tháng gần nhất" thực tế hiện 7 tháng (T6–T12). *Lượt 2 (05/12):* **xác nhận**, các khoảng trượt theo ngày và Tổng quan vẫn bỏ hôm nay (28/11–04/12), nên phiếu chấm hôm nay không hiện ở Tổng quan mặc định.
5. **Form sửa mẫu lộ ô debug** "Thời gian tự động lưu (ms), min = 2000" (30000). *Lượt 2:* autosave **chỉ chạy với mẫu nháp / mẫu đang tạo**. Với mẫu đang hoạt động, chờ 35 giây không có request ghi, đóng thì mất thay đổi. Nỗi lo "vô tình lưu thay đổi dở dang vào mẫu đang chạy" **bị bác bỏ**; ô debug vẫn là vấn đề giao diện.
6. **Nhiều mẫu "Bản nháp dd/mm/yyyy hh:mm:ss" không có thời gian tạo/người tạo**. *Lượt 2:* bấm "Tạo mới" **không** tạo nháp ngay. Nháp chỉ được tạo khi autosave chạy (~30 giây sau khi mở form), **kể cả khi form trống**. Ai mở "Tạo mới" rồi để đó hơn 30 giây là sinh nháp rác. Danh sách hiện "-" ở Thời gian tạo/người tạo dù API có `createdAt`/`createdBy` (lỗi hiển thị) — **xác nhận, sửa lại nguyên nhân**.
7. ~~Switch trạng thái mẫu nằm ngay trên dòng danh sách~~. *Lượt 2:* **bác bỏ**. Bản hiện tại chỉ có chữ trạng thái trên dòng; đổi trạng thái ở drawer, có popup xác nhận "Chuyển trạng thái". Còn lỗi nhỏ: badge trong drawer không cập nhật tới khi tải lại.
8. Trong API mẫu, `defaultTimeToHandleIssue=120` trong khi `defaultTimeToHandleIssueSetting={value:8,type:1}` và UI hiển thị "8 Giờ". *Lượt 2:* mẫu mới mặc định 2 Giờ thì lưu `defaultTimeToHandleIssue=120`, tức field này tính bằng **phút**. Ở mẫu "8 Giờ", 120 là giá trị cũ không được cập nhật khi đổi thiết lập (suy luận). Phiếu không đạt sinh từ mẫu AITEST có hạn +2 giờ, đúng với thiết lập.
9. **Tab "Cần duyệt" của Phiếu không đạt hiện 0** dù API có 5 phiếu `status=2` với người duyệt là tài khoản đang dùng. Nguyên nhân: bộ lọc mặc định "Thời hạn xử lý" chỉ lấy ±1 tháng, nên phiếu quá hạn cũ bị ẩn. Người duyệt có thể bỏ sót phiếu.
10. Địa chỉ cửa hàng trong chi tiết phiếu không đạt hiển thị chuỗi **"null, Không có thông tin, Không có thông tin, Khác"**.
11. Cấu hình có giá trị rác `string-without-format` trong danh sách nhóm tiêu chí và lý do không thực hiện (nghi do test API).
12. Tab "Đã chấm" hiện nhãn đỏ **"Hết hạn"** cạnh điểm của phiếu đã chấm xong, dễ hiểu nhầm là chưa chấm.
13. Nút **"Bắt đầu chấm điểm"** hiện cho ADMIN trên phiếu mà ADMIN không phải người chấm. Cần xác nhận đây là quyền ADMIN hay lỗi phân quyền.
14. Phiếu đã chấm chỉ có menu "Xóa", không có "Chỉnh sửa kết quả chấm" dù quyền này tồn tại. Cần kiểm tra điều kiện hiển thị (hết hạn? nhóm quyền?).
15. Lệch nhỏ về chữ: tiêu đề lịch "Lịch sinh kỳ chấm điểm" đổi thành "Danh sách lịch sinh kỳ chấm điểm" sau khi mở drawer; trạng thái "HOẠT ĐỘNG" (list) và "Hoạt động" (drawer). Danh sách Phân quyền không sắp theo Ngày cập nhật.
16. Dữ liệu staging: phần lớn phiếu "Cần chấm" hết hạn lúc 23:59 cùng ngày nên số liệu đổi nhanh qua ngày (39 thành 1). Nên cố định khoảng ngày khi viết test.

Phát hiện thêm ở lượt 2 (05/12/2026, có dữ liệu AITEST):

17. **"Tiếp tục chấm" làm sập app (trang trắng).** Mở lại phiếu đang chấm dở, chọn "Tiếp tục chấm": lỗi JS `Cannot destructure property 'minPoint' of 'e.inputPoint' as it is null`. Xảy ra khi bản tạm (`checklist/temp`) được lưu lúc tiêu chí **Nhập điểm** chưa chấm. "Chấm lại từ đầu" thì chạy được. **Lỗi nghiêm trọng.**
18. **Điểm phiếu tính lại sai sau "Không trừ điểm".** Phiếu 1 ban đầu 57/145. Duyệt phiếu không đạt của TC1 (liệt phân đoạn) với "Không trừ điểm tiêu chí này": TC1 thành Đạt (10). Kỳ vọng 10 + 8 + 50 + 2 + 5 = **75**, vì TC2 hết bị liệt và TC4 = 2. Thực tế **73**. API của TC2 vẫn `actualPoint` = 0. Suy luận: TC2 không được khôi phục điểm, hoặc công thức tính lại sai. Ngoài ra API phiếu không đạt trả `isCheckNotMinusPoint=false` dù đã gửi `true`.
19. **Hiển thị điểm tiêu chí bị liệt sai.** Ở chi tiết phiếu, TC2 hiện "8/10 điểm" dù đã bị liệt (`actualPoint` = 0). Tổng điểm thì đúng, nên dễ gây hiểu nhầm.
20. Mẫu **ngưng hoạt động vẫn chọn được** trong dropdown "Mẫu chấm điểm" của form Tạo lịch (222 lựa chọn), trong khi "Tạo phiếu" đã ẩn.
21. Thiết lập "Không tạo phiếu không đạt" (`is_not_created_issue`) **bị mất sau "Lưu nháp"**, phải bật lại trước khi Tạo mẫu. Tiêu chí có thiết lập này vẫn chọn được trong modal "Tạo phiếu không đạt" thủ công.
22. Thang điểm kèm quy chuẩn chấp nhận điểm một dòng = 52 khi Điểm tối đa = 10 (ít nhất ở bản nháp). Cần kiểm tra validation khi Tạo mẫu.
23. Form mẫu dùng **trùng `id="outlined-size-small"`** cho nhiều input, nên label "Điểm" trỏ nhầm sang ô Tên mẫu (automation gõ "2" vào tên mẫu). Ảnh hưởng accessibility và test tự động.
24. **Esc đóng form mẫu và popup bằng chứng ngay, không hỏi**, mất dữ liệu đang nhập. Nút X của form sửa mẫu cũng không hỏi khi có thay đổi chưa lưu.
25. **Hoàn tất chấm điểm không có bước xác nhận**, dù sau đó không có "Chỉnh sửa kết quả chấm" (§11.1 #14).
26. Số trên icon ⚙ của tiêu chí không tính thiết lập "Không cần xử lý phiếu không đạt".
27. "Đánh dấu không xử lý": lý do và ghi chú nhập trong popup **không hiện trên timeline** chi tiết phiếu.
28. Hạn duyệt hiển thị **+10 giờ** sau khi xử lý (10:17 → 22:17), trong khi Cấu hình ghi 12 giờ (suy luận, cần đối chiếu múi giờ và cách tính).
29. Thông tin IP của phiếu là IP edge Cloudflare (`172.71.x.x`), không phải IP thật của người chấm (suy luận). Chấm trên web không ghi vị trí dù đã cấp quyền định vị. Nếu dùng "chấm theo IP" thì cần kiểm tra lại.
30. Báo cáo không nhất quán: Chất lượng (`by_department`) không có DP-AITEST-1 dù đã có 2 phiếu chấm xong trong ngày. `statisticsissues` của đơn vị trả toàn 0 trong khi `v2/issue` trả 2 phiếu hoàn tất. Phiếu trạng thái "Không xử lý" không được tính vào báo cáo phiếu không đạt.
31. Nhóm quyền: tạo với switch tắt (`status=0`) nhưng danh sách và nhãn drawer vẫn ghi "Đang hoạt động". `accessEntityDetails` trả thừa người không thuộc nhóm. Mở modal "Thêm đối tượng" hiện toast "Xin lỗi, đã có lỗi khi thực hiện".
32. Chữ: "Vui lòng nhập nhập tên phân đoạn" (lặp "nhập"); khoá API `is_required_desscription` sai chính tả.
33. Modal "Tạo phiếu chấm điểm" chọn sẵn một mẫu bất kỳ ("Mẫu chấm điểm làm báo cáo"), dễ tạo phiếu nhầm mẫu.

### 11.2 Kịch bản test đề xuất

- **Mẫu chấm điểm:**
  - Tạo mẫu với đủ 4 kiểu chấm. Kiểm tra Tổng điểm tối đa (Nhập điểm/Thang đo tính theo maxPoint).
  - Kiểm tra ngưỡng `minAchieve` quyết định Đạt/Không đạt.
  - Điểm liệt theo phân đoạn và toàn phiếu: tổng điểm bị 0 đúng phạm vi.
  - Nhân bản, Xoá, bật/tắt trạng thái. Mẫu ngưng hoạt động không xuất hiện trong "Tạo phiếu" và lịch.
  - Autosave: sửa rồi đóng không bấm Cập nhật, kiểm tra dữ liệu có bị lưu hay không.
- **Thiết lập mẫu:** chỉ chấm trên mobile; chọn sẵn Đạt; bắt buộc bằng chứng khi Đạt; xác thực vị trí; giới hạn người phụ trách; người theo dõi mặc định; tạo nhanh phiếu không đạt; xử lý phiếu hết hạn bị ghi "Trễ hạn"; thời hạn xử lý mặc định theo Giờ/Phút.
- **Lịch sinh kỳ:** các chu kỳ mỗi ngày / hàng tuần / hàng tháng (ngày 29–31, tháng 2); nhiều giờ trong ngày (tên kỳ (2), (3)); thời hạn chấm; ngừng lịch thì không sinh kỳ; đổi mẫu hoặc người chấm.
- **Phiếu chấm điểm:** 6 tab đúng phạm vi người dùng (người chấm, đối tượng chính mình, đơn vị của tôi, theo dõi); bộ lọc và giới hạn 6 tháng; tạo phiếu chủ động (Đơn vị/Nhân viên); đổi hạn, đổi người chấm, xoá; chấm và kiểm tra tổng điểm, IP, vị trí, lịch sử; chấm sau hạn.
- **Phiếu không đạt:** sinh tự động khi tiêu chí Không đạt; các trường hợp "Không tạo phiếu không đạt" và "Không cần xử lý"; vòng Mới → Chờ duyệt → Duyệt/Từ chối → Xử lý lại; hạn duyệt (12 giờ); Không trừ điểm khi duyệt nhắc nhở thì điểm phiếu được tính lại; chọn nhân viên vi phạm theo 3 phạm vi; người tạo tự xoá phiếu thủ công.
- **Phân quyền:** từng quyền con (ví dụ chỉ "Duyệt/Từ chối", chỉ "Xem phiếu tất cả", chỉ một báo cáo) với user không phải ADMIN; menu và nút ẩn/hiện đúng; kết hợp với "Giới hạn người phụ trách".
- **Báo cáo:** đối chiếu số liệu giữa Tổng quan, Chất lượng, Hiệu suất và danh sách phiếu trên cùng khoảng ngày; đổi Tuần/Tháng/Quý/Tuỳ chỉnh; lọc theo mẫu và đơn vị; xuất dữ liệu (chưa thử).

### 11.3 Chưa khảo sát / giới hạn

Đã làm ở lượt 2 (không còn là giới hạn): màn hình chấm 4 kiểu chấm, popup bằng chứng, form xử lý / duyệt / từ chối / "Không trừ điểm", menu "…" phiếu không đạt, bước 2–3 form Tạo lịch, Tạo mới / Nhân bản / Xoá / đổi trạng thái mẫu, Tạo / Xoá nhóm quyền.

Còn lại:
- **Không sửa Cấu hình** (`/servicepoint/config`, ảnh hưởng toàn org), nên các modal "Chỉnh sửa" của Cấu hình vẫn chưa mở. Không Xuất dữ liệu.
- Trang Kỳ chấm điểm không mở được (lỗi). Báo cáo Tiêu chí bị chặn quyền. Lịch test được đặt ngày 28 hằng tháng rồi ngưng và xoá ngay, nên **chưa thấy kỳ được sinh tự động**. Chưa thử "Tạo kỳ chấm điểm bổ sung".
- Chưa thử: xác thực vị trí, chỉ chấm trên mobile, chọn sẵn Đạt, giới hạn người phụ trách, người theo dõi mặc định, xử lý phiếu hết hạn (trễ hạn), loại "Tự đánh giá", đối tượng là Nhân viên, nhiều người chấm.
- Chưa thử: đổi hạn / đổi người chấm ở phiếu theo kỳ, "Chỉnh sửa kết quả chấm", lưu popup "Chỉnh sửa phiếu không đạt", đổi người duyệt (chỉ mở popup).
- Báo cáo chỉ đối chiếu qua API cho ngày 05/12. Chưa xem UI báo cáo với khoảng ngày tuỳ chỉnh, chưa xem tab Nhân viên ở Tổng quan.
- Chưa kiểm tra với tài khoản không phải ADMIN (nhóm quyền AITEST chỉ gán ADMIN rồi xoá ngay), chưa kiểm tra app mobile.
- Lượt 1: mở form "Chỉnh sửa mẫu chấm điểm" (mẫu "vbn 004") có theo dõi request, không có request ghi; `updatedAt` không đổi.

---

## 12. Dữ liệu test đã tạo

Tạo ngày 05/12/2026 bằng tài khoản ADMIN (LNK151515) trên staging. Đối tượng được chấm: đơn vị **DP-AITEST-1** (departmentId 14208), có sẵn từ trước. Người xử lý mặc định của phiếu không đạt là cửa hàng trưởng của đơn vị này, một nhân viên AITEST có sẵn, nên nhân viên đó có thể đã nhận thông báo.

| Loại | Tên | ID/Mã | Trạng thái cuối | Ghi chú |
|---|---|---|---|---|
| Mẫu chấm điểm | AITEST Mẫu chấm điểm 01 | 6b1378c7ba15d99c1eb164c6 | Đang hoạt động | 2 phân đoạn, 7 tiêu chí (đủ 4 kiểu chấm), tối đa 145. Giữ lại vì có phiếu đã chấm |
| Mẫu chấm điểm | AITEST Mẫu chấm điểm 02 nhân bản | 6b137e20ba15d99c1eb164e4 | Đã xoá | Tạo bằng Nhân bản, ngưng hoạt động rồi xoá |
| Phiếu chấm điểm | AITEST Mẫu chấm điểm 01 05/12/2026 10:04 - DP-AITEST-1 | 6b137f41ba15d99c1eb164e9 | Đã chấm, 73/145 | Ban đầu 57; tính lại sau "Không trừ điểm" (§11.1 #18) |
| Phiếu chấm điểm | AITEST Mẫu chấm điểm 01 05/12/2026 10:22 - DP-AITEST-1 | 6b13837fba15d99c1eb1650b | Đã chấm, 0/145 | Kiểm tra liệt toàn phiếu |
| Phiếu chấm điểm | (phiếu chủ động thứ 3) | 6b1384f9ba15d99c1eb16514 | Đã xoá | Kiểm tra Xóa phiếu |
| Phiếu không đạt | #1342 (TC1) | 6b13812aba15d99c1eb164fa | Hoàn tất | Đổi người xử lý → xử lý → từ chối → xử lý lại → duyệt + Không trừ điểm. NV vi phạm "Ngoài hệ thống" (tên AITEST) |
| Phiếu không đạt | #1343 (TC4) | 6b13812bba15d99c1eb164fc | Hoàn tất | Đổi thời hạn, đổi người xử lý, xử lý, duyệt thường |
| Phiếu không đạt | #1344 (TC6) | 6b13812bba15d99c1eb164fe | Không xử lý | Tự sinh, tiêu chí "Không cần xử lý" |
| Phiếu không đạt | #1345 (TC7) | 6b1383feba15d99c1eb1650e | Không xử lý | "Đánh dấu không xử lý" |
| Phiếu không đạt | #1346 (thủ công) | 6b138494ba15d99c1eb16512 | Đã xoá | Tạo từ "Tạo phiếu" ở trang Phiếu không đạt |
| Lịch sinh kỳ | AITEST Lịch 01 | 6b1386beba15d99c1eb16516 | Ngưng rồi xoá (xoá mềm) | DP-AITEST-1, người chấm ADMIN, hằng tháng ngày 28 lúc 8:00; không sinh kỳ nào |
| Nhóm quyền | AITEST nhóm quyền | 6b13882bba15d99c1eb16517 | Đã xoá | `status=0`, chỉ quyền Báo cáo Tổng quan, đối tượng chỉ ADMIN |
