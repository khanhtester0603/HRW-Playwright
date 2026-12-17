const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const {buildPlan, digest, validatePlan, main} = require('../plan')

test('plan / Lập và duyệt kế hoạch', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'plan-'))
  t.after(() => fs.rm(dir,{recursive:true}))
  const image = path.join(dir,'shot.png')
  const dest = {functionId:'f',assigneeId:'a',approverId:'b'}
  const selection = [{key:'E1',runId:'run',images:[{stepIndex:1,path:image}]}]
  await fs.writeFile(image,'a')
  const plan = await buildPlan(selection,dest,1)
  const code = digest(plan)
  assert.equal(plan.expiresAt-plan.createdAt,1800000)
  validatePlan(plan,await buildPlan(selection,dest,2),code,2)
  await fs.writeFile(image,'b')
  const changed = await buildPlan(selection,dest,2)
  assert.throws(() => validatePlan(plan,changed,code,2))
  for (const key in dest) assert.throws(() => validatePlan(plan,{...plan,dest:{...dest,[key]:'x'}},code,2))
  assert.throws(() => validatePlan(plan,{...plan,reportHash:'x'},code,2))
  assert.throws(() => validatePlan(plan,plan,'x',2))
  assert.throws(() => validatePlan(plan,plan,code,plan.expiresAt))
  assert.equal(digest({a:{c:2,b:1}}),digest({a:{b:1,c:2}}))
  assert.notEqual(digest([1,2]),digest([2,1]))
})
test('empty selection never logs in', async () => {
  let calls = 0
  await main(['--report','x','--parent','https://tasks.zuizui.io/task/me/sample-parent'],
    {readSelection:async()=>[],openSession:()=>calls++})
  assert.equal(calls,0)
})

test('dry run reads every page, saves no bytes and never mutates', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'dry-'))
  t.after(() => fs.rm(dir,{recursive:true}))
  const report = path.join(dir,'report.md')
  await fs.writeFile(report,'report')
  await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify({project:'staging'}))
  let writes = 0
  const api = {
    listMembers: async()=>[],
    createTask: async()=>writes++,
    listChildren:async (_,cursor) => cursor
      ? {items:[{name:'[BUG] E1 – duplicate',id:'id',closed:false}],nextCursor:null}
      : {items:[],nextCursor:'next'}
  }
  const args = ['--report',report,'--parent','https://tasks.zuizui.io/task/me/f']
  const evidence = {status:'partial',available:1,required:2,missing:[{stepIndex:2,reason:'sensitive-text'}]}
  const tables = []
  t.mock.method(console,'table',rows => tables.push(rows))
  const deps = {
    priorityMap:{High:2},
    verifyTarget:async()=>({qcId:'qc'}),
    loadHistory:async()=>[],
    readSelection:async()=>[{key:'E1',severity:'High',runId:'run',evidence,images:[{stepIndex:1,path:report}]}],
    openSession:async()=>({api,close:async()=>{}})
  }
  const plan = await main(args,deps)
  assert.equal(plan.items[0].action,'skip')
  assert.deepEqual(plan.items[0].evidence,evidence)
  assert.match(tables.at(-1)[0].images,/1\/2.*bước 2.*nhạy cảm/)
  const saved = await fs.readFile(path.join(dir,'plan.json'),'utf8')
  assert.doesNotMatch(saved,/bytes|Buffer/)
  assert.equal(digest(JSON.parse(saved)),digest(plan))
  api.checkImage = () => { throw Error('unsupported CDN') }
  await main(args,deps) // duplicate needs no upload
  api.listChildren = async()=>[]
  await assert.rejects(main(args,deps), /unsupported CDN/)
  api.listChildren = async()=>({items:[],nextCursor:'same'})
  await assert.rejects(main(args,deps))
  assert.equal(writes,0)
})

test('default account is staging preview only, never a reusable write plan', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'preview-'))
  t.after(()=>fs.rm(dir,{recursive:true}))
  const report = path.join(dir,'report.md')
  await fs.writeFile(report,'sample')
  await fs.writeFile(path.join(dir,'manifest.json'),'{"project":"staging"}')
  const args = ['--report',report,'--parent','https://tasks.zuizui.io/task/me/sample','--staging-default']
  const deps = {
    openSession:async (_,options)=>{
      assert.equal(options.previewDefault,true)
      return {api:{priorityMap:{High:2},listChildren:()=>[]},close:async()=>{}}
    },
    verifyTarget:async()=>({qcId:'qc'}),
    readSelection:async()=>[{key:'K',severity:'High',runId:'run',images:[]}],
    loadHistory:async()=>[]
  }
  await main(args,deps)
  await assert.rejects(fs.access(path.join(dir,'plan.json')))
  await assert.rejects(main([...args,'--yes','--plan','abc'],deps))
  await assert.rejects(main(args.map(s=>s.replace('zuizui.io','haraworks.vn')),deps))
})
