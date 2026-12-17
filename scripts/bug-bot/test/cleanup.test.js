const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const {writeReport} = require('../report')
const {saveEntry} = require('../state')
const {cleanup} = require('../cleanup')

test('cleanup / Dọn staging và hướng dẫn vận hành', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanup-'))
  t.after(() => fs.rm(root, {recursive:true, force:true}))
  const dest = {origin:'https://tasks.zuizui.io', functionId:'f', projectId:'p',
    qcId:'qc', orgId:'org', botId:'bot'}
  const ids = ['owned','other','moved','renamed','wrong','outside','unfinished']
  const content = ['Mô tả lỗi','URL','Các bước tái hiện lỗi','Kết quả mong đợi','Kết quả thực tế','Data test']
    .map(title => '### ' + title + '\ntest').join('\n')
  const bugs = ids.map((id,i) => ({key:'K'+i, title:id, severity:'High', content}))
  const report = await writeReport({runId:'run',project:'staging',sourceId:'s',startTime:1,
    stats:{passed:0,failed:7},bugs}, root)
  for (const [i,taskId] of ids.entries()) {
    const runId = taskId === 'outside' ? 'another' : 'run'
    await fs.mkdir(path.join(root,runId), {recursive:true})
    await saveEntry(path.join(root,runId), {runId,dest,key:bugs[i].key,status:taskId === 'unfinished' ? 'created' : 'logged',taskId})
  }
  const deletedIds = []
  const api = {
    readTask: async id => {
      assert.notEqual(id,'outside')
      return {id:id === 'wrong' ? 'owned' : id, projectId:'p', deleted:deletedIds.includes(id),
        name:id === 'renamed' ? 'other' : '[BUG] K'+ids.indexOf(id)+' – test',
        creatorId:id === 'other' ? 'human' : 'bot', parentId:id === 'moved' ? 'else' : 'qc'}
    },
    deleteTask:async id => { deletedIds.push(id); return {ok:true} }
  }
  const args = {report,parent:dest.origin+'/task/me/f',dest,lockDir:root}
  await assert.rejects(cleanup({...args,parent:'https://tasks.haraworks.vn/task/me/f',yes:true},api))
  assert.deepEqual(await cleanup(args,api),['owned'])
  assert.deepEqual(deletedIds,[])
  const runLock = path.join(root,'run','.bug-bot.lock')
  const destLock = path.join(root,require('../plan').digest([dest.origin,dest.orgId,dest.qcId])+'.lock')
  for (const file of [runLock,destLock]) {
    await fs.writeFile(file,'publisher')
    await assert.rejects(cleanup({...args,yes:true},api),{code:'LOCKED'})
    await fs.unlink(file)
    await assert.rejects(cleanup({...args,yes:true},{...api,readTask:async id=>{
      await fs.unlink(file)
      return api.readTask(id)
    }}),{code:'ACCESS_LOST'})
    assert.deepEqual(deletedIds,[])
  }
  for (const value of [false,undefined,{ok:true}]) {
    await assert.rejects(cleanup({...args,yes:true},{...api,deleteTask:async()=>value}))
  }
  await assert.rejects(cleanup({...args,yes:true},{...api,deleteTask:async()=>{
    throw Object.assign(Error('denied'),{code:'ACCESS_LOST'})
  }}),{code:'ACCESS_LOST'})
  assert.deepEqual(await cleanup({...args,yes:true},api),['owned'])
  assert.deepEqual(deletedIds,['owned'])
})
