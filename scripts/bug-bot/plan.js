const {matchesCase, taskName} = require('./bug-identity')
const fs = require('node:fs/promises')
const path = require('node:path')
const {createHash, randomUUID} = require('node:crypto')
const {parseArgs} = require('node:util')
const {parseParent, openSession, logout, verifyTarget, completeChildren} = require('./session')
const {formatEvidence} = require('./results')
const {readSelection} = require('./report')
const {loadHistory, decide} = require('./state')
const {toHtml} = require('./task-operations')

const ttl = 1800000
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
function digest(plan) {
  return hash(JSON.stringify(plan, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(k => [k,value[k]]))
      : value))
}

function validatePlan(saved, current, code, now) {
  const {createdAt,expiresAt} = saved
  if (!Number.isSafeInteger(createdAt) || expiresAt !== createdAt + ttl ||
      !(now >= createdAt && now < expiresAt) || digest(saved) !== code ||
      digest({...current,createdAt,expiresAt}) !== code)
    throw new Error('Kế hoạch không khớp hoặc hết hạn. Hãy chạy thử lại.')
}

async function buildPlan(selection, dest, now) {
  const items = []
  for (const {images, ...item} of selection) {
    const hashes = []
    for (const image of images) {
      hashes.push({stepIndex:image.stepIndex, sha256:hash(image.bytes ?? await fs.readFile(image.path))})
    }
    items.push({...item,taskName:taskName(item),images:hashes})
  }
  return {createdAt:now,expiresAt:now+ttl,runId:selection[0]?.runId,dest,items}
}

async function prepare(args, session, target, deps = {}) {
  const dir = path.dirname(path.resolve(args.report))
  const reportHash = hash(await fs.readFile(args.report))
  const selection = await (deps.readSelection || readSelection)(args.report)
  const {project} = JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8'))
  if (!selection.length || hash(await fs.readFile(args.report)) !== reportHash)
    throw new Error('Report đã thay đổi hoặc không có bug được chọn.')
  const dest = await (deps.verifyTarget || verifyTarget)(session,target)
  const children = await completeChildren(session.api,dest.qcId)
  const history = await (deps.loadHistory || loadHistory)(path.dirname(dir),dest)
  const items = []
  for (const bug of selection) {
    const priority = (deps.priorityMap || session.api.priorityMap)?.[bug.severity]
    if (!Number.isInteger(priority)) throw new Error('Chưa xác minh priority.')
    // Từ chối trước khi duyệt nếu mô tả không dựng được HTML giữ đủ ảnh (ảnh nằm trong câu).
    toHtml(bug.content)
    const images = []
    for (const image of bug.images)
      images.push({stepIndex:image.stepIndex,bytes:await fs.readFile(image.path)})
    const matches = children.filter(c => !c.deleted && matchesCase(c, bug.key))
      .map(({id,closed}) => ({id,closed:closed ?? null})).sort((a,b) => a.id.localeCompare(b.id))
    const action = decide({...bug,dest},history,children)
    if (action === 'create' || action === 'recur') {
      for (const image of images) session.api.checkImage?.(image.bytes)
    }
    items.push({...bug,images,dest,priority,action,matches})
  }
  const plan = await buildPlan(items,dest,deps.now ?? Date.now())
  return {plan:{...plan,reportHash,project,parent:target.url},items}
}

async function main(argv, deps = {}) {
  const string = {type:'string'}
  const flag = {type:'boolean'}
  const {values:args,tokens} = parseArgs({args:argv,tokens:true,
    options:{parent:string,report:string,plan:string,yes:flag,logout:flag,'staging-default':flag}})
  const target = parseParent(args.parent)
  const previewDefault = args['staging-default'] === true
  if (previewDefault && (target.site !== 'zuizui' || args.yes || args.plan !== undefined || args.logout))
    throw new Error('Tài khoản mặc định chỉ dùng để xem trước trên staging.')
  if (tokens.length !== Object.keys(args).length ||
      (args.logout ? tokens.length !== 2 : !args.report || !!args.yes !== (args.plan !== undefined)))
    throw new Error('Tham số không hợp lệ.')
  if (args.logout) return logout(target)
  if (!(await (deps.readSelection || readSelection)(args.report)).length) {
    console.log('Không có bug được chọn.')
    return
  }
  if (args.yes) return require('./execute').execute(args)
  const session = await (deps.openSession || openSession)(target,{previewDefault})
  try {
    const {plan} = await prepare(args,session,target,deps)
    // Names come from the [DEV]/[QC] tasks themselves; member lists carry IDs only.
    const roles = await Promise.all([plan.dest.devId, plan.dest.qcId].map(id =>
      (async () => session.api.readTask(id))().catch(() => null)))
    const name = id => roles.find(t => t?.assignToId === id)?.assignToName || '—'
    console.table([{test:plan.project,parent:target.url,...plan.dest,
      assignee:name(plan.dest.assigneeId),approver:name(plan.dest.approverId)}])
    console.table(plan.items.map(({key,taskName:title,severity,images,evidence,action,matches}) => ({
      key,title,severity,images:evidence ? formatEvidence(evidence) : images.length,action,
      reason:({block:'Cần đối soát',skip:'Đã ghi hoặc đang mở',recur:'Đã đóng'})[action] || '',
      links:matches.map(m => target.origin+'/task/me/'+m.id).join(' ')
    })))
    if (previewDefault) {
      console.log('Chỉ xem trước bằng tài khoản mặc định. Không cấp mã ghi Task.')
      return
    }
    const file = path.join(path.dirname(args.report),'plan.json')
    const temp = file+'.'+randomUUID()
    try {
      await fs.writeFile(temp,JSON.stringify(plan,null,2),{flag:'wx',mode:0o600})
      await fs.rename(temp,file)
    } finally { await fs.rm(temp,{force:true}) }
    console.log('SHA-256',digest(plan))
    return plan
  } finally { await session.close() }
}

module.exports = {main,prepare,buildPlan,digest,validatePlan}
if (require.main === module) main(process.argv.slice(2)).catch(error => {
  if (error?.code === 'UNVERIFIED_API') console.error('Chưa có bộ kết nối API Task đã xác minh trên staging. Không có thay đổi nào trên Task.')
  else if (error?.code === 'LOCKED') console.error('Đích đang bị khoá. Kiểm tra tiến trình và đối soát state trước khi gỡ khoá cũ trong ~/.hrw-bug-bot/ và thư mục report.')
  else if (error?.code === 'ACCESS_LOST') console.error('Mất quyền truy cập. Kiểm tra state và quyền BOT trước khi lập lại kế hoạch.')
  else console.error('Không thể xử lý kế hoạch. Kiểm tra tham số, report, phiên và hợp đồng API Task.')
  process.exitCode = 1
})
