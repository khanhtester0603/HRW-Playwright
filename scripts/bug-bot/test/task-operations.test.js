const test = require('node:test');
const assert = require('node:assert/strict');
const {taskOperations, toHtml, fromHtml, canonical, PRIORITY} = require('../task-operations');

const origin = 'https://tasks.zuizui.io';
const sha = 'a'.repeat(64);
const md = [
  '### Mô tả lỗi', '', 'Nút <Lưu> & "Huỷ" lỗi', '', '### Các bước tái hiện lỗi', '',
  '1. Mở màn hình', '   ![](img/BUG-01-step-1.png)', '2. Bấm Lưu', '', '### Data test', '', '- NV: HRW00960',
].join('\n');

test('markdown → HTML → text round trip equals canonical markdown', () => {
  const html = toHtml(md, [{stepIndex:1, url:'https://cdn-staging-cf.hrws.cloud/x.png', sha256:sha}]);
  assert.match(html, /<p><strong>Mô tả lỗi<\/strong><\/p>/);
  assert.match(html, /&lt;Lưu&gt; &amp; &quot;Huỷ&quot;/);
  assert.ok(html.indexOf('1. Mở màn hình') < html.indexOf('<img') && html.indexOf('<img') < html.indexOf('2. Bấm Lưu'));
  const back = fromHtml(html);
  assert.equal(back.text, canonical(md));
  assert.deepEqual(back.images, [{stepIndex:1, sha256:sha}]);
  assert.equal(fromHtml(toHtml(md)).images.length, 0);
});

test('fromHtml ignores foreign images and tolerates server attributes', () => {
  const html = '<p style="x"><strong>A</strong></p><p><img src="u" alt="Bước 1"></p><p>b&nbsp;c</p>';
  assert.deepEqual(fromHtml(html), {text:'### A\nb c', images:[]});
});

test('priority map follows verified staging values', () => {
  assert.deepEqual(PRIORITY, {Critical:1, High:2, Major:3, Minor:4});
});

function response({status = 200, body = '', json} = {}) {
  return {status:() => status, ok:() => status >= 200 && status < 300, text:async () => body, json:async () => json};
}

test('identity reads document.user and treats login redirect as expired', async () => {
  const html = '<script>document.user = {"Id":200000318020,"Name":"x","OrgId":200000013169,"data":{"haraId":1}};</script>';
  let reply = response({body:html});
  const api = taskOperations({origin, graphql:async () => ({}), request:{get:async () => reply}});
  assert.deepEqual(await api.identity(), {userId:'200000318020', orgId:'200000013169'});
  reply = response({status:302});
  assert.equal(await api.identity(), null);
});

test('readTask maps fields and closed state', async () => {
  const row = {id:'t', name:'[BUG] K – x', parent_Id:'q', project_Id:'p', is_Deleted:false, status:5,
    active_Status:true, priority:2, content:toHtml(md), created_By:{id:1}, assignTo:{id:2},
    approverEntity:{id:'e', user_Id:3}, childs:{totalCount:0}};
  const api = taskOperations({origin, graphql:async () => ({getTaskById:row}), request:{}});
  const task = await api.readTask('t');
  assert.deepEqual({...task, content:undefined, images:undefined}, {id:'t', name:'[BUG] K – x', parentId:'q', projectId:'p',
    deleted:false, status:5, active:true, closed:true, priority:2, content:undefined, images:undefined,
    creatorId:'1', assignToId:'2', assignToName:undefined, approverId:'3', childCount:0});
  assert.equal(task.content, canonical(md));
});

test('write operations send verified mutations with numeric user IDs', async () => {
  const calls = [];
  const graphql = async (query, variables) => {
    calls.push({query, variables});
    if (query.includes('createTask')) return {createTask:{id:'new'}};
    if (query.includes('setApproverUserOfTask')) return {setApproverUserOfTask:true};
    if (query.includes('updateTaskContent')) return {updateTaskContent:true};
    if (query.includes('deleteTask')) return {deleteTask:true};
    return {};
  };
  const request = {post:async (url, options) => {
    assert.equal(url, origin + '/file/upload_multi');
    assert.equal(options.multipart.files.mimeType, 'image/png');
    return response({json:[{file:{url:'https://cdn-staging-cf.hrws.cloud/o/x.png'}}]});
  }};
  const api = taskOperations({origin, graphql, request});
  assert.deepEqual(await api.createTask({parentId:'q', projectId:'p', name:'[BUG] K – x', content:md,
    assignToId:'200000315756', priority:2}), {id:'new'});
  assert.equal(calls[0].variables.t.assignTo_Id, 200000315756);
  assert.equal(calls[0].variables.t.active_Status, true);
  assert.equal(calls[0].variables.t.is_Draft, false);
  assert.doesNotMatch(calls[0].variables.t.content, /<img/);
  assert.deepEqual(await api.setApproverUserOfTask('new', '200000318020'), {ok:true});
  assert.match(calls[1].query, /approverId:200000318020\)/);
  const file = await api.upload(Buffer.from('png'), 'step-1.png');
  await api.updateContent('new', md, [{stepIndex:1, id:file.id}]);
  assert.deepEqual(fromHtml(calls[2].variables.content).images.map(i => i.stepIndex), [1]);
  await assert.rejects(api.updateContent('new', md, [{stepIndex:1, id:'https://evil/x.png'}]));
  await assert.rejects(api.upload(Buffer.alloc(15 * 1024 * 1024 + 1), 'step-1.png'), /15 MB/);
  await assert.rejects(api.setApproverUserOfTask('new', '1) {x}'));
  await assert.rejects(api.readTask('a"b'));
});

test('upload stops on lost access', async () => {
  const api = taskOperations({origin, graphql:async () => ({}), request:{post:async () => response({status:401})}});
  await assert.rejects(api.upload(Buffer.from('png'), 'step-1.png'), e => e.code === 'ACCESS_LOST');
});

test('rejects unknown origins', () => {
  assert.throws(() => taskOperations({origin:'https://evil.example', graphql:async () => ({}), request:{}}));
});
