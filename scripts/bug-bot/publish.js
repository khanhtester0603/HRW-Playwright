const { randomUUID, createHash } = require('node:crypto')
const { completeChildren } = require('./session')
const { decide } = require('./state')
const { canonical } = require('./task-operations')

function checked(result) {
  if (result?.errors?.length || result === false) throw Error('Task operation failed')
  return result
}

function identified(entry, id) {
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) throw Error('Invalid task ID')
  return {...entry, status:'created', taskId:id, link:entry.dest.origin + '/task/me/' + id}
}

async function stopOnAccessLoss(error, store, entry, step) {
  if (error?.code !== 'ACCESS_LOST') return
  const recovery = entry.taskId
    ? {status:'needs_review', step, missingImages:entry.images.map(i => i.stepIndex)}
    : {status:'unknown'}
  await store?.save({...entry, ...recovery, updatedAt:Date.now()})
  throw error
}

async function verify(api, entry, store, step = 'readTask') {
  const {taskId, expected, dest, images} = entry
  let missingImages = images.map(i => i.stepIndex)
  try {
    const task = checked(await api.readTask(taskId, images))
    missingImages = images.filter(i => !task.images?.some(actual =>
      actual.stepIndex === i.stepIndex && actual.sha256 === i.sha256)).map(i => i.stepIndex)
    const fields = {...expected, content:canonical(expected.content), id:taskId, deleted:false, creatorId:dest.botId, approverId:dest.approverId}
    const mismatch = Object.keys(fields).find(key => task[key] !== fields[key])
    if (!mismatch && !missingImages.length) return {...entry, status:'logged'}
    step = mismatch || 'images'
  } catch (error) { await stopOnAccessLoss(error, store, entry, step) }
  return {...entry, status:'needs_review', step, missingImages}
}

// Recovery is read-only, even when the original request timed out.
async function reconcile(api, entry, store) {
  if (entry.status === 'created') return verify(api, entry, store)
  if (!['creating','unknown'].includes(entry.status)) return entry
  try {
    const {dest, snapshot, expected, operationId} = entry
    const children = await completeChildren(api, dest.qcId)
    const candidates = children.filter(t => !snapshot.includes(t.id) && t.deleted === false &&
      t.name === expected.name && t.parentId === dest.qcId && t.projectId === dest.projectId &&
      t.creatorId === dest.botId && (t.operationId == null || t.operationId === operationId))
    if (candidates.length === 1) return verify(api, identified(entry, candidates[0].id), store)
  } catch (error) { await stopOnAccessLoss(error, store, entry) }
  return {...entry, status:'unknown'}
}

async function assign(api, {taskId, dest}) {
  try {
    checked(await api.setApproverUserOfTask(taskId, dest.approverId))
  } catch (error) {
    if (error?.code === 'ACCESS_LOST') throw error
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
    let file
    try {
      file = checked(await api.upload(bytes, name))
      if (!file?.id) throw Error('Missing upload')
      const next = [...inline, {stepIndex, id:file.id}]
      checked(await api.updateContent(id, content, next))
      inline.push(next.at(-1))
    } catch (error) {
      if (error?.code === 'ACCESS_LOST') throw error
      try {
        checked(await api.attach(id, bytes, name, file))
      } catch (failure) {
        // Keep subsequent steps. Final readback determines which images are missing.
        if (failure?.code === 'ACCESS_LOST') throw failure
      }
    }
  }
}

// The Task description follows the QC template: severity sits right before Data test.
// Report escapes Markdown characters as numeric entities; Task names are plain text. Drop a repeated case key.
function plainTitle(key, title) {
  const text = String(title).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
  return text.startsWith(key + ' ') ? text.slice(key.length + 1) : text;
}

function withSeverity(content, severity) {
  if (!severity || typeof content !== 'string') return content
  const section = '### Mức độ nghiêm trọng\n\n' + severity
  const at = content.indexOf('### Data test')
  return at < 0 ? content + '\n\n' + section : content.slice(0, at) + section + '\n\n' + content.slice(at)
}

async function publishOne(api, item, store) {
  const {dest, key, runId, title, priority, action, matches} = item
  const content = withSeverity(item.content, item.severity)
  const children = await completeChildren(api, dest.qcId)
  const snapshot = children.map(t => t.id)
  const duplicates = children.filter(t => !t.deleted && t.name.startsWith('[BUG] ' + key + ' – '))
  if (!['create','recur'].includes(action) || decide(item, [], children) !== action ||
      snapshot.some(id => !id) || duplicates.length !== matches.length ||
      duplicates.some(t => !matches.some(m => m.id === t.id))) throw Error('Plan changed')

  const expected = {parentId:dest.qcId, projectId:dest.projectId, assignToId:dest.assigneeId,
    name:'[BUG] ' + key + ' – ' + plainTitle(key, title) + (action === 'recur' ? ' (tái phát)' : ''), content, priority}
  const images = [...item.images].sort((a,b) => a.stepIndex - b.stepIndex)
  async function save(entry) {
    const saved = {...entry, updatedAt:Date.now()}
    await store.save(saved)
    return saved
  }
  const pending = await save({dest, key, runId, expected, snapshot, evidence:item.evidence, status:'creating',
    operationId:randomUUID(), images:images.map(({stepIndex,bytes}) =>
      ({stepIndex, sha256:createHash('sha256').update(bytes).digest('hex')}))})
  let created
  try {
    const result = checked(await api.createTask(expected, pending.operationId))
    created = identified(pending, result.id)
  } catch (error) {
    await stopOnAccessLoss(error, store, pending)
    return save(await reconcile(api, pending, store))
  }
  await save(created)
  let step = 'approver'
  try {
    await assign(api, created)
    step = 'images'
    await addImages(api, created.taskId, content, images)
    step = 'readTask'
  } catch (error) { await stopOnAccessLoss(error, store, created, step) }
  return save(await verify(api, created, store, step))
}

module.exports = { publishOne, reconcile, withSeverity, plainTitle }
