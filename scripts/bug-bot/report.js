const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { parseArgs } = require('node:util');
const { sanitize } = require('./sanitize');
const { readRun } = require('./results');

const line = text => sanitize(String(text || '')).replace(/[\r\n]/g, ' ');
const check = condition => { if (!condition) throw new Error('Report, bug-key hoặc ảnh không hợp lệ'); };
const optional = file => fs.readFile(file, 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
async function atomic(file, bytes) {
  const temp = file + '.' + randomUUID();
  try {
    await fs.writeFile(temp, bytes, {flag:'wx', mode:0o600});
    await fs.rename(temp, file);
  } finally { await fs.rm(temp, {force:true}); }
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
  const old = await optional(manifest);
  const previous = await optional(file);
  check((old === undefined) === (previous === undefined));
  const meta = old === undefined ? {runId,project,sourceId,startTime,stats,flaky,bugs:[]} : JSON.parse(old);
  check(meta.sourceId === sourceId && meta.runId === runId && meta.project === project && meta.startTime === startTime);
  if (previous !== undefined) parse(previous, meta);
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
    meta.bugs.push({id,key:bug.key,testId:bug.testId,images});
    additions.push(['## [ ] ' + id + ' · ' + bug.key + ' · ' + line(bug.title),
      '<!-- bug-key: ' + bug.key + ' -->','Mức độ nghiêm trọng: ' + line(bug.severity),
      '',content,'','Trạng thái log: chưa log',''].join('\n'));
  }
  if (previous !== undefined && !additions.length) return file;
  const header = ['# Báo cáo lỗi', 'Môi trường / project: ' + line(project), 'Run: ' + runId,
    'Thời gian: ' + line(startTime), 'Pass: ' + stats.passed + ' · Fail: ' + stats.failed, ''].join('\n');
  const footer = ['## Flaky', ...flaky.map(title => '- ' + line(title)), ''].join('\n');
  const split = previous?.lastIndexOf('\n## Flaky');
  const report = previous === undefined ? [header,...additions,footer].join('\n')
    : previous.slice(0,split) + '\n' + additions.join('\n') + previous.slice(split);
  parse(report,meta);
  await atomic(manifest,JSON.stringify(meta,null,2));
  await atomic(file,report);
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
  check(visible.includes('Run: ' + meta.runId) && visible.includes('## Flaky'));
  const pending = new Map(meta.bugs.map(b => [b.key,b]));
  const blocks = [];
  for (let i = 0; i < visible.length; i++) {
    const row = visible[i];
    check(!/^<!-- bug-key:/.test(row));
    if (!/^## \[/.test(row)) continue;
    const match = /^## \[([ xX])\] (BUG-\d+) · (\S+) · (.+)$/.exec(row);
    check(match);
    const [,tick,id,key,title] = match;
    const bug = pending.get(key);
    check(bug?.id === id && visible[++i] === '<!-- bug-key: ' + key + ' -->');
    pending.delete(key);
    const severity = /^Mức độ nghiêm trọng: (.+)$/.exec(visible[++i])?.[1];
    const selected = tick !== ' ';
    check(['Critical','High','Major','Minor'].includes(severity) || (!selected && severity === '<!-- QC điền -->'));
    const start = ++i;
    while (i < lines.length && !visible[i].startsWith('Trạng thái log: ')) {
      check(!/^(## |<!-- bug-key:)/.test(visible[i]));
      i++;
    }
    check(i < lines.length);
    const content = lines.slice(start,i).join('\n').trim();
    const images = [];
    check(!/!\[|<img\b/i.test(content.replace(/!\[[^\]]*\]\([^)]*\)/g,'')));
    for (const ref of content.matchAll(/!\[[^\]]*\]\(([^)]*)\)/g)) {
      const image = bug.images.find(item => item.path === ref[1]);
      check(image && /^img\/BUG-\d+-step-\d+\.png$/.test(image.path) && image.path.startsWith('img/' + id + '-'));
      check(!images.some(other => other.path === image.path));
      images.push({...image});
    }
    blocks.push({selected,index:i,bug:{runId:meta.runId,key,title:line(title),severity,content:sanitize(content),images}});
  }
  check(!pending.size);
  return {blocks,lines};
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
async function syncStatus(file, entries) {
  const {text,lines,blocks} = await load(file);
  for (const {index,bug} of blocks) {
    const entry = entries.findLast(e => e.runId === bug.runId && e.key === bug.key);
    if (entry) lines[index] = 'Trạng thái log: ' + [entry.status,entry.link,entry.time,entry.error]
      .filter(Boolean).map(line).join(' · ');
  }
  check(await fs.readFile(file,'utf8') === text);
  await atomic(file,lines.join(text.includes('\r\n') ? '\r\n' : '\n'));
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
