const { chromium, expect } = require('@playwright/test');
const { staging: { appOrigin, loginOrigin } } = require('../environments');
const { accountForRole } = require('../environments/staging/accounts');
const { login } = require('../environments/staging/pages/login-page');
const {
  main, openSubjectMoreMenu, readVersionHistory, searchSubjects, subjectStatusText,
} = require('../environments/staging/pages/LND/lnd-pages');
const { PROTECTED_SUBJECT_ID, LND_BASE_URL, runStamp } = require('./lnd-data');

const STAGING_ORIGIN = 'https://ic.zuizui.io';
const CDN_ORIGINS = new Set([appOrigin, loginOrigin, STAGING_ORIGIN]);
const LIST_PATH = '/lnd/manager/list';
const DELETE_PATH = '/call/lnd/subject/delete';
const TEMP_NAME = /^AITEST Môn tạm (\d{12})$/;
const SHORT_CODE = /^AITEST-([TUVC])(\d{12})$/;
const LEGACY_CODE = /^AITEST-MH-TMP-[A-Za-z0-9_-]+$/;
const SUBJECT_PATH = /^\/lnd\/(edit|manager\/detail)\/([a-f0-9]{24})$/;
const RECENT_RUN_WINDOW_MS = 2 * 60 * 60 * 1000;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const DIAGNOSTIC_METHODS = new Set([...READ_METHODS, 'POST', 'PUT', 'PATCH', 'DELETE', 'CONNECT', 'TRACE']);
const ERROR_NAMES = new Set(['Error', 'TimeoutError', 'TypeError', 'SyntaxError', 'RangeError', 'TargetClosedError']);
const NETWORK_ERROR = /net::(ERR_ABORTED|ERR_FAILED|ERR_CONNECTION_REFUSED|ERR_NAME_NOT_RESOLVED|ERR_BLOCKED_BY_CLIENT)\b/;

function diagnosticPath(url, credentials) {
  const challenge = /^(\/cdn-cgi\/challenge-platform\/[a-z/]+\/oneshot)\//.exec(url.pathname);
  if (challenge) return `${challenge[1]}/[redacted]`;
  let sensitive = false;
  return url.pathname.split('/').map((segment, index, segments) => {
    let decoded;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return '[redacted]';
    }
    const redact = sensitive || /^_hid$/i.test(decoded);
    sensitive ||= index < segments.length - 1
      && /^(?:_hid|token|access[_-]?token|refresh[_-]?token|id[_-]?token|username|password|session)$/i.test(decoded);
    if (redact || !/^[a-z0-9_.-]{0,23}$/i.test(decoded)
      || credentials.some(value => value && decoded.toLowerCase().includes(value.toLowerCase()))) {
      return '[redacted]';
    }
    return segment;
  }).join('/');
}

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
  ].includes(url.pathname)) || (url.origin === appOrigin && url.pathname === '/signin-oidc');
}

function isStagingInfrastructureRequest(url) {
  return (url.origin === STAGING_ORIGIN && url.pathname === '/signin-oidc')
    || (CDN_ORIGINS.has(url.origin) && url.pathname.startsWith('/cdn-cgi/'));
}

// Allow the sign-in and CDN infrastructure POSTs needed for navigation.
// Only the UI confirmation for a freshly verified ID can authorize one staging DELETE.
async function guardRequests(context, apply, recordBlocked) {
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
      if (response.status() >= 300 && response.status() < 400) {
        recordBlocked(request.method(), url);
        return route.abort();
      }
      return route.fulfill({ response });
    }
    if (request.method() === 'POST'
      && (isStagingInfrastructureRequest(url) || (signingIn && isLoginRequest(url)))) {
      return route.continue();
    }
    if (READ_METHODS.has(request.method()) && url.pathname !== DELETE_PATH) return route.continue();
    recordBlocked(request.method(), url);
    return route.abort();
  });
  return {
    endLogin() { signingIn = false; },
    async confirm(page, candidate, button) {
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
        const body = await response.text();
        if (body.trim() && JSON.parse(body)?.error) return false;
        return await subjectIsGone(page, candidate.detailUrl);
      } finally {
        target = undefined;
      }
    },
  };
}

async function subjectIsGone(page, detailUrl) {
  const response = await page.request.get(detailUrl, {
    headers: { 'Cache-Control': 'no-cache' },
    maxRedirects: 0,
    timeout: 15_000,
  });
  if (response.status() === 404) return true;
  if (!response.ok()) return false;
  const payload = await response.json();
  if (payload?.error) return false;
  if (!Object.hasOwn(payload ?? {}, 'data')) return false;
  const detail = payload.data && Object.hasOwn(payload.data, 'lndSubject')
    ? payload.data.lndSubject : payload.data;
  return detail == null || (typeof detail === 'object' && Object.keys(detail).length === 0);
}

async function readList(page, setPageNumber) {
  setPageNumber(1);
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
    setPageNumber(pageNumber + 1);
    await root.locator('li.hrv-pagination--item').filter({ hasText: new RegExp(`^\\s*${pageNumber + 1}\\s*$`) })
      .click({ timeout: 5_000 });
  }
}

function verifyListRow(row, currentRun, oldestRecentRun) {
  const run = TEMP_NAME.exec(row.name)?.[1];
  const short = SHORT_CODE.exec(row.code);
  if (!run || (!short && !LEGACY_CODE.test(row.code))) return { reason: 'identity-pattern' };
  if (short && short[2] !== run) return { reason: 'run-mismatch' };
  if (run >= currentRun || run === process.env.LND_RUN) return { reason: 'current-or-future-run' };
  if (run >= oldestRecentRun) return { reason: 'recent-run' };
  if (row.links.length !== 1) return { reason: 'detail-link' };
  const link = new URL(row.links[0]);
  const match = SUBJECT_PATH.exec(link.pathname);
  if (!match || link.href !== `${STAGING_ORIGIN}${link.pathname}`) return { reason: 'detail-link' };
  const [, view, id] = match;
  if (id === PROTECTED_SUBJECT_ID) return { reason: 'fixed-subject' };
  const draft = view === 'edit';
  const validLabel = draft ? row.nameLabels.join(' ') === 'Bản nháp'
    : row.nameLabels.length === 0 || row.nameLabels.join(' ') === 'Có bản nháp';
  if (!validLabel) return { reason: 'publication-state' };
  if (!draft && short?.[1] !== 'C') return { reason: 'published-non-C' };
  return { id, path: link.pathname, draft, code: row.code, name: row.name };
}

async function readDetail(page, candidate, numericDetailFields) {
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
  if (!response.ok() || !document?.ok() || !atStagingPath(page, candidate.path)) {
    return { reason: 'detail-unavailable' };
  }
  const payload = await response.json();
  const detail = payload?.data?.lndSubject ?? payload?.data;
  if (payload?.error || detail?.id !== candidate.id || detail.code !== candidate.code || detail.name !== candidate.name) {
    return { reason: 'detail-identity' };
  }
  if (candidate.draft) {
    await expect(page.getByRole('textbox', { name: 'Nhập mã môn học', exact: true })).toHaveValue(candidate.code);
    await expect(page.getByRole('textbox', { name: 'Nhập tên môn học', exact: true })).toHaveValue(candidate.name);
    await expect(page.getByRole('button', { name: 'Xuất bản', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toBeVisible();
  } else {
    if (numericDetailFields) {
      for (const [field, value] of Object.entries(detail)) {
        if (typeof value === 'number' && /^[a-z][a-z0-9_]{0,63}$/i.test(field)) numericDetailFields.add(field);
      }
    }
    if (detail.totalLearners !== 0 || detail.totalEnrollments !== 0) return { reason: 'zero-counts-unverified' };
    await expect(main(page).getByText(candidate.name, { exact: true })).toBeVisible();
    await expect(subjectStatusText(page)).toBeVisible();
    const history = await readVersionHistory(page);
    if (!history.includes('Ngày xuất bản') || !/\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/.test(history)) {
      return { reason: 'publication-state' };
    }
  }
  if (!atStagingPath(page, candidate.path)) return { reason: 'detail-origin' };
  return { detailUrl: response.url() };
}

async function deleteFromDetail(page, candidate, guard) {
  if (!atStagingPath(page, candidate.path)) return false;
  if (candidate.draft) {
    await page.getByRole('button', { name: 'Xóa', exact: true }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận xoá môn học' });
    return guard.confirm(page, candidate, confirm.getByRole('button', { name: 'Đồng ý', exact: true }));
  }
  await openSubjectMoreMenu(page);
  await page.getByText('Xóa môn học', { exact: true }).filter({ visible: true }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Xác nhận xóa' });
  return guard.confirm(page, candidate, confirm.getByRole('button', { name: /^(Xóa|Xoá)$/ }));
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
  const blocked = new Map();
  const numericDetailFields = apply ? undefined : new Set();
  let credentials = [];
  let step = 'login';
  let pageNumber;
  let browser;
  let page;
  const reportFailure = (error, code) => {
    const name = ERROR_NAMES.has(error?.name) ? error.name : 'Error';
    const assertion = error?.matcherResult || /^.*expect\([^\n]*\)\./m.test(error?.message ?? '');
    console.error(JSON.stringify({
      step,
      pageNumber: step === 'read-list' ? pageNumber : undefined,
      error: { name, code: code ?? (assertion ? 'expect' : NETWORK_ERROR.exec(error?.message)?.[1] ?? name) },
      pathname: page ? diagnosticPath(new URL(page.url()), credentials) : null,
    }));
    process.exitCode = 1;
  };
  try {
    if (args.length && !apply) return reportFailure(undefined, 'invalid-arguments');
    if (LND_BASE_URL !== STAGING_ORIGIN) return reportFailure(undefined, 'invalid-staging-origin');
    const account = accountForRole('default');
    if (!account.username || !account.password) return reportFailure(undefined, 'missing-account');
    credentials = [account.username, account.password];
    browser = await chromium.launch();
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const guard = await guardRequests(context, apply, (method, url) => {
      const request = JSON.stringify({
        method: DIAGNOSTIC_METHODS.has(method) ? method : 'OTHER',
        origin: url.origin,
        pathname: diagnosticPath(url, credentials),
      });
      blocked.set(request, (blocked.get(request) ?? 0) + 1);
    });
    page = await context.newPage();
    await login(page, account);
    step = 'after-login';
    guard.endLogin();
    step = 'read-list';
    const list = await readList(page, number => { pageNumber = number; });
    step = 'verify-row';
    const rows = list.filter(row => TEMP_NAME.test(row.name) || SHORT_CODE.test(row.code) || LEGACY_CODE.test(row.code));
    const now = new Date();
    const currentRun = runStamp(now);
    const oldestRecentRun = runStamp(new Date(now.getTime() - RECENT_RUN_WINDOW_MS));
    const candidates = rows.map(row => verifyListRow(row, currentRun, oldestRecentRun));
    for (const [index, candidate] of candidates.entries()) {
      step = 'verify-row';
      const row = rows[index];
      if (candidate.reason) {
        report(row, 'unresolved', candidate.reason);
        continue;
      }
      const duplicate = list.filter(row => row.links.some(href => new URL(href).pathname.endsWith(`/${candidate.id}`))).length !== 1;
      let detail = { reason: 'duplicate-id' };
      if (!duplicate) {
        step = 'read-detail';
        detail = await readDetail(page, candidate, numericDetailFields).catch(error => {
          reportFailure(error);
          return { reason: 'detail-unavailable' };
        });
      }
      if (detail.reason) {
        report(candidate, 'unresolved', detail.reason);
      } else if (!apply) {
        report(candidate, 'candidate');
      } else {
        step = 'delete';
        const deleted = await deleteFromDetail(page, { ...candidate, detailUrl: detail.detailUrl }, guard).catch(error => {
          reportFailure(error);
          return false;
        });
        if (deleted) report(candidate, 'deleted');
        else report(candidate, 'unresolved', 'deletion-unconfirmed');
      }
    }
    if (!rows.length) console.log('Không tìm thấy môn AITEST tạm.');
  } catch (error) {
    reportFailure(error);
  } finally {
    try {
      await browser?.close();
    } catch (error) {
      reportFailure(error);
    } finally {
      for (const [request, count] of blocked) {
        console.log(JSON.stringify({ ...JSON.parse(request), blocked: count }));
      }
      if (numericDetailFields?.size) {
        console.log(JSON.stringify({ numericDetailFields: [...numericDetailFields].sort() }));
      }
    }
  }
}

if (require.main === module) {
  run();
}
