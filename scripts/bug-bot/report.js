const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { parseArgs } = require('node:util');
const { sanitize } = require('./sanitize');
const { readRun, captureReason, formatEvidence } = require('./results');

const line = text => sanitize(String(text || '')).replace(/[\r\n]/g, ' ');
const check = condition => { if (!condition) throw new Error('Report, bug-key hoặc ảnh không hợp lệ'); };
const optional = file => fs.readFile(file, 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
async function atomic(file, bytes, guard) {
  const temp = file + '.' + randomUUID();
  try {
    await fs.writeFile(temp, bytes, {flag:'wx', mode:0o600});
    if (guard) check(await optional(file) === guard.previous);
    await fs.rename(temp, file);
  } finally { await fs.rm(temp, {force:true}); }
}

// QC có thể gõ ảnh trong câu ("Evidence ![](img/BUG-01-step-1.png)"). Task chỉ chèn
// ảnh đứng riêng một dòng, nên tách từng ảnh ra dòng riêng trước khi lập kế hoạch.
const IMAGE_REF = /(!\[[^\]]*\]\([^)]*\))/;
function splitImages(body) {
  return body.split('\n').flatMap(row => {
    // Odd indexes are image references, even indexes the text around them.
    const parts = row.split(IMAGE_REF);
    if (parts.length === 1 || (parts.length === 3 && !parts[0].trim() && !parts[2].trim())) return [row];
    const indent = /^\s*/.exec(row)[0];
    return parts.flatMap((part, i) => i % 2 ? ['   ' + part] : part.trim() ? [indent + part.trim()] : []);
  }).join('\n');
}

const sections = ['Mô tả lỗi','URL','Các bước tái hiện lỗi','Kết quả mong đợi','Kết quả thực tế','Data test']
  .map(title => '### ' + title);
function sourceHeader({project,runId,startTime,stats}) {
  return ['# Báo cáo lỗi', 'Môi trường / project: ' + line(project), 'Run: ' + runId,
    'Thời gian: ' + line(startTime), 'Pass: ' + stats.passed + ' · Fail: ' + stats.failed];
}

function summarize(reasons, images) {
  const available = images.length;
  if (!reasons?.length) return {status:'unknown',available,required:null,missing:[]};
  const selected = new Set(images.map(image => image.stepIndex));
  const missing = [];
  reasons.forEach((reason,index) => {
    const stepIndex = index + 1;
    if (!selected.has(stepIndex)) missing.push({stepIndex,reason:reason === null ? 'removed' : captureReason(reason)});
  });
  const status = !missing.length ? 'complete' : available ? 'partial' : 'missing';
  return {status,available,required:reasons.length,missing};
}

async function writeReport(run, root = '.bug-reports') {
  const {runId, project, sourceId, startTime, stats, flaky = []} = run;
  check(/^[\w-]+$/.test(runId));
  const dir = path.resolve(root, runId);
  const img = path.join(dir, 'img');
  const manifest = path.join(dir, 'manifest.json');
  const file = path.join(dir, 'report.md');
  await fs.mkdir(dir, {recursive:true, mode:0o700});
  check((await fs.lstat(dir)).isDirectory());
  await fs.mkdir(img, {recursive:true, mode:0o700});
  check((await fs.lstat(img)).isDirectory());
  const pending = manifest + '.pending';
  let old = await optional(manifest);
  const previous = await optional(file);
  // Publish Markdown first. After interruption, commit the staged manifest only
  // if the current document already contains its complete set of bug keys.
  const staged = await optional(pending);
  if (staged !== undefined) {
    const next = JSON.parse(staged);
    check(next.sourceId === sourceId && next.runId === runId && next.project === project && next.startTime === startTime);
    if (previous !== undefined) {
      let complete = true;
      try { parse(previous,next); }
      catch {
        check(old !== undefined);
        parse(previous,JSON.parse(old));
        complete = false;
      }
      if (complete) {
        await fs.rename(pending,manifest);
        old = staged;
      }
    }
    await fs.rm(pending,{force:true});
  }
  check((old === undefined) === (previous === undefined));
  const meta = old === undefined ? {runId,project,sourceId,startTime,stats,flaky,bugs:[]} : JSON.parse(old);
  check(meta.sourceId === sourceId && meta.runId === runId && meta.project === project && meta.startTime === startTime);
  const parsed = previous === undefined ? null : parse(previous, meta);
  const seen = new Set();
  const additions = [];
  for (const bug of run.bugs) {
    check(/^[A-Z0-9][A-Za-z0-9._-]*$/.test(bug.key) && !seen.has(bug.key));
    seen.add(bug.key);
    const existing = meta.bugs.find(b => b.key === bug.key);
    if (existing) {
      check(existing.testId === bug.testId);
      continue;
    }
    const id = 'BUG-' + String(meta.bugs.length + 1).padStart(2,'0');
    const images = [];
    let content = bug.content;
    for (const image of bug.images || []) {
      const {stepIndex} = image;
      check(Number.isSafeInteger(stepIndex) && stepIndex > 0);
      const relative = 'img/' + id + '-step-' + stepIndex + '.png';
      await atomic(path.join(dir,relative), await fs.readFile(image.path));
      images.push({stepIndex,path:relative});
      const section = content.indexOf('### Các bước tái hiện lỗi');
      check(section >= 0);
      content = content.slice(0,section) + content.slice(section).replace(
        new RegExp('^' + stepIndex + '\\..*$', 'm'), step => step + '\n   ![](' + relative + ')');
    }
    const reasons = bug.steps?.map(step => step.missingReason || null);
    meta.bugs.push({id,key:bug.key,testId:bug.testId,images,reasons});
    additions.push(['## [ ] ' + id + ' · ' + bug.key + ' · ' + line(bug.title),
      '<!-- bug-key: ' + bug.key + ' -->','Mức độ nghiêm trọng: ' + line(bug.severity),
      ...(reasons ? ['Ảnh: ' + formatEvidence(summarize(reasons,images))] : []),
      '',content,'','Trạng thái log: chưa log',''].join('\n'));
  }
  if (previous !== undefined && !additions.length) return file;
  const header = sourceHeader(meta).join('\n') + '\n';
  const footer = ['## Flaky', ...flaky.map(title => '- ' + line(title)), ''].join('\n');
  let report;
  if (parsed) {
    const newline = previous.includes('\r\n') ? '\r\n' : '\n';
    parsed.lines.splice(parsed.footer,0,...additions.join('\n').split('\n'));
    report = parsed.lines.join(newline);
  } else {
    report = [header,...additions,footer].join('\n');
  }
  parse(report,meta);
  await atomic(pending,JSON.stringify(meta,null,2));
  await atomic(file,report,{previous});
  await fs.rename(pending,manifest);
  return file;
}

// Preserve source line numbers for status updates while ignoring fenced examples.
function parse(text, meta) {
  const lines = text.split(/\r?\n/);
  let fence;
  const visible = lines.map(value => {
    if (fence) {
      if (fence.test(value)) fence = null;
      return '';
    }
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(value)?.[1];
    if (!open) return value;
    fence = new RegExp('^ {0,3}' + open[0] + '{' + open.length + ',}\\s*$');
    return '';
  });
  const header = sourceHeader(meta);
  check(header.every((value,index) => visible[index] === value));
  const footer = visible.indexOf('## Flaky');
  check(footer >= header.length && footer === visible.lastIndexOf('## Flaky'));
  const pending = new Map(meta.bugs.map(b => [b.key,b]));
  const blocks = [];
  for (let i = header.length; i < visible.length; i++) {
    const row = visible[i];
    check(!/^(<!-- bug-key:|Trạng thái log:|### |Run:|Môi trường \/ project:|Thời gian:|Pass:)/.test(row));
    if (!/^## \[/.test(row)) continue;
    const match = /^## \[([ xX])\] (BUG-\d+) · (\S+) · (.+)$/.exec(row);
    check(match && i < footer);
    const [,tick,id,key,title] = match;
    const bug = pending.get(key);
    check(bug?.id === id && visible[++i] === '<!-- bug-key: ' + key + ' -->');
    pending.delete(key);
    const severity = /^Mức độ nghiêm trọng: (.+)$/.exec(visible[++i])?.[1];
    const selected = tick !== ' ';
    check(['Critical','High','Major','Minor'].includes(severity) || (!selected && severity === '<!-- QC điền -->'));
    const evidenceIndex = bug.reasons ? ++i : null;
    if (evidenceIndex !== null) check(visible[evidenceIndex]?.startsWith('Ảnh: '));
    const start = ++i;
    while (i < lines.length && !visible[i].startsWith('Trạng thái log: ')) {
      check(!/^(## |<!-- bug-key:)/.test(visible[i]));
      i++;
    }
    check(i < footer);
    const headings = visible.slice(start,i).filter(value => /^###\s/.test(value));
    check(headings.length === sections.length && sections.every((value,index) => headings[index] === value));
    const content = lines.slice(start,i).join('\n').trim();
    const images = [];
    check(!/!\[|<img\b/i.test(content.replace(/!\[[^\]]*\]\([^)]*\)/g,'')));
    for (const ref of content.matchAll(/!\[[^\]]*\]\(([^)]*)\)/g)) {
      const image = bug.images.find(item => item.path === ref[1]);
      check(image && /^img\/BUG-\d+-step-\d+\.png$/.test(image.path) && image.path.startsWith('img/' + id + '-'));
      check(!images.some(other => other.path === image.path));
      images.push({...image});
    }
    // Redact multiline secrets as a unit within each section. Only restore
    // validated image paths, never user-provided alt text from a redacted body.
    const offsets = sections.map(heading => visible.indexOf(heading,start));
    check(!lines.slice(start,offsets[0]).join('\n').trim());
    const safeContent = sections.map((heading,n) => {
      const body = splitImages(lines.slice(offsets[n]+1, offsets[n+1] ?? i).join('\n').trim());
      let safe = sanitize(body);
      for (const ref of body.matchAll(/!\[[^\]]*\]\(([^)]*)\)/g)) {
        if (!safe.includes(ref[0]) && !safe.includes('](' + ref[1] + ')')) {
          safe += '\n   ![](' + ref[1] + ')';
        }
      }
      return heading + '\n\n' + safe;
    }).join('\n\n');
    const evidence = summarize(bug.reasons,images);
    blocks.push({selected,index:i,evidenceIndex,bug:{evidence,runId:meta.runId,key,title:line(title),severity,content:safeContent,images}});
  }
  check(!pending.size);
  return {blocks,lines,footer};
}

async function load(file) {
  const dir = path.dirname(path.resolve(file));
  const meta = JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8'));
  check(meta.runId === path.basename(dir));
  const text = await fs.readFile(file,'utf8');
  return {dir,text,...parse(text,meta)};
}
async function readSelection(file) {
  const {dir,blocks} = await load(file);
  const result = [];
  for (const {selected,bug} of blocks) {
    if (!selected) continue;
    for (const image of bug.images) {
      check((await fs.lstat(path.join(dir,'img'))).isDirectory());
      const absolute = path.join(dir,image.path);
      check((await fs.lstat(absolute)).isFile());
      image.path = absolute;
    }
    result.push(bug);
  }
  return result;
}
async function syncStatus(file, entries, expectedHash) {
  const hash = value => require('node:crypto').createHash('sha256').update(value).digest('hex');
  const {text,lines,blocks} = await load(file);
  if (expectedHash !== undefined) check(hash(text) === expectedHash);
  for (const {index,bug,evidenceIndex} of blocks) {
    if (evidenceIndex !== null) lines[evidenceIndex] = 'Ảnh: ' + formatEvidence(bug.evidence);
    const entry = entries.findLast(e => e.runId === bug.runId && e.key === bug.key);
    if (entry) lines[index] = 'Trạng thái log: ' + [entry.status,entry.link,entry.time,entry.error]
      .filter(Boolean).map(line).join(' · ');
  }
  const updated = lines.join(text.includes('\r\n') ? '\r\n' : '\n' );
  await atomic(file,updated,{previous:text});
  return hash(updated);
}

async function main() {
  const {values:{run,env}} = parseArgs({options:{run:{type:'string'},env:{type:'string'}}});
  check(run && (!env || ['staging','production'].includes(env)));
  const runs = await readRun(run,env);
  check(runs.length);
  for (const data of runs) console.log(await writeReport(data));
}
if (require.main === module) main().catch(() => {
  console.error('Không thể tạo report. Kiểm tra --run, --env và dữ liệu nguồn.');
  process.exitCode = 1;
});
module.exports = {writeReport,readSelection,syncStatus};
