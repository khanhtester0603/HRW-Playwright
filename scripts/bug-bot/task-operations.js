// Operations verified on staging Test 3 (docs/superpowers/specs/2026-12-17-bot-log-bug-api.md, A01–A05).
// Queries are fixed here; values only enter through JSON.stringify or GraphQL variables.
const {createHash} = require('node:crypto')

const ORIGINS = ['https://tasks.zuizui.io', 'https://tasks.haraworks.vn']
const PRIORITY = Object.freeze({Critical:1, High:2, Major:3, Minor:4})
const FIELDS = 'id name parent_Id project_Id is_Deleted status active_Status priority content ' +
  'created_By{id} assignTo{id name} approverEntity{id user_Id} childs{totalCount}'
const MAX_IMAGE = 15 * 1024 * 1024
const CDN = new Map([
  ['https://tasks.zuizui.io', 'https://cdn-staging-cf.hrws.cloud'],
  ['https://tasks.haraworks.vn', 'https://cdn-cf.hrws.cloud'],
])
const ALT = /^bot-step-(\d+)-([0-9a-f]{64})$/
const DONE = 5

function check(ok, message = 'Dữ liệu Task thiếu hoặc không khớp.') {
  if (!ok) throw new Error(message)
}
function key(value) {
  check(typeof value === 'string' && /^[\w-]+$/.test(value))
  return JSON.stringify(value)
}
function user(value) {
  if (value == null) return null
  check(Number.isSafeInteger(value) && value > 0)
  return String(value)
}
function number(value) {
  const n = Number(value)
  check(typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(n) && n > 0)
  return n
}

const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
const IMAGE_LINE = /^!\[[^\]]*\]\(img\/[\w-]*-step-(\d+)\.png\)$/

// Text both sides compare after a round trip: no images, trimmed, no blank lines.
function canonical(markdown) {
  return String(markdown).split('\n').map(l => l.trim())
    .filter(l => l && !IMAGE_LINE.test(l)).join('\n')
}

// Markdown from report.md → HTML for the Task description. Images are placed where the
// report references them; only uploaded images (inline) are emitted.
function toHtml(markdown, inline = []) {
  const parts = []
  for (const raw of String(markdown).split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const image = IMAGE_LINE.exec(line)
    if (image) {
      const found = inline.find(i => i.stepIndex === Number(image[1]))
      if (found) parts.push('<p><img src="' + escape(found.url) + '" alt="bot-step-' +
        found.stepIndex + '-' + found.sha256 + '" style="max-width:100%;max-height:480px"></p>')
      continue
    }
    // report.js đặt mỗi ảnh trên một dòng riêng. Ảnh nằm trong câu sẽ bị ghi thành chữ và mất ảnh: từ chối.
    if (/!\[[^\]]*\]\([^)]*\)/.test(line)) throw new Error('Ảnh phải nằm trên dòng riêng trong mô tả.')
    const heading = /^###\s+(.+)$/.exec(line)
    parts.push(heading ? '<p><strong>' + escape(heading[1]) + '</strong></p>' : '<p>' + escape(line) + '</p>')
  }
  return parts.join('')
}

// HTML from Task → {text, images}. text equals canonical(markdown) for HTML made by toHtml.
function fromHtml(html) {
  const images = []
  const lines = []
  for (const [, body] of String(html || '').matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)) {
    const img = /^\s*<img\s+([^>]+)>\s*$/.exec(body)
    if (img) {
      const attrs = new Map()
      for (const [, key, value] of img[1].matchAll(/(?:^|\s)([\w-]+)="([^"]*)"/g)) {
        if (!attrs.has(key)) attrs.set(key, value)
      }
      const m = ALT.exec(attrs.get('alt'))
      if (m && attrs.has('src') && !attrs.has('srcset'))
        images.push({stepIndex:Number(m[1]), url:unescape(attrs.get('src'))})
      continue
    }
    const strong = /^\s*<strong>([\s\S]*)<\/strong>\s*$/.exec(body)
    const text = unescape((strong ? strong[1] : body).replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).trim()
    if (text) lines.push(strong ? '### ' + text : text)
  }
  return {text:lines.join('\n'), images}
}

function task(row) {
  check(row?.id && row.project_Id && typeof row.name === 'string' && typeof row.is_Deleted === 'boolean')
  const {text, images} = fromHtml(row.content)
  return {id:row.id, name:row.name, parentId:row.parent_Id || null, projectId:row.project_Id,
    deleted:row.is_Deleted, status:row.status, active:row.active_Status,
    closed:row.active_Status === false || row.status === DONE ? true :
      row.active_Status === true && [0,1,2].includes(row.status) ? false : undefined,
    priority:row.priority, content:text, images,
    creatorId:user(row.created_By?.id), assignToId:user(row.assignTo?.id),
    assignToName:typeof row.assignTo?.name === 'string' ? row.assignTo.name : undefined,
    approverId:user(row.approverEntity?.user_Id), childCount:row.childs?.totalCount}
}

function trustedImage(origin, url) {
  if (typeof url !== 'string') return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.origin === CDN.get(origin) && !parsed.username && !parsed.password
  } catch { return false }
}

// Use an isolated HTTP client so Task credentials never accompany CDN reads.
async function imageDigest(fetchImage, url) {
  try {
    const response = await fetchImage(url, {credentials:'omit', redirect:'error', signal:AbortSignal.timeout(15000)})
    if (response.status !== 200 || !/^image\/png(?:;|$)/i.test(response.headers.get('content-type')) ||
        Number(response.headers.get('content-length')) > MAX_IMAGE) {
      await response.body?.cancel()
      return
    }
    const hash = createHash('sha256')
    let size = 0
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > MAX_IMAGE) return
      hash.update(chunk)
    }
    if (size) return hash.digest('hex')
  } catch { /* Unavailable image. Never log a signed URL or fetch error. */ }
}

function taskOperations({origin, graphql, request, fetchImage = fetch}) {
  check(ORIGINS.includes(origin), 'Origin không hợp lệ.')
  const uploaded = new Map()

  // A01: server embeds document.user = {Id, OrgId, ...} in the Task app HTML. 302 → login means expired.
  async function identity() {
    const response = await request.get(origin + '/task/me', {maxRedirects:0, timeout:30000})
    const status = response.status()
    if (status === 401 || status === 302) return null
    check(response.ok())
    const html = await response.text()
    const marker = /\bdocument\.user\s*=\s*(?=\{)/.exec(html)
    check(marker, 'Không xác minh được danh tính Task.')
    const start = marker.index + marker[0].length
    let depth = 0, end = start, quoted = false
    for (; end < html.length; end++) {
      const c = html[end]
      if (quoted && c === '\\') { end++; continue }
      if (c === '"') quoted = !quoted
      if (quoted) continue
      if (c === '{') depth++
      else if (c === '}' && --depth === 0) break
    }
    const data = JSON.parse(html.slice(start, end + 1))
    return {userId:user(data.Id), orgId:user(data.OrgId)}
  }

  async function readTask(id, expectedImages = []) {
    const attachments = expectedImages.length ? ' attachments{name url}' : ''
    const data = await graphql('query{getTaskById(id:' + key(id) + '){' + FIELDS + attachments + '}}', {})
    const row = data.getTaskById
    check(row?.id === id)
    const current = task(row)
    const verified = []
    for (const {stepIndex, sha256} of expectedImages) {
      const inline = current.images.find(image => image.stepIndex === stepIndex)
      const file = row.attachments?.find(file => file.name === 'step-' + stepIndex + '.png')
      for (const url of new Set([inline?.url, file?.url])) {
        if (trustedImage(origin, url) && await imageDigest(fetchImage, url) === sha256) {
          verified.push({stepIndex, sha256})
          break
        }
      }
    }
    return {...current, images:verified}
  }

  async function listMembers(projectId) {
    const {project} = await graphql('query{project(id:' + key(projectId) + '){id member_Ids members_Count}}', {})
    check(project?.id === projectId && Array.isArray(project.member_Ids) &&
      project.member_Ids.length === project.members_Count && new Set(project.member_Ids).size === project.members_Count)
    return project.member_Ids.map(value => ({id:user(value)}))
  }

  // is_get_all:true also returns closed children (A02). Deleted children are not returned.
  async function listChildren(parentId) {
    const parent = await readTask(parentId)
    const {getSubTaskById:rows} = await graphql('query{getSubTaskById(id:' + key(parentId) + ',is_get_all:true){' + FIELDS + '}}', {})
    check(Array.isArray(rows) && rows.length === parent.childCount && new Set(rows.map(r => r.id)).size === rows.length)
    return rows.map(row => {
      check(row.parent_Id === parentId && row.project_Id === parent.projectId)
      return {...task(row), images:[]}
    })
  }

  // Panel view /task/me/<id>: title shown and no "no access" page.
  async function taskVisible(page, id) {
    const current = await readTask(id)
    if (!current.name) return false
    if (await page.getByText('Bạn không có quyền truy cập').count()) return false
    const title = page.getByText(current.name, {exact:true})
    const editor = page.locator('textarea.taskinfo__name--detail:visible')
    await editor.or(title).first().waitFor({state:'visible', timeout:20000}).catch(() => {})
    if (await page.getByText('Bạn không có quyền truy cập').count()) return false
    if (await editor.count()) return await editor.count() === 1 && (await editor.inputValue()).trim() === current.name.trim()
    return await title.count() > 0 && await title.first().isVisible()
  }

  async function createTask(expected) {
    const {createTask:row} = await graphql('mutation($t:TaskInput!){createTask(task:$t){id}}', {t:{
      parent_Id:expected.parentId, project_Id:expected.projectId, name:expected.name,
      content:toHtml(expected.content), assignTo_Id:number(expected.assignToId),
      priority:expected.priority, type:0, status:0, active_Status:true,
      // Panel "Công việc con" (is_get_all:false) hides children whose is_Draft is null.
      is_Draft:false}})
    check(row?.id)
    return {id:row.id}
  }

  async function setApproverUserOfTask(id, approverId) {
    const data = await graphql('mutation{setApproverUserOfTask(id:' + key(id) + ',approverId:' + number(approverId) + ')}', {})
    return data.setApproverUserOfTask === true ? {ok:true} : false
  }

  // A04: POST <origin>/file/upload_multi, multipart field "files". Limit between 15 and 30 MB.
  function checkImage(bytes) {
    check(CDN.has(origin), 'Chưa xác minh CDN của môi trường Task.')
    check(Buffer.isBuffer(bytes) && bytes.length <= MAX_IMAGE, 'Ảnh vượt 15 MB.')
  }
  async function upload(bytes, name) {
    checkImage(bytes)
    check(/^[\w.-]+\.png$/.test(name))
    const response = await request.post(origin + '/file/upload_multi', {
      multipart:{files:{name, mimeType:'image/png', buffer:bytes}}, maxRedirects:0, maxRetries:0, timeout:60000})
    const status = response.status()
    if ([401, 403].includes(status) || (status >= 300 && status < 400))
      throw Object.assign(new Error('Mất quyền truy cập.'), {code:'ACCESS_LOST'})
    check(response.ok(), 'Upload thất bại.')
    const url = (await response.json())?.[0]?.file?.url
    check(trustedImage(origin, url), 'Upload không trả URL hợp lệ.')
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    uploaded.set(url, sha256)
    return {id:url, url, sha256}
  }

  async function updateContent(id, content, inline) {
    const images = inline.map(({stepIndex, id:url}) => {
      check(uploaded.has(url))
      return {stepIndex, url, sha256:uploaded.get(url)}
    })
    const data = await graphql('mutation($id:String!,$content:String){updateTaskContent(id:$id,content:$content)}',
      {id, content:toHtml(content, images)})
    return data.updateTaskContent === true ? {ok:true} : false
  }

  async function attach(taskId, bytes, name, file) {
    file ??= await upload(bytes, name)
    check(uploaded.has(file.url))
    const data = await graphql('mutation($taskId:String!,$add:[AttachmentOfTaskInput!]){updateAttachmentOfTask(id:$taskId,attachmentOfAdd:$add,attachmentIdOfDelete:[]){id name}}',
      {taskId, add:[{name, url:file.url, isConfig:false}]})
    return Array.isArray(data.updateAttachmentOfTask) &&
      data.updateAttachmentOfTask.some(item => item?.id && item.name === name) ? {ok:true} : false
  }

  async function deleteTask(id) {
    const data = await graphql('mutation{deleteTask(id:' + key(id) + ',reason:null,noteReason:"")}', {})
    return data.deleteTask === true ? {ok:true} : false
  }

  return {priorityMap:PRIORITY, identity, readTask, listMembers, listChildren, taskVisible,
    createTask, setApproverUserOfTask, checkImage, upload, updateContent, attach, deleteTask}
}

module.exports = {taskOperations, toHtml, fromHtml, canonical, PRIORITY}
