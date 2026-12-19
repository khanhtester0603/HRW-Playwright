const test = require('node:test');
const assert = require('node:assert/strict');
const { scheduleFixture } = require('../fixtures/lnd-schedule');

const handoff = {
  b9: { learners: ['learner1'], date: '12/01/2027', source: { id: 'source' }, target: { id: 'target' } },
  status: { date: '13/01/2027', source: { id: 'removed' }, target: { id: 'other' } },
};
const fixtureAt = iso => scheduleFixture(handoff, { employeeCode: 'learner2' }, new Date(iso));

test('TL-14 chuyển năm theo giờ Việt Nam', () => {
  const before = fixtureAt('2026-12-31T16:59:59Z').cases;
  const after = fixtureAt('2026-12-31T17:00:00Z').cases;
  assert.equal(before['TL-14-next'].firstConflict.time, '14:00 - 15:00 13 thg 1, 2027');
  assert.equal(after['TL-14-current'].firstConflict.time, '14:00 - 15:00 13 thg 1');
  assert.equal(before['TL-14-current'], undefined);
  assert.equal(after['TL-14-next'], undefined);
});

test('không đề xuất thay đổi lịch từ ngày bắt đầu B9', () => {
  assert.ok(fixtureAt('2027-01-11T16:59:59Z'));
  assert.equal(fixtureAt('2027-01-11T17:00:00Z'), null);
});

test('TL-03 có hai mức trùng, TL-06 chỉ đổi giờ một tiết và giữ nguyên ngày', () => {
  const { cases } = fixtureAt('2026-12-19T00:00:00Z');
  const multi = cases['TL-03'];
  assert.equal(multi.additionalLearners[0].otherConflicts.length, 1);
  assert.equal(multi.otherConflicts, undefined);
  assert.notEqual(multi.extraSession.date, multi.session.date);
  const save = cases['TL-06'];
  assert.equal(save.extraSession, undefined);
  assert.equal(save.session.date, save.existingTime.date);
  assert.equal(save.existingTime.dayLabel, 'Thứ ba, 12/01');
  assert.notEqual(save.targetClass.id, save.sourceClass.id);
  assert.equal(save.conflictCheck.path, '/call/im_api/lnd/classroom/check_schedule_conflict');
});
