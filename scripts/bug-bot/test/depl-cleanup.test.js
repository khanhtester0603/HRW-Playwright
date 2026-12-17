const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DEPL_RUN ||= 'QA1';
const { deployApi, isRunName, runNamePattern } = require('../../../fixtures/depl/depl-api');
const { cleanStatePrograms, sweepRun, cleanOldRuns } = require('../../../fixtures/depl/depl-cleanup');

// API giả: danh sách theo tên (server lọc lỏng), getbyid có thể trả tên khác danh sách (đổi tên sau truy vấn).
// `fail(method, url)` trả phản hồi thay thế (ví dụ 503) cho một request; `keep` là các id xoá "thành công" mà vẫn còn.
// `deleteReply`: server vẫn xoá thật (đọc lại trả null) nhưng DELETE trả phản hồi này.
function fakeServer({ listed = [], current = {}, fail = () => null, keep = [], deleteReply } = {}) {
  const deleted = [];
  const response = (status, body) => ({ status: () => status, ok: () => status >= 200 && status < 300,
    text: async () => typeof body === 'string' ? body : JSON.stringify(body) });
  const request = {
    get: async url => {
      const replaced = fail('GET', url);
      if (replaced) return response(...replaced);
      const id = /getbyid\?id=([^&]+)/.exec(url)?.[1];
      if (id) {
        const key = decodeURIComponent(id);
        const name = key in current ? current[key] : listed.find(p => p.id === key)?.name;
        const gone = name === undefined || (deleted.includes(key) && !keep.includes(key));
        return response(200, { data: gone ? null : { id: key, name, status: 0 } });
      }
      if (/pagingsetting/.test(url)) return response(200, { data: listed.filter(p => !deleted.includes(p.id) || keep.includes(p.id)) });
      throw Error('Unexpected GET ' + url);
    },
    delete: async url => {
      const id = decodeURIComponent(/id=([^&]+)/.exec(url)[1]);
      const replaced = fail('DELETE', url);
      if (replaced) return response(...replaced);
      deleted.push(id);
      return response(...(deleteReply || [200, { data: true }]));
    },
  };
  return { api: deployApi(request), deleted };
}

test('DEPL cleanup / tên lượt khớp đầy đủ mã lượt kèm dấu cách', () => {
  assert.ok(isRunName('AITEST DEPL QA1', 'QA1'));
  assert.ok(isRunName('AITEST DEPL QA1 B02', 'QA1'));
  for (const name of ['AITEST DEPL QA12', 'AITEST DEPL QA12 B02', 'AITEST DEPL QA1-B02', 'AITEST DEPL QA1\tB02', 'x AITEST DEPL QA1 B02', '', null]) {
    assert.equal(isRunName(name, 'QA1'), false, String(name));
  }
  for (const run of ['', undefined, 'QA 1']) assert.equal(isRunName('AITEST DEPL QA 1 B02', run), false);
  const pattern = runNamePattern('QA1');
  assert.match('Chờ duyệt AITEST DEPL QA1 B02', pattern);
  assert.match('AITEST DEPL QA1\nNháp', pattern);
  assert.match('… AITEST DEPL QA1', pattern);
  assert.match('AITEST DEPL QA1… (Nháp)', pattern);
  assert.match('AITEST DEPL QA1, B02', pattern);
  assert.doesNotMatch('AITEST DEPL QA1-B02', pattern);
  assert.doesNotMatch('AITEST DEPL QA1ạ', pattern);
  assert.doesNotMatch('AITEST DEPL QA12 B02', pattern);
  assert.doesNotMatch('AITEST DEPL 202612170101 B02', runNamePattern('2026121701'));
  assert.match('AITEST DEPL a.b+c x', runNamePattern('a.b+c'));
  assert.doesNotMatch('AITEST DEPL aXb x', runNamePattern('a.b'));
});

test('DEPL cleanup / quét QA1 không đụng QA12', async () => {
  const listed = [
    { id: 'a', name: 'AITEST DEPL QA1 B02' },
    { id: 'b', name: 'AITEST DEPL QA12 B02' },
    { id: 'c', name: 'AITEST DEPL QA1' },
    { id: 'd', name: 'Chương trình thật có chữ AITEST DEPL QA1' },
  ];
  const { api, deleted } = fakeServer({ listed });
  const own = await api.runPrograms('QA1', 200);
  assert.deepEqual(own.map(p => p.id), ['a', 'c']);
  for (const p of own) await api.remove(p.id, { run: 'QA1' });
  assert.deepEqual(deleted, ['a', 'c']);
  assert.deepEqual((await api.runPrograms('QA12')).map(p => p.id), ['b']);
});

test('DEPL cleanup / đọc lại tên trước khi xoá, từ chối khi tên đã đổi sang lượt khác', async () => {
  const { api, deleted } = fakeServer({
    listed: [{ id: 'a', name: 'AITEST DEPL QA1 B02' }, { id: 'u', name: '' }, { id: 'x', name: 'AITEST DEPL QA1 B03' }],
    current: { a: 'AITEST DEPL QA12 B02', x: 'Chương trình thật' },
  });
  const [a, x] = await api.runPrograms('QA1');
  await assert.rejects(api.remove(a.id, { run: 'QA1' }), /không thuộc lượt QA1: a "AITEST DEPL QA12 B02"/);
  await assert.rejects(api.remove(x.id, { run: 'QA1' }), /không thuộc lượt QA1/);
  await assert.rejects(api.remove(x.id), /không thuộc DEPL/);
  assert.deepEqual(deleted, []);
  // Nháp không tên giữ quy tắc riêng: chỉ xoá khi được phép rõ ràng.
  await assert.rejects(api.remove('u', { run: 'QA1' }), /không thuộc lượt QA1/);
  await api.remove('u', { run: 'QA1', allowUnnamed: true });
  assert.deepEqual(deleted, ['u']);
  assert.equal((await api.remove('missing', { run: 'QA1' })).skipped, 'không còn trên server');
});

test('DEPL cleanup / dọn lượt cũ theo mã 12 chữ số vẫn dùng quy tắc riêng và đọc lại tên', async () => {
  const { api, deleted } = fakeServer({
    listed: [{ id: 'o', name: 'AITEST DEPL 202612010000 B02' }],
    current: { o: 'AITEST DEPL 2026120100001 B02' },
  });
  await assert.rejects(api.remove('o', { run: '202612010000' }), /không thuộc lượt 202612010000/);
  assert.deepEqual(deleted, []);
});

const BAD = [[503, { message: 'error' }], [500, 'Internal'], [200, '<html>login</html>'], [200, { message: 'error' }],
  [200, { error: 'denied', data: [] }], [200, { success: false, data: [] }], [302, '']];

test('DEPL cleanup / danh sách và getbyid lỗi hoặc không xác định thì ném, không coi là rỗng', async () => {
  for (const bad of BAD) {
    const { api, deleted } = fakeServer({ listed: [{ id: 'a', name: 'AITEST DEPL QA1 B02' }], fail: m => m === 'GET' && bad });
    const label = JSON.stringify(bad);
    await assert.rejects(api.runPrograms('QA1'), /Dừng: checklist\/pagingsetting trả phản hồi lỗi/, label);
    await assert.rejects(api.paging('AITEST DEPL '), /Dừng/, label);
    await assert.rejects(api.exists('a'), /Dừng: checklist\/getbyid a/, label);
    await assert.rejects(api.remove('a', { run: 'QA1' }), /Dừng/, label);
    assert.deepEqual(deleted, [], label);
  }
  const { api } = fakeServer({ fail: (m, url) => /pagingsetting/.test(url) && [200, { data: { items: [] } }] });
  await assert.rejects(api.runPrograms('QA1'), /không trả danh sách/);
  assert.deepEqual(await fakeServer().api.runPrograms('QA1'), []);
  assert.equal(await fakeServer().api.exists('x'), false);
});

test('DEPL cleanup / xoá lỗi hoặc chưa xác nhận thì ném, chỉ ghi cleaned sau khi xác nhận', async () => {
  const listed = [{ id: 'a', name: 'AITEST DEPL QA1 B02' }, { id: 'b', name: 'AITEST DEPL QA1 B03' },
    { id: 'c', name: 'AITEST DEPL QA1 B04' }, { id: 'd', name: 'AITEST DEPL QA1 B05' }, { id: 'u', name: '' }];
  let confirmRead = 0;
  const { api, deleted } = fakeServer({ listed, keep: ['b'], fail: (m, url) =>
    (m === 'DELETE' && /id=a\b/.test(url) && [503, { message: 'error' }]) ||
    (m === 'GET' && /getbyid\?id=c$/.test(url) && ++confirmRead === 2 && [503, { message: 'error' }]) ||
    (m === 'DELETE' && /id=d\b/.test(url) && [200, { isSuccess: false, data: null }]) });
  await assert.rejects(api.remove('a', { run: 'QA1' }), /checklist\/delete a lỗi hoặc không xác định \(503/);
  await assert.rejects(api.remove('b', { run: 'QA1' }), /vẫn còn/);
  await assert.rejects(api.remove('c', { run: 'QA1' }), /getbyid c trả phản hồi lỗi/);
  await assert.rejects(api.remove('d', { run: 'QA1' }), /checklist\/delete d lỗi/);

  const marks = [];
  const addProgram = entry => marks.push(entry);
  const programs = [...listed.map(p => ({ ...p })), { id: 'e', name: 'AITEST DEPL QA1 gone' }, { id: 'done', cleaned: true }];
  // Lần dọn: a, d vẫn lỗi xoá; b xoá xong vẫn còn; u không tên không được phép. c đã xoá ở lần trên (đọc xác nhận lỗi),
  // nay server xác nhận không còn nên mới ghi cleaned; e không còn trên server.
  const { failed, log } = await cleanStatePrograms({ api, programs, run: 'QA1', addProgram });
  assert.deepEqual(failed, ['a', 'b', 'd', 'u']);
  assert.deepEqual(marks.filter(m => m.cleaned).map(m => m.id), ['c', 'e']);
  assert.deepEqual(marks.filter(m => m.cleaned === false).map(m => m.id), ['a', 'b', 'd', 'u']);
  assert.equal(log.length, 6);
  assert.ok(!deleted.includes('u'));
});

test('DEPL cleanup / quét sót và dọn lượt cũ dừng khi phản hồi lỗi, không ghi cleaned', async () => {
  for (const run of [
    { listed: [{ id: 'a', name: 'AITEST DEPL QA1 B02' }], fail: (m, url) => /pagingsetting/.test(url) && [503, { message: 'error' }] },
    { listed: [{ id: 'a', name: 'AITEST DEPL QA1 B02' }], fail: m => m === 'DELETE' && [503, { message: 'error' }] },
    { listed: [{ id: 'a', name: 'AITEST DEPL QA1 B02' }], keep: ['a'] },
  ]) {
    const marks = [];
    await assert.rejects(sweepRun({ api: fakeServer(run).api, run: 'QA1', addProgram: e => marks.push(e) }), /Dừng/);
    assert.deepEqual(marks, []);
  }
  const now = Date.UTC(2026, 11, 17);
  const old = [{ id: 'o', name: 'AITEST DEPL 202612010000 B02' }, { id: 'n', name: 'AITEST DEPL 202612170000 B02' }];
  for (const options of [{ fail: (m, url) => /pagingsetting/.test(url) && [503, { message: 'error' }] },
    { fail: m => m === 'DELETE' && [503, { message: 'error' }] }, { keep: ['o'] }]) {
    const marks = [];
    await assert.rejects(cleanOldRuns({ api: fakeServer({ listed: old, ...options }).api, run: 'QA1', now, addProgram: e => marks.push(e) }), /Dừng/);
    assert.deepEqual(marks, []);
  }
  const ok = fakeServer({ listed: old });
  const marks = [];
  const notes = await cleanOldRuns({ api: ok.api, run: 'QA1', now, addProgram: e => marks.push(e) });
  assert.deepEqual(ok.deleted, ['o']);
  assert.deepEqual(marks.map(m => [m.id, m.cleaned]), [['o', true]]);
  assert.equal(notes.length, 1);
  const sweep = fakeServer({ listed: [{ id: 'a', name: 'AITEST DEPL QA1 B02' }, { id: 'b', name: 'AITEST DEPL QA12 B02' }] });
  const swept = [];
  await sweepRun({ api: sweep.api, run: 'QA1', addProgram: e => swept.push(e) });
  assert.deepEqual(sweep.deleted, ['a']);
  assert.deepEqual(swept.map(m => [m.id, m.cleaned]), [['a', true]]);
});

test('DEPL cleanup / DELETE lỗi hoặc không xác định bị từ chối dù đọc lại trả null', async () => {
  const listed = [{ id: 'a', name: 'AITEST DEPL QA1 B02' }];
  for (const reply of [[200, false], [200, '<html><body>Đăng nhập</body></html>'], [200, { message: 'error' }],
    [200, ''], [204, ''], [200, {}], [200, { data: null }], [200, { data: 'ok' }], [200, []], [200, 'null'],
    [200, { data: true, error: 'x' }], [200, { success: true, isSuccess: false }], [500, { data: true }], [302, { data: true }]]) {
    const label = JSON.stringify(reply);
    const server = fakeServer({ listed, deleteReply: reply });
    assert.equal(await server.api.exists('a'), true, label);
    await assert.rejects(server.api.remove('a', { run: 'QA1' }), /checklist\/delete a lỗi hoặc không xác định/, label);
    // Server đã xoá thật: đọc lại trả null, nhưng kết quả DELETE không rõ nên không được xác nhận.
    assert.equal(await server.api.exists('a'), false, label);
    const marks = [];
    const { failed } = await cleanStatePrograms({ api: fakeServer({ listed, deleteReply: reply }).api,
      programs: [{ id: 'a', name: 'AITEST DEPL QA1 B02' }], run: 'QA1', addProgram: e => marks.push(e) });
    assert.deepEqual(failed, ['a'], label);
    assert.deepEqual(marks, [{ id: 'a', cleaned: false }], label);
    await assert.rejects(sweepRun({ api: fakeServer({ listed, deleteReply: reply }).api, run: 'QA1', addProgram: e => marks.push(e) }), /Dừng/, label);
    assert.equal(marks.length, 1, label);
  }
  for (const reply of [[200, { data: true }], [200, { success: true }], [200, { isSuccess: true, data: null }]]) {
    const label = JSON.stringify(reply);
    const server = fakeServer({ listed, deleteReply: reply });
    const r = await server.api.remove('a', { run: 'QA1' });
    assert.equal(r.confirmed, true, label);
    assert.deepEqual(server.deleted, ['a'], label);
    // Thành công theo hợp đồng nhưng đọc lại vẫn còn: không xác nhận.
    const kept = fakeServer({ listed, deleteReply: reply, keep: ['a'] });
    await assert.rejects(kept.api.remove('a', { run: 'QA1' }), /vẫn còn/, label);
  }
});
