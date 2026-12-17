const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const {randomUUID,createHash} = require('node:crypto')
const {parseParent,openSession,verifyTarget} = require('./session')
const {prepare,digest,validatePlan} = require('./plan')
const {publishOne,reconcile} = require('./publish')
const {saveEntry,loadHistory} = require('./state')
const {syncStatus} = require('./report')
const {sanitize} = require('./sanitize')

async function exclusive(file,work) {
  const token = randomUUID()
  try {
    await fs.writeFile(file,token,{flag:'wx',mode:0o600,flush:true})
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    throw Object.assign(Error('QC cần kiểm tra tiến trình và trạng thái trước khi mở khoá.'),{code:'LOCKED'})
  }
  async function check() {
    if (await fs.readFile(file,'utf8').catch(()=>null) !== token)
      throw Object.assign(Error('Mất khoá ghi.'),{code:'ACCESS_LOST'})
  }
  try { return await work(check) }
  finally { await check(); await fs.unlink(file) }
}

async function withWriteLocks(dir,dest,lockDir,work) {
  const root = lockDir || path.join(os.homedir(),'.hrw-bug-bot')
  await fs.mkdir(root,{recursive:true,mode:0o700})
  const id = digest([dest.origin,dest.orgId,dest.qcId].map(String))
  return exclusive(path.join(root,id+'.lock'),checkDest=>
    exclusive(path.join(dir,'.bug-bot.lock'),checkRun=>
      work(async()=>{ await checkDest(); await checkRun() },root)))
}

function verificationIssue(entry) {
  const missing = entry.missingImages?.filter(Number.isSafeInteger) || []
  return [entry.step, missing.length && 'Chưa xác minh được ảnh trên Task ở bước ' + missing.join(', ')]
    .filter(Boolean).join(' · ')
}

async function execute(args,deps={}) {
  const target = parseParent(args.parent)
  const dir = path.dirname(path.resolve(args.report))
  const saved = JSON.parse(await fs.readFile(path.join(dir,'plan.json'),'utf8'))
  if (args.yes !== true || digest(saved) !== args.plan) throw Error('Chưa duyệt kế hoạch.')
  const {dest} = saved
  return withWriteLocks(dir,dest,deps.lockDir,run)

  async function run(check,root) {
    const session = await (deps.openSession || openSession)(target)
    try {
      const {plan,items} = await prepare(args,session,target,deps)
      validatePlan(saved,plan,args.plan,deps.now ?? Date.now())
      await check()
      await fs.writeFile(path.join(root,args.plan+'.used'),'',{flag:'wx',mode:0o600,flush:true})
      const history = ()=>(deps.loadHistory || loadHistory)(path.dirname(dir),dest)
      let hash = plan.reportHash
      async function checkReport() {
        if (createHash('sha256').update(await fs.readFile(args.report)).digest('hex')!==hash)
          throw Error('Report đã thay đổi.')
      }
      const store = {async save(entry) {
        await check()
        if (entry.status === 'creating') await checkReport()
        await (deps.saveEntry || saveEntry)(dir,entry)
      }}
      const api = new Proxy(session.api,{get(obj,key) {
        if (typeof obj[key] !== 'function') return obj[key]
        return async (...params)=>{
          await check()
          if (key === 'createTask') {
            try { await checkReport() }
            catch (error) { throw Object.assign(error,{code:'ACCESS_LOST'}) }
          }
          return obj[key](...params)
        }
      }})
      const results = []
      for (const item of items) {
        await check()
        const entries = await history()
        let result = {key:item.key,status:item.action}
        if (['create','recur'].includes(item.action)) {
          const current = await (deps.verifyTarget || verifyTarget)(session,target)
          if (digest(current) !== digest(dest) || entries.some(e=>e.key===item.key &&
            (e.status!=='failed' && (e.status!=='logged' || e.runId===item.runId))))
            throw Error('Đích hoặc trạng thái đã thay đổi.')
          result = await publishOne(api,item,store)
        } else if (item.action==='block') {
          for (const entry of entries.filter(e=>e.key===item.key && e.runId===item.runId &&
            ['creating','created','unknown'].includes(e.status))) {
            result = {...await reconcile(api,entry,store),updatedAt:Date.now()}
            await store.save(result)
          }
        }
        results.push(result)
        console.log(sanitize([result.key,result.status,result.link,verificationIssue(result)].filter(Boolean).join(' ')))
        await check()
        const rows = (await history()).filter(e=>e.runId===item.runId)
          .map(e=>({...e,time:e.updatedAt && new Date(e.updatedAt).toISOString(),error:verificationIssue(e)}))
        if (hash && rows.length) {
          try {
            await checkReport()
            hash = await (deps.syncStatus || syncStatus)(args.report,rows,hash) ?? hash
          } catch {
            await checkReport()
            console.warn('Chưa đồng bộ Markdown. Kiểm tra state và chạy thử lại.')
          }
        }
      }
      return results
    } finally { await session.close() }
  }
}

module.exports = {execute,withWriteLocks}
