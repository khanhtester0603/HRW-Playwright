// Verified read-only subset. No identity, status mapping or mutation binding.
const fields = 'id name parent_Id project_Id is_Deleted status active_Status created_By{id} assignTo{id} approverEntity{id user_Id user_Ids} childs{totalCount}';
function check(ok) {
  if (!ok) throw Error('Dữ liệu Task staging thiếu hoặc không khớp.');
}
function id(value) {
  check(typeof value === 'string' && /^[\w-]+$/.test(value));
  return JSON.stringify(value);
}
function user(value) {
  if (value == null) return null;
  check(Number.isSafeInteger(value) && value > 0);
  return String(value);
}
function task(row) {
  check(row?.id && row.project_Id && typeof row.name === 'string' && typeof row.is_Deleted === 'boolean');
  return {id:row.id, name:row.name, parentId:row.parent_Id, projectId:row.project_Id,
    deleted:row.is_Deleted, status:row.status, active:row.active_Status,
    creatorId:user(row.created_By?.id), assignToId:user(row.assignTo?.id),
    approverId:user(row.approverEntity?.user_Id), childCount:row.childs?.totalCount};
}
function stagingReads({origin, graphql}) {
  check(origin === 'https://tasks.zuizui.io');
  async function readTask(key) {
    const data = await graphql('query{getTaskById(id:'+id(key)+'){'+fields+'}}',{});
    check(data.getTaskById?.id === key);
    return task(data.getTaskById);
  }
  async function listMembers(key) {
    const {project} = await graphql('query{project(id:'+id(key)+'){id name member_Ids members_Count active_Status}}',{});
    check(project?.id === key && Array.isArray(project.member_Ids) &&
      project.member_Ids.length === project.members_Count && new Set(project.member_Ids).size === project.members_Count);
    return project.member_Ids.map(value => ({id:user(value)}));
  }
  async function listChildren(key) {
    const parent = await readTask(key);
    const {getSubTaskById:rows} = await graphql('query{getSubTaskById(id:'+id(key)+',is_get_all:true){'+fields+'}}',{});
    check(Array.isArray(rows) && rows.length === parent.childCount && new Set(rows.map(r=>r.id)).size === rows.length);
    return rows.map(row=>{
      check(row.parent_Id === key && row.project_Id === parent.projectId);
      return task(row);
    });
  }
  async function taskVisible(page,key) {
    const current = await readTask(key);
    const title = page.locator('.taskinfo__name textarea');
    return !!current.name && await title.isVisible() && await title.inputValue() === current.name;
  }
  return {readTask, listMembers, listChildren, taskVisible};
}
module.exports = {stagingReads};
