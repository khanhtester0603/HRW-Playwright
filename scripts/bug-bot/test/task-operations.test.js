const test = require('node:test');
const assert = require('node:assert/strict');
const {taskOperations, toHtml, fromHtml, canonical, PRIORITY} = require('../task-operations');

const contracts = require('./contracts.json');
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
  assert.deepEqual(back.images, [{stepIndex:1, url:'https://cdn-staging-cf.hrws.cloud/x.png'}]);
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
  const html = `<script>const other={"Id":5,"OrgId":6}; document.user = ${JSON.stringify(contracts.identity)};</script>`;
  let reply = response({body:html});
  const api = taskOperations({origin, graphql:async () => ({}), request:{get:async () => reply}});
  assert.deepEqual(await api.identity(), {userId:'101', orgId:'303'});
  reply = response({status:302});
  assert.equal(await api.identity(), null);
  reply = response({status:401});
  assert.equal(await api.identity(), null);
  reply = response({body:'<html>Verification required</html>'});
  await assert.rejects(api.identity(), /danh tính/);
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
    assignToId:'202', priority:2}), {id:'new'});
  assert.equal(calls[0].variables.t.assignTo_Id, 202);
  assert.equal(calls[0].variables.t.active_Status, true);
  assert.equal(calls[0].variables.t.is_Draft, false);
  assert.doesNotMatch(calls[0].variables.t.content, /<img/);
  assert.deepEqual(await api.setApproverUserOfTask('new', '101'), {ok:true});
  assert.match(calls[1].query, /approverId:101\)/);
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

const cdn = 'https://cdn-staging-cf.hrws.cloud/o/test.png?x=1&signature=secret';
const bytes = Buffer.from('fixture');
const expected = {stepIndex:1, sha256:require('node:crypto').createHash('sha256').update(bytes).digest('hex')};
const png = body => new Response(body, {headers:{'Content-Type':'image/png'}});

test('inline verification hashes the unescaped source, ignoring matching alt on invalid responses', async () => {
  const calls = [];
  const row = {id:'t', name:'Task', project_Id:'p', is_Deleted:false};
  let reply;
  const api = taskOperations({origin, graphql:async () => ({getTaskById:row}),
    fetchImage:async (url, options) => { calls.push({url,options}); return reply(); }});
  const read = async url => {
    row.content = toHtml(md, [{...expected, url}]);
    return (await api.readTask('t', [expected])).images;
  };
  for (const url of ['https://bad.hrws.cloud/test', 'https://user@cdn-staging-cf.hrws.cloud/a',
    'http://cdn-staging-cf.hrws.cloud/a', 'https://cdn-staging-cf.hrws.cloud.evil.example/x']) {
    assert.deepEqual(await read(url), []);
  }
  assert.equal(calls.length, 0);
  for (reply of [() => { throw Error('timeout'); }, () => new Response(null, {status:404}),
    () => new Response(null, {status:302}), () => png('different'), () => new Response(bytes)]) {
    assert.deepEqual(await read(cdn), []);
  }
  reply = () => png(bytes);
  assert.deepEqual(await read(cdn), [expected]);
  for (const {url,options} of calls) {
    assert.equal(url, cdn);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers, undefined);
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('publish reuses one upload for fallback, verifies stored attachment bytes and reconciles read-only', async () => {
  const {publishOne, reconcile} = require('../publish');
  const row = {id:'t', name:'[BUG] K – bug', project_Id:'p', parent_Id:'qc', is_Deleted:false,
    priority:2, created_By:{id:1}, assignTo:{id:2}, approverEntity:{user_Id:3}, content:toHtml(md)};
  let uploads = 0;
  const mutations = [];
  const reads = [];
  const api = taskOperations({origin, request:{post:async () => {
    uploads++;
    return response({json:[{file:{url:cdn}}]});
  }}, graphql:async (query, variables) => {
    if (query.includes('createTask')) { Object.assign(row, {name:variables.t.name, content:variables.t.content}); return {createTask:{id:'t'}}; }
    if (query.includes('setApproverUserOfTask')) return {setApproverUserOfTask:true};
    if (query.includes('updateTaskContent')) return {updateTaskContent:false};
    if (query.includes('updateAttachmentOfTask')) {
      mutations.push({query, variables});
      row.attachments = variables.add;
      return {updateAttachmentOfTask:contracts.updateAttachmentOfTask};
    }
    reads.push(query);
    return {getTaskById:row};
  }, fetchImage:async url => png(url === cdn ? bytes : 'different')});
  api.listChildren = () => [];
  const saves = [];
  const dest = {origin, projectId:'p', qcId:'qc', botId:'1', assigneeId:'2', approverId:'3'};
  const result = await publishOne(api, {dest, key:'K', title:'bug', runId:'r', action:'create',
    priority:2, content:md, matches:[], images:[{stepIndex:1, bytes}]}, {save:entry => saves.push(entry)});
  assert.equal(result.status,'logged');
  assert.equal(uploads, 1);
  assert.match(mutations[0].query, /updateAttachmentOfTask\(id:\$taskId,attachmentOfAdd:\$add,attachmentIdOfDelete:\[\]\)/);
  assert.match(mutations[0].query, /\[AttachmentOfTaskInput!\]/);
  assert.match(mutations[0].query, /\)\{id name\}/);
  assert.deepEqual(mutations[0].variables, {taskId:'t', add:[{name:'step-1.png', url:cdn, isConfig:false}]});
  assert.match(reads[0], /attachments\{name url\}/);
  assert.doesNotMatch(JSON.stringify(saves), /signature/);
  assert.equal((await reconcile(api, saves[1])).status,'logged');
  row.attachments = [{name:'step-1.png', url:cdn + 'wrong'}];
  const review = await reconcile(api, saves[1]);
  assert.equal(review.status,'needs_review');
  assert.equal(review.link,origin + '/task/me/t');
  assert.deepEqual(review.missingImages,[1]);
  assert.equal(mutations.length, 1);
});

test('production accepts only its verified CDN and retains size limits', async () => {
  let url = 'https://cdn-cf.hrws.cloud/o/test.png';
  const api = taskOperations({origin:'https://tasks.haraworks.vn', graphql:async () => ({}),
    request:{post:async () => response({json:[{file:{url}}]})}});
  assert.throws(() => api.checkImage(Buffer.alloc(15 * 1024 * 1024 + 1)), /15 MB/);
  assert.equal((await api.upload(bytes, 'step-1.png')).url, url);
  for (url of [cdn, 'https://cdn-cf.hrws.cloud.invalid/test.png', 'http://cdn-cf.hrws.cloud/test.png']) {
    await assert.rejects(api.upload(bytes, 'step-1.png'), /URL/);
  }
});

test('Task detail editor must match the exact title even if a list row matches', async t => {
  const browser = await require('playwright').chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const row = {id:'t',project_Id:'p',name:'Test log bug function',is_Deleted:false};
  const api = taskOperations({origin,request:{},graphql:async()=>({getTaskById:row})});
  await page.setContent('<textarea class="taskinfo__name--detail"></textarea>');
  await page.locator('textarea').fill(row.name);
  assert.equal(await api.taskVisible(page,'t'),true);
  await page.setContent('<div>Test log bug function</div><textarea class="taskinfo__name--detail">Other task</textarea>');
  assert.equal(await api.taskVisible(page,'t'),false);
});
