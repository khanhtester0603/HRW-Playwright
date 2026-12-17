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

  // Keep labels, buttons, messages and ordinary field values readable for QC. Mask photos,
  // email/phone/password fields and any text or value that looks like an email, phone or long ID.
  const marker = 'data-bot-mask';
  await page.evaluate(([attr, sources]) => {
    const patterns = sources.map(s => new RegExp(s, 'iu'));
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (patterns.some(p => p.test(node.nodeValue))) node.parentElement?.setAttribute(attr, '');
    }
    // Field values stay visible (task titles live in inputs) unless they look personal.
    for (const field of document.querySelectorAll('input, textarea')) {
      if (patterns.some(p => p.test(field.value))) field.setAttribute(attr, '');
    }
  }, [marker, [String.raw`[^\s@]+@[^\s@]+\.[^\s@]+`, String.raw`(?<![\w-])(?:\+?84|0)(?:[ .()-]*\d){8,10}(?!\w)`, String.raw`\b\d{9,19}\b`]]);
  let bytes;
  try {
    bytes = await page.screenshot({
      timeout: 2000,
      mask: [page.locator('input[type=email], input[type=tel], input[type=password], [data-private], [data-sensitive], img, video, [' + marker + ']')],
    });
  } finally {
    await page.evaluate(attr => document.querySelectorAll('[' + attr + ']').forEach(e => e.removeAttribute(attr)), marker).catch(() => {});
  }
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
