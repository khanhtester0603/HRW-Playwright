const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { sanitize, safeUrl } = require('./sanitize');

const repo = path.resolve(__dirname, '../..');
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const missing = '<!-- QC điền -->';
const failed = status => ['failed', 'timedOut'].includes(status);

// Keep each untrusted field on one line, outside the report's Markdown grammar.
function inline(value) {
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').trim()
    .replace(/[&<>#\[\]`~*\\|]/g, c => `&#${c.charCodeAt(0)};`)
    .replace(/^Trạng thái log:/, 'Trạng thái log&#58;')
    .replace(/^([-+]|\d+[.)])(?=\s)/, '\\$1');
}

const reasonLabels = {
  'api-only': 'bước chỉ kiểm tra API',
  disabled: 'đã tắt chụp',
  'closed-or-url': 'trang đã đóng hoặc URL không hợp lệ',
  'auth-url': 'URL nhạy cảm',
  'unsafe-element': 'phần tử có thể chứa dữ liệu nhạy cảm',
  'auth-text': 'nội dung xác thực nhạy cảm',
  'sensitive-text': 'nội dung nhạy cảm',
  'url-changed': 'URL đổi trước khi chụp',
  'url-changed-after': 'URL đổi sau khi chụp',
  'page-changed': 'trang đã thay đổi',
  'capture-error': 'lỗi chụp ảnh',
  metadata: 'thiếu thông tin bước hợp lệ',
  attachment: 'thiếu tệp ảnh hợp lệ',
  removed: 'ảnh đã bỏ khỏi báo cáo',
  unknown: 'chưa rõ lý do',
};

function captureReason(value) {
  if (typeof value !== 'string') return 'unknown';
  if (value.startsWith('error:')) return 'capture-error';
  return Object.hasOwn(reasonLabels,value) ? value : 'unknown';
}

function formatEvidence({available, required, missing}) {
  if (!required) return available + '/? · thiếu thông tin số bước';
  const details = missing.map(({stepIndex,reason}) => 'bước ' + stepIndex + ' – ' + reasonLabels[reason]);
  return [available + '/' + required, ...details].join(' · ');
}

function formatSteps(steps) {
  return steps.map(s => {
    const parts = [inline(s.stepTitle) || missing];
    if (s.role) parts.push('Vai trò ' + inline(s.role));
    if (s.url) parts.push(inline(s.url));
    if (!s.hasMetadata) parts.push('Thiếu thông tin bước');
    if (s.missingReason) parts.push('Thiếu ảnh (' + reasonLabels[s.missingReason] + ')');
    return `${s.stepIndex}. ${parts.join(' · ')}`;
  }).join('\n') || 'Thiếu thông tin bước và ảnh. ' + missing;
}

function bugKey(specPath, fullTitle, code = '') {
  if (/[\r\n]/.test(code)) throw new Error('Mã case không hợp lệ');
  const key = code.trim().toUpperCase();
  if (key && !/^[A-Z0-9][A-Z0-9._-]*$/.test(key)) throw new Error('Mã case không hợp lệ');
  const relative = path.relative(repo, path.resolve(repo, specPath.replaceAll('\\', '/')));
  return key || 'AUTO-' + hash([relative.split(path.sep).join('/'), fullTitle]);
}

function* cases(suite, parents = []) {
  for (const spec of suite.specs || []) {
    for (const test of spec.tests) yield { spec, test, fullTitle: [...parents, spec.title] };
  }
  for (const child of suite.suites || []) yield* cases(child, [...parents, child.title]);
}

async function attachmentPath(root, file) {
  if (!file) return;
  const real = await fs.realpath(path.resolve(root, file)).catch(() => null);
  if (real?.startsWith(root + path.sep) && (await fs.stat(real)).isFile()) return real;
}

async function evidence(root, result, project, testId) {
  const attachments = result.attachments || [];
  const metadata = [];
  for (const a of attachments) {
    if (!/^step-\d+\.json$/.test(a.name)) continue;
    let m;
    try {
      const bytes = a.body ? Buffer.from(a.body, 'base64') : await fs.readFile(await attachmentPath(root, a.path));
      m = JSON.parse(bytes.toString());
    } catch { continue; }
    if (m?.project === project && m.testId === testId && m.retry === (result.retry ?? 0)
        && Number.isInteger(m.stepIndex) && a.name === `step-${m.stepIndex}.json`) metadata.push(m);
  }
  const steps = [];
  const images = [];
  for (const step of result.steps || []) {
    const stepTitle = sanitize(step.title);
    const stepIndex = steps.length + 1;
    const matches = metadata.filter(m => m.stepIndex === stepIndex && m.stepTitle === stepTitle);
    const m = matches.length === 1 ? matches[0] : null;
    const entry = { stepIndex, stepTitle, hasMetadata: Boolean(m), role: sanitize(m?.role || ''), url: safeUrl(m?.url || '') };
    steps.push(entry);
    if (!m || m.screenshotSkipped || !m.screenshot) {
      entry.missingReason = m ? captureReason(m.screenshotSkipped) : 'metadata';
      continue;
    }
    entry.missingReason = 'attachment';
    if (m.screenshot !== `step-${m.stepIndex}.png`) continue;
    const candidates = attachments.filter(a => a.name === m.screenshot && a.contentType === 'image/png');
    if (candidates.length !== 1) continue;
    const file = await attachmentPath(root, candidates[0].path);
    if (file) {
      delete entry.missingReason;
      images.push({ stepIndex, path: file });
    }
  }
  return { steps, images };
}

// Group only explicit DEPL cases within a project/run. Keep a single coherent
// set of steps from one attempt, preferring photos and then more steps.
function groupDeplCases(bugs) {
  const positions = new Map();
  const grouped = [];
  for (const bug of bugs) {
    if (!bug.key.startsWith('DEPL-')) {
      grouped.push(bug);
      continue;
    }
    const index = positions.get(bug.key);
    if (index === undefined) {
      positions.set(bug.key, grouped.length);
      grouped.push(bug);
      continue;
    }
    const old = grouped[index];
    if (bug.images.length > old.images.length ||
        (bug.images.length === old.images.length && bug.steps.length > old.steps.length)) {
      grouped[index] = bug;
    }
  }
  return grouped;
}

async function readRun(dir, env) {
  const root = await fs.realpath(dir);
  const report = JSON.parse(await fs.readFile(path.join(root, 'results.json'), 'utf8'));
  const startTime = report.stats?.startTime;
  const sourceId = hash(root);
  const runs = new Map();
  for (const suite of report.suites) {
    for (const { test, spec, fullTitle } of cases(suite)) {
      const unnamed = test.projectName === '' || test.projectName === undefined;
      if (unnamed && !['staging', 'production'].includes(env)) {
        throw new Error('Kết quả thiếu projectName. Hãy chỉ định --env staging hoặc --env production.');
      }
      const project = unnamed ? env : test.projectName;
      if (typeof project !== 'string' || !/^[\w-]+$/.test(project)) throw new Error('Project không hợp lệ');
      if (env && project !== env) continue;
      if (!runs.has(project)) runs.set(project, {
        project, startTime, sourceId, runId: project + '-' + hash([startTime, sourceId, project]).slice(0, 24),
        stats: { passed: 0, failed: 0, skipped: 0, interrupted: 0, flaky: 0 }, bugs: [], flaky: [],
      });
      const run = runs.get(project);
      const result = test.results.at(-1);
      const title = inline(sanitize(spec.title)) || missing;
      if (!result || ['skipped', 'interrupted'].includes(result.status)) {
        run.stats[result?.status || 'skipped']++;
      } else if (test.expectedStatus === 'failed') {
        run.stats[result.status === 'failed' ? 'passed' : 'failed']++;
      } else if (result.status === 'passed') {
        if (test.results.some(r => failed(r.status))) {
          run.flaky.push(title);
          run.stats.flaky++;
        } else run.stats.passed++;
      } else if (failed(result.status)) {
        run.stats.failed++;
        const annotations = Object.fromEntries([...(test.annotations || []), ...(result.annotations || [])]
          .map(a => [a.type, a.description]));
        const file = path.resolve(report.config?.rootDir || repo, spec.file);
        const key = bugKey(file, fullTitle, annotations.case);
        const { steps, images } = await evidence(root, result, project, spec.id);
        const error = inline(sanitize(result.error?.message || result.errors?.[0]?.message || '').slice(0, 1200)) || missing;
        const url = inline(steps.at(-1)?.url || '') || missing;
        const expected = inline(sanitize(annotations.expected || '')) || missing;
        const data = inline(sanitize(annotations.data || '')) || missing;
        const list = formatSteps(steps);
        const content = ['### Mô tả lỗi', title + '\n' + error, '### URL', url,
          '### Các bước tái hiện lỗi', list, '### Kết quả mong đợi', expected,
          '### Kết quả thực tế', error, '### Data test', data].join('\n\n');
        run.bugs.push({ key, testId: spec.id, title, severity: ['Critical', 'High', 'Major', 'Minor'].includes(annotations.severity) ? annotations.severity : missing,
          content, expected, data, error, url, steps, images });
      }
    }
  }
  for (const run of runs.values()) run.bugs = groupDeplCases(run.bugs);
  return [...runs.values()];
}

module.exports = { readRun, bugKey, captureReason, formatEvidence };
