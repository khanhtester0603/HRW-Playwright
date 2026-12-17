const { bugAnnotations } = require('../../../fixtures/checklist');
const { stepWithShot } = require('../../../fixtures/platform-test');

// Giữ nguyên tag và annotation issue/cxn. Mức độ đề xuất để QC rà soát.
function priority(details, fields) {
  return { ...details, annotation: [...(details.annotation || []), ...bugAnnotations(fields)] };
}

module.exports = { priority, stepWithShot };
