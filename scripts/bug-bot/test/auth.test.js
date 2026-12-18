const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {main} = require('../auth');
const {openSession, parseParent} = require('../session');

test('auth refuses missing, ambiguous and unsupported environment or operation', async () => {
  for (const args of [[], ['status'], ['login','--env','prod'], ['logout','--env','production','--env','staging'],
    ['status','--env','production','--yes'], ['other','--env','staging']]) {
    await assert.rejects(main(args), /Cách dùng/);
  }
});

test('login, status, bug:log and logout share one restricted cache, status never logs in', async t => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(),'auth-test-'));
  t.after(() => fs.rmSync(cacheDir,{recursive:true,force:true}));
  const expected = {userId:'101', orgId:'202'};
  let identity = expected, logins = 0, browsers = 0, disposed = 0;
  const options = {cacheDir, expected, account:{username:'fake',password:'fake',org:'DEMO'},
    login:async()=>{logins++},
    launch:async()=>{ browsers++; return {close:async()=>{},newContext:async()=>({
      newPage:async()=>({goto:async()=>{}}), storageState:async()=>({cookies:[],origins:[]})})} },
    requestContext:async ({storageState})=>{
      assert.deepEqual(storageState.cookies,[]);
      return {dispose:async()=>{disposed++}};
    },
    bindOperations:()=>({identity:async()=>identity})};
  const run = (op,env='staging') => main([op,'--env',env],options);
  assert.equal(await run('status'),'missing');
  assert.equal(browsers,0);
  assert.equal(await run('login'),'valid');
  assert.equal(await run('status'),'valid');
  await (await openSession(parseParent('https://tasks.zuizui.io/task/me/abc'),options)).close();
  assert.equal(logins,1);
  identity = null;
  assert.equal(await run('status'),'expired');
  identity = {...expected,userId:'999'};
  await assert.rejects(run('status'),/Sai tài khoản/);
  assert.equal(disposed,3);
  assert.equal(browsers,2);
  assert.equal(fs.readdirSync(cacheDir).length,1);
  assert.equal(await run('logout'),'cleared');
  assert.equal(await run('status'),'missing');
  assert.equal(await run('logout'),'cleared');
  assert.equal(logins,1);
});

test('production defaults to SCF QC without falling back to DEMO credentials or cache', async t => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(),'auth-scf-'));
  t.after(() => fs.rmSync(cacheDir,{recursive:true,force:true}));
  const old = process.env;
  process.env = {...old, HARAWORKS_BOTQC_ORG_CODE:'SCF', HARAWORKS_BOTQC_ROLE:'QC',
    HARAWORKS_BOT_ORG_CODE:'DEMO', HARAWORKS_BOT_ROLE:'admin'};
  delete process.env.HRW_TASK_ORG;
  t.after(() => { process.env = old; });
  const expected = {userId:'101',orgId:'202'};
  const options = {expected, cacheDir, account:{org:'SCF',username:'fake',password:'fake'},
    login:async()=>{}, openTaskApp:false,
    launch:async()=>({close:async()=>{},newContext:async()=>({newPage:async()=>({}),storageState:async()=>({cookies:[],origins:[]})})}),
    requestContext:async()=>({dispose:async()=>{}}),bindOperations:()=>({identity:async()=>expected})};
  const run = op => main([op,'--env','production'],options);
  assert.equal(await run('login'),'valid');
  assert.equal(await run('status'),'valid');
  process.env.HARAWORKS_BOTQC_ROLE='admin';
  await assert.rejects(run('login'),/BOTQC/);
  process.env.HARAWORKS_BOTQC_ROLE='qc';
  process.env.HARAWORKS_BOTQC_ORG_CODE='DEMO';
  await assert.rejects(run('status'),/SCF/);
  process.env.HRW_TASK_ORG='DEMO';
  assert.equal(await run('status'),'missing');
  process.env.HRW_TASK_ORG='other';
  await assert.rejects(run('login'),/SCF/);
});
