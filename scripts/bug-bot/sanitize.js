const { stripVTControlCharacters } = require('node:util');

const REDACTED = '[redacted]';
const sensitive = /password|passwd|passphrase|mật\s*khẩu|cookie|authorization|bearer\b|token|_hid|secret|api[-_ ]?key|session[-_ ]?id|\b(?:pwd|otp|cccd|cmnd|ssn|basic\s+\S{8,})\b|credit[-_ ]?card|full[-_ ]?name|họ\s*(?:và\s*)?tên|ngày sinh|địa chỉ|dateOfBirth|số điện thoại|phoneNumber|\b(?:phone|mobile|address|dob|email)\s*["']*\s*[:=]|eyJ[\w-]+\.[\w-]+\.[\w-]+/iu;
const phone = /(?<![\w-])(?:\+?84|0)(?:[ .()-]*\d){8,10}(?!\w)/;
const email = /[^\s@]+@[^\s@]+/;
const privatePath = /(?:^|\/)(?:auth|reset|recover|verify|invite|confirm|magic[-_]?link|oauth|callback|activation|login|sign[-_]?in)(?:[\/._-]|$)/i;

function safeUrl(raw) {
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    const path = decodeURIComponent(url.pathname);
    if (sensitive.test(path) || privatePath.test(path) || email.test(path) ||
        phone.test(path) || /\b\d{12,19}\b/.test(path) || /[%?#\\\x00-\x1f]|[A-Za-z0-9_-]{40,}/.test(path)) {
      return url.origin;
    }
    return url.origin + url.pathname;
  } catch {
    return '';
  }
}

function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [sanitize(key), sensitive.test(key + ":") ? REDACTED : sanitize(item)]));
  }
  if (typeof value !== 'string') return value;

  const text = stripVTControlCharacters(value).replace(/https?:\/\/[^\s<>"'`]+/gi, safeUrl);
  // Assertion diffs and call logs can put the value several lines after its label.
  if (sensitive.test(text) || /\b(?:fill|pressSequentially|type|insertText)\s*\(|\b(?:typing|filling)\s+["\x27]/i.test(text)) return REDACTED;
  return text.replace(new RegExp(email, 'g'), REDACTED)
    .replace(new RegExp(phone, 'g'), REDACTED)
    .replace(/\b\d{12,19}\b/g, REDACTED);
}

module.exports = { sanitize, safeUrl };
