const fs = require('node:fs/promises');
const { sanitize, safeUrl } = require('./sanitize');

const authentication = /login|sign[ -]?in|account|auth|verif|recover|reset|password|otp|đăng nhập|xác (minh|thực)|khôi phục|mật khẩu/i;

// Web APIs cannot distinguish a closed root on an ordinary div from no root.
// Keep the Chromium snapshot transient and ignore browser-owned native controls.
async function hasAuthorShadowRoot(page) {
  const session = await page.context().newCDPSession(page);
  try {
    const { root } = await session.send('DOM.getDocument', { depth: -1, pierce: true });
    const pending = [root];
    while (pending.length) {
      const node = pending.pop();
      if (node.shadowRoots?.some(shadow => shadow.shadowRootType !== 'user-agent')) return true;
      for (const child of node.children || []) pending.push(child);
    }
    return false;
  } finally {
    await session.detach();
  }
}

// Compare field values in the page to detect edits during capture.
function prepareMasks(authenticationSource) {
  const credential = /token|cookie|authorization|bearer\b|basic\s+\S{8,}|password|passwd|secret|api[-_ ]?key|session[-_ ]?id|_hid|eyJ[\w-]+\.[\w-]+\.[\w-]+|[\w-]{40,}/iu;
  const personal = /[^\s@]+@[^\s@]+|(?<![\w-])(?:\+?84|0)(?:[ .()-]*\d){8,10}(?!\w)|\d{9,}/iu;
  const sensitive = text => credential.test(text) || personal.test(text);
  const marker = 'data-bot-mask';
  const marked = new Set();
  const values = new Map();
  // A credential label and its value can be in different nodes.
  const text = document.body.innerText;
  if (credential.test(text)) return { skip: 'sensitive-text' };
  if (new RegExp(authenticationSource, 'i').test(text)) return { skip: 'auth-text' };
  if (document.querySelector('iframe, canvas, object, embed, input[type=password], [autocomplete*=password i], [autocomplete=one-time-code]')) {
    return { skip: 'unsafe-element' };
  }
  for (const el of document.querySelectorAll('*')) {
    // Closed roots on custom elements cannot be inspected.
    if (el.shadowRoot || el.localName.includes('-') || el.hasAttribute('is')) return { skip: 'unsafe-element' };
    for (const pseudo of ['::before', '::after']) {
      if (sensitive(getComputedStyle(el, pseudo).content)) return { skip: 'sensitive-text' };
    }
    if (el.matches('input, textarea, select')) {
      values.set(el, el.value);
      const sensitiveOption = el.matches('select') &&
        [...el.options].some(option => sensitive(option.label) || sensitive(option.text));
      if (sensitiveOption || sensitive(el.value) || sensitive(el.placeholder || '') ||
          ['name', 'id', 'autocomplete', 'aria-label', 'title'].some(attr => credential.test(el.getAttribute(attr) || ''))) {
        marked.add(el);
      }
    }
    if (el.matches('input[type=email], input[type=tel], input[type=file], [data-private], [data-sensitive], img, video, [contenteditable], [role=textbox], [role=combobox]')) {
      marked.add(el);
    }
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (sensitive(node.nodeValue) && !node.parentElement.matches('script, style, textarea, option')) {
      marked.add(node.parentElement);
    }
  }
  // Data split across nodes (nv<span>@</span>example.com) only appears in the
  // rendered text of a common ancestor. Mask every element whose rendered text
  // has more matches than its rendered children; if that element is <body>, no
  // rectangle is safe, so drop the image.
  if (personal.test(text)) {
    const all = new RegExp(personal.source, 'giu');
    const count = el => (el.innerText || '').match(all)?.length || 0;
    const rendered = el => !el.matches('script, style, template, noscript') &&
      (getComputedStyle(el).display === 'contents' || el.checkVisibility({ visibilityProperty: true }));
    const covered = el => [...marked].some(mask => mask.contains(el));
    for (const el of [document.body, ...document.body.querySelectorAll('*')]) {
      if (covered(el) || (el !== document.body && !rendered(el))) continue;
      const own = count(el);
      if (!own || own <= [...el.children].filter(rendered).reduce((sum, child) => sum + count(child), 0)) continue;
      if (el === document.body) return { skip: 'sensitive-text' };
      marked.add(el);
    }
  }
  for (const el of marked) {
    if (getComputedStyle(el).display === 'contents') return { skip: 'unsafe-element' };
  }
  const added = [...marked].filter(el => !el.hasAttribute(marker));
  for (const el of added) el.setAttribute(marker, '');
  let changed = false;
  const observer = new MutationObserver(() => { changed = true; });
  const body = document.body;
  observer.observe(body, { subtree: true, attributes: true, childList: true, characterData: true });
  return {
    finish() {
      observer.disconnect();
      for (const el of added) el.removeAttribute(marker);
      return body !== document.body || changed || [...values].some(([field, value]) => field.value !== value);
    },
  };
}

async function capture(page, info, name, raw) {
  if (process.env.HRW_STEP_SHOTS !== '1') return { skip: 'disabled' };
  if (page.isClosed() || !safeUrl(raw)) return { skip: 'closed-or-url' };
  const url = new URL(raw);
  if (authentication.test(decodeURIComponent(raw)) || safeUrl(raw) !== url.origin + url.pathname) return { skip: 'auth-url' };
  if (page.url() !== raw) return { skip: 'url-changed' };

  const guard = await page.evaluateHandle(prepareMasks, authentication.source);
  let bytes;
  let changed;
  try {
    const skip = await guard.evaluate(state => state.skip);
    if (skip) return { skip };
    if (await hasAuthorShadowRoot(page)) return { skip: 'unsafe-element' };
    bytes = await page.screenshot({
      timeout: 10_000,
      caret: 'initial',
      // Hide content overflowing the rectangular mask.
      style: '[data-bot-mask] { opacity: 0 !important; transition: none !important; }',
      mask: [page.locator('[data-bot-mask]')],
    });
    // Attaching a shadow root does not trigger the body's MutationObserver.
    if (page.url() === raw && await hasAuthorShadowRoot(page)) return { skip: 'unsafe-element' };
  } finally {
    changed = await guard.evaluate(state => state.finish?.()).catch(() => true);
    await guard.dispose();
  }
  if (page.url() !== raw) return { skip: 'url-changed-after' };
  if (changed) return { skip: 'page-changed' };
  const path = info.outputPath(name);
  try {
    await fs.writeFile(path, bytes);
    await info.attach(name, { path, contentType: 'image/png' });
  } catch (error) {
    await fs.rm(path, { force: true });
    throw error;
  }
  return { name };
}

function currentUrl(page) {
  try { return page.url(); } catch { return ''; }
}

function createStepWithShot(test) {
  const counters = new WeakMap();
  return function stepWithShot(page, title, fn, { role, apiPath }) {
    const info = test.info();
    const stepIndex = (counters.get(info) || 0) + 1;
    counters.set(info, stepIndex);
    const stepTitle = sanitize(title);
    return test.step(stepTitle, async () => {
      let result = 'passed';
      let raw = '';
      try {
        const before = info.errors?.length || 0;
        const value = await fn();
        if (info.errors?.length > before) result = 'failed';
        raw = currentUrl(page);
        return value;
      } catch (error) {
        result = 'failed';
        raw = currentUrl(page);
        throw error;
      } finally {
        const name = 'step-' + stepIndex;
        if (apiPath) {
          try { raw = new URL(apiPath, raw).href; } catch { raw = ''; }
        }
        const shot = apiPath ? { skip: 'api-only' } : await capture(page, info, name + '.png', raw).catch(() => ({ skip: 'capture-error' }));
        const screenshot = shot?.name;
        try {
          const metadata = { project: info.project.name, testId: info.testId, retry: info.retry,
            stepIndex, stepTitle, role: sanitize(role), url: safeUrl(raw), result, screenshot,
            ...(shot?.skip && { screenshotSkipped: sanitize(shot.skip) }) };
          await info.attach(name + '.json', { body: JSON.stringify(metadata), contentType: 'application/json' });
        } catch { /* Evidence must never replace the step result. */ }
      }
    });
  };
}

module.exports = { createStepWithShot };
