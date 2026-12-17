const test = require('node:test');
const assert = require('node:assert/strict');
const { readStoreEmployees, guardStore, STORE_GUARD_TTL, STORE_GUARD_VERSION } = require('../../../fixtures/depl/store-guard');

const aitest = n => Array.from({ length: n }, (_, i) => ({ id: 1000 + i, fullName: `Nguyễn Văn AI NV-${i + 1}` }));

// Server giả phân trang theo page/page_size; `override(page)` thay phản hồi một trang.
function server(employees, { total, override } = {}) {
  const calls = [];
  const fetchPage = async (page, size) => {
    calls.push(page);
    const replaced = override?.(page);
    if (replaced) return replaced;
    const data = { data: employees.slice((page - 1) * size, page * size), ...(total !== undefined && { total }) };
    return { status: 200, body: { data } };
  };
  return { fetchPage, calls };
}

function memoryState(initial = {}) {
  const store = { ...initial };
  return { store, get: key => store[key], set: (key, value) => (store[key] = value) };
}

test('DEPL store guard / người thứ 51 ngoài nhóm AITEST ở trang 2 bị chặn', async () => {
  const list = [...aitest(50), { id: 9, fullName: 'Trần Thị Thật' }];
  const { fetchPage, calls } = server(list);
  const read = await readStoreEmployees(fetchPage);
  assert.equal(read.complete, true);
  assert.equal(read.names.length, 51);
  assert.deepEqual(calls, [1, 2]);
  const state = memoryState();
  await assert.rejects(guardStore({ fetchPage, state, now: 1 }), /Trần Thị Thật/);
  assert.equal(state.store.storeGuard.ok, false);
  // Kết quả không đạt được giữ: lần sau trong 30 phút vẫn dừng mà không gọi API.
  await assert.rejects(guardStore({ fetchPage: () => assert.fail('no call'), state, now: 2 }), /lần trước không đạt/);
});

test('DEPL store guard / danh sách hợp lệ nhiều trang mới lưu kết quả đạt', async () => {
  for (const [count, total, pages] of [[53, undefined, 2], [100, undefined, 3], [100, 100, 2], [3, 3, 1]]) {
    const { fetchPage, calls } = server(aitest(count), { total });
    const state = memoryState();
    const result = await guardStore({ fetchPage, state, now: 10 });
    assert.deepEqual(result, { version: STORE_GUARD_VERSION, at: 10, ok: true, count, pages });
    assert.equal(calls.length, pages);
    await guardStore({ fetchPage: () => assert.fail('cached'), state, now: 10 + STORE_GUARD_TTL });
    assert.equal(calls.length, pages);
  }
});

test('DEPL store guard / trang lỗi hoặc không chứng minh được đầy đủ thì dừng và không lưu', async () => {
  const cases = [
    [{ override: p => p === 2 && { status: 500, body: null } }, /trang 2 lỗi \(500\)/],
    [{ override: p => p === 2 && { status: 200, body: { data: {} } } }, /trang 2 lỗi \(200\)/],
    [{ override: p => p === 2 && { status: 200, body: { data: { data: aitest(50) } } } }, /trang 2 lặp/],
    [{ total: 120 }, /đọc 70\/120/],
    [{ total: 70, override: p => p === 2 && { status: 200, body: { data: { data: aitest(70).slice(50), total: 71 } } } }, /tổng số đổi từ 70 thành 71/],
    [{ override: p => p === 2 && { status: 200, body: { data: { data: aitest(70).slice(50), total: 71 } } } }, /đọc 70\/71/],
  ];
  for (const [options, message] of cases) {
    const { fetchPage } = server(aitest(70), options);
    const state = memoryState();
    await assert.rejects(guardStore({ fetchPage, state, now: 1 }), message);
    assert.equal(state.store.storeGuard, undefined, String(message));
  }
  const endless = async page => ({ status: 200, body: { data: { data: aitest(50).map(e => ({ ...e, id: e.id + page * 100 })) } } });
  const state = memoryState();
  await assert.rejects(guardStore({ fetchPage: endless, state, now: 1, maxPages: 3 }), /quá 3 trang/);
  await assert.rejects(guardStore({ fetchPage: async () => { throw Error('login failed'); }, state, now: 1 }), /login failed/);
  await assert.rejects(guardStore({ fetchPage: server([]).fetchPage, state, now: 1 }), /danh sách rỗng/);
  assert.equal(state.store.storeGuard.ok, false);
  // Hết hạn 30 phút: đọc lại toàn bộ thay vì dùng kết quả cũ.
  const fresh = memoryState({ storeGuard: { version: STORE_GUARD_VERSION, at: 0, ok: true, count: 1 } });
  const { fetchPage, calls } = server(aitest(2));
  await guardStore({ fetchPage, state: fresh, now: STORE_GUARD_TTL + 1 });
  assert.deepEqual(calls, [1]);
});

test('DEPL store guard / cache cũ không version hoặc khác version phải đọc lại mọi trang', async () => {
  const now = 1_000_000;
  for (const old of [
    { at: now, ok: true, count: 50 },
    { version: 1, at: now, ok: true, count: 50 },
    { version: STORE_GUARD_VERSION, at: now + 60_000, ok: true, count: 50 },
    { version: STORE_GUARD_VERSION, ok: true, count: 50 },
    { at: now, ok: false, bad: ['cũ'] },
  ]) {
    const list = [...aitest(50), { id: 9, fullName: 'Trần Thị Thật' }];
    const { fetchPage, calls } = server(list);
    const state = memoryState({ storeGuard: old });
    await assert.rejects(guardStore({ fetchPage, state, now }), /Trần Thị Thật/, JSON.stringify(old));
    assert.deepEqual(calls, [1, 2]);
    assert.equal(state.store.storeGuard.version, STORE_GUARD_VERSION);
    assert.equal(state.store.storeGuard.ok, false);
  }
  const { fetchPage, calls } = server(aitest(60));
  const state = memoryState({ storeGuard: { at: now, ok: true, count: 50 } });
  assert.equal((await guardStore({ fetchPage, state, now })).count, 60);
  assert.deepEqual(calls, [1, 2]);
});
