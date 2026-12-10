// Điểm vào chung cho page object module Thông báo (ANNOUNCEMENT).
module.exports = {
  ...require('./announcement-common'),
  ...require('./announcement-list'),
  ...require('./announcement-detail'),
  ...require('./announcement-create'),
  ...require('./announcement-types'),
};
