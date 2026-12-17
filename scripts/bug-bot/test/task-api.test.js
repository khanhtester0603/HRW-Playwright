const test = require('node:test');
const assert = require('node:assert/strict');
const { createTaskApi } = require('../task-api');

const origin = 'https://tasks.zuizui.io';
test('missing verified operations cannot reach network', () => {
  assert.throws(() => createTaskApi({origin}), /chưa xác minh/i);
});
test('reject partial errors and disable HTTP retries and redirects', async () => {
  let calls = 0;
  const request = {async post(url, options) {
    calls++;
    assert.equal(url, origin + '/call/ta_api/graphql');
    assert.equal(options.maxRedirects, 0);
    assert.equal(options.maxRetries, 0);
    return {ok: () => true, json: async () => ({data:{id:1}, errors:[{message:'secret'}]})};
  }};
  const api = createTaskApi({origin,request}, ({graphql}) => ({read: () => graphql('query Test { id }', {})}));
  await assert.rejects(api.read(), /^Error: GraphQL/);
  assert.equal(calls,1);
});
test('errors never include raw transport diagnostics', async () => {
  for (const post of [async () => {throw Error('secret')}, async () => ({ok:()=>true,json:async()=>{throw Error('secret')}})]) {
    const api=createTaskApi({origin,request:{post}}, ({graphql}) => ({read:()=>graphql('query Test { id }',{})}));
    await assert.rejects(api.read(), /^Error: GraphQL thất bại\.$/);
  }
});

test('permission loss stops writes without exposing upstream messages', async () => {
  for (const status of [401,403,302,200]) {
    const request={post:async()=>({status:()=>status,ok:()=>status===200,
      json:async()=>({errors:[{message:'secret',extensions:{code:'FORBIDDEN'}}]})})};
    const api=createTaskApi({origin,request},({graphql})=>({read:()=>graphql('query Test { id }',{})}));
    await assert.rejects(api.read(), {code:'ACCESS_LOST',message:'GraphQL mất quyền truy cập.'});
  }
});
