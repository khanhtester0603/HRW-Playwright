const { readFileSync } = require('node:fs');
const { chromium, expect } = require('@playwright/test');
const { login } = require('../environments/staging/pages/login-page');

function cleanupPlan(log, run, origin, fixedTypeIds) {
  const candidates = new Map();
  const unresolved = [];
  const runToken = new RegExp(`(?:^|[^0-9])${run}(?![0-9])`);
  for (const line of log.split('\n').filter(Boolean)) {
    const entry = JSON.parse(line);
    if (entry.run !== run || entry.origin !== origin) throw new Error('RUN hoặc môi trường trong nhật ký không khớp.');
    if (entry.kind === 'deleted' || entry.kind === 'type-deactivated') {
      candidates.delete(entry.id);
      continue;
    }
    if (!['announcement', 'type', 'maybe-created'].includes(entry.kind)) continue;
    if (entry.kind === 'maybe-created' || !/^[a-f0-9]{24}$/.test(entry.id) || fixedTypeIds.has(entry.id)
      || typeof entry.name !== 'string' || !entry.name.startsWith('AITEST ') || !runToken.test(entry.name)) {
      unresolved.push({ caseId: entry.caseId, status: 'unscoped-residue' });
      continue;
    }
    candidates.set(entry.id, entry);
  }
  return { candidates: [...candidates.values()], unresolved };
}

async function cleanupEntry(page, entry, flow) {
  const { id, name, kind } = entry;
  const readType = async () => {
    const { status, json } = await flow.callApi(page, 'GET', `im_api/announcement/types/${id}`);
    const detail = json?.data;
    if (status === 200 && !json?.error && detail?.id === id && detail.name === name) return detail;
  };
  if (kind === 'type') {
    const detail = await readType();
    if (!detail) return 'identity-unverified';
    if (detail.status === 2) {
      flow.track({ kind: 'type-deactivated', id });
      return 'already-inactive';
    }
    const form = await flow.A.openTypeEdit(page, id);
    await expect(page).toHaveURL(`${entry.origin}${flow.A.paths.typeEdit(id)}`);
    await expect(form.name).toHaveValue(name);
    await form.status.inactive.check({ force: true });
    await form.update.click();
    await expect.poll(async () => (await readType())?.status, { timeout: 15_000 }).toBe(2);
    flow.track({ kind: 'type-deactivated', id });
    return 'deactivated';
  }

  const { status, json, data } = await flow.readDetail(page, id);
  if (status !== 200 || json?.error) return 'identity-unverified';
  if (data?.id !== id || data.name !== name) return 'identity-unverified';
  if (data.isDeleted === true) {
    flow.track({ kind: 'deleted', id });
    return 'already-deleted';
  }
  const draft = data.status === 1;
  const canDelete = draft ? data.canPostDelete : data.canPostIsDelete;
  if (canDelete !== true || ![1, 2, 3, 4, 5].includes(data.status)) return 'deletion-unavailable';
  await flow.deleteAnnouncementUi(page, id, { draft, expectedName: name });
  return 'deleted';
}

async function main() {
  const [, , run, option, ...extra] = process.argv;
  if (!/^\d{12}$/.test(run || '') || (option && option !== '--apply') || extra.length) {
    throw new Error('Cách dùng: node fixtures/announcement-cleanup.js <RUN yyyyMMddHHmm> [--apply]');
  }
  process.env.ANN_RUN = run;
  const { ANN_BASE_URL, TYPES, annAccount, missingAnnAccount } = require('./announcement-data');
  const flow = require('./announcement-flow');
  if (ANN_BASE_URL !== 'https://ic.zuizui.io') throw new Error('Lệnh dọn chỉ hỗ trợ staging ic.zuizui.io.');
  const fixedTypeIds = new Set(Object.values(TYPES).map(type => type.id));
  const { candidates, unresolved } = cleanupPlan(readFileSync(flow.CREATED_LOG, 'utf8'), run, ANN_BASE_URL, fixedTypeIds);
  const report = entry => process.stdout.write(`${JSON.stringify(entry)}\n`);
  unresolved.forEach(report);
  if (unresolved.length) process.exitCode = 1;
  if (!option || !candidates.length) {
    for (const { kind, id, caseId, name } of candidates) report({ kind, id, caseId, name, status: 'candidate' });
    return;
  }

  const missing = missingAnnAccount('admin');
  if (missing.length) throw new Error(`Thiếu biến môi trường ADMIN: ${missing.join(', ')}`);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await login(page, annAccount('admin')).catch(() => {
      throw new Error('Không thể đăng nhập staging bằng tài khoản ADMIN.');
    });
    const ready = page.waitForRequest(request => request.url().startsWith(`${ANN_BASE_URL}/call/`)
      && new URL(request.url()).searchParams.has('_hid'));
    await page.goto(`${ANN_BASE_URL}/announcements/list`, { waitUntil: 'domcontentloaded' });
    await ready;
    for (const entry of candidates) {
      const status = await cleanupEntry(page, entry, flow).catch(() => 'cleanup-failed');
      report({ kind: entry.kind, caseId: entry.caseId, id: entry.id, status });
      if (!['deactivated', 'deleted', 'already-deleted', 'already-inactive'].includes(status)) {
        flow.track({ kind: 'cleanup-failed', caseId: entry.caseId, id: entry.id, status });
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch(error => {
    // Không in lỗi Playwright từ phiên đăng nhập.
    const safe = ['SyntaxError', 'TimeoutError'].includes(error.name) ? error.name : error.message.split('\n')[0];
    process.stderr.write(`${safe}\n`);
    process.exitCode = 1;
  });
}

module.exports = { cleanupPlan, cleanupEntry };
