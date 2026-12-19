const { scheduleFixture } = require('../../../fixtures/lnd-schedule');
const { LND_BASE_URL } = require('../../../fixtures/lnd-data');
const { gotoLnd } = require('../../../environments/staging/pages/LND/lnd-pages');
const { readFileSync } = require('node:fs');
const { checklist, bugAnnotations } = require('../../../fixtures/checklist');
const { test: base, expect, stepWithShot } = require('../../../fixtures/platform-test');
const { accountForRole } = require('../../../environments/staging/accounts');
const { login } = require('../../../environments/staging/pages/login-page');
const { ClassManagementPage, DuplicateScheduleDialog, ScheduleNotificationFeed } = require('../../../environments/staging/pages/LND/lnd-class-pages');

const nvA = { role: 'nv_a', name: 'Nguyễn Văn AI NV-A', employeeCode: 'HRW00959', employeeId: '2000001098410' };
const nvB = { role: 'nv_b', name: 'Nguyễn Văn AI NV-B', employeeCode: 'HRW00960', employeeId: '2000001098411' };

async function useRolePage(browser, account, use, contextOptions) {
  const context = await browser.newContext(contextOptions);
  try {
    const page = await context.newPage();
    await login(page, account);
    await use(page);
  } finally {
    await context.close();
  }
}

const test = base.extend({
  trace: 'off',
  screenshot: 'off',
  video: 'off',
  page: async ({ page }, use) => {
    const account = accountForRole('default');
    await login(page, account);
    await use(page);
  },
  learnerPage: async ({ browser }, use, testInfo) => {
    const account = accountForRole(nvA.role);
    testInfo.skip(!account.username || !account.password,
      'Cần ZUIZUI_NV_A_USERNAME và ZUIZUI_NV_A_PASSWORD để chạy case học viên.');
    await useRolePage(browser, account, use);
  },
  managerPage: async ({ browser, serviceWorkers }, use, testInfo) => {
    const account = accountForRole(nvB.role);
    testInfo.skip(!account.username || !account.password,
      'Cần ZUIZUI_NV_B_USERNAME và ZUIZUI_NV_B_PASSWORD để chạy case quản lý lớp không phải admin.');
    testInfo.skip(!b9Read, 'Cần fixture QA feed cho lớp AITEST B9 của NV-B.');
    await useRolePage(browser, account, use, { serviceWorkers });
  },
});

// 09/12 handoff and item 29. Exact display labels and the conflict-check route still come from QA.
const handoff = {
  e2: {
    targetId: '6b17bea8da7e4c716ea69c79', date: '15/12/2026',
    baseline: { start: '14:00', end: '15:00' }, proposal: { start: '10:00', end: '11:30' },
    learners: ['HRW00948', 'HRW00949'],
    sources: [
      { id: '6b17b43dda7e4c716ea6996e', start: '09:00', end: '11:00', learners: ['HRW00948', 'HRW00949'] },
      { id: '6b17ba0dda7e4c716ea69b10', start: '09:30', end: '11:30', subject: 'M2 AITEST EH215 Mon 02', learners: ['HRW00949'] },
      { id: '6b17bd4ada7e4c716ea69bee', start: '10:00', end: '12:00', subjectCode: 'M1', learners: ['HRW00949'] },
    ],
  },
  b9: {
    date: '12/01/2027', learners: ['HRW00947', nvA.employeeCode],
    source: { id: '6b17c8c6da7e4c716ea6a09f', start: '15:00', end: '19:00' },
    target: { id: '6b17cabdda7e4c716ea6a151', start: '19:00', end: '20:00', responsible: nvB },
  },
  status: {
    date: '13/01/2027',
    source: { id: '6b18c701c833ecc68feefcc5', start: '09:00', end: '11:00', subjectCode: 'M1',
      status: 'Chưa bắt đầu', learnerCountAfterRemoval: 0, responsible: nvA },
    target: { id: '6b18c7c0c833ecc68feefcde', start: '14:00', end: '15:00', learner: nvA },
    proposal: { start: '10:00', end: '11:30' },
  },
};

// QA provides JSON out of tree via LND_DUPLICATE_SCHEDULE_FIXTURE. The reserved E2 fixture
// uses `e2: { targetClass, existingTime, session, learners, sources }` and supplies only
// TL-03/TL-18, TL-04, TL-05, TL-07-X, TL-07-Esc and TL-06. Its learners list ordered
// sourceIds, earliest first. Each source has { id, name, classLabel, start, end }.
// Source status, subject and date can record verified class details. Learner job and
// department can record displayed labels. The fixture stores the employee code mapping.
// Class learner-tab membership checks use displayed names.
// `existingTime` holds the published day and clock times. `editAction` is the exact
// text of the edit action in the lesson row menu. `conflictCheck` is the QC-confirmed
// read-only request { method, path } permitted before Continue.
// Independent cases remain available with their own distinct, disposable targets.
// New sessions must be in the future and must avoid
// intraclass and lecturer/room conflicts. Existing and proposed times are exact drawer cell text.
//
// Root keys are listed in caseIds below.
// Each independent case: targetClass { id, name }, learner { name, employeeCode }, existingTime,
// session { subject, date, start, end, drawerTime }. date/start/end are the input values.
// All conflict cases: firstConflict { classLabel, time } as displayed in the dialog.
// Supply otherConflicts [{ classLabel, time }, ...] for every subsequent conflict.
// TL-03 additionally: additionalLearners [{ learner, firstConflict, otherConflicts }, ...].
// TL-06 presses Continue and saves the proposed lesson.
// For a separate TL-06 fixture the source is sourceClass { id, name }.
// TL-14 additionally: firstConflict.date (YYYY-MM-DD in Asia/Ho_Chi_Minh).
// Optional `status` fields: sourceClass and targetClass with exact display names, plus dayLabel,
// subject, editAction, conflictCheck and firstConflict (exact popup labels). Set phase only for
// the prepared source: `draft` and `published` both require NV-A enrolled, and `removed` requires
// the verified published source with no learners. Run each phase separately.
// Optional `feed` fields: QA-verified DOM selectors trigger, root and entries, a B9 sourceClass
// and targetClass with exact display names, dayLabel, subject, editAction and existingTime
// { start, end } for a prepared B9 target whose update ends at the handoff's 19:00–20:00.
const fixturePath = process.env.LND_DUPLICATE_SCHEDULE_FIXTURE;
const dismissals = [
  { id: 'TL-05', label: 'Quay lại chỉnh sửa', dismiss: popup => popup.returnToEditing() },
  { id: 'TL-07-X', label: 'nút X', dismiss: popup => popup.close() },
  { id: 'TL-07-Esc', label: 'phím Esc', dismiss: popup => popup.escape() },
];
const timeFormats = [
  { id: 'TL-14-current', label: 'B9_L2 năm hiện tại, không có năm', yearOffset: 0 },
  { id: 'TL-14-next', label: 'B9_L1 năm sau, có năm', yearOffset: 1 },
];
const caseIds = ['TL-01', 'TL-02', 'TL-03', 'TL-04', 'TL-06',
  ...dismissals.map(({ id }) => id), ...timeFormats.map(({ id }) => id)];
const builtIn = !fixturePath && LND_BASE_URL === 'https://ic.zuizui.io'
  ? scheduleFixture(handoff, nvA) : null;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, 'utf8')) : { status: builtIn?.status };
const knownNonAITestClassId = /^6b1770de17438e28bc664f3e$/i;
const sharedCaseIds = ['TL-03', 'TL-04', ...dismissals.map(({ id }) => id), 'TL-06'];
const usesSharedFixture = Object.hasOwn(fixture, 'e2');

function hasRejectedId(value) {
  if (typeof value === 'string') return knownNonAITestClassId.test(value);
  return value !== null && typeof value === 'object' && Object.values(value).some(hasRejectedId);
}

const containsStaleB1 = hasRejectedId(fixture);

function caseFixture(id) {
  return shared && sharedCaseIds.includes(id) ? shared : fixture[id] ?? builtIn?.cases[id];
}

function requireText(value, label, pattern = /\S/) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new Error(`QA fixture: invalid ${label}`);
}

function validateClass(value, label) {
  requireText(value?.id, `${label}.id`, /^[a-z0-9_-]+$/i);
  if (knownNonAITestClassId.test(value.id)) throw new Error(`QA fixture: ${label}.id is a confirmed non-AITEST class`);
  requireText(value?.name, `${label}.name`, /^AITEST\b/);
}

function validateLearner(learner, label) {
  requireText(learner?.name, `${label}.name`);
  requireText(learner?.employeeCode, `${label}.employeeCode`);
}

const otherCount = item => item.otherConflicts?.length ?? 0;

const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const timeRange = ({ start, end }) => `${start} - ${end}`;

function validateTimeRange(value, label) {
  requireText(value?.start, `${label}.start`, clockTime);
  requireText(value?.end, `${label}.end`, clockTime);
  if (value.start >= value.end) throw new Error(`QA fixture: ${label} must end after it starts`);
}

function validateConflictCheck(check, label) {
  requireText(check?.method, `${label}.method`, /^(?:GET|POST)$/);
  requireText(check?.path, `${label}.path`, /^\/[a-z0-9_/-]+$/i);
}

function requireHandoffValue(actual, expected, label) {
  if (actual !== expected) throw new Error(`QA fixture: ${label} does not match the 09/12 handoff`);
}

function validateSharedFixture(item) {
  if (sharedCaseIds.some(id => Object.hasOwn(fixture, id))) {
    throw new Error('QA fixture: e2 cannot be combined with separate fixtures for its cases');
  }
  const verified = handoff.e2;
  validateClass(item?.targetClass, 'e2.targetClass');
  requireHandoffValue(item.targetClass.id, verified.targetId, 'e2.targetClass.id');
  requireText(item.orgHeader, 'e2.orgHeader');
  requireText(item.editAction, 'e2.editAction');
  validateConflictCheck(item.conflictCheck, 'e2.conflictCheck');
  validateTimeRange(item.existingTime, 'e2.existingTime');
  requireText(item.existingTime.dayLabel, 'e2.existingTime.dayLabel');
  validateTimeRange(item.session, 'e2.session');
  requireText(item.session.subject, 'e2.session.subject', /^AITEST\b/);
  requireHandoffValue(item.session.date, verified.date, 'e2.session.date');
  requireHandoffValue(timeRange(item.existingTime), timeRange(verified.baseline), 'e2 baseline');
  requireHandoffValue(timeRange(item.session), timeRange(verified.proposal), 'e2 proposal');
  if (!Array.isArray(item.sources) || item.sources.length !== 3) {
    throw new Error('QA fixture: e2 needs three source classes');
  }
  const sourcesById = new Map();
  for (const source of item.sources) {
    validateClass(source, 'e2 source');
    requireText(source.classLabel, 'e2 source.classLabel', /^AITEST\b/);
    validateTimeRange(source, 'e2 source');
    const verifiedSource = verified.sources.find(({ id }) => id === source.id);
    if (!verifiedSource || sourcesById.has(source.id)) throw new Error('QA fixture: e2 requires distinct handoff source IDs A, B1 and B2');
    requireHandoffValue(timeRange(source), timeRange(verifiedSource), 'e2 source time');
    sourcesById.set(source.id, { ...source, ...verifiedSource, date: verified.date });
  }
  if (!Array.isArray(item.learners) || item.learners.length !== 2) {
    throw new Error('QA fixture: e2 needs exactly two learners');
  }
  if (item.learners[0]?.sourceIds?.length !== 1 || item.learners[1]?.sourceIds?.length !== 3) {
    throw new Error('QA fixture: e2 requires conflict counts of one and three in learner order');
  }
  const conflicts = item.learners.map((learner, index) => {
    validateLearner(learner, `e2.learners[${index}]`);
    requireHandoffValue(learner.employeeCode, verified.learners[index], 'e2 learner code');
    if (learner.employeeCode === 'HRW00949') requireHandoffValue(learner.name, 'Nguyễn Văn AI Phúc', 'B1 learner name');
    if (!Array.isArray(learner.sourceIds) || new Set(learner.sourceIds).size !== learner.sourceIds.length ||
        learner.sourceIds.some(id => !sourcesById.get(id)?.learners.includes(learner.employeeCode))) {
      throw new Error(`QA fixture: invalid e2.learners[${index}].sourceIds`);
    }
    const [first, ...others] = learner.sourceIds.map(id => sourcesById.get(id));
    requireText(first.time, 'e2 primary conflict time as observed in the dialog');
    if (others.some(source => source.start < first.start)) {
      throw new Error(`QA fixture: e2.learners[${index}] must list the earliest conflict first`);
    }
    return { learner, firstConflict: first, otherConflicts: others };
  });
  if (new Set(item.learners.map(learner => learner.employeeCode)).size !== item.learners.length) {
    throw new Error('QA fixture: e2 needs distinct learner codes');
  }
  const [primary, ...additionalLearners] = conflicts;
  return { ...item, ...primary, additionalLearners, sources: [...sourcesById.values()], editsExistingLesson: true };
}

function validateConflicts(item, label) {
  validateLearner(item?.learner, `${label}.learner`);
  if (item.otherConflicts !== undefined && !Array.isArray(item.otherConflicts)) {
    throw new Error(`QA fixture: ${label}.otherConflicts must be an array`);
  }
  const sessions = [item.firstConflict, ...(item.otherConflicts ?? [])];
  for (const conflict of sessions) {
    requireText(conflict?.classLabel, `${label} conflict classLabel`, /^AITEST\b/);
    requireText(conflict?.time, `${label} conflict time`);
  }
  if (new Set(sessions.map(({ classLabel, time }) => JSON.stringify([classLabel, time]))).size !== sessions.length) {
    throw new Error(`QA fixture: ${label} contains duplicate conflict entries`);
  }
}

function validateTimeFormat({ firstConflict }, { id, yearOffset }) {
  const currentYear = Number(new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
  }).format(new Date()));
  requireText(firstConflict.date, `${id}.firstConflict.date`, /^\d{4}-\d{2}-\d{2}$/);
  const [year, month, day] = firstConflict.date.split('-').map(Number);
  if (year !== currentYear + yearOffset) throw new Error(`QA fixture: ${id} needs a session in ${currentYear + yearOffset}`);
  const dateText = `${day} thg ${month}${yearOffset ? `, ${year}` : ''}`;
  requireText(firstConflict.time, `${id}.firstConflict.time`, new RegExp(`^\\d{2}:\\d{2} - \\d{2}:\\d{2} ${dateText}$`));
}

const shared = usesSharedFixture && !containsStaleB1 ? validateSharedFixture(fixture.e2) : undefined;

if (!containsStaleB1) {
  const targets = new Set(shared ? [shared.targetClass.id] : []);
  for (const id of caseIds) {
    const item = fixture[id];
    if (!item) continue;
    validateClass(item?.targetClass, `${id}.targetClass`);
    if (targets.has(item.targetClass.id)) throw new Error(`QA fixture: ${id} reuses a target class`);
    targets.add(item.targetClass.id);
    validateLearner(item.learner, `${id}.learner`);
    requireText(item.existingTime, `${id}.existingTime`);
    requireText(item.session?.subject, `${id}.session.subject`, /^AITEST\b/);
    requireText(item.session.date, `${id}.session.date`);
    requireText(item.session.start, `${id}.session.start`);
    requireText(item.session.end, `${id}.session.end`);
    requireText(item.session.drawerTime, `${id}.session.drawerTime`);
    if (item.existingTime === item.session.drawerTime) throw new Error(`QA fixture: ${id} repeats an existing time`);
    validateConflicts(item, id);
    if (['TL-01', 'TL-02'].includes(id) && otherCount(item)) throw new Error(`QA fixture: ${id} needs exactly one overlapping session`);
    if (id === 'TL-04' && !otherCount(item)) throw new Error('QA fixture: TL-04 needs multiple overlapping sessions');
    if (id === 'TL-03') {
      if (!Array.isArray(item.additionalLearners) || !item.additionalLearners.length) {
        throw new Error('QA fixture: TL-03 needs at least two learners with conflicts');
      }
      item.additionalLearners.forEach((learner, index) => validateConflicts(learner, `TL-03.additionalLearners[${index}]`));
      const learners = [item, ...item.additionalLearners];
      if (new Set(learners.map(entry => entry.learner.employeeCode)).size !== learners.length) {
        throw new Error('QA fixture: TL-03 needs distinct learners');
      }
      if (new Set(learners.map(otherCount)).size < 2) {
        throw new Error('QA fixture: TL-03/TL-18 needs different conflict counts');
      }
    }
    if (id === 'TL-06') validateClass(item.sourceClass, `${id}.sourceClass`);
  }
  for (const format of timeFormats) {
    if (fixture[format.id]) validateTimeFormat(fixture[format.id], format);
  }
  if (fixture['TL-06'] && targets.has(fixture['TL-06'].sourceClass.id)) {
    throw new Error('QA fixture: TL-06 source class must be separate from all update targets');
  }
}

function handoffEdit(item, verified, baseline, proposal, learner, targetLearnerCount) {
  validateClass(item.targetClass, 'targetClass');
  requireHandoffValue(item.targetClass.id, verified.target.id, 'targetClass.id');
  requireText(item.dayLabel, 'dayLabel');
  requireText(item.editAction, 'editAction');
  requireText(item.subject, 'subject');
  return {
    ...item,
    learner,
    targetLearnerCount,
    existingTime: { start: baseline.start, end: baseline.end, dayLabel: item.dayLabel },
    session: { start: proposal.start, end: proposal.end, date: verified.date, subject: item.subject },
    editsExistingLesson: true,
  };
}

function statusFixture() {
  const item = fixture.status;
  if (!item || containsStaleB1) return undefined;
  const verified = handoff.status;
  validateClass(item.sourceClass, 'status.sourceClass');
  requireHandoffValue(item.sourceClass.id, verified.source.id, 'status.sourceClass.id');
  requireText(item.phase, 'status.phase', /^(?:draft|published|removed)$/);
  const result = handoffEdit(item, verified, verified.target, verified.proposal, verified.target.learner, 1);
  if (item.phase === 'published') {
    validateConflictCheck(result.conflictCheck, 'status.conflictCheck');
    validateConflicts(result, 'status');
    requireHandoffValue(otherCount(result), 0, 'status other conflict count');
    if (!result.firstConflict.time.includes(timeRange(verified.source))) {
      throw new Error('QA fixture: status.firstConflict.time must show the handoff source time');
    }
  }
  return result;
}

function b9ControlFixture() {
  const item = fixture.feed;
  if (!item || containsStaleB1) return undefined;
  const verified = handoff.b9;
  validateClass(item.sourceClass, 'feed.sourceClass');
  requireHandoffValue(item.sourceClass.id, verified.source.id, 'feed.sourceClass.id');
  validateTimeRange(item.existingTime, 'feed.existingTime');
  if (timeRange(item.existingTime) === timeRange(verified.target)) {
    throw new Error('QA fixture: the B9 control needs a prepared baseline before the 19:00–20:00 update');
  }
  validateLearner(item.otherLearner, 'feed.otherLearner');
  requireHandoffValue(item.otherLearner.employeeCode, verified.learners[0], 'feed.otherLearner.employeeCode');
  for (const key of ['trigger', 'root', 'entries']) requireText(item.selectors?.[key], `feed.selectors.${key}`);
  return handoffEdit(item, verified, item.existingTime, verified.target, nvA, verified.learners.length);
}

const status = statusFixture();
const b9Control = b9ControlFixture();
const b9Read = b9Control ?? builtIn?.pair;

async function openTargetSchedule(page, item) {
  const classes = new ClassManagementPage(page);
  await classes.openClass(item.targetClass);
  if (item.orgHeader) {
    await expect(page.getByText(item.orgHeader, { exact: true })).toBeVisible();
  }
  if (item.editsExistingLesson) {
    const count = item.targetLearnerCount ?? conflictsFor(item).length;
    await expect(classes.learnerTabCount(count)).toBeVisible();
  }
  await classes.showLearners();
  for (const { learner } of conflictsFor(item)) {
    await expect(classes.learnerByName(learner.name)).toHaveCount(1);
  }
  await classes.showGeneralInfo();
  if (item.editsExistingLesson) return classes;
  const editor = await classes.openScheduleEditor();
  await expect(editor.session(item.existingTime)).toHaveCount(1);
  return editor;
}

const conflictsFor = item => [item, ...(item.additionalLearners ?? [])];

async function openUnchangedTarget(page, item) {
  const editor = await openTargetSchedule(page, item);
  if (item.editsExistingLesson) {
    const day = item.existingTime.dayLabel;
    const baseline = editor.publishedLesson(day, timeRange(item.existingTime));
    await expect(baseline).toHaveCount(1);
    await expect(editor.publishedLesson(day, timeRange(item.session))).toHaveCount(0);
    const drawer = await editor.openScheduleEditor({ viaMenu: true });
    return drawer;
  }
  await expect(editor.session(item.session.drawerTime)).toHaveCount(0);
  return editor;
}

async function proposeLesson(editor, item) {
  if (!item.editsExistingLesson) return editor.addSession(item.session);
  const lesson = await editor.openLessonEditor(item.existingTime, item.editAction);
  const date = item.existingTime.date ?? item.session.date;
  await lesson.expectLesson({ ...item.session, date });
  if (date !== item.session.date) await lesson.setDate(item.session.date);
  await lesson.expectTime(item.existingTime);
  await lesson.setTime(item.session);
  await lesson.apply();
  if (item.extraSession) await editor.addSession(item.extraSession);
  await expect(editor.lesson(item.session)).toHaveCount(1);
}

async function withWarning(page, editor, item, testInfo, inspect) {
  if (!item.conflictCheck) return inspect(await editor.update(), async () => {});

  // Keep the reservation read-only through the warning check. Abort write requests
  // unless QC has identified the exact route as an overlap check with no side effects.
  const blocked = [];
  const pattern = '**/*';
  const route = async requestRoute => {
    const request = requestRoute.request();
    const method = request.method();
    const url = new URL(request.url());
    const check = item.conflictCheck;
    if (['GET', 'HEAD', 'OPTIONS'].includes(method) ||
        (url.origin === new URL(page.url()).origin && method === check.method && url.pathname === check.path)) {
      await requestRoute.continue();
    } else {
      blocked.push({ method, path: url.pathname });
      await requestRoute.abort();
    }
  };
  await page.route(pattern, route);
  const release = () => page.unroute(pattern, route);
  try {
    const popup = await editor.update();
    await expect(popup.root).toBeVisible();
    await inspect(popup, release);
  } finally {
    await release();
    await testInfo.attach('warning-write-guard', { contentType: 'application/json', body: JSON.stringify(blocked) });
  }
}

// Record observed XHR/fetch metadata for review. The endpoint roles are still unverified.
// Capture no query strings, bodies or headers.
async function withNetworkEvidence(page, testInfo, action) {
  const requests = new Map();
  const onRequest = request => {
    if (!['xhr', 'fetch'].includes(request.resourceType())) return;
    const url = new URL(request.url());
    requests.set(request, { method: request.method(), url: url.origin + url.pathname });
  };
  const onResponse = response => {
    const entry = requests.get(response.request());
    if (entry) entry.status = response.status();
  };
  page.on('request', onRequest);
  page.on('response', onResponse);
  try {
    await action();
  } finally {
    page.off('request', onRequest);
    page.off('response', onResponse);
    await testInfo.attach('observed-schedule-network', {
      contentType: 'application/json',
      body: JSON.stringify([...requests.values()], null, 2),
    });
  }
}

async function expectOtherSessionCount(popup, row, count) {
  const link = popup.otherSessionLink(row);
  if (count === 0) {
    await expect(link).toHaveCount(0);
  } else {
    await expect(link).toHaveText(new RegExp(`^\\s*(?:và )?${count} buổi khác$`));
  }
}

async function expectConflict(popup, testInfo, ...conflicts) {
  await expect(popup.root).toBeVisible();
  const sentence = `${conflicts.length === 1 ? 'Phát hiện ' : ''}${conflicts.length} học viên đã có lịch học vào khung giờ này.`;
  const expectedDescription =
    `${sentence} Kiểm tra danh sách bên dưới hoặc nhấn "Tiếp tục" để vẫn xếp lớp.`;
  const description = popup.root.getByText(/^(?:Phát hiện )?\d+ học viên đã có lịch học vào khung giờ này\./);
  await testInfo.attach('duplicate-warning-description', {
    contentType: 'application/json',
    body: JSON.stringify({ expected: expectedDescription, actual: await description.allInnerTexts() }),
  });
  await expect(popup.root.getByText(expectedDescription, { exact: true })).toBeVisible({ timeout: 2_000 });
  await expect(popup.root.getByText(
    '* Nếu tiếp tục, học viên sẽ được ghi nhận tham gia cả hai lớp học.', { exact: true },
  )).toBeVisible();
  await expect(popup.root.getByRole('columnheader')).toHaveText(['Nhân viên', 'Lớp học', 'Thời gian']);
  await expect(popup.learnerRows()).toHaveCount(conflicts.length);
  for (const conflict of conflicts) {
    const { learner, firstConflict } = conflict;
    const row = popup.learner(learner);
    await expect(row).toHaveCount(1);
    await expect(row.getByRole('cell', { name: firstConflict.classLabel, exact: true })).toBeVisible();
    const count = otherCount(conflict);
    const timeCell = row.getByRole('cell', { name: count ? `${firstConflict.time} và ${count} buổi khác` : firstConflict.time, exact: true });
    await expect(timeCell).toBeVisible();
    await expectOtherSessionCount(popup, row, count);
  }
}

async function expectSaved(page, editor, item) {
  await expect(editor.root).toBeHidden();
  await expect(new DuplicateScheduleDialog(page).root).toBeHidden();
  const reopened = await openTargetSchedule(page, item);
  if (item.editsExistingLesson) {
    const day = item.existingTime.dayLabel;
    await expect(reopened.publishedLesson(day, timeRange(item.session))).toHaveCount(1);
    await expect(reopened.publishedLesson(day, timeRange(item.existingTime))).toHaveCount(0);
    return;
  }
  await expect(reopened.session(item.session.drawerTime)).toHaveCount(1);
}

async function expectSourceMembership(classes, item) {
  const sources = item.sources ?? [item.sourceClass];
  for (const source of sources) {
    await classes.openClass(source);
    await classes.showLearners();
    for (const { learner } of conflictsFor(item)) {
      const belongs = !item.sources || learner.sourceIds.includes(source.id);
      await expect(classes.learnerByName(learner.name)).toHaveCount(belongs ? 1 : 0);
    }
  }
}

async function expectStatusSource(page, item) {
  const classes = new ClassManagementPage(page);
  const { source } = handoff.status;
  const removed = item.phase === 'removed';
  await classes.openClass(item.sourceClass);
  await expect(classes.classStatus(item.phase === 'draft' ? 'Nháp' : source.status)).toBeVisible();
  await expect(classes.responsiblePerson(source.responsible.name)).toBeVisible();
  await expect(classes.learnerTabCount(removed ? source.learnerCountAfterRemoval : 1)).toBeVisible();
  await classes.showLearners();
  await expect(classes.learnerByName(nvA.name)).toHaveCount(removed ? 0 : 1);
  await classes.showGeneralInfo();
  await expect(classes.publishedLesson(item.dayLabel, timeRange(source))).toHaveCount(1);
}

async function saveWithoutWarning(page, item, beforeSave) {
  const editor = await openUnchangedTarget(page, item);
  await proposeLesson(editor, item);
  beforeSave?.();
  await editor.update();
  await expectSaved(page, editor, item);
}

// Sau khi lưu hoặc khi assertion lỗi, chỉ đảo lại đúng khung giờ mà ca này đã đề xuất.
async function restoreIfChanged(page, item) {
  const classes = new ClassManagementPage(page);
  await classes.openClass(item.targetClass);
  await classes.showGeneralInfo();
  const day = item.existingTime.dayLabel;
  const original = classes.publishedLesson(day, timeRange(item.existingTime));
  const changed = classes.publishedLesson(day, timeRange(item.session));
  await expect(original.or(changed)).toHaveCount(1);
  if (await changed.count()) await restoreStatusTarget(page, item);
}

async function saveAndRestore(page, item) {
  let saving = false;
  try {
    await saveWithoutWarning(page, item, () => { saving = true; });
  } finally {
    if (saving) await restoreIfChanged(page, item);
  }
}

async function restoreStatusTarget(page, item) {
  const reverse = {
    ...item,
    existingTime: { ...item.session, dayLabel: item.existingTime.dayLabel },
    session: { ...item.session, start: item.existingTime.start, end: item.existingTime.end },
  };
  await saveWithoutWarning(page, reverse);
}

async function expectB9Control(page, item) {
  const classes = new ClassManagementPage(page);
  await classes.openClass(item.sourceClass);
  await expect(classes.learnerTabCount(handoff.b9.learners.length)).toBeVisible();
  await classes.showLearners();
  await expect(classes.learnerByName(nvA.name)).toHaveCount(1);
  await expect(classes.learnerByName(item.otherLearner.name)).toHaveCount(1);
  await classes.showGeneralInfo();
  await expect(classes.publishedLesson(item.dayLabel, timeRange(handoff.b9.source))).toHaveCount(1);
  await classes.openClass(item.targetClass);
  await expect(classes.responsiblePerson(handoff.b9.target.responsible.name)).toBeVisible();
  await classes.showLearners();
  await expect(classes.learnerByName(item.otherLearner.name)).toHaveCount(1);
}

async function expectOneScheduleNotification(feed, before, testInfo, label) {
  let after;
  await expect.poll(async () => {
    after = await feed.snapshot();
    // The inbox can cap the visible list. Only its newest entry may be new.
    const retained = before.slice(0, after.length - 1);
    return after[0] !== before[0] && after.length >= before.length && after.length <= before.length + 1 &&
      JSON.stringify(after.slice(1)) === JSON.stringify(retained);
  }, { timeout: 20_000, message: `${label}: đúng một thông báo mới` }).toBe(true);
  // The screenshot shows this prefix for both updates and truncates the rest of the text.
  const kind = after[0].match(/^Thông báo cập nhật lịch học của/m)?.[0];
  expect(kind).toBe('Thông báo cập nhật lịch học của');
  await testInfo.attach(label, { contentType: 'application/json', body: JSON.stringify({ kind }) });
  return { entries: after, kind };
}

async function recordFinalE2(page, item, testInfo) {
  const classes = new ClassManagementPage(page);
  const evidence = { targetClass: item.targetClass.name };
  try {
    await classes.openClass(item.targetClass);
    evidence.build = await page.locator('meta[name="app-version"], meta[name="build-id"], meta[name="build-version"]')
      .evaluateAll(tags => tags.map(tag => ({ name: tag.getAttribute('name'), value: tag.getAttribute('content') })));
    await classes.showLearners();
    evidence.learnerTab = await classes.content.getByText(/^Học viên \(\d+\)$/).textContent({ timeout: 3_000 });
    evidence.membership = [];
    for (const { learner } of conflictsFor(item)) {
      evidence.membership.push({ name: learner.name, matches: await classes.learnerByName(learner.name).count() });
    }
    await classes.showGeneralInfo();
    const day = item.existingTime.dayLabel;
    const baseline = classes.publishedLesson(day, timeRange(item.existingTime));
    const proposal = classes.publishedLesson(day, timeRange(item.session));
    await expect(baseline.or(proposal).first()).toBeVisible();
    evidence.baselineMatches = await baseline.count();
    evidence.proposalMatches = await proposal.count();
    await testInfo.attach('final-e2-schedule-screenshot', {
      contentType: 'image/png',
      body: await baseline.or(proposal).first().screenshot({ timeout: 3_000 }),
    });
  } catch (error) {
    evidence.readError = error.name;
  } finally {
    await testInfo.attach('final-e2-state', { contentType: 'application/json', body: JSON.stringify(evidence) });
  }
}

const readTags = ['@lnd', '@lnd-smoke', '@lnd-read'];
// Even inspecting a warning requires Cập nhật. A missing warning could persist the new session.
const writeTags = ['@lnd', '@lnd-smoke', '@lnd-write', '@persistent', '@lnd-persistent'];

function withFixture(value, reason, title, details, body) {
  if (value) {
    test(title, details, body);
  } else {
    test.skip(title, {
      ...details,
      annotation: [...(details.annotation ?? []), { type: 'skip', description: reason }],
    }, body);
  }
}

function scheduleCase(id, title, details, body) {
  withFixture(caseFixture(id), `Cần fixture QA dành cho ${id}`, title, details, body);
}

test.describe('LnD quyền quản lý lớp của NV-B', () => {
  test.use({ serviceWorkers: 'block' });
  test('NV-B đọc lịch lớp AITEST B9', { tag: readTags, annotation: checklist(
    'Dùng tài khoản NV-B phụ trách lớp, không yêu cầu quyền liệt kê mọi lớp',
    'Mở lớp AITEST B9 và kiểm tra lịch đã công bố và lịch trong drawer',
  ) }, async ({ managerPage }) => {
    // Kết thúc SSO trên miền LnD trước khi chặn các request ghi.
    await gotoLnd(managerPage, '/lnd/dashboard');
    await managerPage.route('**/*', route => (
      ['GET', 'OPTIONS', 'HEAD'].includes(route.request().method())
        ? route.fallback()
        : route.abort('blockedbyclient')
    ));
    const classes = new ClassManagementPage(managerPage);
    await classes.openClass(b9Read.targetClass);
    await expect(classes.responsiblePerson(nvB.name)).toBeVisible();
    await classes.showGeneralInfo();
    const baseline = b9Read.existingTime;
    await expect(classes.publishedLesson(baseline.dayLabel, timeRange(baseline))).toBeVisible();
    const editor = await classes.openScheduleEditor({ viaMenu: true });
    await expect(editor.lesson(baseline)).toBeVisible();
  });
});

test.describe('LnD E2 kiểm tra trùng lịch học viên', () => {
  test.skip(!fixturePath && !builtIn, 'Lịch AITEST hết hạn hoặc khác môi trường. Cần LND_DUPLICATE_SCHEDULE_FIXTURE');
  test.skip(containsStaleB1, 'Fixture chứa ID B1 đã bị thu hồi. Dùng B1 đã được QA xác minh.');
  test.describe.configure({ timeout: 120_000, retries: 0 });
  test.use({ serviceWorkers: 'block' });

  test('E2 kiểm tra fixture chỉ đọc', { tag: readTags, annotation: [...checklist(
    'Mở Quản lý lớp học và kiểm tra tab Tất cả',
    'Mở từng lớp AITEST của fixture, kiểm tra học viên và lịch hiện tại',
  ), ...bugAnnotations({
    case: 'LND-E2-READ', severity: 'Major', data: 'Lớp AITEST trong fixture E2',
    expected: 'Danh sách học viên và lịch từng lớp khớp với fixture, chưa có tiết đề xuất.',
  })] }, async ({ page }) => {
    const classes = new ClassManagementPage(page);
    await classes.open();
    await expect(classes.content.getByText('Tất cả', { exact: true })).toBeVisible();
    const targets = [shared, ...caseIds.map(id => fixture[id]), status, b9Read].filter(Boolean);
    for (const item of targets) {
      await stepWithShot(page, item.targetClass.name, async () => {
        const drawer = await openUnchangedTarget(page, item);
        if (item.editsExistingLesson) {
          await expect(drawer.lesson(item.existingTime)).toHaveCount(1);
          await drawer.cancel();
        }
      }, { role: 'default' });
    }
  });

  for (const [id, title] of [['TL-01', 'Nội dung cảnh báo cho một học viên'], ['TL-02', 'Một học viên trùng một buổi']]) {
    scheduleCase(id, `${id} ${title}`, { tag: writeTags, annotation: checklist(
      'Bấm Cập nhật và kiểm tra đúng nội dung cảnh báo cho một học viên AITEST',
      'Kiểm tra lớp và giờ bị trùng, không có liên kết buổi khác',
    ) }, async ({ page }, testInfo) => {
      const item = caseFixture(id);
      const editor = await openUnchangedTarget(page, item);
      await withNetworkEvidence(page, testInfo, async () => {
        await proposeLesson(editor, item);
        await withWarning(page, editor, item, testInfo, async popup => {
          await expectConflict(popup, testInfo, item);
          await popup.returnToEditing();
          if (item.editsExistingLesson) await editor.cancel();
        });
      });
    });
  }

  scheduleCase('TL-03', 'TL-03 / TL-18 Nhiều học viên, số buổi trùng giảm dần', { tag: writeTags, annotation: checklist(
    'Kiểm tra mô tả, chú thích và đúng một dòng cho từng học viên AITEST',
    'Kiểm tra học viên có nhiều buổi trùng nhất đứng đầu',
  ) }, async ({ page }, testInfo) => {
    const item = caseFixture('TL-03');
    const conflicts = conflictsFor(item);
    const counts = conflicts.map(otherCount).sort((a, b) => b - a);
    const editor = await openUnchangedTarget(page, item);
    await withNetworkEvidence(page, testInfo, async () => {
      await proposeLesson(editor, item);
      await withWarning(page, editor, item, testInfo, async popup => {
        await expectConflict(popup, testInfo, ...conflicts);
        for (const [index, count] of counts.entries()) {
          await expectOtherSessionCount(popup, popup.learnerRows().nth(index), count);
        }
        await popup.returnToEditing();
        if (item.editsExistingLesson) await editor.cancel();
      });
    });
  });

  scheduleCase('TL-04', 'TL-04 Một học viên trùng nhiều buổi', { tag: writeTags, annotation: checklist(
    'Kiểm tra buổi trùng sớm nhất và liên kết N buổi khác trong dòng học viên AITEST',
    'Di chuột và bấm liên kết để kiểm tra tooltip chỉ liệt kê đúng N buổi còn lại',
  ) }, async ({ page }, testInfo) => {
    const item = caseFixture('TL-04');
    const conflicts = conflictsFor(item);
    const learnerConflict = conflicts.find(c => otherCount(c) > 0);
    const editor = await openUnchangedTarget(page, item);
    await withNetworkEvidence(page, testInfo, async () => {
      await proposeLesson(editor, item);
      await withWarning(page, editor, item, testInfo, async popup => {
        await expectConflict(popup, testInfo, ...conflicts);
        const otherSessions = popup.otherSessions(learnerConflict.learner);
        const entries = popup.details.locator('.lnd-schedule-conflict__tooltip-item');
        const entryFor = conflict => {
          const label = page.getByText(conflict.classLabel, { exact: true });
          const time = conflict.time
            ? page.getByText(conflict.time, { exact: true })
            : page.getByText(timeRange(conflict), { exact: false });
          return entries.filter({ has: label }).filter({ has: time });
        };

        const count = otherCount(learnerConflict);
        const heading = popup.root.getByRole('columnheader', { name: 'Thời gian', exact: true });
        const attempts = [
          ['hover', () => otherSessions.hover({ timeout: 3_000 })],
        ['click', () => otherSessions.click({ timeout: 3_000 })],
        ];
        for (const [action, interact] of attempts) {
          let actionError;
          try {
            await interact();
          } catch (error) {
            actionError = error.name;
          }
          const title = popup.details.getByText(`Chi tiết ${count} buổi trùng`, { exact: true });
          await expect.soft(actionError, `TL-04 ${action} interaction`).toBeUndefined();
          await expect.soft(title, `TL-04 ${action} tooltip`).toBeVisible({ timeout: 2_000 });
          await testInfo.attach(`TL-04-${action}`, {
            contentType: 'application/json',
            body: JSON.stringify({ actionError, tooltipVisible: await popup.details.first().isVisible(),
              text: await popup.details.allInnerTexts() }),
          });
          if (await title.first().isVisible()) {
            await expect.soft(entries).toHaveCount(count);
            for (const conflict of learnerConflict.otherConflicts) {
              await expect.soft(entryFor(conflict)).toHaveCount(1);
            }
            await expect.soft(entryFor(learnerConflict.firstConflict)).toHaveCount(0);
          }
          if (action === 'hover') {
            await heading.hover({ timeout: 3_000 }).catch(() => {});
            await expect.soft(popup.details).toBeHidden({ timeout: 2_000 });
          } else if (await title.first().isVisible()) {
            await heading.hover({ timeout: 3_000 });
            await expect.soft(title, 'TL-04 tooltip remains open after click').toBeVisible({ timeout: 2_000 });
          }
        }
        await popup.returnToEditing();
        if (item.editsExistingLesson) await editor.cancel();
      });
    });
  });

  for (const { id, label, dismiss } of dismissals) {
    scheduleCase(id, `${id} Đóng bằng ${label} giữ thay đổi trong drawer`, { tag: writeTags, annotation: checklist(
      `Đóng popup bằng ${label} và kiểm tra tiết mới vẫn hiện trong drawer`,
      'Mở lại lớp và kiểm tra tiết mới chưa được lưu',
    ) }, async ({ page }, testInfo) => {
      const item = caseFixture(id);
      const editor = await openUnchangedTarget(page, item);
      await withNetworkEvidence(page, testInfo, async () => {
        await proposeLesson(editor, item);
        await withWarning(page, editor, item, testInfo, async popup => {
          await expectConflict(popup, testInfo, ...conflictsFor(item));
          await dismiss(popup);
          await expect(editor.root).toBeVisible();
          if (item.editsExistingLesson) {
            await expect(editor.lesson(item.session)).toHaveCount(1);
            await editor.cancel();
          } else {
            await expect(editor.session(item.existingTime)).toHaveCount(1);
            await expect(editor.session(item.session.drawerTime)).toHaveCount(1);
          }
        });
      });
      await openUnchangedTarget(page, item);
    });
  }

  scheduleCase('TL-06', 'TL-06 Tiếp tục lưu lịch trùng', { tag: writeTags, annotation: checklist(
    'Bấm Tiếp tục trong popup rồi mở lại để kiểm tra tiết mới đã lưu',
    'Kiểm tra học viên AITEST vẫn có trong cả hai lớp',
  ) }, async ({ page }, testInfo) => {
    const item = caseFixture('TL-06');
    const classes = new ClassManagementPage(page);
    let saving = false;
    try {
      await expectSourceMembership(classes, item);
      const editor = await openUnchangedTarget(page, item);
      await withNetworkEvidence(page, testInfo, async () => {
        await proposeLesson(editor, item);
        await withWarning(page, editor, item, testInfo, async (popup, allowSave) => {
          await expectConflict(popup, testInfo, ...conflictsFor(item));
          await allowSave();
          saving = true;
          await popup.continue();
          await expectSaved(page, editor, item);
        });
      });
      await expectSourceMembership(classes, item);
    } finally {
      if (builtIn && saving) await restoreIfChanged(page, item);
      else if (!builtIn && item.editsExistingLesson) await recordFinalE2(page, item, testInfo);
    }
  });

  for (const { id, label } of timeFormats) {
    scheduleCase(id, `TL-14 ${label}`, { tag: writeTags, annotation: checklist(
      'Mở popup trùng lịch và kiểm tra định dạng đầy đủ của ô Thời gian theo Bảng 9',
    ) }, async ({ page }, testInfo) => {
      const item = caseFixture(id);
      const editor = await openUnchangedTarget(page, item);
      await withNetworkEvidence(page, testInfo, async () => {
        await proposeLesson(editor, item);
        await withWarning(page, editor, item, testInfo, async popup => {
          await expectConflict(popup, testInfo, item);
          await popup.returnToEditing();
          if (item.editsExistingLesson) await editor.cancel();
        });
      });
    });
  }

  withFixture(status?.phase === 'draft', 'Cần STATUS-SOURCE ở trạng thái Nháp và có NV-A trong danh sách học viên',
    'TL-09 Lớp nháp không tạo cảnh báo', { tag: writeTags }, async ({ page }) => {
      await expectStatusSource(page, status);
      await saveAndRestore(page, status);
    });

  const published = builtIn?.published ?? (status?.phase === 'published' ? status : undefined);
  withFixture(published, 'Cần STATUS-SOURCE Chưa bắt đầu và có NV-A trong danh sách học viên',
    'TL-09 Lớp chưa bắt đầu xuất hiện trong cảnh báo', { tag: writeTags }, async ({ page }, testInfo) => {
      if (builtIn) {
        const classes = new ClassManagementPage(page);
        await classes.openClass(published.sourceClass);
        await expect(classes.classStatus('Chưa bắt đầu')).toBeVisible();
        await expect(classes.learnerTabCount(1)).toBeVisible();
        await expect(classes.publishedLesson(published.session.dayLabel, timeRange(published.session))).toHaveCount(1);
        await classes.showLearners();
        await expect(classes.learnerByName(nvA.name)).toHaveCount(1);
      } else await expectStatusSource(page, published);
      const editor = await openUnchangedTarget(page, published);
      await proposeLesson(editor, published);
      await withWarning(page, editor, published, testInfo, async popup => {
        await expectConflict(popup, testInfo, published);
        await popup.returnToEditing();
        await editor.cancel();
      });
    });

  for (const [title, reason] of [
    ['TL-11 Học viên đã bị gỡ không tạo cảnh báo', 'Cần STATUS-SOURCE đã gỡ NV-A khỏi danh sách học viên'],
    ['TL-19 Người chỉ phụ trách lớp nguồn không tạo cảnh báo', 'Cần STATUS-SOURCE còn NV-A phụ trách và không có học viên'],
  ]) {
    withFixture(status?.phase === 'removed', reason, title, { tag: writeTags }, async ({ page }) => {
      await expectStatusSource(page, status);
      await saveAndRestore(page, status);
    });
  }

  withFixture(status?.phase === 'published' && b9Control,
    'Cần STATUS-SOURCE có NV-A, lịch gốc cho cập nhật đối chứng B9 và selector hộp thư đã xác minh',
    'TL-20 Hộp thư NV-A chỉ nhận thông báo cập nhật lịch thông thường', { tag: writeTags },
    async ({ page, learnerPage }, testInfo) => {
      await expectStatusSource(page, status);
      await expectB9Control(page, b9Control);
      const feed = new ScheduleNotificationFeed(learnerPage, b9Control.selectors);
      const before = await feed.snapshot();
      const editor = await openUnchangedTarget(page, status);
      await proposeLesson(editor, status);
      await withWarning(page, editor, status, testInfo, async (popup, allowSave) => {
        await expectConflict(popup, testInfo, status);
        await allowSave();
        await popup.continue();
        await expectSaved(page, editor, status);
      });
      try {
        const conflictUpdate = await expectOneScheduleNotification(feed, before, testInfo, 'TL-20-continue');
        await saveWithoutWarning(page, b9Control);
        const ordinaryUpdate = await expectOneScheduleNotification(feed, conflictUpdate.entries, testInfo, 'TL-20-control');
        expect(conflictUpdate.kind).toBe(ordinaryUpdate.kind);
      } finally {
        await restoreStatusTarget(page, status);
      }
    });

  withFixture(status || shared, 'Cần fixture lớp AITEST để ghi nhận',
    'TL-21 Ghi nhận thông tin hiển thị của lớp nguồn và lớp đích', { tag: readTags }, async ({ page }, testInfo) => {
      const classes = new ClassManagementPage(page);
      const sources = status ? [status.sourceClass] : shared.sources;
      const target = (status ?? shared).targetClass;
      for (const item of [...sources, target]) {
        const text = await classes.observeClass(item.id);
        await testInfo.attach(`TL-21-${item.id}`, { body: text, contentType: 'text/plain' });
      }
    });

  for (const [title, reason] of [
    ['TL-09 Lớp đang diễn ra', 'Chưa có fixture xác minh cho lớp đang diễn ra'],
    ['TL-09 Lớp đã kết thúc', 'Chưa có fixture xác minh cho lớp đã kết thúc'],
    ['TL-09 Lớp đã hủy', 'Chưa có fixture xác minh cho lớp đã hủy'],
    ['TL-14 Tiết học đã qua', 'Chưa có fixture xác minh cho tiết học đã qua'],
    ['TL-11 Học viên bị đình chỉ', 'Chưa có fixture xác minh cho lượt học bị đình chỉ'],
    ['TL-11 Lượt học hết hạn', 'Chưa có fixture xác minh cho lượt học hết hạn'],
    ['TL-19 Người chỉ là giảng viên', 'Chưa có fixture tách riêng vai trò giảng viên không đồng thời là học viên'],
    ['TL-20 Lịch sử thông báo', 'Item 29 chỉ kiểm tra hộp thư, chưa có bằng chứng hoặc fixture cho lịch sử thông báo'],
    ['TL-22 Quản lý không có quyền đọc lớp nguồn', 'NV-B vẫn đọc được lớp nguồn, chưa có fixture kiểm tra giới hạn quyền'],
  ]) {
    test.fixme(title, { tag: writeTags, annotation: { type: 'blocked', description: reason } }, async () => {});
  }
});
