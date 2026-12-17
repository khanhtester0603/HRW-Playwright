function plainTitle(key, title) {
  const text = String(title).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).trim()
  const prefix = text.split(/\s+/)[0].replace(/:$/, '')
  const code = prefix.replaceAll('/', '-').toUpperCase()
  const matches = code === key ||
    (key.startsWith('AUTO-') && /^(?:(?:DEPL|ANN|SHIFT|LND)-[A-Z]+-?\d+[A-Z]?|(?:SM|W)-\d+)$/.test(code)) || (key.startsWith('LND-') && code === key.slice(4)) ||
    (code === 'SHIFT-R05' && key.startsWith(code + '-'))
  if (!matches) return text
  return text.slice(prefix.length).replace(/^\s*(?:[·–—:-]\s*)?/, '') || 'Lỗi khi thực hiện kiểm thử'
}

function taskName({key, title, action}) {
  return '[BUG] ' + plainTitle(key, title) + (action === 'recur' ? ' (tái phát)' : '')
}

function withCase(key, content) {
  const marker = 'Mã test case: ' + key
  const heading = '### Mô tả lỗi\n'
  if (!content.startsWith(heading)) return marker + '\n' + content
  const body = content.slice(heading.length).trimStart()
  const first = body.split('\n', 1)[0]
  const description = first.startsWith(key + ' ') ? body.slice(key.length + 1) : body
  return heading + marker + '\n' + description
}

function matchesCase(task, key) {
  if (!task.name.startsWith('[BUG] ')) return false
  const marker = /^(?:### Mô tả lỗi\n)?Mã test case: ([\w.-]+)(?:\n|$)/.exec(task.content || '')
  return marker ? marker[1] === key : task.name.startsWith('[BUG] ' + key + ' – ')
}

module.exports = {plainTitle, taskName, withCase, matchesCase}
