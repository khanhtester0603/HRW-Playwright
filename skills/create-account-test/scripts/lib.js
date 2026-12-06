// Trình duyệt và các hàm chọn ô dùng chung cho aitest.js (chỉ dùng trên staging zuizui.io).
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../..');
const { chromium } = require(path.join(ROOT, 'node_modules/@playwright/test'));
const { accountForSite } = require(path.join(ROOT, 'fixtures/role-accounts'));
const { selectOrganization, submitLogin, expectWorkplace } = require(path.join(ROOT, 'environments/staging/pages/login-page'));

const URLS = {
  departments: 'https://hr.zuizui.io/settingsnew/departments_v2',
  jobtitles: 'https://hr.zuizui.io/settingsnew/jobtitles_v2',
  employeeCreate: 'https://hr.zuizui.io/hrws/employees/create',
  accounts: 'https://id.zuizui.io/Admin/Accounts',
};

const OUT = path.join(ROOT, 'test-results', 'aitest');

async function session({ headless = false } = {}) {
  const account = accountForSite('zuizui', 'default');
  if (!account.org || !account.username || !account.password) {
    throw new Error('Thiếu ZUIZUI_ORG_CODE / ZUIZUI_USERNAME / ZUIZUI_PASSWORD trong .env.zuizui.local.');
  }
  const browser = await chromium.launch({ headless, slowMo: headless ? 0 : 100 });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await selectOrganization(page, account.org);
    await submitLogin(page, account);
    await expectWorkplace(page);
  } catch (error) {
    await browser.close();
    throw new Error('Đăng nhập admin staging thất bại: ' + error.message.split('\n')[0]);
  }
  return { browser, page };
}

async function shot(page, name) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${new Date().toISOString().replace(/[:.]/g, '-')}-${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

// Đánh dấu ô (theo selector) gần nhất với một nhãn hiển thị; dùng cho form cấu hình (không có accessible name).
async function fieldByLabel(page, label, selector = '[role="combobox"]') {
  const tag = 'aitest-' + Math.random().toString(36).slice(2);
  const found = await page.evaluate(({ label, tag, selector }) => {
    const norm = s => s.replace(/\s+/g, ' ').replace(/\s*\*\s*$/, '').replace(/^\*\s*/, '').trim();
    const labels = [...document.querySelectorAll('body *')].filter(el =>
      el.childElementCount <= 1 && el.offsetParent !== null && norm(el.textContent || '') === label);
    for (const el of labels) {
      let node = el.parentElement;
      for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
        const hits = node.querySelectorAll(selector);
        if (hits.length === 1) { hits[0].setAttribute('data-aitest', tag); return true; }
        if (hits.length > 1) break;
      }
    }
    return false;
  }, { label, tag, selector });
  if (!found) throw new Error(`Không tìm thấy ô "${label}"`);
  return page.locator(`[data-aitest="${tag}"]`);
}

// Ô MUI của form nhân viên: mọi nhãn dùng chung id, nên lấy ô nằm cùng khối với nhãn.
async function muiField(page, text, { required = false } = {}) {
  const tag = 'aitest-' + Math.random().toString(36).slice(2);
  const ok = await page.evaluate(({ text, required, tag }) => {
    const label = [...document.querySelectorAll('label')].find(l => {
      const t = l.textContent.trim();
      return t.replace(/\s*\*$/, '') === text && (!required || t.endsWith('*'));
    });
    const input = label && label.parentElement.querySelector('input, textarea');
    if (!input) return false;
    input.setAttribute('data-aitest', tag);
    return true;
  }, { text, required, tag });
  if (!ok) throw new Error(`Không tìm thấy ô "${text}"`);
  return page.locator(`[data-aitest="${tag}"]`);
}

// Chọn một lựa chọn trong dropdown tự viết của form cấu hình.
async function choose(page, combo, value, { type = true } = {}) {
  await combo.click();
  await page.waitForTimeout(600);
  if (type) {
    await page.keyboard.type(value, { delay: 30 });
    await page.waitForTimeout(1500);
  }
  try {
    await page.getByRole('option', { name: value, exact: true }).first().click({ timeout: 8_000 });
  } catch {
    const seen = await page.getByRole('option').allInnerTexts().catch(() => []);
    throw new Error(`Không chọn được "${value}". Lựa chọn đang hiện: ${JSON.stringify(seen.slice(0, 15))}`);
  }
  await page.waitForTimeout(600);
}

async function mainText(page) {
  return (await page.getByRole('main').innerText()).replace(/\s+/g, ' ');
}

module.exports = { URLS, OUT, session, shot, fieldByLabel, muiField, choose, mainText };
