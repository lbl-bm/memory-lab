// Prepare disposable copies from one revision. Patch only measurement boundaries,
// never the checked-out hosts, upstream bundles, probe or scoring code.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { hash } from '../../src/config.mjs';
import { exportProbe,verifyTools } from '../timer-identity/packet.mjs';

export const base='f395eac7dbdd8ea92989334b9eae9be5f0274362';
export const vs='experiments/decision/vscode-addon/';
const from = path=>execFileSync('git',['show',base+':'+path],{windowsHide:true,maxBuffer:8*1024**2});
const once = (text,needle,replacement) => {
  assert.equal(text.split(needle).length,2,'Expected exactly one '+needle);
  return text.replace(needle,()=>replacement);
};
function change(dir,file,changes,imports=true) {
  const path=join(dir,file);
  let text=readFileSync(path,'utf8');
  const before=hash(text);
  for (const pair of changes) text=once(text,...pair);
  if (imports) text='import { capture,terminal as finishCapture } from '+JSON.stringify(new URL('capture.mjs',import.meta.url).href)+';\n'+text;
  writeFileSync(path,text);
  return {file,before,after:hash(text)};
}
const remember = '(globalThis.__mlRouteRefs ??= []).push(';
const edits={
  VS02:[
    ['return diff(page, row, policy, sample);','return diff(page, row, policy, sample, cdp);'],
    ['function diff(page, row, { cycles, settle }, sample) {','function diff(page, row, { cycles, settle }, sample, cdp) {'],
    ['const ref = new WeakRef(obj);','const ref = new WeakRef(obj); '+remember+'ref);'],
    ["await keys(page, 'Control+k', 'Control+w');","if (cycle===cycles) await capture(cdp,'B');\n    await keys(page, 'Control+k', 'Control+w');"],
    ['row.cycles.push({ cycle, ids, live: await snapshot() });',`row.cycles.push({ cycle, ids, live: await snapshot() });
    if (!cycle) await capture(cdp,'A',row.side+'-'+(row.probe?'on-':'off-')+row.repeat);`],
    ['row.live = await snapshot();',"await capture(cdp,'F');\n  row.live = await snapshot();"],
    // Capture journal and counters in one JS task. Reopening the editor
    // can evict an earlier timer receipt even after __mlWrites is unset.
    ['row.journal = await page.evaluate(() => {','row.boundary = await page.evaluate(() => {'],
    ['return journal;',`const { coverage, resources, events, objects } = lab.observer.report();
    return { journal, coverage, counts: lab.meter.report(),
      report: { resources: resources.length, events: events.length, objects: objects.length } };`],
    ['row.extra = row.live.filter','await finishCapture(cdp);\n  row.extra = row.live.filter'],
  ],
  H01:[
    ["args: ['--disable-background-networking'","args: ['--enable-automation','--disable-background-networking'"],
    ['ref: new WeakRef(object) });','ref: new WeakRef(object) }); '+remember+'records.at(-1).ref);'],
    ['function round(page, phase) {','function round(page, phase, cdp) {'],
    ['round(page, phase), uiTimeout','round(page, phase, cdp), uiTimeout'],
    ["await page.locator('#close').click();","if (phase==='return-3') await capture(cdp,'B');\n  await page.locator('#close').click();"],
    ['collectSample(cdp, phase, i, 250));',"collectSample(cdp, phase, i, 250));\n        if (!i) await capture(cdp,'A',name);"],
    ['report.measurement = await',"await capture(cdp,'F');\n        report.measurement = await"],
    ["uiTimeout, 'final read');","uiTimeout, 'final read');\n        await finishCapture(cdp);"],
  ],
  H02:[
    ['editorDocumentPair: true, unique: true } });','editorDocumentPair: true, unique: true } }); '+remember+'records.at(-1).ref);'],
    ["await click('preview');","await click('preview');\n    if (index===3) await capture(cdp,'B');"],
    ['phase, index, settings.settleMs));',"phase, index, settings.settleMs));\n    if (!index) await capture(cdp,'A',report.name);"],
    ['Object.assign(report, await page.evaluate(() => globalThis.ui.end()));',"await capture(cdp,'F');\n    Object.assign(report, await page.evaluate(() => globalThis.ui.end()));"],
    ['report.terminalReadAt = utc();','report.terminalReadAt = utc();\n    await finishCapture(cdp);'],
  ],
  H03:[
    ['refs.push({entry,ref:new WeakRef(editor)});','refs.push({entry,ref:new WeakRef(editor)}); '+remember+'refs.at(-1).ref);'],
    ["await page.getByRole('button',{name:'放弃草稿'","if (index===3) await capture(cdp,'B');\n      await page.getByRole('button',{name:'放弃草稿'"],
    ["trace('sampled-'+phase,sample);","trace('sampled-'+phase,sample);\n        if (!index) await capture(cdp,'A',name);"],
    ['const terminal = await page.evaluate(()=>globalThis.documentsRun.finish());',"await capture(cdp,'F');\n      const terminal = await page.evaluate(()=>globalThis.documentsRun.finish());"],
    ['receipt.terminalTime = now();','receipt.terminalTime = now();\n      await finishCapture(cdp);'],
  ],
};

export function stage(dir,id) {
  const save=(file,bytes)=>{
    mkdirSync(dirname(join(dir,file)),{recursive:true});
    writeFileSync(join(dir,file),bytes,{flag:'wx'});
  };
  exportProbe(dir);
  for (const [file,digest] of Object.entries(JSON.parse(readFileSync(join(dir,'tools.json'))))) {
    assert.equal(hash(from(file)),digest);
  }
  const runner=from('src/runner.mjs').toString();
  const code=runner.slice(runner.indexOf('async function snapshot('),runner.indexOf('export async function run('));
  assert.match(code,/HeapProfiler.takeHeapSnapshot/);
  save('snapshot.mjs',runner.slice(0,runner.indexOf("import { join }"))+"import { createHash } from 'node:crypto';\nexport "+code);
  const changes=[];
  if (id==='VS02') {
    for (const file of ['host.ts','manifest.json','build.mjs','web.mjs','run.mjs','actions.mjs',
      'cases.json','evaluator/key.json','evaluator/check-chain.mjs']) save(vs+file,from(vs+file));
    save('experiments/decision/cases.json',from('experiments/decision/cases.json'));
    save('windows/standard.json',from('experiments/callback-identity/runtime.json'));
    changes.push(change(dir,vs+'web.mjs',[
      ['chromiumSandbox: true, headless: true','chromiumSandbox: true, headless: true, args: ["--enable-automation","--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]'],
      ['maxRetries: 3','maxRetries: 8'],
      ['row.projection = projection(row.counts, row.report, row.journal);',`row.afterReopen = { coverage: row.coverage, counts: row.counts, report: row.report };
      Object.assign(row,row.boundary);
      delete row.boundary;
      row.projection = projection(row.counts, row.report, row.journal);`],
    ],false));
    changes.push(change(dir,vs+'actions.mjs',edits[id]));
  } else if (id==='H01') {
    save('editor-trial.mjs',from('experiments/probe-evidence/editor-trial.mjs'));
    changes.push(change(dir,'editor-trial.mjs',edits[id]));
  } else {
    const folder=id==='H02'?'callback-identity':'timer-identity';
    save('PROCEDURE.md',from('experiments/callback-identity/transfer/PROCEDURE.md'));
    for (const file of ['run.mjs','reproduce.md']) save(file,from('experiments/'+folder+'/transfer/'+file));
    if (id==='H02') verifyTools(dir);
    if (id==='H03') {
      assert.equal(hash(readFileSync(join(dir,'run.mjs'))),JSON.parse(from('experiments/timer-identity/transfer/action.json')).scriptSha256);
    }
    changes.push(change(dir,'run.mjs',edits[id]));
  }
  save('adaptations.json',JSON.stringify(changes,null,2)+'\n');
  mkdirSync(join(dir,'sidecars'));
  mkdirSync(join(dir,'scratch'));
}
