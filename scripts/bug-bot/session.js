const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {parseEnv} = require('node:util');
const {createHash, randomUUID} = require('node:crypto');
const {accountForSite} = require('../../fixtures/role-accounts');
const {createTaskApi} = require('./task-api');
const {taskOperations} = require('./task-operations');

function check(condition, message = 'Không xác minh được đích Task.') {
  if (!condition) throw new Error(message);
}

function parseParent(url) {
  if (typeof url === 'string' && url.includes('?')) {
    const [base, filters] = url.split(/\?(.*)/s);
    check(filters && filters.split('&').every(field => /^(active_status=(true|false)|status=[a-z_,]+)$/.test(field)));
    url = base;
  }
  const match = typeof url === 'string' &&
    /^(https:\/\/tasks\.(zuizui\.io|haraworks\.vn))\/task\/(?:me|project\/([\w-]+))\/([\w-]+)$/.exec(url);
  check(match, 'Link task function không hợp lệ.');
  const [, origin, host, projectId, functionId] = match;
  return {origin, site:host.split('.')[0], projectId, functionId, url};
}

function config(target, options) {
  const home = /^(https:\/\/tasks\.(zuizui\.io|haraworks\.vn))\/task\/me$/.exec(target.url);
  const {site, origin} = home ? {site:home[2].split('.')[0], origin:home[1]} : parseParent(target.url);
  if (options.previewDefault) check(site === 'zuizui', 'Chỉ xem trước trên staging.');
  const production = site === 'haraworks';
  const org = production ? (process.env.HRW_TASK_ORG ?? 'SCF') : undefined;
  check(!production || ['SCF','DEMO'].includes(org), 'Production chỉ cho phép SCF hoặc DEMO.');
  const scf = org === 'SCF';
  const prefix = scf ? 'HARAWORKS_BOTQC_' : site.toUpperCase() + (options.previewDefault ? '_' : '_BOT_');
  let local = {};
  if (!options.expected) {
    try {
      local = parseEnv(fs.readFileSync(path.resolve(__dirname, '../../.env.' + site + '.local'), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const value = key => process.env[prefix + key] || local[prefix + key];
  if (production) check(value('ORG_CODE') === org, 'Production cần đúng cấu hình SCF hoặc DEMO.');
  if (scf) check(value('ROLE')?.toLowerCase() === 'qc', 'HARAWORKS_BOTQC_ROLE phải là QC.');
  const expected = options.expected || {userId:value('USER_ID'), orgId:value('ORG_ID')};
  check(expected.userId && expected.orgId, 'Thiếu ' + prefix + 'USER_ID hoặc ' + prefix + 'ORG_ID.');
  const dir = options.cacheDir || path.join(os.tmpdir(), 'hrw-bot-' + process.getuid());
  try { fs.mkdirSync(dir, {mode:0o700}); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const stat = fs.lstatSync(dir);
  check(stat.isDirectory() && stat.uid === process.getuid() && (stat.mode & 0o777) === 0o700);
  const key = JSON.stringify([origin, expected.orgId, expected.userId, ...(scf ? ['SCF','botqc'] : [])]);
  const file = path.join(dir, createHash('sha256').update(key).digest('hex'));
  const role = scf ? 'botqc' : options.previewDefault ? 'default' :
    site === 'haraworks' && value('ROLE') === 'admin' ? 'admin' : 'bot';
  return {file, site, origin, expected, role, orgCode:value('ORG_CODE')};
}

async function logout(target, options = {}) {
  fs.rmSync(config(target, options).file, {force:true});
}

function readCache(file) {
  try {
    const stat = fs.lstatSync(file);
    check(stat.isFile() && stat.uid === process.getuid() && (stat.mode & 0o777) === 0o600);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Không đọc được phiên BOT an toàn.');
  }
}

function verifyIdentity(actual, expected) {
  check(actual && expected.userId && expected.orgId && actual.userId === expected.userId &&
    actual.orgId === expected.orgId, 'Sai tài khoản hoặc tổ chức BOT.');
}

// A read-only probe must never trigger SSO, replace a cache or prompt for credentials.
async function sessionStatus(target, options = {}) {
  const {file, origin, expected} = config(target, options);
  const storageState = readCache(file);
  if (!storageState) return 'missing';
  const create = options.requestContext || (opts => require('@playwright/test').request.newContext(opts));
  const request = await create({storageState});
  try {
    const api = createTaskApi({origin, request}, options.bindOperations || taskOperations);
    const actual = await api.identity();
    if (actual === null) return 'expired';
    verifyIdentity(actual, expected);
    return 'valid';
  } finally {
    await request.dispose();
  }
}

async function openSession(target, options = {}) {
  const {bindOperations = taskOperations} = options;
  const {file, site, origin, expected, role, orgCode} = config(target, options);
  const production = site === 'haraworks';
  const account = options.account || accountForSite(site, role);
  check(!production || account.org === orgCode, 'Production sai tổ chức SCF hoặc DEMO.');
  const launch = options.launch || (args => require('@playwright/test').chromium.launch(args));
  const login = options.login || (production
    ? page => require('../../environments/production/pages/login-page').loginToHaraworks(page, role, {headedBot:true})
    : require('../../environments/staging/pages/login-page').login);
  let storageState = options.previewDefault ? undefined : readCache(file);
  for (;;) {
    const browser = await launch({headless:!production});
    const close = () => browser.close();
    try {
      const context = await browser.newContext({storageState});
      const page = await context.newPage();
      if (!storageState) {
        check(account.username && account.password);
        await login(page, account);
      }
      // The Task app gets its own cookie through SSO only when the browser opens it.
      if (options.openTaskApp !== false) {
        await page.goto(origin + '/task/me', {waitUntil:'domcontentloaded'});
        if (!storageState && production) {
          await page.waitForURL(url => url.origin === origin, {waitUntil:'domcontentloaded', timeout:30000});
        }
      }
      const api = createTaskApi({origin, request:context.request}, bindOperations);
      const identity = await api.identity();
      // Only an explicit expired-session result permits a new login.
      if (identity === null && storageState) {
        await close();
        fs.rmSync(file, {force:true});
        storageState = undefined;
        continue;
      }
      verifyIdentity(identity, expected);
      if (options.previewDefault) {
        const {identity,readTask,listChildren,listMembers,taskVisible,priorityMap} = api;
        return {api:{identity,readTask,listChildren,listMembers,taskVisible,priorityMap},page,origin,expected,close};
      }
      const tmp = file + '.' + randomUUID();
      try {
        fs.writeFileSync(tmp, JSON.stringify(await context.storageState()), {flag:'wx',mode:0o600});
        fs.renameSync(tmp, file);
      } finally { fs.rmSync(tmp, {force:true}); }
      return {api, page, origin, expected, close};
    } catch {
      await close().catch(() => {});
      throw new Error('Không xác minh được phiên BOT.');
    }
  }
}

async function completeChildren(api, parentId) {
  const result = [];
  const seen = new Set();
  let cursor;
  do {
    const page = await api.listChildren(parentId, cursor);
    if (Array.isArray(page)) {
      check(!cursor);
      return page;
    }
    check(Array.isArray(page?.items));
    result.push(...page.items);
    cursor = page.nextCursor;
    check(cursor === null || (typeof cursor === 'string' && cursor && !seen.has(cursor)));
    seen.add(cursor);
  } while (cursor);
  return result;
}

async function verifyTarget({api, page, origin, expected}, target) {
  const {url, functionId, projectId:linked} = parseParent(target.url);
  check(origin === target.origin && origin === new URL(url).origin &&
    target.functionId === functionId && target.projectId === linked);
  const response = await page.goto(url);
  check(response?.ok() && parseParent(page.url()).url === url);
  check(await api.taskVisible(page, functionId) === true && parseParent(page.url()).url === url);
  verifyIdentity(await api.identity(), expected);
  const task = await api.readTask(functionId);
  const projectId = task.projectId;
  check(task.id === functionId && !task.deleted && projectId && (!linked || linked === projectId));
  const members = await api.listMembers(projectId);
  const ids = members.map(m => m.id);
  check(ids.every(id => typeof id === 'string' && id.trim()) && new Set(ids).size === ids.length);
  check(ids.includes(expected.userId));
  const children = await completeChildren(api, functionId);
  function child(prefix) {
    const matches = children.filter(c => !c.deleted && c.name.startsWith(prefix));
    check(matches.length === 1);
    const [row] = matches;
    check(row.id && row.id !== functionId && row.parentId === functionId && row.projectId === projectId);
    // Test 3 has a DEV assignee outside member_Ids. Membership is mandatory for the BOT.
    check(typeof row.assignToId === 'string' && row.assignToId.trim());
    return row;
  }
  const qc = child('[QC]');
  // A02: children of a closed task are created closed, so the [QC] task must be open.
  check(qc.active === true && qc.closed === false, 'Task [QC] đã đóng, hoàn thành hoặc chưa rõ trạng thái.');
  const dev = child('[DEV]');
  check(qc.id !== dev.id && parseParent(page.url()).url === url);
  return {origin, orgId:expected.orgId, botId:expected.userId, projectId, functionId,
    qcId:qc.id, devId:dev.id, assigneeId:dev.assignToId, approverId:qc.assignToId};
}

module.exports = {parseParent, openSession, logout, verifyTarget, completeChildren, sessionStatus};
