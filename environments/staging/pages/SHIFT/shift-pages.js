// Điểm vào chung cho page object module Xếp ca (SHIFT / SXCC).
module.exports = {
  ...require('./shift-common'),
  ...require('./shift-calendar'),
  ...require('./shift-me'),
  ...require('./shift-campaign'),
  ...require('./shift-supervisor'),
  ...require('./shift-norm'),
  ...require('./shift-report'),
  ...require('./shift-settings'),
};
