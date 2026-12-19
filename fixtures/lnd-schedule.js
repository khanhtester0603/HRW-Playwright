// Lịch AITEST đã kiểm tra ở THL ngày 19/12/2026. Không dùng các lớp E2 đã kết thúc.
function scheduleFixture({ b9, status }, nvA, now = new Date()) {
  const local = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  if (local >= '2027-01-12') return null;
  const khoa = { name: 'Nguyễn Văn AI Khoa', employeeCode: b9.learners[0] };
  const source = { id: b9.source.id, name: 'AITEST TL-20261208-1607-B9-SOURCE' };
  const target = { id: b9.target.id, name: 'AITEST TL-20261208-1607-B9-TARGET' };
  const other = { id: status.target.id, name: 'AITEST TL-20261209-STATUS-TARGET' };
  const subject = 'AITEST EH215 Mon 01';
  const year = local.startsWith('2027') ? '' : ', 2027';
  const common = {
    editsExistingLesson: true, editAction: 'Chỉnh sửa',
    conflictCheck: { method: 'POST', path: '/call/im_api/lnd/classroom/check_schedule_conflict' },
  };
  const b9Time = { start: '19:00', end: '20:00', dayLabel: 'Thứ ba, 12/01', date: b9.date };
  const statusTime = { start: '14:00', end: '15:00', dayLabel: 'Thứ tư, 13/01', date: status.date };
  const b9Overlap = { classLabel: source.name, time: '15:00 - 19:00 12 thg 1' + year, date: '2027-01-12' };
  const single = {
    ...common, targetClass: target, existingTime: b9Time, targetLearnerCount: 2,
    learner: nvA, session: { subject, ...statusTime },
    firstConflict: { classLabel: other.name, time: '14:00 - 15:00 13 thg 1' + year, date: '2027-01-13' },
  };
  const pair = {
    ...common, targetClass: target, existingTime: b9Time, targetLearnerCount: 2,
    session: { subject, date: b9.date, start: '18:00', end: '19:00' },
    learner: khoa, firstConflict: b9Overlap,
    additionalLearners: [{ learner: nvA, firstConflict: b9Overlap }],
  };
  const multiple = {
    ...common, targetClass: other, existingTime: statusTime, targetLearnerCount: 1,
    session: { subject, date: b9.date, start: '18:00', end: '20:00' },
    learner: nvA, firstConflict: b9Overlap,
    otherConflicts: [{ classLabel: target.name, time: '19:00 - 20:00 12 thg 1' + year }],
  };
  return {
    status: {
      phase: 'removed', sourceClass: { id: status.source.id, name: 'AITEST TL-20261209-STATUS-SOURCE' },
      targetClass: other, dayLabel: statusTime.dayLabel, subject, editAction: common.editAction,
    },
    pair,
    published: { ...single, sourceClass: other },
    cases: {
      'TL-01': single, 'TL-02': single, 'TL-04': multiple,
      'TL-03': {
        ...pair,
        extraSession: { ...single.session, drawerTime: '14:00 - 15:00' },
        additionalLearners: [{ learner: nvA, firstConflict: b9Overlap, otherConflicts: [single.firstConflict] }],
      },
      'TL-06': { ...pair, sourceClass: source },
      'TL-05': pair, 'TL-07-X': pair, 'TL-07-Esc': pair,
      [year ? 'TL-14-next' : 'TL-14-current']: single,
    },
  };
}

module.exports = { scheduleFixture };
