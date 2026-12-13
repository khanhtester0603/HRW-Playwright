const { chromium, expect } = require('@playwright/test');
const { staging: { appOrigin, loginOrigin } } = require('../environments');
const { accountForRole } = require('../environments/staging/accounts');
const { login } = require('../environments/staging/pages/login-page');
const {
  main, openSubjectMoreMenu, readVersionHistory, searchSubjects, subjectStatusText,
} = require('../environments/staging/pages/LND/lnd-pages');
const { FIXED, LND_BASE_URL, runStamp } = require('./lnd-data');

const STAGING_ORIGIN = 'https://ic.zuizui.io';
const LIST_PATH = '/lnd/manager/list';
const DELETE_PATH = '/call/lnd/subject/delete';
const TEMP_NAME = /^AITEST Môn tạm (\d{12})$/;
const SHORT_CODE = /^AITEST-([TUVC])(\d{12})$/;
const LEGACY_CODE = /^AITEST-MH-TMP-[A-Za-z0-9_-]+$/;
const SUBJECT_PATH = /^\/lnd\/(edit|manager\/detail)\/([a-f0-9]{24})$/;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function hasExactId(url, id) {
  const ids = url.searchParams.getAll('id');
  return ids.length === 1 && ids[0] === id;
}

function atStagingPath(page, path) {
  return page.url() === `${STAGING_ORIGIN}${path}`;
}

function isLoginRequest(url) {
  return (url.origin === loginOrigin && [
    '/account/login', '/account/selectorg', '/connect/authorize', '/connect/token',
  ].includes(url.pathname)) || (
    (url.origin === appOrigin || url.origin === STAGING_ORIGIN) && url.pathname === '/signin-oidc'
  );
}

// Both modes block writes during login, discovery and verification. Only the UI
// confirmation for a freshly verified ID can authorize one staging DELETE.
async function guardRequests(context, apply) {
  let signingIn = true;
  let target;
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (apply && target && request.method() === 'DELETE' && url.origin === STAGING_ORIGIN
      && url.pathname === DELETE_PATH && hasExactId(url, target.id)
      && request.frame() === target.page.mainFrame() && atStagingPath(target.page, target.path)) {
      target = undefined;
      // Do not follow redirects with the authorized DELETE.
      const response = await route.fetch({ maxRedirects: 0 });
      if (response.status() >= 300 && response.status() < 400) return route.abort();
      return route.fulfill({ response });
    }
    if (signingIn && request.method() === 'POST' && isLoginRequest(url)) return route.continue();
    if (READ_METHODS.has(request.method()) && url.pathname !== DELETE_PATH) return route.continue();
    return route.abort();
  });
  return {
    endLogin() { signingIn = false; },
    async confirm(page, candidate, dialog, button) {
      if (!apply || !atStagingPath(page, candidate.path)) return false;
      target = { page, id: candidate.id, path: candidate.path };
      try {
        const [response] = await Promise.all([
          page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.origin === STAGING_ORIGIN && url.pathname === DELETE_PATH
              && hasExactId(url, candidate.id) && response.request().method() === 'DELETE';
          }, { timeout: 15_000 }),
          button.click({ timeout: 5_000 }),
        ]);
        if (!response.ok()) return false;
        await expect(dialog).toBeHidden({ timeout: 10_000 });
        await expect(page).toHaveURL(`${STAGING_ORIGIN}${LIST_PATH}`, { timeout: 10_000 });
        return true;
      } finally {
        target = undefined;
      }
    },
  };
}

async function readList(page) {
  await searchSubjects(page, 'AITEST Môn tạm');
  const root = main(page);
  const rows = root.getByRole('row').filter({ has: page.getByRole('cell') });
  const empty = root.getByText('Không tìm thấy môn học nào', { exact: true });
  const pagination = root.getByText(/^\d+\s*-\s*\d+\s+trong số\s+\d+$/);
  const results = [];
  let start = 1;
  let total;
  for (let pageNumber = 1; ; pageNumber++) {
    let range;
    let records;
    await expect.poll(async () => {
      if (!atStagingPath(page, LIST_PATH)) return false;
      if (start === 1 && await empty.isVisible() && await rows.count() === 0) {
        range = [0, 0, 0];
        return true;
      }
      if (await pagination.count() !== 1) return false;
      range = (await pagination.innerText()).match(/\d+/g).map(Number);
      records = await rows.evaluateAll(trs => trs.map(tr => {
        const cells = tr.querySelectorAll('td');
        const nameLines = (cells[1]?.innerText || '').split('\n').map(value => value.trim()).filter(Boolean);
        return {
          code: cells[0]?.innerText.trim(),
          name: nameLines[0],
          nameLabels: nameLines.slice(1),
          links: [...tr.querySelectorAll('a[href]')].filter(link =>
            /^\/lnd\/(?:edit|manager\/detail)\//.test(link.pathname)
          ).map(link => link.href),
        };
      }));
      const [first, end, count] = range;
      return first === start && end >= start && count >= end && (total === undefined || count === total)
        && records.length === end - start + 1
        && records.every(row => row.name?.includes('AITEST Môn tạm') || row.code?.includes('AITEST Môn tạm'));
    }, { timeout: 15_000 }).toBe(true);
    const [, end, count] = range;
    if (count === 0) return [];
    results.push(...records);
    if (end === count) return results;
    total = count;
    start = end + 1;
    await root.locator('li.hrv-pagination--item').filter({ hasText: new RegExp(`^\\s*${pageNumber + 1}\\s*$`) })
      .click({ timeout: 5_000 });
  }
}

function verifyListRow(row, currentRun) {
  const run = TEMP_NAME.exec(row.name)?.[1];
  const short = SHORT_CODE.exec(row.code);
  if (!run || (!short && !LEGACY_CODE.test(row.code))) return { reason: 'identity-pattern' };
  if (short && short[2] !== run) return { reason: 'run-mismatch' };
  if (run >= currentRun || run === process.env.LND_RUN) return { reason: 'current-or-future-run' };
  if (row.links.length !== 1) return { reason: 'detail-link' };
  const link = new URL(row.links[0]);
  const match = SUBJECT_PATH.exec(link.pathname);
  if (!match || link.href !== `${STAGING_ORIGIN}${link.pathname}`) return { reason: 'detail-link' };
  const [, view, id] = match;
  if (id === FIXED.subject.id) return { reason: 'fixed-subject' };
  const draft = view === 'edit';
  const validLabel = draft ? row.nameLabels.join(' ') === 'Bản nháp'
    : row.nameLabels.length === 0 || row.nameLabels.join(' ') === 'Có bản nháp';
  if (!validLabel) return { reason: 'publication-state' };
  if (!draft && short?.[1] !== 'C') return { reason: 'published-non-C' };
  return { id, path: link.pathname, draft, code: row.code, name: row.name };
}

async function readDetail(page, candidate) {
  const responsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === STAGING_ORIGIN && url.pathname.startsWith('/call/lnd/subject/')
      && url.pathname !== DELETE_PATH && response.request().method() === 'GET'
      && response.request().frame() === page.mainFrame()
      && (url.searchParams.has('id') ? hasExactId(url, candidate.id) : url.pathname.split('/').at(-1) === candidate.id);
  }, { timeout: 15_000 });
  const [response, document] = await Promise.all([
    responsePromise,
    page.goto(`${STAGING_ORIGIN}${candidate.path}`, { waitUntil: 'domcontentloaded', timeout: 15_000 }),
  ]);
  if (!response.ok() || !document?.ok() || !atStagingPath(page, candidate.path)) return 'detail-unavailable';
  const payload = await response.json();
  const detail = payload?.data?.lndSubject ?? payload?.data;
  if (payload?.error || detail?.id !== candidate.id || detail.code !== candidate.code || detail.name !== candidate.name) {
    return 'detail-identity';
  }
  if (candidate.draft) {
    await expect(page.getByRole('textbox', { name: 'Nhập mã môn học', exact: true })).toHaveValue(candidate.code);
    await expect(page.getByRole('textbox', { name: 'Nhập tên môn học', exact: true })).toHaveValue(candidate.name);
    await expect(page.getByRole('button', { name: 'Xuất bản', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toBeVisible();
  } else {
    await expect(main(page).getByText(candidate.name, { exact: true })).toBeVisible();
    await expect(subjectStatusText(page)).toBeVisible();
    if (detail.totalLearners !== 0 || detail.totalEnrollments !== 0) return 'zero-counts-unverified';
    const history = await readVersionHistory(page);
    if (!history.includes('Ngày xuất bản') || !/\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/.test(history)) {
      return 'publication-state';
    }
  }
  return atStagingPath(page, candidate.path) ? undefined : 'detail-origin';
}

async function deleteFromDetail(page, candidate, guard) {
  if (!atStagingPath(page, candidate.path)) return false;
  if (candidate.draft) {
    await page.getByRole('button', { name: 'Xóa', exact: true }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận xoá môn học' });
    return guard.confirm(page, candidate, confirm, confirm.getByRole('button', { name: 'Đồng ý', exact: true }));
  }
  await openSubjectMoreMenu(page);
  await page.getByText('Xóa môn học', { exact: true }).filter({ visible: true }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận xóa' });
  return guard.confirm(page, candidate, confirm, confirm.getByRole('button', { name: /^(Xóa|Xoá)$/ }));
}

function report(row, status, reason) {
  const code = SHORT_CODE.test(row.code) || LEGACY_CODE.test(row.code) ? row.code : undefined;
  const name = TEMP_NAME.test(row.name) ? row.name : undefined;
  console.log(JSON.stringify({ status, id: row.id, code, name, reason }));
  if (status === 'unresolved') process.exitCode = 1;
}

async function run() {
  const args = process.argv.slice(2);
  const apply = args.length === 1 && args[0] === '--apply';
  if (args.length && !apply) return fail('Cách dùng: node fixtures/lnd-cleanup.js [--apply]');
  if (LND_BASE_URL !== STAGING_ORIGIN) return fail('Lệnh dọn chỉ hỗ trợ staging ic.zuizui.io.');
  const account = accountForRole('default');
  if (!account.username || !account.password) return fail('Thiếu cấu hình tài khoản Zuizui default. Xem README.');

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const guard = await guardRequests(context, apply);
    const page = await context.newPage();
    await login(page, account);
    guard.endLogin();
    const list = await readList(page);
    const rows = list.filter(row => TEMP_NAME.test(row.name) || SHORT_CODE.test(row.code) || LEGACY_CODE.test(row.code));
    const currentRun = runStamp();
    const candidates = rows.map(row => verifyListRow(row, currentRun));
    for (const [index, candidate] of candidates.entries()) {
      const row = rows[index];
      if (candidate.reason) {
        report(row, 'unresolved', candidate.reason);
        continue;
      }
      const duplicate = list.filter(row => row.links.some(href => new URL(href).pathname.endsWith(`/${candidate.id}`))).length !== 1;
      const reason = duplicate ? 'duplicate-id' : await readDetail(page, candidate).catch(() => 'detail-unavailable');
      if (reason) {
        report(candidate, 'unresolved', reason);
      } else if (!apply) {
        report(candidate, 'candidate');
      } else if (await deleteFromDetail(page, candidate, guard).catch(() => false)) {
        report(candidate, 'deleted');
      } else {
        report(candidate, 'unresolved', 'deletion-unconfirmed');
      }
    }
    if (!rows.length) console.log('Không tìm thấy môn AITEST tạm.');
  } finally {
    await browser.close();
  }
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

if (require.main === module) {
  // Playwright errors can include account fields or URLs containing session data.
  run().catch(() => fail('Không thể hoàn tất kiểm tra danh sách môn AITEST trên staging.'));
}
