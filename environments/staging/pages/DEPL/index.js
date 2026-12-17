const { origin, paths, sidebar } = require('./deploy-common');
const { programList, myTasks, myStores, createdByMe, approvedByMe, approvalTasks } = require('./deploy-lists');
const { programDetail, taskPopup, storeTaskResult } = require('./deploy-detail');
const { programForm } = require('./deploy-form');
const { reportByProgram, reportByTask, reportByStore, configuration } = require('./deploy-reports');

module.exports = {
  origin, paths, sidebar, programList, programDetail, taskPopup, storeTaskResult,
  myTasks, myStores, createdByMe, approvedByMe, programForm, approvalTasks,
  reportByProgram, reportByTask, reportByStore, configuration,
};
