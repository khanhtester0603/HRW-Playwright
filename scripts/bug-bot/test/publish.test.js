const test = require('node:test')
const assert = require('node:assert/strict')
const { publishOne, reconcile } = require('../publish')

const dest = { origin: 'https://tasks.zuizui.io', orgId:'org', botId:'bot',
  projectId:'p', qcId:'qc', assigneeId:'dev', approverId:'lead' }
const item = { dest, key:'E1', runId:'run', title:'Bug', content:'Steps',
  priority:2, images:[], action:'create', matches:[] }
const image = { stepIndex:3, bytes:Buffer.from('abc') }
const uploaded = { stepIndex:3, sha256:'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }

function setup() {
  const saves = []
  const store = { save(entry) { saves.push(JSON.parse(JSON.stringify(entry))) } }
  const task = { id:'new', approverId:null, deleted:false, creatorId:'bot', images:[] }
  const api = {
    createCalls:0,
    listChildren: () => [],
    createTask(fields, operationId) {
      api.createCalls++
      Object.assign(task, fields, {operationId})
      return {id:task.id}
    },
    setApproverUserOfTask(id, approverId) { task.approverId = approverId },
    readTask: () => task,
    upload: () => ({id:'file'}),
    updateContent(id, content, images) {
      if (images[0].id === 'file') task.images.push(uploaded)
    }
  }
  return { saves, store, task, api }
}

test('persist before writes, verify inline images and recover saved ID without creating again', async () => {
  const { saves, store, task, api } = setup()
  const result = await publishOne(api, {...item, images:[image]}, store)
  assert.deepEqual(saves.map(e => e.status), ['creating','created','logged'])
  assert.ok(saves[0].operationId)
  assert.equal(saves[0].operationId, task.operationId)
  assert.equal(task.name, '[BUG] Bug')
  assert.match(task.content, /Mã test case: E1/)
  assert.equal(task.parentId, 'qc')
  assert.equal(task.assignToId, 'dev')
  assert.equal(task.approverId, 'lead')
  assert.equal(result.link, dest.origin + '/task/me/new')
  assert.equal((await reconcile(api, saves[1])).status, 'logged')
  assert.equal(api.createCalls, 1)
})

test('timeout and restart remain unknown until a unique new task appears', async () => {
  const { saves, store, task, api } = setup()
  const create = api.createTask
  api.createTask = (...args) => { create(...args); throw Error('timeout') }
  assert.equal((await publishOne(api,item,store)).status, 'unknown')
  assert.equal((await reconcile(api,saves[0])).status, 'unknown')
  api.listChildren = () => [task]
  assert.equal((await reconcile(api,saves[0])).status, 'needs_review')
  task.creatorId = 'other'
  assert.equal((await reconcile(api,saves[0])).status, 'unknown')
  assert.equal(api.createCalls, 1)
})

test('GraphQL errors with partial data cannot confirm creation', async () => {
  const {store,api} = setup()
  api.createTask = () => ({id:'bad', errors:[{}]})
  assert.equal((await publishOne(api,item,store)).status, 'unknown')
})

test('approver retry requires readback, attachment fallback numbers steps', async () => {
  const {store,api,task} = setup()
  const events = []
  api.readTask = () => { events.push('read'); return task }
  api.setApproverUserOfTask = () => {
    events.push('set')
    if (events.length === 1) throw Error()
    task.approverId = 'lead'
  }
  api.upload = () => { throw Error() }
  api.attach = (id, bytes, name) => { if (name.includes('3')) task.images.push(uploaded) }
  assert.equal((await publishOne(api,{...item,images:[image]},store)).status,'logged')
  assert.deepEqual(events,['set','read','set','read'])
})

for (const failure of ['parent','missing image','both methods']) {
  test('retain task for review on ' + failure, async () => {
    const {store,api,task} = setup()
    if (failure === 'parent') api.readTask = () => ({...task,parentId:'other'})
    else api.updateContent = () => {}
    if (failure === 'both methods') {
      api.upload = api.attach = () => { throw Error('secret') }
    }
    const result = await publishOne(api,{...item,images:[image]},store)
    assert.equal(result.status,'needs_review')
    assert.equal(result.taskId,'new')
    assert.ok(result.step)
    assert.deepEqual(result.missingImages,failure === 'parent' ? [] : [3])
    assert.doesNotMatch(JSON.stringify(result),/secret/)
  })
}

test('recurrence excludes preexisting IDs and rejects stale approval', async () => {
  const {store,api,saves,task} = setup()
  const old = {id:'old', name:'[BUG] E1 – Bug (tái phát)', closed:true, deleted:false}
  api.listChildren = () => [old]
  await assert.rejects(publishOne(api,item,store), /Plan changed/)
  assert.equal(api.createCalls,0)
  await publishOne(api,{...item,action:'recur',matches:[old]},store)
  assert.equal(task.name,'[BUG] Bug (tái phát)')
  api.listChildren = () => [{...task,id:'old'},task]
  assert.equal((await reconcile(api,saves[0])).taskId,'new')
  api.listChildren = () => [{...task,id:'other'},task]
  assert.equal((await reconcile(api,saves[0])).status,'unknown')
})

for (const operation of ['createTask','setApproverUserOfTask','upload','updateContent','attach','readTask','listChildren']) {
  test('access lost during ' + operation + ' stops all further API activity', async () => {
    const {api,store,saves} = setup()
    const denied = Object.assign(Error('secret'), {code:'ACCESS_LOST'})
    if (operation === 'attach') api.upload = () => { throw Error() }
    if (operation === 'listChildren') api.createTask = () => { throw Error() }
    const calls = []
    for (const [name,fn] of Object.entries({...api,attach() {}})) {
      if (typeof fn !== 'function') continue
      api[name] = (...args) => {
        calls.push(name)
        if (name === operation && calls.length > 1) throw denied
        return fn(...args)
      }
    }
    await assert.rejects(publishOne(api,{...item,images:[image]},store), {code:'ACCESS_LOST'})
    assert.equal(calls.at(-1),operation)
    assert.equal(calls.slice(1).filter(name => name === operation).length,1)
    assert.equal(saves.at(-1).status,['createTask','listChildren'].includes(operation) ? 'unknown' : 'needs_review')
    assert.doesNotMatch(JSON.stringify(saves),/secret/)
  })
}

test('description places severity before Data test', () => {
  const {withSeverity} = require('../publish');
  const md = '### Mô tả lỗi\n\nA\n\n### Kết quả thực tế\n\nB\n\n### Data test\n\n- NV';
  const out = withSeverity(md, 'Major');
  assert.ok(out.indexOf('### Kết quả thực tế') < out.indexOf('### Mức độ nghiêm trọng') &&
    out.indexOf('### Mức độ nghiêm trọng') < out.indexOf('### Data test'));
  assert.match(out, /### Mức độ nghiêm trọng\n\nMajor\n\n### Data test/);
  assert.equal(withSeverity(md, undefined), md);
});

test('plainTitle decodes report entities and drops repeated key', () => {
  const { plainTitle } = require('../publish');
  assert.equal(plainTitle('DEPL-H11', 'DEPL-H11 &#91;API&#93; Người không phải người duyệt'), '[API] Người không phải người duyệt');
  assert.equal(plainTitle('AITEST-B01', 'Nút lưu &#60;b&#62;'), 'Nút lưu <b>');
});

test('failed fallback preserves evidence and does not block later steps', async () => {
  const {api, store, saves} = setup()
  const evidence = {expected:2, captured:2}
  api.attach = () => { throw Error('failed') }
  const update = api.updateContent
  api.updateContent = (id, content, inline) => {
    if (inline[0].stepIndex === 1) return false
    return update(id, content, inline)
  }
  const result = await publishOne(api, {...item, evidence, images:[image, {...image, stepIndex:1}]}, store)
  assert.equal(result.status, 'needs_review')
  assert.deepEqual(result.missingImages, [1])
  assert.equal(result.link, dest.origin + '/task/me/new')
  for (const entry of saves) assert.deepEqual(entry.evidence, evidence)
})

test('case stays in description and survives Task HTML round trip', () => {
  const {taskName, withCase, matchesCase} = require('../bug-identity')
  const {toHtml, fromHtml} = require('../task-operations')
  const key = 'DEPL-B02'
  const title = 'DEPL-B02 Lưu nháp chỉ với tên'
  const name = taskName({key, title})
  assert.equal(name, '[BUG] Lưu nháp chỉ với tên')
  const content = fromHtml(toHtml(withCase(key, '### Mô tả lỗi\n\n' + title))).text
  assert.equal(content, '### Mô tả lỗi\nMã test case: DEPL-B02\nLưu nháp chỉ với tên')
  assert.ok(matchesCase({name,content}, key))
  assert.equal(taskName({key:'SHIFT-R05-RESET',title:'SHIFT-R05 · NV'}), '[BUG] NV')
  assert.equal(taskName({key:'LND-W-07-W-08',title:'W-07/W-08 Thi lại'}), '[BUG] Thi lại')
  assert.equal(taskName({key:'AUTO-123',title:'ANN-F02 Danh sách'}), '[BUG] Danh sách')
})
