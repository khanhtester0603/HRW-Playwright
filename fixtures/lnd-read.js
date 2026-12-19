// Chỉ quan sát phản hồi do chính giao diện LnD yêu cầu.
async function readData(page, endpoint, action, matches = () => true) {
  const [response] = await Promise.all([
    page.waitForResponse(r => {
      const url = new URL(r.url());
      return r.request().method() === 'GET' && url.pathname.endsWith('/lnd/' + endpoint)
        && matches(url.searchParams);
    }, { timeout: 20_000 }),
    action?.(),
  ]);
  if (!response.ok()) throw new Error(`${endpoint}: HTTP ${response.status()}`);
  const { data } = await response.json();
  if (data == null) throw new Error(`${endpoint}: thiếu data`);
  return data;
}

// isSubjectNewer trong danh sách có thể là false cả khi môn đã có phiên bản mới.
function olderTurn(turns, published) {
  const latest = new Map(published.map(v => [v.parentId, v.id]));
  return turns.filter(t => t.totalLesson > 0 && t.subjectId && latest.has(t.parentSubjectId)
    && latest.get(t.parentSubjectId) !== t.subjectId)
    .sort((a, b) => b.totalLesson - a.totalLesson)[0];
}

module.exports = { readData, olderTurn };
