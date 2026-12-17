const fs = require('node:fs/promises')
const path = require('node:path')
const {parseArgs} = require('node:util')
const {parseParent, openSession, verifyTarget} = require('./session')
const {readSelection} = require('./report')
const {loadHistory} = require('./state')

function staging(parent) {
  const target = parseParent(parent)
  if (target.site !== 'zuizui') throw Error('Cleanup chỉ dùng cho staging')
  return target
}

// dest is supplied by verifyTarget, never from CLI flags or the saved state.
async function cleanup({report,parent,dest,yes}, api) {
  const target = staging(parent)
  if (target.origin !== dest.origin || target.functionId !== dest.functionId ||
      (target.projectId && target.projectId !== dest.projectId) || !dest.botId || !dest.projectId)
    throw Error('Sai đích cleanup')
  await readSelection(report)
  const dir = path.dirname(path.resolve(report))
  const {runId,bugs} = JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8'))
  if (runId !== path.basename(dir)) throw Error('Sai run')
  const history = await loadHistory(path.dirname(dir),dest)
  const ids = []
  for (const entry of history) {
    const {key,taskId,status} = entry
    if (entry.runId !== runId || !bugs.some(b => b.key === key) ||
        !['logged','created','needs_review'].includes(status) ||
        !['botId','functionId','projectId','orgId','qcId'].every(k => entry.dest[k] === dest[k]) ||
        typeof taskId !== 'string' || !/^[\w-]+$/.test(taskId) || ids.includes(taskId)) continue
    const task = await api.readTask(taskId)
    if (task.id !== taskId || task.deleted !== false || task.creatorId !== dest.botId ||
        task.parentId !== dest.qcId || task.projectId !== dest.projectId ||
        !task.name.startsWith('[BUG] ' + key + ' – ')) continue
    if (yes === true) await api.deleteTask(taskId)
    ids.push(taskId)
  }
  return ids
}

async function main() {
  const {values} = parseArgs({options:{report:{type:'string'},parent:{type:'string'},yes:{type:'boolean'}}})
  const target = staging(values.parent)
  if (!values.report) throw Error('Thiếu report')
  const session = await openSession(target)
  try {
    const dest = await verifyTarget(session,target)
    console.log(await cleanup({...values,dest},session.api))
  } finally { await session.close() }
}
if (require.main === module) main().catch(() => {
  console.error('Không thể hoàn tất cleanup. Kiểm tra staging, phiên BOT, API và state trước khi thử lại.')
  process.exitCode = 1
})
module.exports = {cleanup}
