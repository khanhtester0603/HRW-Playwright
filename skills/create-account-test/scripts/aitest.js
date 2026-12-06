#!/usr/bin/env node
// Tạo dữ liệu test AITEST trên staging zuizui.io bằng Playwright.
// Mặc định chỉ CHẠY THỬ (điền form, chụp ảnh, không lưu); thêm --save để lưu thật.
// Xem `node skills/create-account-test/scripts/aitest.js --help`.
const { parseArgs } = require('node:util');
const { URLS, OUT, session, shot, fieldByLabel, muiField, choose, mainText } = require('./lib');
const { randomEmployee } = require('./random-employee');

const HELP = `Cách dùng: node skills/create-account-test/scripts/aitest.js <lệnh> [tuỳ chọn]

Lệnh:
  next                         Tìm STT tiếp theo của DP-AITEST và JOB-AITEST (chỉ đọc).
  job                          Tạo vị trí công việc.
      --name JOB-AITEST-<n>      (bắt buộc)
      --level <cấp bậc>          (bắt buộc, vd "Nhân viên 2"; chức danh do hệ thống tự điền)
      --parent <vị trí cha>      (tuỳ chọn, vd "Cửa hàng trưởng")
  department                   Tạo đơn vị. Vị trí quản lý phải có trước.
      --name DP-AITEST-<n>       (bắt buộc; mã đơn vị mặc định = tên)
      --type <loại>              Cửa hàng | Phòng ban | Khu vực (vùng/miền) | Kho | Nhà máy (mặc định Cửa hàng)
      --level <cấp đơn vị>       (bắt buộc, vd "Cửa hàng/ Nhóm")
      --manager <vị trí>         (bắt buộc, vd JOB-AITEST-4)
      --parent <đơn vị cha>      (tuỳ chọn, vd "Khu vực Hồ Chí Minh")
      --extra "Nhãn=Giá trị"     Trường mở rộng bắt buộc (lặp lại được).
                                 Mặc định: Khu vực nộp thuế=AITEST, Test bắt buộc=AITEST
  employee                     Tạo nhân viên (họ tên, SĐT, CCCD sinh ngẫu nhiên nếu không truyền).
      --department <đơn vị>      (bắt buộc)
      --job <vị trí>             (bắt buộc)
      --start dd/mm/yyyy         (bắt buộc, ngày bắt đầu làm việc)
      --name, --phone, --cccd, --dob   (tuỳ chọn, ghi đè dữ liệu ngẫu nhiên)
  verify                       Tìm tài khoản trong Admin/Accounts (chỉ đọc).
      --query <mã NV | tên | SĐT>

Tuỳ chọn chung:
  --save       Lưu thật (job, department, employee). Không có --save thì chỉ chạy thử.
  --headless   Không mở cửa sổ trình duyệt.

Ảnh chụp lưu trong ${OUT}`;

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' }, level: { type: 'string' }, parent: { type: 'string' },
    type: { type: 'string', default: 'Cửa hàng' }, manager: { type: 'string' },
    extra: { type: 'string', multiple: true }, department: { type: 'string' }, job: { type: 'string' },
    start: { type: 'string' }, phone: { type: 'string' }, cccd: { type: 'string' }, dob: { type: 'string' },
    query: { type: 'string' }, save: { type: 'boolean', default: false },
    headless: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h' },
  },
});

function need(name, pattern, hint) {
  const value = opts[name];
  if (!value) throw new Error(`Thiếu --${name}. ${hint || ''}`.trim());
  if (pattern && !pattern.test(value)) throw new Error(`--${name} không hợp lệ: "${value}". ${hint || ''}`.trim());
  return value;
}

const DATE = /^\d{2}\/\d{2}\/\d{4}$/;

// Thông báo lỗi hiện trên trang sau khi bấm Lưu (toast/validation).
async function errorMessages(page) {
  const texts = await page.locator('body *').filter({ hasText: /Vui lòng|không được|đã tồn tại|trùng|không hợp lệ|thất bại/i })
    .evaluateAll(els => els.filter(e => e.childElementCount === 0 && e.offsetParent !== null)
      .map(e => e.textContent.trim()).filter(t => t.length < 200));
  return [...new Set(texts)];
}

// ---- next -------------------------------------------------------------------
async function next(page) {
  const numbers = prefix => text => [...text.matchAll(new RegExp(prefix + '-(\\d+)(?![\\d-])', 'g'))].map(m => Number(m[1]));
  const dp = [];
  for (const status of ['Đang kích hoạt', 'Ngưng kích hoạt', 'Ẩn']) {
    await page.goto(URLS.departments, { waitUntil: 'domcontentloaded' });
    await page.getByRole('radio', { name: status }).check({ force: true, timeout: 15_000 });
    await page.getByRole('textbox', { name: 'Nhập mã, tên đơn vị để tìm kiếm...' }).fill('DP-AITEST');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
    dp.push(...numbers('DP-AITEST')(await mainText(page)));
  }
  await page.goto(URLS.jobtitles, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.getByRole('main').getByRole('textbox').first().fill('JOB-AITEST');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  const job = numbers('JOB-AITEST')(await mainText(page));
  const nextOf = list => (list.length ? Math.max(...list) : 0) + 1;
  console.log(JSON.stringify({
    dpHienCo: [...new Set(dp)].sort((a, b) => a - b), dpTiepTheo: `DP-AITEST-${nextOf(dp)}`,
    jobHienCo: [...new Set(job)].sort((a, b) => a - b), jobTiepTheo: `JOB-AITEST-${nextOf(job)}`,
    luuY: 'Chỉ đọc trang đầu của kết quả tìm kiếm; nếu danh sách AITEST dài hơn một trang, kiểm tra thêm bằng tay.',
  }, null, 2));
}

// ---- job --------------------------------------------------------------------
async function findJob(page, name) {
  await page.goto(URLS.jobtitles, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.getByRole('main').getByRole('textbox').first().fill(name);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  const m = (await mainText(page)).match(new RegExp(`(\\S+) ${name}(?![\\d-]).{0,80}`));
  return m && m[0];
}

async function job(page) {
  const name = need('name', /^JOB-AITEST-\d+$/, 'Dạng JOB-AITEST-<số>.');
  const level = need('level');
  const existing = await findJob(page, name);
  if (existing) return console.log('ĐÃ TỒN TẠI, không tạo lại:', existing);

  await page.getByRole('button', { name: /Thêm mới/ }).first().click();
  await page.waitForTimeout(1500);
  await page.getByPlaceholder(/^Nhập Tên/).first().fill(name);
  const code = await page.getByPlaceholder(/^Mã không được trùng nhau/).first().inputValue();
  await choose(page, await fieldByLabel(page, 'Cấp bậc'), level, { type: false });
  const title = (await (await fieldByLabel(page, 'Chức danh')).innerText()).trim();
  if (opts.parent) await choose(page, await fieldByLabel(page, 'Vị trí công việc (cha)'), opts.parent);
  const before = await shot(page, 'job-' + name);
  console.log(JSON.stringify({ name, maViTri: code, capBac: level, chucDanh: title, viTriCha: opts.parent || null, anh: before }, null, 2));
  if (!opts.save) return console.log('CHẠY THỬ: không lưu. Thêm --save để lưu.');

  const save = page.getByRole('button', { name: 'Lưu', exact: true });
  if (!(await save.isEnabled())) throw new Error('Nút Lưu bị vô hiệu hoá — form chưa hợp lệ.');
  await save.click();
  await page.waitForTimeout(3000);
  const errors = await errorMessages(page);
  const created = await findJob(page, name);
  if (!created) throw new Error(`Chưa thấy ${name} sau khi lưu. Thông báo: ${JSON.stringify(errors)}`);
  console.log('ĐÃ TẠO:', created);
}

// ---- department -------------------------------------------------------------
async function findDepartment(page, name) {
  await page.goto(URLS.departments, { waitUntil: 'domcontentloaded' });
  for (const status of ['Đang kích hoạt', 'Ngưng kích hoạt', 'Ẩn']) {
    await page.getByRole('radio', { name: status }).check({ force: true, timeout: 15_000 });
    await page.getByRole('textbox', { name: 'Nhập mã, tên đơn vị để tìm kiếm...' }).fill(name);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
    const m = (await mainText(page)).match(new RegExp(`\\S+ ${name}(?![\\d-]).{0,100}`));
    if (m) return `[${status}] ${m[0]}`;
  }
  return null;
}

async function department(page) {
  const name = need('name', /^DP-AITEST-\d+$/, 'Dạng DP-AITEST-<số>.');
  const level = need('level');
  const manager = need('manager', /AITEST/, 'Vị trí quản lý phải là vị trí AITEST (tạo bằng lệnh job trước).');
  const extras = (opts.extra || ['Khu vực nộp thuế=AITEST', 'Test bắt buộc=AITEST']).map(pair => {
    const i = pair.indexOf('=');
    if (i < 1) throw new Error(`--extra phải có dạng "Nhãn=Giá trị": ${pair}`);
    return [pair.slice(0, i).trim(), pair.slice(i + 1).trim()];
  });
  const existing = await findDepartment(page, name);
  if (existing) return console.log('ĐÃ TỒN TẠI, không tạo lại:', existing);

  await page.goto(URLS.departments, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Thêm mới/ }).first().click({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await page.getByRole('radio', { name: opts.type, exact: true }).check({ force: true });
  await page.waitForTimeout(800);
  await page.getByPlaceholder(/^Nhập Tên/).first().fill(name);
  await page.getByPlaceholder(/^Mã không được trùng nhau/).first().fill(name);
  await choose(page, await fieldByLabel(page, 'Quản lý bởi vị trí công việc'), manager);
  if (opts.parent) await choose(page, await fieldByLabel(page, 'Thuộc Khu vực/Phòng ban'), opts.parent);
  await choose(page, await fieldByLabel(page, 'Cấp đơn vị'), level, { type: false });
  await page.getByRole('button').filter({ hasText: 'Thông tin mở rộng' }).first().click();
  await page.waitForTimeout(1000);
  for (const [label, value] of extras) {
    await (await fieldByLabel(page, label, 'input, textarea')).fill(value);
  }
  const before = await shot(page, 'department-' + name);
  console.log(JSON.stringify({
    name, ma: name, loai: opts.type, capDonVi: level, quanLyBoi: manager,
    thuoc: opts.parent || null, truongMoRong: Object.fromEntries(extras), anh: before,
  }, null, 2));
  if (!opts.save) return console.log('CHẠY THỬ: không lưu. Thêm --save để lưu.');

  const save = page.getByRole('button', { name: 'Lưu', exact: true });
  if (!(await save.isEnabled())) throw new Error('Nút Lưu bị vô hiệu hoá — form chưa hợp lệ.');
  await save.click();
  await page.waitForTimeout(3000);
  const errors = await errorMessages(page);
  if (errors.length && await save.isVisible().catch(() => false)) {
    await shot(page, 'department-error');
    throw new Error('Hệ thống từ chối lưu: ' + errors.join(' | '));
  }
  const created = await findDepartment(page, name);
  if (!created) throw new Error(`Chưa thấy ${name} sau khi lưu. Thông báo: ${JSON.stringify(errors)}`);
  console.log('ĐÃ TẠO:', created);
}

// ---- employee ---------------------------------------------------------------
// Trường tuỳ chỉnh bắt buộc đã biết trên staging THL; trường bắt buộc mới phát sinh được tự điền (xem bên dưới).
const KNOWN_CUSTOM = { 'VTCV chi tiết': 'AITEST', 'Nhóm máu': 'O' };

async function pickDate(page, label, value) {
  const picker = page.locator('.hrv-date-time-picker-container').filter({ hasText: label }).first();
  await picker.click();
  const pop = page.locator('#' + (await picker.getAttribute('aria-describedby')).replace(/:/g, '\\:'));
  const box = pop.getByRole('textbox', { name: 'dd/mm/yyyy' });
  await box.fill(value);
  await box.press('Enter');
  await page.waitForTimeout(800);
  const [d, m, y] = value.split('/').map(Number);
  const cell = pop.getByRole('gridcell', { name: new Date(y, m - 1, d).toDateString(), exact: true });
  if (await cell.isVisible().catch(() => false)) await cell.click();
  await page.waitForTimeout(800);
  if (await pop.isVisible().catch(() => false)) await page.keyboard.press('Escape');
  const shown = (await picker.locator('.rc-input-calendar__value').innerText()).trim();
  if (!shown.includes(value)) throw new Error(`Ô ${label} hiển thị "${shown}", không phải ${value}`);
}

async function autocomplete(page, name, value) {
  const combo = page.getByRole('combobox', { name });
  await combo.click();
  await combo.fill(value);
  await page.waitForTimeout(2000);
  const option = page.getByRole('option').filter({ hasText: value });
  const texts = await option.allInnerTexts();
  if (texts.length !== 1) throw new Error(`${name}: cần đúng 1 lựa chọn chứa "${value}", thấy ${JSON.stringify(texts)}`);
  await option.click();
  await page.waitForTimeout(800);
}

async function emptyRequired(page) {
  return page.evaluate(() => [...document.querySelectorAll('label')]
    .filter(l => l.textContent.trim().endsWith('*'))
    .map(l => [l.textContent.trim().replace(/\s*\*$/, ''), l.parentElement.querySelector('input, textarea')])
    .filter(([, input]) => input && !input.value && !input.disabled)
    .map(([label, input]) => ({ label, combobox: input.getAttribute('role') === 'combobox' })));
}

async function employee(page) {
  const dept = need('department');
  const jobName = need('job');
  const start = need('start', DATE, 'Dạng dd/mm/yyyy.');
  if (opts.dob && !DATE.test(opts.dob)) throw new Error('--dob phải có dạng dd/mm/yyyy.');
  const random = randomEmployee();
  const data = {
    hoTen: opts.name || random.hoTen, ngaySinh: opts.dob || random.ngaySinh,
    soDienThoai: opts.phone || random.soDienThoai, cccd: opts.cccd || random.cccd,
  };

  await page.goto(URLS.employeeCreate, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await (await muiField(page, 'Họ và tên', { required: true })).fill(data.hoTen);
  await pickDate(page, 'Ngày sinh', data.ngaySinh);
  await pickDate(page, 'Ngày bắt đầu làm việc', start);
  await (await muiField(page, 'Số điện thoại', { required: true })).fill(data.soDienThoai);
  // CCCD: nhãn "Số *" (bắt buộc); ô "Số" của Hộ chiếu không bắt buộc nên không bị lẫn.
  await (await muiField(page, 'Số', { required: true })).fill(data.cccd);
  await autocomplete(page, 'Đơn vị công tác *', dept);
  await autocomplete(page, 'Vị trí công việc *', jobName);

  const autoFilled = {};
  for (const field of await emptyRequired(page)) {
    const input = await muiField(page, field.label, { required: true });
    await input.scrollIntoViewIfNeeded();
    if (field.combobox) {
      await input.click();
      const first = page.getByRole('option').first();
      autoFilled[field.label] = (await first.innerText()).trim();
      await first.click();
    } else {
      autoFilled[field.label] = KNOWN_CUSTOM[field.label] ?? 'AITEST';
      await input.fill(autoFilled[field.label]);
    }
    await page.waitForTimeout(400);
  }
  const stillEmpty = await emptyRequired(page);
  const code = await (await muiField(page, 'Mã nhân viên', { required: true })).inputValue();
  const before = await shot(page, 'employee-' + (code || 'new'));
  const summary = { maNV: code, ...data, ngayBatDau: start, donVi: dept, viTri: jobName, truongTuDien: autoFilled, anh: before };
  console.log(JSON.stringify(summary, null, 2));
  if (stillEmpty.length) throw new Error('Còn ô bắt buộc trống, không lưu: ' + stillEmpty.map(f => f.label).join(', '));
  if (!opts.save) return console.log('CHẠY THỬ: không lưu. Kiểm tra ảnh rồi thêm --save để lưu.');

  await page.getByText('Lưu hồ sơ', { exact: true }).filter({ visible: true }).first().click();
  await page.waitForTimeout(5000);
  const errors = await errorMessages(page);
  if (errors.length) console.log('Thông báo sau khi lưu:', JSON.stringify(errors));
  const found = await findAccount(page, code);
  if (!found) {
    await shot(page, 'employee-after-save');
    throw new Error(`Chưa thấy ${code} trong Admin/Accounts. KHÔNG chạy lại --save; kiểm tra bằng lệnh verify trước.`);
  }
  console.log('ĐÃ TẠO:', found);
}

// ---- verify -----------------------------------------------------------------
async function findAccount(page, query) {
  await page.goto(URLS.accounts, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.getByRole('textbox').first().fill(query);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3500);
  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = body.match(new RegExp(`\\d{10,} \\S+ [^|]{0,60}?${escaped}.{0,80}?(Hoạt động|Khoá|Ngừng hoạt động)`, 'i'))
    || body.match(new RegExp(`.{0,80}${escaped}.{0,80}`, 'i'));
  return m && m[0].trim();
}

async function verify(page) {
  const query = need('query');
  const found = await findAccount(page, query);
  console.log(found ? 'TÌM THẤY: ' + found : `Không thấy "${query}" trong Admin/Accounts.`);
}

// ---- main -------------------------------------------------------------------
const COMMANDS = { next, job, department, employee, verify };

(async () => {
  const command = positionals[0];
  if (opts.help || !COMMANDS[command]) {
    console.log(HELP);
    process.exit(opts.help ? 0 : 1);
  }
  let browser;
  try {
    const s = await session({ headless: opts.headless });
    browser = s.browser;
    await COMMANDS[command](s.page);
  } catch (error) {
    console.error('LỖI:', error.message.split('\n')[0]);
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
})();
