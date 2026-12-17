const test = require('node:test');
const assert = require('node:assert/strict');
const {taskOperations} = require('../task-operations');
const {decide} = require('../state');

test('R08 / Only known active statuses can be treated as open', async () => {
  const row = {id:'case',name:'[BUG] K – one',project_Id:'p',is_Deleted:false,active_Status:true};
  const api = taskOperations({origin:'https://tasks.zuizui.io',graphql:async()=>({getTaskById:row})});
  for (const [status,active,expected] of [
    ...[0,1,2].map(s=>[s,true,false]),
    ...[3,4,6,7,null,undefined].map(s=>[s,true,undefined]),
    [0,undefined,undefined],[7,false,true],[5,true,true],[5,undefined,true]
  ]) {
    Object.assign(row,{status,active_Status:active});
    const task=await api.readTask('case');
    assert.equal(task.closed,expected);
    assert.equal(decide({key:'K'},[],[task]),expected===undefined?'block':expected?'recur':'skip');
  }
});
