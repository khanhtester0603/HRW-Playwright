const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DEPL_RUN ||= 'QA1';
const { deployApi, isRunName, runNamePattern } = require('../../../fixtures/depl/depl-api');

// API giả: danh sách theo tên (server lọc lỏng), getbyid có thể trả tên khác danh sách (đổi tên sau truy vấn).
function fakeServer({ listed = [], current = {} } = {}) {
  const deleted = [];
  const response = (status, body) => ({ status: () => status, ok: () => status < 400, text: async () => JSON.stringify(body) });
  const request = {
    get: async url => {
      const id = /getbyid\?id=([^&]+)/.exec(url)?.[1];
      if (id) {
        const name = decodeURIComponent(id) in current ? current[decodeURIComponent(id)] : listed.find(p => p.id === decodeURIComponent(id))?.name;
        return response(200, { data: name === undefined ? null : { id, name, status: 0 } });
      }
      if (/pagingsetting/.test(url)) return response(200, { data: listed });
      throw Error('Unexpected GET ' + url);
    },
    delete: async url => { deleted.push(decodeURIComponent(/id=([^&]+)/.exec(url)[1])); return response(200, { data: true }); },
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
