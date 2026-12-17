const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const {fork} = require('node:child_process')
const {prepare,digest} = require('../plan')
const {execute} = require('../execute')

const dest = {origin:'https://tasks.zuizui.io',orgId:'o',qcId:'qc',assigneeId:'dev'}
const parent = dest.origin+'/task/me/f'
function fake(root, keys) {
  const api = {listChildren:()=>[],async createTask() {
    await fs.appendFile(path.join(root,'calls'),'1')
    throw Error('timeout')
  }}
  return {lockDir:path.join(root,'locks'),priorityMap:{high:1},verifyTarget:()=>dest,
    openSession:()=>({api,close(){}}),syncStatus:()=>{},
    readSelection:()=>keys.map(key=>({key,runId:'run',title:key,images:[],severity:'high'}))}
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
  test('crash leaves a lock for QC',async t=>{
    const f = await fixture(t)
    assert.equal(await run(f,'crash'),9)
    await assert.rejects(execute(f.args,f.deps),/QC/)
  })
  test('timeout continues, preserving edits',async t=>{
    const {args,deps} = await fixture(t,['A','B'])
    const {api} = deps.openSession()
    const create = api.createTask
    api.createTask = async()=>{await fs.writeFile(args.report,'edit');return create()}
    deps.syncStatus = ()=>fs.writeFile(args.report,'overwrite')
    assert.deepEqual((await execute(args,deps)).map(x=>x.status),['unknown','unknown'])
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
