// Bind only reviewed operation documents. Never accept queries from a report or CLI.
function createTaskApi({origin, request}, bindOperations) {
  if (!['https://tasks.zuizui.io', 'https://tasks.haraworks.vn'].includes(origin))
    throw new Error('Origin không hợp lệ.');
  if (!bindOperations)
    throw Object.assign(new Error('Chưa xác minh hợp đồng API Task trên staging. Chưa thể kết nối Task.'), {code:'UNVERIFIED_API'});
  const denied = () => Object.assign(new Error('GraphQL mất quyền truy cập.'), {code:'ACCESS_LOST'});
  async function send(query, variables) {
    const response = await request.post(origin + '/call/ta_api/graphql', {
      data: {query, variables}, maxRedirects: 0, maxRetries: 0, timeout: 30000,
    });
    const status = response.status?.();
    if ([401,403].includes(status) || (status >= 300 && status < 400)) throw denied();
    if (!response.ok()) throw new Error('GraphQL HTTP thất bại.');
    const result = await response.json();
    if (result?.errors?.some(e => ['UNAUTHENTICATED','FORBIDDEN'].includes(e.extensions?.code))) throw denied();
    if (!result?.data || result.errors?.length)
      throw new Error('GraphQL không trả kết quả đầy đủ.');
    return result.data;
  }
  async function graphql(query, variables) {
    try { return await send(query, variables); }
    catch (error) {
      if (error?.code === 'ACCESS_LOST') throw denied();
      throw new Error('GraphQL thất bại.');
    }
  }
  return bindOperations({graphql, origin, request});
}
module.exports = {createTaskApi};
