const { test } = require('../../../fixtures/shift-test');
const { bugAnnotations } = require('../../../fixtures/checklist');
const { createStepWithShot } = require('../../../scripts/bug-bot/evidence');

const stepWithShot = createStepWithShot(test);

// Mức độ đề xuất cho QC rà soát, không thay đổi test.fail hay kết quả kiểm thử.
function annotateShift(code, severity, expected, data) {
  test.info().annotations.push(...bugAnnotations({ case: code, severity, expected, data }));
}

module.exports = { annotateShift, stepWithShot };
