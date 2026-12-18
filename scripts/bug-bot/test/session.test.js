const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {parseParent, verifyTarget, openSession, logout, completeChildren} = require('../session');

const url = 'https://tasks.zuizui.io/task/project/p/f';
const target = parseParent(url);
const expected = {userId:'bot', orgId:'org'};
const children = ['QC','DEV'].map(role => ({
  id:role, name:'[' + role + '] Test', projectId:'p', parentId:'f', assignToId:role.toLowerCase(), active:true, closed:false,
}));
const api = {
  identity: async () => expected,
  readTask: async () => ({id:'f', projectId:'p'}),
  listMembers: async () => ['bot','qc','dev'].map(id => ({id})),
  listChildren: async () => children,
  taskVisible: async () => true,
};
const page = {goto: async () => ({ok: () => true}), url: () => url};
const session = {api, page, expected, origin:target.origin};

test('session / Đăng nhập và xác minh đích', async () => {
  for (const bad of ['https://tasks.haraworks.vn.evil.test/task/me/abc', url.replace('https','http'),
    url.replace('tasks','u@tasks'), url.replace('.io','.io:8080'), url + '/../f', url + '/extra'])
    assert.throws(() => parseParent(bad));
  assert.equal(parseParent('https://tasks.haraworks.vn/task/me/abc').functionId, 'abc');
  assert.deepEqual(await verifyTarget(session,target), {
    origin:target.origin, orgId:'org', botId:'bot', projectId:'p', functionId:'f',
    qcId:'QC', devId:'DEV', assigneeId:'dev', approverId:'qc',
  });
  const botOnly = {...api,listMembers:async () => [{id:'bot'}]};
  assert.equal((await verifyTarget({...session,api:botOnly},target)).assigneeId,'dev');
  for (const override of [
    {listChildren:async () => [{...children[0],active:true,closed:undefined},children[1]]},
    {listChildren:async () => [children[0],{...children[1],assignToId:null}]},
    {identity:async () => ({...expected,userId:'admin'})},
    {identity:async () => ({...expected,orgId:'other'})},
    {readTask:async () => ({id:'f',projectId:'wrong'})},
    {taskVisible:async () => false},
    {listMembers:async () => [{id:'qc'},{id:'dev'}]},
    {listMembers:async () => [...await api.listMembers(),{id:'dev'}]},
    {listChildren:async () => children.slice(1)},
    {listChildren:async () => [...children,children[0]]},
    {listChildren:async () => [{...children[0],parentId:'wrong'},children[1]]},
  ]) await assert.rejects(verifyTarget({...session,api:{...api,...override}},target));
  await assert.rejects(verifyTarget({...session,page:{...page,url:() => url + 'x'}},target));
});

test('cache riêng, hết hạn một lần, logout và đóng khi timeout', async t => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(),'session-test-'));
  t.after(() => fs.rmSync(cacheDir,{recursive:true,force:true}));
  let logins = 0, closed = 0, expired = false;
  const options = {
    cacheDir, expected, account:{username:'fake',password:'fake'},
    login:async () => { logins++; },
    launch:async () => ({
      close:async () => { closed++; },
      newContext:async () => ({newPage:async () => page, storageState:async () => ({})}),
    }),
    bindOperations:() => ({...api,identity:async () => {
      if (expired) { expired = false; return null; }
      return expected;
    }}),
  };
  for (const stale of [false,false,true]) {
    expired = stale;
    await (await openSession(target,options)).close();
  }
  assert.equal(logins,2);
  assert.equal(fs.statSync(cacheDir).mode & 0o777,0o700);
  assert.equal(fs.statSync(path.join(cacheDir,fs.readdirSync(cacheDir)[0])).mode & 0o777,0o600);
  await logout(target,options);
  assert.deepEqual(fs.readdirSync(cacheDir),[]);
  await assert.rejects(openSession(target,{...options,login:async () => { throw Error('timeout'); }}));
  assert.equal(closed,5);
});

test('đọc hết trang và chặn cursor lặp', async () => {
  const listChildren = async (_, cursor) => cursor
    ? {items:children.slice(1),nextCursor:null}
    : {items:children.slice(0,1),nextCursor:'next'};
  assert.deepEqual(await completeChildren({listChildren},'f'),children);
  await assert.rejects(completeChildren({listChildren:() => listChildren()},'f'));
});

test('không mở trình duyệt nếu production ngoài SCF và DEMO', async t => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(),'session-test-'));
  t.after(() => fs.rmSync(cacheDir,{recursive:true,force:true}));
  await assert.rejects(openSession(parseParent('https://tasks.haraworks.vn/task/me/f'), {
    expected, cacheDir, account:{org:'other'}, bindOperations:() => api,
    launch:() => assert.fail(),
  }), /DEMO/);
});

test('Task list filters never constrain verification or subtask queries', async () => {
  const suffix = '?active_status=true&status=new,inprogress,pending,wait_for_approval,rejected';
  assert.deepEqual(parseParent(url + suffix), target);
  assert.throws(() => parseParent(url + '?redirect=elsewhere'));
  assert.equal((await verifyTarget({...session,page:{...page,url:()=>url+suffix}},target)).qcId,'QC');
});

test('default staging preview has no write methods or cached session', async t => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(),'preview-account-'));
  t.after(() => fs.rmSync(cacheDir,{recursive:true,force:true}));
  const options = {
    previewDefault:true, expected, cacheDir, account:{username:'test',password:'fake'},
    login:async()=>{}, launch:async()=>({newContext:async()=>({newPage:async()=>page}), close:async()=>{}}),
    bindOperations:()=>({...api,createTask:assert.fail,deleteTask:assert.fail})
  };
  const preview = await openSession(target,options);
  assert.equal(preview.api.createTask,undefined);
  assert.equal(preview.api.deleteTask,undefined);
  assert.equal((await verifyTarget(preview,target)).qcId,'QC');
  await preview.close();
  assert.deepEqual(fs.readdirSync(cacheDir),[]);
  await assert.rejects(openSession(parseParent('https://tasks.haraworks.vn/task/me/f'),options),/staging/);
});
