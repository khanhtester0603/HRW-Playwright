const fs = require('node:fs/promises');
const { sanitize, safeUrl } = require('./sanitize');

const authentication = /login|sign[ -]?in|account|auth|verif|recover|reset|password|otp|đăng nhập|xác (minh|thực)|khôi phục|mật khẩu/i;

async function capture(page, info, name, raw) {
  if (process.env.HRW_STEP_SHOTS !== '1' || page.isClosed() || !safeUrl(raw)) return;
  const url = new URL(raw);
  if (authentication.test(decodeURIComponent(raw)) || safeUrl(raw) !== url.origin + url.pathname) return;
  const unsafe = page.locator('iframe, canvas, object, embed, input[type=password], [autocomplete*=password i], [autocomplete=one-time-code]');
  if (await unsafe.count() || authentication.test(await page.locator('body').innerText({ timeout: 500 }))) return;
  if (page.url() !== raw) return;

  // Hide free text and media as well as form values, including revealed passwords.
  const bytes = await page.screenshot({
    timeout: 2000,
    mask: [page.locator('input, textarea, select, [contenteditable], [data-private], [data-sensitive], img, video, svg')],
    style: '*, *::before, *::after { -webkit-text-fill-color: transparent !important; text-shadow: none !important; background-image: none !important; }',
  });
  if (page.url() !== raw) return;
  const path = info.outputPath(name);
  try {
    await fs.writeFile(path, bytes);
    await info.attach(name, { path, contentType: 'image/png' });
  } catch (error) {
    await fs.rm(path, { force: true });
    throw error;
  }
  return name;
}

function currentUrl(page) {
  try { return page.url(); } catch { return ''; }
}

function createStepWithShot(test) {
  const counters = new WeakMap();
  return function stepWithShot(page, title, fn, { role }) {
    const info = test.info();
    const stepIndex = (counters.get(info) || 0) + 1;
    counters.set(info, stepIndex);
    const stepTitle = sanitize(title);
    return test.step(stepTitle, async () => {
      let result = 'passed';
      let raw = '';
      try {
        const value = await fn();
        raw = currentUrl(page);
        return value;
      } catch (error) {
        result = 'failed';
        raw = currentUrl(page);
        throw error;
      } finally {
        const name = 'step-' + stepIndex;
        const screenshot = await capture(page, info, name + '.png', raw).catch(() => undefined);
        try {
          const metadata = { project: info.project.name, testId: info.testId, retry: info.retry,
            stepIndex, stepTitle, role: sanitize(role), url: safeUrl(raw), result, screenshot };
          await info.attach(name + '.json', { body: JSON.stringify(metadata), contentType: 'application/json' });
        } catch { /* Evidence must never replace the step result. */ }
      }
    });
  };
}

module.exports = { createStepWithShot };
