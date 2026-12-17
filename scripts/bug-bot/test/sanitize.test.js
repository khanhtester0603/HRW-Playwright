const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitize, safeUrl } = require('../sanitize');

test('sanitize / Lọc dữ liệu trước khi xuất', () => {
  assert.equal(safeUrl('https://u:p@tasks.zuizui.io/task/me/abc?_hid=X#X'), 'https://tasks.zuizui.io/task/me/abc');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('https://example.test/reset%2Dpassword/SENTINEL'), 'https://example.test');
  assert.equal(sanitize('E10: missing button\nExpected: visible'), 'E10: missing button\nExpected: visible');
});

test('sanitize removes secrets from assertions, QC text and nested fields', () => {
  const data = {
    title: 'QC https://SENTINEL@example.test/a?_hid=SENTINEL#SENTINEL',
    details: ['Cookie: session=SENTINEL; x=SENTINEL', 'Authorization: Bearer SENTINEL',
      'Bearer SENTINEL', 'Mật khẩu: SENTINEL', 'accessToken=SENTINEL', '_hid=SENTINEL',
      'Expected: "password"\nReceived: "SENTINEL"\nCall log:\n - fill("SENTINEL")',
      '{"api_key":\n"SENTINEL"}', 'SENTINEL@example.test', '+84 912 345 678',
      'https://example.test/%53ENTINEL%40example.test'],
    retry: 1, passed: false, image: null, password: 'SENTINEL',
  };
  const clean = sanitize(data);
  assert.doesNotMatch(JSON.stringify(clean), /SENTINEL|912|%53ENT|_hid/);
  assert.equal(clean.retry, 1);
  assert.equal(clean.passed, false);
  assert.equal(clean.image, null);
  assert.equal(data.password, 'SENTINEL');
});

test('sanitize masks personal fields and Playwright text input logs', () => {
  const clean = sanitize({ address: 'SENTINEL', dob: 'SENTINEL',
    logs: ['locator.pressSequentially("SENTINEL")', ' - typing "SENTINEL"',
      'keyboard.type("SENTINEL")', 'keyboard.insertText("SENTINEL")'] });
  assert.doesNotMatch(JSON.stringify(clean), /SENTINEL/);
  assert.equal(clean.logs.length, 4);
});

test('sensitive numeric paths and phone labels', () => {
  assert.equal(safeUrl('https://example.org/users/123456789012'), 'https://example.org');
  assert.doesNotMatch(sanitize('Số điện thoại: +1 415 555 1234'), /415/);
});
