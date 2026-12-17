const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { decide, loadHistory, saveEntry } = require('../state')

const dest = { origin: 'https://tasks.zuizui.io', orgId: 'a', qcId: 'b' }
const bug = { key: 'E1', runId: 'current', dest }
const open = { name: '[BUG] E1 – Title', deleted: false, closed: false }
const closed = { ...open, closed: true }
const logged = { ...bug, status: 'logged', taskId: '1' }

test('state / Đối soát trạng thái và chống trùng', () => {
  assert.equal(decide(bug, [], [closed, { ...open, name: '[BUG] E10 – Title' }]), 'recur')
  assert.equal(decide(bug, [], [closed, open]), 'skip')
  assert.equal(decide(bug, [], [{ ...open, deleted: true }]), 'create')
  assert.equal(decide(bug, [], [{ ...open, closed: null }]), 'block')
  assert.equal(decide(bug, [logged], [closed]), 'skip')
  assert.equal(decide(bug, [{ ...logged, runId: 'old' }], [closed]), 'recur')
  for (const status of ['unknown', 'creating', 'created', 'needs_review']) {
    assert.equal(decide(bug, [{ ...bug, runId: 'old', status }], []), 'block')
  }
})

test('state / isolate destinations, update each run and reject damaged history', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bot-state-'))
  t.after(() => fs.rm(root, { recursive: true }))
  const dir = path.join(root, bug.runId)
  const other = { ...dest, qcId: 'other', projectId: '2' }
  await fs.mkdir(dir)
  await fs.mkdir(path.join(root, 'old'))
  await saveEntry(dir, { ...bug, status: 'creating' })
  await saveEntry(dir, { ...logged, dest: other })
  await saveEntry(dir, logged)
  await saveEntry(path.join(root, 'old'), { ...logged, runId: 'old' })
  assert.deepEqual((await loadHistory(root, dest)).map(e => e.runId).sort(), ['current', 'old'])
  assert.deepEqual(await loadHistory(root, other), [{ ...logged, dest: other }])
  const file = path.join(dir, 'state.json')
  await fs.writeFile(file, '[]')
  await assert.rejects(loadHistory(root, dest))
  await fs.unlink(file)
  await assert.rejects(loadHistory(root, dest))
  await assert.rejects(saveEntry(dir, logged))
})

test('description identifies a renamed bug without conflating E1 and E10', () => {
  const row = {...open, name:'[BUG] New title', content:'### Mô tả lỗi\nMã test case: E1\nSteps'}
  assert.equal(decide(bug, [], [row]), 'skip')
  assert.equal(decide(bug, [], [{...row,closed:true}]), 'recur')
  assert.equal(decide({...bug,key:'E10'}, [], [row]), 'create')
})
