const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {promisify} = require('node:util');
const run = promisify(require('node:child_process').execFile);
const {readRun} = require('../results');
const {writeReport,readSelection} = require('../report');

test('Chromium offline → Playwright JSON → report → QC selection', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'hrw-local-run-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const config = path.join(dir,'playwright.config.js');
  await fs.writeFile(config, `module.exports = {
    retries:1, projects:[{name:'staging'}], outputDir:__dirname+'/artifacts',
    reporter:[['json',{outputFile:__dirname+'/results.json'}]]
  }`);
  const fixture = JSON.stringify(require.resolve('../../../fixtures/platform-test'));
  await fs.writeFile(path.join(dir,'local.spec.js'), `
    const {test,stepWithShot} = require(${fixture});
    test('Offline probe', {annotation:[{type:'severity',description:'High'}]}, async ({page,browser},info) => {
      const sender = await browser.newPage();
      await sender.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<button>Compose</button>'}));
      await sender.goto('https://example.test/send');
      await stepWithShot(sender,'Send',async()=>{}, {role:'sender'});
      await sender.close();
      if (!info.retry) throw Error('first attempt');
      await page.route('**/*', r => r.fulfill({contentType:'text/html',body:'<button>Review</button>'}));
      await page.goto('https://example.test/task?_hid=PRIVATE');
      await stepWithShot(page,'Check',async()=>{throw Error('intentional failure')},{role:'receiver'});
    });
  `);
  await assert.rejects(run(process.execPath,[require.resolve('@playwright/test/cli'),'test','-c',config],{
    cwd:dir,env:{...process.env,HRW_STEP_SHOTS:'1',HRW_KEEP_BROWSER:'0'}
  }), {code:1});
  const [result] = await readRun(dir);
  assert.deepEqual(result.bugs[0].steps.map(s=>[s.role,s.url]),[
    ['sender','https://example.test/send'],['receiver','https://example.test/task']
  ]);
  const file = await writeReport(result,path.join(dir,'reports'));
  const text = await fs.readFile(file,'utf8');
  assert.doesNotMatch(text,/PRIVATE|_hid/);
  assert.match(text,/intentional failure/);
  await fs.writeFile(file,text.replace('[ ]','[x]'));
  const [selected] = await readSelection(file);
  assert.equal(selected.images.length,2);
  assert.equal(selected.evidence.status,'complete');
  assert.equal((await fs.readFile(selected.images[0].path)).subarray(1,4).toString(),'PNG');
});

test('QC → dry run → approved execution → saved state → no duplicate', async t => {
  const {main,digest} = require('../plan');
  const {execute} = require('../execute');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'hrw-round-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const content = ['Mô tả lỗi','URL','Các bước tái hiện lỗi','Kết quả mong đợi','Kết quả thực tế','Data test']
    .map(h => '### '+h+'\n\nTest').join('\n\n');
  const report = await writeReport({project:'staging',runId:'staging-x',startTime:'2026-12-17',sourceId:'x',
    stats:{passed:0,failed:2},bugs:['E1','E10'].map(key=>({key,title:key,content,severity:'High'}))},dir);
  await fs.writeFile(report,(await fs.readFile(report,'utf8')).replaceAll('[ ]','[x]'));
  const parent='https://tasks.zuizui.io/task/project/p/f';
  const tasks = [];
  const api={
    priorityMap:{High:2},identity:async()=>({userId:'bot',orgId:'org'}),
    taskVisible:async()=>true,listMembers:async()=>['bot','dev','qc'].map(id=>({id})),
    listChildren:async id=>id==='f'?['QC','DEV'].map(name=>({id:name,parentId:'f',projectId:'p',
      name:'['+name+'] test',assignToId:name.toLowerCase(),deleted:false,active:true,closed:false})):tasks,
    readTask:async id=>id==='f'?{id,projectId:'p',deleted:false}:tasks.find(row=>row.id===id),
    createTask:async fields=>{
      // Real readTask returns the description as canonical text (task-operations.fromHtml).
      const task={...fields,content:require('../task-operations').canonical(fields.content),
        id:'task'+tasks.length,deleted:false,closed:false,creatorId:'bot'};
      tasks.push(task);
      return task;
    },
    setApproverUserOfTask:async(id,approverId)=>{(await api.readTask(id)).approverId=approverId}
  };
  const deps={lockDir:path.join(dir,'locks'),openSession:async()=>({api,origin:new URL(parent).origin,
    expected:await api.identity(),page:{goto:async()=>({ok:()=>true}),url:()=>parent},close:async()=>{}})};
  const dry = ()=>main(['--report',report,'--parent',parent],deps);
  const plan = await dry();
  assert.equal(tasks.length,0);
  const results = await execute({report,parent,plan:digest(plan),yes:true},deps);
  assert.deepEqual(results.map(r=>r.status),['logged','logged']);
  assert.equal(tasks.length,2);
  assert.equal((await fs.readFile(report,'utf8')).match(/Trạng thái log: logged/g)?.length,2);
  assert.deepEqual((await dry()).items.map(i=>i.action),['skip','skip']);
});
