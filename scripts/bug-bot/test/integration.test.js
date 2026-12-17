const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {promisify} = require('node:util');
const run = promisify(require('node:child_process').execFile);
const {readRun} = require('../results');
const {writeReport,readSelection} = require('../report');

test('Chromium offline → Playwright JSON → report → QC selection', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'hrw-local-run-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const config = path.join(dir,'playwright.config.js');
  await fs.writeFile(config, `module.exports = {
    projects:[{name:'staging'}], outputDir:__dirname+'/artifacts',
    reporter:[['json',{outputFile:__dirname+'/results.json'}]]
  }`);
  const fixture = JSON.stringify(require.resolve('../../../fixtures/platform-test'));
  await fs.writeFile(path.join(dir,'local.spec.js'), `
    const {test,stepWithShot} = require(${fixture});
    test('Offline probe', {annotation:[{type:'severity',description:'High'}]}, async ({page}) => {
      await page.route('**/*', r => r.fulfill({contentType:'text/html',body:'<button>Review</button>'}));
      await page.goto('https://example.test/task?_hid=PRIVATE');
      await stepWithShot(page,'Check',async()=>{throw Error('intentional failure')},{role:'receiver'});
    });
  `);
  await assert.rejects(run(process.execPath,[require.resolve('@playwright/test/cli'),'test','-c',config],{
    cwd:dir,env:{...process.env,HRW_STEP_SHOTS:'1',HRW_KEEP_BROWSER:'0'}
  }), {code:1});
  const [result] = await readRun(dir);
  assert.equal(result.bugs[0].steps[0].role,'receiver');
  const file = await writeReport(result,path.join(dir,'reports'));
  const text = await fs.readFile(file,'utf8');
  assert.doesNotMatch(text,/PRIVATE|_hid/);
  assert.match(text,/intentional failure/);
  await fs.writeFile(file,text.replace('[ ]','[x]'));
  const [selected] = await readSelection(file);
  assert.equal(selected.images.length,1);
  assert.equal((await fs.readFile(selected.images[0].path)).subarray(1,4).toString(),'PNG');
});
