const { randomUUID, createHash } = require('node:crypto')
const { completeChildren } = require('./session')
const { decide } = require('./state')

function checked(result) {
  if (result?.errors?.length || result === false) throw Error('Task operation failed')
  return result
}

function identified(entry, id) {
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) throw Error('Invalid task ID')
  return {...entry, status:'created', taskId:id, link:entry.dest.origin + '/task/me/' + id}
}

async function verify(api, entry, step = 'readTask') {
  const {taskId, expected, dest, images} = entry
  let missingImages = images.map(i => i.stepIndex)
  try {
    const task = checked(await api.readTask(taskId))
    missingImages = images.filter(i => !task.images?.some(actual =>
      actual.stepIndex === i.stepIndex && actual.sha256 === i.sha256)).map(i => i.stepIndex)
    const fields = {...expected, id:taskId, deleted:false, creatorId:dest.botId, approverId:dest.approverId}
    const mismatch = Object.keys(fields).find(key => task[key] !== fields[key])
    if (!mismatch && !missingImages.length) return {...entry, status:'logged'}
    step = mismatch || 'images'
  } catch { /* Preserve the known ID without exposing upstream errors. */ }
  return {...entry, status:'needs_review', step, missingImages}
}

// Recovery is read-only, even when the original request timed out.
async function reconcile(api, entry) {
  if (entry.status === 'created') return verify(api, entry)
  if (!['creating','unknown'].includes(entry.status)) return entry
  try {
    const {dest, snapshot, expected, operationId} = entry
    const children = await completeChildren(api, dest.qcId)
    const candidates = children.filter(t => !snapshot.includes(t.id) && t.deleted === false &&
      t.name === expected.name && t.parentId === dest.qcId && t.projectId === dest.projectId &&
      t.creatorId === dest.botId && (t.operationId == null || t.operationId === operationId))
    if (candidates.length === 1) return verify(api, identified(entry, candidates[0].id))
  } catch { /* Incomplete reads cannot establish identity. */ }
  return {...entry, status:'unknown'}
}

async function assign(api, {taskId, dest}) {
  try {
    checked(await api.setApproverUserOfTask(taskId, dest.approverId))
  } catch {
    const task = checked(await api.readTask(taskId))
    if (task.id !== taskId || task.approverId === undefined) throw Error('Unconfirmed approver')
    if (task.approverId !== dest.approverId)
      checked(await api.setApproverUserOfTask(taskId, dest.approverId))
  }
}

async function addImages(api, id, content, images) {
  const inline = []
  for (const {stepIndex, bytes} of images) {
    const name = 'step-' + stepIndex + '.png'
    try {
      const file = checked(await api.upload(bytes, name))
      if (!file?.id) throw Error('Missing upload')
      const next = [...inline, {stepIndex, id:file.id}]
      checked(await api.updateContent(id, content, next))
      inline.push(next.at(-1))
    } catch {
      checked(await api.attach(id, bytes, name))
    }
  }
}

async function publishOne(api, item, store) {
  const {dest, key, runId, title, content, priority, action, matches} = item
  const children = await completeChildren(api, dest.qcId)
  const snapshot = children.map(t => t.id)
  const duplicates = children.filter(t => !t.deleted && t.name.startsWith('[BUG] ' + key + ' – '))
  if (!['create','recur'].includes(action) || decide(item, [], children) !== action ||
      snapshot.some(id => !id) || duplicates.length !== matches.length ||
      duplicates.some(t => !matches.some(m => m.id === t.id))) throw Error('Plan changed')

  const expected = {parentId:dest.qcId, projectId:dest.projectId, assignToId:dest.assigneeId,
    name:'[BUG] ' + key + ' – ' + title + (action === 'recur' ? ' (tái phát)' : ''), content, priority}
  const images = [...item.images].sort((a,b) => a.stepIndex - b.stepIndex)
  async function save(entry) {
    const saved = {...entry, updatedAt:Date.now()}
    await store.save(saved)
    return saved
  }
  const pending = await save({dest, key, runId, expected, snapshot, status:'creating',
    operationId:randomUUID(), images:images.map(({stepIndex,bytes}) =>
      ({stepIndex, sha256:createHash('sha256').update(bytes).digest('hex')}))})
  let created
  try {
    const result = checked(await api.createTask(expected, pending.operationId))
    created = identified(pending, result.id)
  } catch {
    return save(await reconcile(api, pending))
  }
  await save(created)
  let step = 'approver'
  try {
    await assign(api, created)
    step = 'images'
    await addImages(api, created.taskId, content, images)
    step = 'readTask'
  } catch { /* Read back even after an ambiguous write. */ }
  return save(await verify(api, created, step))
}

module.exports = { publishOne, reconcile }
