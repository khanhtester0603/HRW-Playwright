# BOT log bug Implementation Plan

Đã duyệt ngày 17/12/2026 · Phương án 1 · Đã triển khai cục bộ, chờ kiểm chứng Task staging

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Từ một lần chạy Playwright, tạo report để QC chọn bug rồi ghi đúng task con sau khi QC duyệt kế hoạch.

**Architecture:** Fixture thu bằng chứng, CLI đọc JSON và tạo Markdown theo project. CLI ghi dùng phiên trình duyệt, BFF GraphQL và trạng thái cục bộ để đối soát từng bug.

**Tech Stack:** Node.js CommonJS, node:test, node:assert/strict, node:crypto, @playwright/test 1.58.2.

**Spec:** [Thiết kế đã duyệt ngày 17/12/2026](../specs/2026-12-17-bot-log-bug-design.md)

## Global Constraints

- Chỉ nhận https://tasks.zuizui.io và https://tasks.haraworks.vn với hai mẫu path ở §7. Đích ghi độc lập môi trường test. Production chỉ DEMO.
- Không dùng POST /api/internal/tasks. Không vượt xác minh thủ công. Không đổi trạng thái hoặc xoá task người khác.
- Mặc định chỉ đọc Task. Ghi cần checkbox, --yes và --plan hợp lệ một lần trong 30 phút. Duyệt thiết kế không thay thế duyệt lượt ghi.
- Chỉ bật ảnh với HRW_STEP_SHOTS=1. Không đưa credential, cookie, token, _hid hay dữ liệu thật vào log, Git hoặc mẫu test.
- Một máy ghi cho mỗi đích khi server chưa bảo đảm chống trùng. Không tự retry createTask.
- T1–4 có thể làm độc lập nếu chưa có phiên staging. T5–10 cần hợp đồng API đã kiểm chứng cho phần tích hợp. Test tự động luôn dùng dữ liệu giả, không gọi hệ thống thật.

## Review Focus

- T2 — Page đóng trong finally vẫn giữ lỗi gốc.
- T4 — Checkbox trong code fence không được chọn bug.
- T4 — Symlink dưới img/ không được đọc file ngoài report.
- T7 — Ảnh đổi một byte nhưng giữ tên phải làm mất hiệu lực kế hoạch.
- T9 — Crash để lại khoá không cho tiến trình khác tự ghi tiếp.

---

## Giai đoạn 1 — Kiểm chứng API staging

- [x] Dùng project Test 3 và task function giả có [DEV]/[QC] theo §6.5. Ghi vào `docs/superpowers/specs/2026-12-17-bot-log-bug-api.md` tên operation, biến và field trả về đã ẩn dữ liệu. Không lưu HAR thô.
- [ ] Đối chiếu UI và BFF cho danh tính, org, membership, parent, project, assignTo, approverEntity, tác giả, phân trang, trạng thái đóng và xoá. Ghi rõ điều kiện kết thúc phân trang.
- [ ] Trên task thử được phép, kiểm tra bốn mức priority, ngày kế hoạch, khả năng idempotency, định dạng content, upload nội tuyến và file đính kèm, giới hạn và cách đọc lại. Chưa có xác nhận ghi thì chỉ quan sát thao tác QC. Đánh dấu từng mục §8 đã xác minh hoặc chặn tích hợp tương ứng.
- [ ] Chuyển kết quả thành mẫu giả trong `scripts/bug-bot/test/contracts.json`. Kiểm tra không có bí mật trước khi commit riêng tài liệu và mẫu.

## Cấu trúc và quy ước

Mỗi T tạo module CommonJS cùng tên file test bên dưới. T1–4 xử lý đầu vào, T5 sở hữu phiên, T6 sở hữu lịch sử, T7 lập plan, T8 ghi đơn lẻ, T9 điều phối và T10 dọn staging. T5 tạo thêm `scripts/bug-bot/task-api.js` với `createTaskApi(session): TaskApi` dùng cookie của browser context và BFF §3. T5 triển khai listChildren(parentId) để tìm [QC]/[DEV], T7 dùng lại để kiểm tra trùng, T8 bổ sung createTask, setApproverUserOfTask, upload, attach, updateContent, readTask và T10 bổ sung deleteTask theo hợp đồng đã kiểm chứng.

Run gồm runId, project, bugs, flaky và thống kê. Bug gồm key, title, severity, content và images. Destination gồm origin, orgId, botId, projectId, functionId, qcId, devId, assigneeId, approverId. Plan chứa Destination, runId, reportHash, createdAt, expiresAt theo mili giây và items. Mỗi PlanItem gồm Bug, hash ảnh, action và danh sách trùng. Entry thêm runId, đích, key, status, operationId, taskId, link, lỗi đã lọc và thời gian. Store bọc loadHistory/saveEntry của T6. Các mẫu assert dưới đây là phần kiểm tra của test, dựng dữ liệu giả theo mô tả từng tác vụ.

## Giai đoạn 2 — Bằng chứng và report

### Task 1 — Lọc dữ liệu trước khi xuất

**Files** `scripts/bug-bot/sanitize.js scripts/bug-bot/test/sanitize.test.js .gitignore`

**Interfaces** `sanitize(value: string): string, safeUrl(raw: string): string`

- [x] Viết test `sanitize / Lọc dữ liệu trước khi xuất` trong `scripts/bug-bot/test/sanitize.test.js` với các kiểm tra sau.

```js
assert.equal(safeUrl("https://u:p@tasks.zuizui.io/task/me/abc?_hid=X#X"), "https://tasks.zuizui.io/task/me/abc")
```

- [x] Chạy `node --test scripts/bug-bot/test/sanitize.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/sanitize.js`. Thêm .bug-reports/ vào .gitignore.
- [x] Lọc đệ quy từng trường văn bản trước khi xuất, bỏ path nhạy cảm, loại cookie, bearer, mật khẩu, thông tin cá nhân và bí mật trong assertion nhiều dòng.
- [x] Kiểm tra sentinel giả không còn ở bất kỳ đầu ra nào.
- [x] Chạy lại `node --test scripts/bug-bot/test/sanitize.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/sanitize.js scripts/bug-bot/test/sanitize.test.js .gitignore && git commit --only -m "bug-bot: Lọc dữ liệu trước khi xuất" -- scripts/bug-bot/sanitize.js scripts/bug-bot/test/sanitize.test.js .gitignore`.

### Task 2 — Thu bằng chứng đúng phiên

**Files** `scripts/bug-bot/evidence.js scripts/bug-bot/test/evidence.test.js fixtures/platform-test.js fixtures/checklist.js tests/production/tnb.spec.js`

**Interfaces** `stepWithShot(page: Page, title: string, fn: Function, options: {role:string}): Promise<unknown>, bugAnnotations({case:code,expected,severity,data}): Annotation[]`

- [x] Viết test `evidence / Thu bằng chứng đúng phiên` trong `scripts/bug-bot/test/evidence.test.js` với các kiểm tra sau.

```js
assert.equal(metadata.role, "receiver")
assert.equal(metadata.retry, 1)
assert.equal(caught, originalError)
```

- [x] Chạy `node --test scripts/bug-bot/test/evidence.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/evidence.js`. Dùng sanitize của T1, bọc test.step và testInfo.attach như §6.1.
- [x] Lấy URL trong catch, chụp trong finally có timeout.
- [x] Chuyển các bước TNB sang helper với đúng Page.
- [x] Hỗ trợ cả hai nhánh HRW_KEEP_BROWSER.
- [x] Kiểm tra bằng hai trang local, gồm trang đã đóng, ảnh tắt, timeout, mật khẩu hiện rõ, bước đăng nhập tên khác.
- [x] Bỏ ảnh nếu không chắc chắn an toàn.
- [x] Chạy lại `node --test scripts/bug-bot/test/evidence.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/evidence.js scripts/bug-bot/test/evidence.test.js fixtures/platform-test.js fixtures/checklist.js tests/production/tnb.spec.js && git commit --only -m "bug-bot: Thu bằng chứng đúng phiên" -- scripts/bug-bot/evidence.js scripts/bug-bot/test/evidence.test.js fixtures/platform-test.js fixtures/checklist.js tests/production/tnb.spec.js`.

### Task 3 — Đọc kết quả và định danh case

**Files** `scripts/bug-bot/results.js scripts/bug-bot/test/results.test.js`

**Interfaces** `readRun(dir: string, env?: string): Promise<Run[]>, bugKey(specPath: string, fullTitle: string[], code?: string): string`

- [x] Viết test `results / Đọc kết quả và định danh case` trong `scripts/bug-bot/test/results.test.js` với các kiểm tra sau.

```js
assert.deepEqual(run.bugs.map(b => b.key), ["E1","E10"])
assert.equal(run.flaky.length, 1)
```

- [x] Chạy `node --test scripts/bug-bot/test/results.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/results.js`. Tạo dữ liệu giả failed E1, timedOut E10, retry pass, interrupted, skipped và expectedStatus failed.
- [x] Đọc results.json ở gốc cả hai nguồn, Platform có artifacts/.
- [x] Duyệt suite lồng nhau, ghép metadata T2 theo project/testId/retry cuối.
- [x] Tách Run theo project, runId ổn định từ thời gian bắt đầu, ID nguồn và project.
- [x] Dùng SHA-256 của JSON.stringify([relativePosixPath,fullTitle]) với tiền tố AUTO- khi thiếu case.
- [x] Kiểm tra đổi tiêu đề QC không đổi key.
- [x] Chạy lại `node --test scripts/bug-bot/test/results.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/results.js scripts/bug-bot/test/results.test.js && git commit --only -m "bug-bot: Đọc kết quả và định danh case" -- scripts/bug-bot/results.js scripts/bug-bot/test/results.test.js`.

### Task 4 — Tạo và đọc report QC

**Files** `scripts/bug-bot/report.js scripts/bug-bot/test/report.test.js package.json`

**Interfaces** `writeReport(run: Run): Promise<string>, readSelection(file: string): Promise<Bug[]>`

- [x] Viết test `report / Tạo và đọc report QC` trong `scripts/bug-bot/test/report.test.js` với các kiểm tra sau.

```js
assert.deepEqual(selected.map(b => b.key), ["E1"])
assert.equal(selected[0].title, "QC đã sửa")
```

- [x] Chạy `node --test scripts/bug-bot/test/report.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/report.js`. Dùng T1–3, thêm npm run bug:report -- --run <dir> [--env staging|production] gọi report.js.
- [x] Ghi nguyên tử manifest, ảnh đã lọc và Markdown đúng §6.3.
- [x] Chạy lại giữ chỉnh sửa, ảnh, checkbox và state.
- [x] Kiểm tra khác nguồn cùng runId, placeholder, flaky, key lạ/trùng/thiếu, severity sai, checkbox trong code fence, symlink và đường dẫn ra ngoài img/.
- [x] Chỉ nhận file ảnh trong manifest đúng bug.
- [x] Chạy lại `node --test scripts/bug-bot/test/report.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/report.js scripts/bug-bot/test/report.test.js package.json && git commit --only -m "bug-bot: Tạo và đọc report QC" -- scripts/bug-bot/report.js scripts/bug-bot/test/report.test.js package.json`.

## Giai đoạn 3 — Xác minh và chạy thử

### Task 5 — Đăng nhập và xác minh đích

**Files** `scripts/bug-bot/session.js scripts/bug-bot/test/session.test.js environments/production/pages/login-page.js scripts/bug-bot/task-api.js`

**Interfaces** `parseParent(url: string): Target, openSession(target: Target): Promise<Session>, verifyTarget(session: Session, target: Target): Promise<Destination>, logout(target: Target): Promise<void>`

- [x] Viết test `session / Đăng nhập và xác minh đích` trong `scripts/bug-bot/test/session.test.js` với các kiểm tra sau.

```js
assert.throws(() => parseParent("https://tasks.haraworks.vn.evil.test/task/me/abc"))
await assert.rejects(verifyTarget(adminSession, wrongOrg))
```

- [x] Chạy `node --test scripts/bug-bot/test/session.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/session.js`. Dùng fixtures/role-accounts.js, login của staging và loginToHaraworks của production.
- [x] Thêm tuỳ chọn chờ thủ công riêng BOT 300000 ms ở headed mode.
- [ ] Xác minh HTTPS, path, userId/orgId cấu hình theo prefix BOT, DEMO, UI, membership và quan hệ ID §6.4.1 qua API đã kiểm chứng.
- [ ] Tách cache tạm 0700/0600, thử hết hạn, logout, nhầm admin, timeout, UI trắng, redirect, sai project, thiếu/trùng task hoặc user.
- [x] Chạy lại `node --test scripts/bug-bot/test/session.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/session.js scripts/bug-bot/test/session.test.js environments/production/pages/login-page.js scripts/bug-bot/task-api.js && git commit --only -m "bug-bot: Đăng nhập và xác minh đích" -- scripts/bug-bot/session.js scripts/bug-bot/test/session.test.js environments/production/pages/login-page.js scripts/bug-bot/task-api.js`.

### Task 6 — Đối soát trạng thái và chống trùng

**Files** `scripts/bug-bot/state.js scripts/bug-bot/test/state.test.js`

**Interfaces** `loadHistory(root: string, dest: Destination): Promise<Entry[]>, saveEntry(dir: string, entry: Entry): Promise<void>, decide(bug: Bug, history: Entry[], children: Child[]): string`

- [x] Viết test `state / Đối soát trạng thái và chống trùng` trong `scripts/bug-bot/test/state.test.js` với các kiểm tra sau.

```js
assert.equal(decide(e1, [], [closedE1,openE10]), "recur")
assert.equal(decide(e1, [], [closedE1,openE1]), "skip")
assert.equal(decide(e1, [unknownPriorRun], []), "block")
```

- [x] Chạy `node --test scripts/bug-bot/test/state.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/state.js`. Khoá dữ liệu theo origin/org/QC/key và runId.
- [x] Đọc tất cả run cùng đích, file tạm rồi rename, lưu dấu đã bắt đầu ghi để phát hiện mất state.
- [x] Chặn state hỏng, trạng thái server lạ hoặc chưa đối soát.
- [x] So khớp chính xác §7b.
- [x] Kiểm tra task xoá, run cũ đã đóng, cùng run logged, và hai project khác đích.
- [x] Chạy lại `node --test scripts/bug-bot/test/state.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/state.js scripts/bug-bot/test/state.test.js && git commit --only -m "bug-bot: Đối soát trạng thái và chống trùng" -- scripts/bug-bot/state.js scripts/bug-bot/test/state.test.js`.

### Task 7 — Lập và duyệt kế hoạch

**Files** `scripts/bug-bot/plan.js scripts/bug-bot/test/plan.test.js package.json scripts/bug-bot/task-api.js`

**Interfaces** `buildPlan(selection: Bug[], dest: Destination, now: number): Promise<Plan>, digest(plan: Plan): string, validatePlan(saved: Plan, current: Plan, code: string, now: number): void`

- [x] Viết test `plan / Lập và duyệt kế hoạch` trong `scripts/bug-bot/test/plan.test.js` với các kiểm tra sau.

```js
assert.equal(plan.expiresAt-plan.createdAt, 1800000)
assert.throws(() => validatePlan(plan, changedImage, digest(plan), plan.createdAt+1))
```

- [x] Chạy `node --test scripts/bug-bot/test/plan.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/plan.js`. Thêm bug:log gọi plan.js, --logout riêng.
- [x] Dùng T4–6, tải hết trang con, chặn cursor lặp.
- [x] Không chọn thì thoát trước login. Kiểm tra số lần gọi login bằng 0 và số mutation bằng 0 trong mọi dry-run.
- [x] In bảng §6.4.2, lưu plan.json nguyên tử, SHA-256 trên JSON sắp xếp key đệ quy, giữ thứ tự mảng.
- [x] So lại trường nghiệp vụ với mốc thời gian gốc.
- [x] Thử thay 1 byte ảnh cùng tên, sửa report, parent, assignee, approver, mã sai, hết hạn đúng biên.
- [x] Chưa nối mutation trước T9.
- [x] Chạy lại `node --test scripts/bug-bot/test/plan.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/plan.js scripts/bug-bot/test/plan.test.js package.json scripts/bug-bot/task-api.js && git commit --only -m "bug-bot: Lập và duyệt kế hoạch" -- scripts/bug-bot/plan.js scripts/bug-bot/test/plan.test.js package.json scripts/bug-bot/task-api.js`.

## Giai đoạn 4 — Ghi, phục hồi và nghiệm thu staging

### Task 8 — Ghi một bug và khôi phục sau lỗi

**Files** `scripts/bug-bot/publish.js scripts/bug-bot/test/publish.test.js scripts/bug-bot/task-api.js`

**Interfaces** `publishOne(api: TaskApi, item: PlanItem, store: Store): Promise<Entry>, reconcile(api: TaskApi, entry: Entry): Promise<Entry>`

- [x] Viết test `publish / Ghi một bug và khôi phục sau lỗi` trong `scripts/bug-bot/test/publish.test.js` với các kiểm tra sau.

```js
assert.equal(api.createCalls, 1)
assert.equal(afterTimeout.status, "unknown")
assert.equal(afterRestart.status, "unknown")
```

- [x] Chạy `node --test scripts/bug-bot/test/publish.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [ ] Triển khai trong `scripts/bug-bot/publish.js`. Dùng T6 và hợp đồng staging.
- [x] Lưu creating cùng snapshot ID và mã thao tác trước createTask, lưu created ngay khi có ID.
- [x] Đối soát crash trước/sau lưu ID, không retry create.
- [x] Gán duyệt tối đa 2 lần có đọc lại.
- [x] Chèn ảnh hoặc đính kèm theo bước.
- [x] Đọc lại mọi trường §6.4.3, thử sai parent, thiếu ảnh, lỗi cả hai cách upload, timeout eventual consistency và GraphQL HTTP 200 có errors.
- [x] Lưu logged hoặc needs_review rồi đồng bộ Markdown, phục hồi nếu ghi Markdown lỗi.
- [x] Chạy lại `node --test scripts/bug-bot/test/publish.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/publish.js scripts/bug-bot/test/publish.test.js scripts/bug-bot/task-api.js && git commit --only -m "bug-bot: Ghi một bug và khôi phục sau lỗi" -- scripts/bug-bot/publish.js scripts/bug-bot/test/publish.test.js scripts/bug-bot/task-api.js`.

### Task 9 — Khoá và thực thi CLI

**Files** `scripts/bug-bot/execute.js scripts/bug-bot/test/execute.test.js scripts/bug-bot/plan.js`

**Interfaces** `execute(args: Args, deps: Dependencies): Promise<Result[]>`

- [x] Viết test `execute / Khoá và thực thi CLI` trong `scripts/bug-bot/test/execute.test.js` với các kiểm tra sau.

```js
assert.equal(twoProcesses.createCalls, 1)
assert.equal(replayedPlan.createCalls, 0)
```

- [x] Chạy `node --test scripts/bug-bot/test/execute.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/execute.js`. Để tránh import vòng, plan.js chỉ gọi execute khi require.main === module và truyền hàm T7 qua deps. Nối --yes --plan với T7–8.
- [x] Khoá nguyên tử chung theo đích trước khi tính lại plan, đánh dấu mã đã dùng bền vững trước mutation.
- [x] Dùng đúng bytes đã hash, kiểm tra quyền, người nhận và key trước mỗi create.
- [x] Dừng khi mất khoá, quyền hoặc lỗi state.
- [x] Thử hai tiến trình con với server giả, crash để lại lock phải chặn và hướng dẫn QC kiểm tra, lỗi riêng vẫn chạy bug tiếp, thay đổi Markdown giữa lượt không bị ghi đè.
- [x] In kết quả từng bug đã lọc.
- [x] Chạy lại `node --test scripts/bug-bot/test/execute.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/execute.js scripts/bug-bot/test/execute.test.js scripts/bug-bot/plan.js && git commit --only -m "bug-bot: Khoá và thực thi CLI" -- scripts/bug-bot/execute.js scripts/bug-bot/test/execute.test.js scripts/bug-bot/plan.js`.

### Task 10 — Dọn staging và hướng dẫn vận hành

**Files** `scripts/bug-bot/cleanup.js scripts/bug-bot/test/cleanup.test.js package.json README.md scripts/bug-bot/task-api.js`

**Interfaces** `cleanup(args: Args, api: TaskApi): Promise<string[]>`

- [x] Viết test `cleanup / Dọn staging và hướng dẫn vận hành` trong `scripts/bug-bot/test/cleanup.test.js` với các kiểm tra sau.

```js
assert.equal(prod.deleteCalls, 0)
assert.deepEqual(staging.deletedIds, ["owned"])
```

- [x] Chạy `node --test scripts/bug-bot/test/cleanup.test.js`, xác nhận FAIL do thiếu module hoặc hành vi trên.
- [x] Triển khai trong `scripts/bug-bot/cleanup.js`. Thêm bug:cleanup -- --report <file> --parent <url>, mặc định liệt kê.
- [x] Chỉ --yes riêng cho cleanup trên staging sau khi đối chiếu lại state, ID, [QC], tiền tố và tác giả BOT.
- [x] Kiểm tra task người khác, task đổi parent, ID ngoài run và production.
- [x] Ghi README cách cấu hình không chứa giá trị thật, chạy hai nguồn, logout, đối soát unknown, khôi phục state và dọn lock sau khi xác nhận tiến trình đã dừng.
- [x] Chạy lại `node --test scripts/bug-bot/test/cleanup.test.js`, yêu cầu tất cả PASS.
- [x] Commit riêng bằng `git add -- scripts/bug-bot/cleanup.js scripts/bug-bot/test/cleanup.test.js package.json README.md scripts/bug-bot/task-api.js && git commit --only -m "bug-bot: Dọn staging và hướng dẫn vận hành" -- scripts/bug-bot/cleanup.js scripts/bug-bot/test/cleanup.test.js package.json README.md scripts/bug-bot/task-api.js`.

### Nghiệm thu trước production

- [ ] Chạy `node --test scripts/bug-bot/test/*.test.js` và `npx playwright test --list`. Yêu cầu 0 test lỗi và không lỗi nạp fixture. Đối chiếu từng dòng §9 với kết quả T1–10.
- [x] Chạy `npm run bug:report -- --run test-results --env staging` và lặp lại với thư mục Platform chứa results.json và artifacts/. Kiểm tra report, ảnh và giữ nguyên chỉnh sửa khi tạo lại.
- [ ] QC chọn 2–3 bug staging. Chạy `npm run bug:log -- --report "$REPORT" --parent "$PARENT"` với đường dẫn report và link task giả. Đối chiếu số task không đổi.
- [ ] Sau khi QC duyệt mã, chạy lại với `--yes --plan "$CODE"`. Kiểm tra trên UI đúng parent, người thực hiện, người duyệt, priority, mô tả và ảnh. Chạy thử lại phải có 0 task cần tạo.
- [ ] Xem danh sách cleanup rồi xác nhận riêng để dọn đúng task thử. Lưu kết quả đã lọc và các sai lệch còn lại. Chỉ chuyển giai đoạn khi đạt §9.

## Giai đoạn 5 — Production DEMO

- [ ] Dùng link §6.5 làm tham số, không hardcode. QC có mặt để xác minh thủ công. Kiểm tra phiên admin tạm đúng DEMO và chỉ một bug được chọn.
- [ ] Chạy thử, đối chiếu danh tính và đích trên UI. Chỉ ghi một bug khi QC duyệt mã tương ứng. Nếu có lỗi, dừng và đối soát theo T8.
- [ ] QC kiểm tra task vừa tạo. Phần còn lại cần chọn lại, lập plan mới và duyệt mã mới. Không chạy cleanup trên production.

## Nhật ký triển khai

- T1–T10 đã có mã và kiểm thử cục bộ trên nhánh `feature/bug-bot`. Dấu chọn ở các task kỹ thuật chỉ tính phần cục bộ với API giả. Các bước nghiệm thu trực tuyến vẫn chờ.
- T1–T4 đã kiểm thử bằng Chromium cục bộ, JSON terminal và Platform. Ảnh BOT che toàn bộ văn bản và media để hạn chế lộ dữ liệu, nên QC có thể cần bổ sung chi tiết lỗi chữ.
- T5–T10 đã kiểm tra luồng chọn hai bug, dry-run, duyệt, ghi và chạy lại bằng API giả. Chưa có adapter thật cho API Task. Không dùng thông tin đăng nhập mặc định thay cho BOT.
- QC cung cấp link Test 3 có bộ lọc. Chỉ dùng origin và path khi xác minh để tránh bỏ sót bug đã đóng. Đã bổ sung test hồi quy.
- Thử đăng nhập chỉ đọc bằng ZUIZUI_AITEST dừng tại trang yêu cầu đổi mật khẩu. Không đổi mật khẩu, không tạo phiên BOT hoặc ghi Task. Xem [các thao tác còn cần kiểm chứng](../specs/2026-12-17-bot-log-bug-api.md).
- QC cho phép ZUIZUI mặc định kiểm chứng chỉ đọc. Đã xác minh ba query project, getTaskById và getSubTaskById trên Test 3. Đã thêm mẫu giả và test. Còn chờ nguồn danh tính phiên, trạng thái đóng và các thao tác ghi.
