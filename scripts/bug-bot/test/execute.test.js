const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const {fork} = require('node:child_process')
const {prepare,digest} = require('../plan')
const {execute} = require('../execute')

const dest = {origin:'https://tasks.zuizui.io',orgId:'o',qcId:'qc',assigneeId:'dev',projectId:'p',botId:'bot',approverId:'lead'}
const parent = dest.origin+'/task/me/f'
function fake(root, keys) {
  const api = {listChildren:()=>[],async createTask() {
    await fs.appendFile(path.join(root,'calls'),'1')
    throw Error('timeout')
  }}
  return {lockDir:path.join(root,'locks'),priorityMap:{high:1},verifyTarget:()=>dest,
    openSession:()=>({api,close(){}}),syncStatus:()=>{},
    readSelection:()=>keys.map(key=>({key,runId:'run',title:key,content:'test',images:[],severity:'high'}))}
}
async function fixture(t,keys=['A']) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'execute-'))
  t.after(()=>fs.rm(root,{recursive:true,force:true}))
  const dir = path.join(root,'run')
  await fs.mkdir(dir)
  const report = path.join(dir,'report.md')
  await fs.writeFile(report,'original')
  await fs.writeFile(path.join(dir,'manifest.json'),'{"project":"test"}')
  const deps = fake(root,keys)
  const {plan} = await prepare({report},deps.openSession(),{url:parent},deps)
  await fs.writeFile(path.join(dir,'plan.json'),JSON.stringify(plan))
  return {root,deps,args:{report,parent,yes:true,plan:digest(plan)}}
}
if (process.argv[2] === 'worker') {
  const [, , ,root,json,mode] = process.argv
  const deps = fake(root,['A'])
  if (mode === 'after-create') deps.openSession().api.createTask = async fields => {
    await fs.writeFile(path.join(root,'server.json'),JSON.stringify({...fields,id:'task',creatorId:'bot',deleted:false,closed:false}))
    process.exit(8)
  }
  if (mode === 'crash') deps.verifyTarget = ()=>process.exit(9)
  execute(JSON.parse(json),deps).catch(()=>{process.exitCode=2})
} else {
  function run({root,args},mode='normal') {
    const child = fork(__filename,['worker',root,JSON.stringify(args),mode])
    return new Promise(resolve=>child.on('exit',resolve))
  }
  test('execute / Khoá và thực thi CLI',async t=>{
    const f = await fixture(t)
    assert.deepEqual((await Promise.all([run(f),run(f)])).sort(),[0,2])
    assert.equal(await run(f),2)
    assert.equal(await fs.readFile(path.join(f.root,'calls'),'utf8'),'1')
  })
  test('crash after server creation: a new plan reconciles instead of creating twice', async t=>{
    const f = await fixture(t)
    assert.equal(await run(f,'after-create'),8)
    const {root,args,deps}=f
    const dir=path.dirname(args.report)
    const state=async()=>JSON.parse(await fs.readFile(path.join(dir,'state.json'))).entries[0]
    assert.equal((await state()).status,'creating')
    // The worker has exited. Simulate QC releasing only its abandoned locks.
    await fs.unlink(path.join(dir,'.bug-bot.lock'))
    await fs.unlink(path.join(deps.lockDir,digest([dest.origin,dest.orgId,dest.qcId])+'.lock'))
    const task=JSON.parse(await fs.readFile(path.join(root,'server.json')))
    const api=deps.openSession().api
    api.listChildren=()=>[task]
    api.readTask=()=>task
    const {plan}=await prepare(args,deps.openSession(),{url:parent},deps)
    assert.equal(plan.items[0].action,'block')
    await fs.writeFile(path.join(dir,'plan.json'),JSON.stringify(plan))
    await execute({...args,plan:digest(plan)},deps)
    assert.equal((await state()).taskId,'task')
    assert.equal((await state()).status,'needs_review')
    await assert.rejects(fs.access(path.join(root,'calls')))
  })
  test('remote image failure reports the exact steps and task link',async t=>{
    const {args,deps,root}=await fixture(t)
    const api=deps.openSession().api
    let task, rows
    api.createTask=fields=>task={...fields,id:'t',deleted:false,creatorId:'bot',approverId:'lead',images:[],content:require('../task-operations').canonical(fields.content)}
    api.readTask=()=>task
    api.setApproverUserOfTask=()=>true
    api.upload=()=>false
    api.attach=()=>false
    deps.syncStatus=(_,r)=>{rows=r}
    const file=path.join(root,'shot.png')
    await fs.writeFile(file,'png')
    const [item]=deps.readSelection()
    deps.readSelection=()=>[{...item,images:[{stepIndex:2,path:file}]}]
    const {plan}=await prepare(args,deps.openSession(),{url:parent},deps)
    await fs.writeFile(path.join(root,'run','plan.json'),JSON.stringify(plan))
    await execute({...args,plan:digest(plan)},deps)
    assert.equal(rows[0].status,'needs_review')
    assert.match(rows[0].link,/task\/me\/t$/)
    assert.match(rows[0].error,/bước 2/)
  })
  test('crash leaves a lock for QC',async t=>{
    const f = await fixture(t)
    assert.equal(await run(f,'crash'),9)
    await assert.rejects(execute(f.args,f.deps),/QC/)
  })
  test('edits stop later creates',async t=>{
    const {args,deps,root} = await fixture(t,['A','B'])
    const {api} = deps.openSession()
    const create = api.createTask
    api.createTask = async()=>{await fs.writeFile(args.report,'edit');return create()}
    deps.syncStatus = ()=>fs.writeFile(args.report,'overwrite')
    await assert.rejects(execute(args,deps),/Report/)
    assert.equal(await fs.readFile(path.join(root,'calls'),'utf8'),'1')
    assert.equal(await fs.readFile(args.report,'utf8'),'edit')
  })
  test('changed assignment stops before create',async t=>{
    const {args,deps,root} = await fixture(t)
    let checks=0
    deps.verifyTarget = ()=>++checks===1 ? dest : {...dest,assigneeId:'other'}
    await assert.rejects(execute(args,deps))
    await assert.rejects(fs.access(path.join(root,'calls')))
  })
}

if (process.argv[2] !== 'worker') {
  test('state failure consumes plan even with unchanged inputs',async t=>{
    const {args,deps,root} = await fixture(t)
    deps.saveEntry = ()=>{throw Error('state failed')}
    await assert.rejects(execute(args,deps),/state failed/)
    delete deps.saveEntry
    await assert.rejects(execute(args,deps),{code:'EEXIST'})
    await assert.rejects(fs.access(path.join(root,'calls')))
  })
  test('never remove replacement lock or continue after losing ownership',async t=>{
    const {args,deps,root} = await fixture(t,['A','B'])
    const {api} = deps.openSession()
    const create = api.createTask
    let file
    api.createTask = async()=>{
      file = path.join(deps.lockDir,(await fs.readdir(deps.lockDir)).find(x=>x.endsWith('.lock')))
      await fs.writeFile(file,'replacement')
      return create()
    }
    await assert.rejects(execute(args,deps),{code:'ACCESS_LOST'})
    assert.equal(await fs.readFile(file,'utf8'),'replacement')
    assert.equal(await fs.readFile(path.join(root,'calls'),'utf8'),'1')
  })
}

if (process.argv[2] !== 'worker') {
  test('timeout alone allows the next bug',async t=>{
    const {args,deps} = await fixture(t,['A','B'])
    assert.deepEqual((await execute(args,deps)).map(x=>x.status),['unknown','unknown'])
  })
  test('a second destination cannot write the same run',async t=>{
    const {args,deps,root} = await fixture(t)
    const other = fake(root,['A'])
    other.verifyTarget = ()=>({...dest,qcId:'other'})
    const {plan} = await prepare(args,other.openSession(),{url:parent},other)
    const file = path.join(root,'run','plan.json')
    const open = deps.openSession
    deps.openSession = async()=>{
      await fs.writeFile(file,JSON.stringify(plan))
      await assert.rejects(execute({...args,plan:digest(plan)},other),{code:'LOCKED'})
      return open()
    }
    await execute(args,deps)
  })
  test('missing lock stops writes',async t=>{
    const {args,deps,root} = await fixture(t)
    deps.verifyTarget = async()=>{
      await fs.unlink(path.join(root,'run','.bug-bot.lock'))
      return dest
    }
    await assert.rejects(execute(args,deps),{code:'ACCESS_LOST'})
    await assert.rejects(fs.access(path.join(root,'calls')))
  })
}
