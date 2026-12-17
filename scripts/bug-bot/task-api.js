// Bind only reviewed operation documents. Never accept queries from a report or CLI.
function createTaskApi({origin, request}, bindOperations) {
  if (!['https://tasks.zuizui.io', 'https://tasks.haraworks.vn'].includes(origin))
    throw new Error('Origin không hợp lệ.');
  if (!bindOperations)
    throw new Error('Chưa xác minh hợp đồng API Task trên staging. Chưa thể kết nối Task.');
  async function send(query, variables) {
    const response = await request.post(origin + '/call/ta_api/graphql', {
      data: {query, variables}, maxRedirects: 0, maxRetries: 0, timeout: 30000,
    });
    if (!response.ok()) throw new Error('GraphQL HTTP thất bại.');
    const result = await response.json();
    if (!result?.data || result.errors?.length)
      throw new Error('GraphQL không trả kết quả đầy đủ.');
    return result.data;
  }
  async function graphql(query, variables) {
    try { return await send(query, variables); }
    catch { throw new Error("GraphQL thất bại."); }
  }
  return bindOperations({graphql, origin, request});
}
module.exports = {createTaskApi};
