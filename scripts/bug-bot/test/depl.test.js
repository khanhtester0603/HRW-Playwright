const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const { readRun } = require('../results');

test('default npm test excludes DEPL, dedicated command selects all DEPL specs', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'depl-list-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const list = async name => (await exec('npm', ['run', name, '--', '--list', '--reporter=list'], {env:{...process.env,DEPL_RUN:dir}})).stdout;
  const demo = await list('test');
  assert.match(demo, /Total: 3 tests in 1 file/);
  assert.doesNotMatch(demo, /depl\//);
  const depl = await list('test:depl');
  assert.match(depl, /Total: 121 tests in 9 files/);
});

async function offline(t, body, allow = false) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'depl-verdict-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const fixture = JSON.stringify(require.resolve('../../../fixtures/depl/depl-test'));
  await fs.writeFile(path.join(dir,'playwright.config.js'), `module.exports={
    workers:1, retries:1, projects:[{name:'staging'}],
    reporter:[['json',{outputFile:__dirname+'/results.json'}]]
  }`);
  for (const [index,source] of [body].flat().entries()) await fs.writeFile(path.join(dir,index+'.spec.js'), `
    const {test:base}=require(${fixture});
    const test=base.extend({
      browser: [async ({},use)=>{await use({newContext(){throw Error('Unexpected browser call')}})}, {scope:'worker'}],
      ${allow ? 'storeGuard: [async ({},use)=>{await use()}, {auto:true}]' : ''}
    });
    ${source}
  `);
  await fs.writeFile(path.join(dir,'state.json'), JSON.stringify({bugCases:['DEPL-B02']}));
  const run = async () => {
    const {code = 0} = await exec(process.execPath,[require.resolve('@playwright/test/cli'),'test'],{
      cwd:dir, env:{...process.env,DEPL_RUN:dir,DEPL_ALLOW_WRITE:allow?'1':''}
    }).catch(e=>e);
    const [report] = await readRun(dir);
    const raw = JSON.parse(await fs.readFile(path.join(dir,'results.json'),'utf8'));
    const attempts = Object.fromEntries(raw.suites.flatMap(s => s.specs.map(spec =>
      [spec.title, spec.tests[0].results.map(result => result.status)])));
    return {code,report,attempts};
  };
  return run;
}

test('DEPL requires explicit opt-in before login or executing test body', async t => {
  const run = await offline(t, "test('DEPL-B02 blocked', async()=>{throw Error('Unexpected execution')})");
  const {code,report} = await run();
  assert.equal(code,1);
  assert.match(report.bugs[0].error,/DEPL_ALLOW_WRITE=1/);
});

test('persistent verdict.fail stays failed on retry and on a second invocation with identical DEPL_RUN', async t => {
  const run = await offline(t, [`
    test('DEPL-B02 always',async({verdict})=>{verdict.fail('still failing');verdict.pass('later check')});
    test('DEPL-H11 first',async({verdict})=>verdict.fail('first'));
  `, `
    test('DEPL-H11 second',async({verdict})=>{
      await test.step('more evidence',async()=>{});
      verdict.fail('second');
    });
    test('DEPL-E07 transient',async({verdict},info)=>{if(!info.retry)verdict.fail('temporary')});
  `], true);
  for (let i=0;i<2;i++) {
    const {code, report, attempts} = await run();
    for (const title of ['DEPL-B02 always','DEPL-H11 first','DEPL-H11 second']) {
      assert.deepEqual(attempts[title], ['failed','failed']);
    }
    assert.deepEqual(attempts['DEPL-E07 transient'], ['failed','passed']);
    assert.equal(code,1);
    assert.equal(report.stats.failed,3);
    assert.deepEqual(report.flaky,['DEPL-E07 transient']);
    assert.deepEqual(report.bugs.map(b=>b.key),['DEPL-B02','DEPL-H11']);
    assert.equal(report.bugs[1].title,'DEPL-H11 second');
  }
});
