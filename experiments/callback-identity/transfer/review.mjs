// Read-only check of this sealed attempt. No browser launches, tuning or replacement predictions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { hash } from '../../../src/config.mjs';
import { assessOwnership, projection } from '../../../src/ownership-report.mjs';
import { markWrites, verifyWrites } from '../../../src/write-sites.mjs';
import { verifyTree } from './material.mjs';

const home = import.meta.dirname;
const read = f => JSON.parse(readFileSync(f));
const local = name => read(join(home,name));
const sha = file => hash(readFileSync(file));
const sealed = local('selection.json'), planSeal = local('action.json'), freeze = local('../freeze.json');
const cache = resolve(process.argv[2] ?? 'runs/setter-9d2d6efd2e8a44f19a2819921e8bb478');
const repo = join(cache,'inputs.git');
const key = local('key.json');
const output = process.argv[3];
const version = local('../runtime.json');
const compare = (a,b) => assert.deepEqual(JSON.parse(JSON.stringify(a)),b);
const median = values => values.sort((a,b) => a-b)[1];
const digest = value => hash(JSON.stringify(value));
const toolPins = local('tools.json');
for (const [file,pin] of Object.entries({'key.json':sealed.keySha256,'run.mjs':planSeal.scriptDigest,
    'tools.json':sealed.toolsSha256,'reproduce.md':sealed.neutralSha256,'PROCEDURE.md':sealed.procedureSha256})) {
  assert.equal(sha(join(home,file)),pin,file);
}
assert.equal(key.selectedAt,sealed.selected);
assert.ok(key.locked && key.selectedCount === 1 && freeze.sealedUTC < sealed.selected && sealed.selected < sealed.sealed);
assert.equal(execFileSync('git',['-C',repo,'rev-parse',key.material.fixed+'^1'],{encoding:'utf8'}).trim(),key.material.old);
const controls = new Set(), profiles = new Set(), pages = new Set(), settings = new Set();
function arm(side, dir) {
  const app = join(cache,side), root = join(cache,dir), data = join(root,'evidence');
  const load = file => read(join(data,file+'.json'));
  const tree = verifyTree(repo,key.material[side],app);
  if (side === 'old') assert.equal(tree.tree,sealed.oldTree);
  assert.equal(sha(join(root,'run.mjs')),planSeal.scriptDigest);
  assert.equal(sha(join(root,'tools.json')),sealed.toolsSha256);
  for (const [path,expected] of Object.entries(toolPins)) {
    const bytes = readFileSync(join(root,path));
    assert.equal(hash(bytes),expected,path);
    assert.equal(hash(bytes.toString().replaceAll('\r\n','\n')),freeze.files[path],path);
  }
  execFileSync(process.execPath,['run.mjs','verify'],{cwd:root,env:{...process.env,APP_ROOT:app},windowsHide:true});
  const plan=load('plan'), start=load('started'), verification=load('verification');
  assert.ok(verification.valid && verification.profileCount === 6);
  assert.equal(start.planDigest,sha(join(data,'plan.json')));
  assert.equal(plan.procedure,sealed.procedureSha256);
  assert.equal(plan.reproduction,sealed.neutralSha256);
  assert.equal(plan.toolsManifest,sealed.toolsSha256);
  assert.ok(plan.frozenAt < start.startedAt);
  assert.equal(Object.keys(plan.source).length,tree.files);
  if (side === 'old') {
    assert.equal(start.planDigest,planSeal.planDigest);
    assert.equal(plan.frozenAt,planSeal.frozenAt);
    assert.ok(sealed.sealed < plan.frozenAt);
  }
  settings.add(digest(plan.settings));
  const built=load('on-build'), bundle=readFileSync(join(data,'on.js'),'utf8');
  const readSource = f => readFileSync(join(app,f),'utf8');
  for (const site of built.sites) {
    assert.ok(bundle.includes(site.id));
    assert.deepEqual(markWrites(readSource(site.file),site.file).sites.find(s=>s.id===site.id),site);
  }
  const sessions=plan.settings.order.map(name=>{
    const r=load(name);
    assert.equal(r.status,'completed');
    assert.equal(r.name,name);
    assert.equal(r.on,name.startsWith('on-'));
    assert.equal(r.browser.version,version.chrome);
    assert.equal(r.node,'v'+version.node);
    assert.ok(r.isolation.profileRemoved && r.isolation.chromiumSandbox && !r.isolation.noSandboxFlag);
    profiles.add(r.isolation.profile);
    pages.add(r.business[0].state.pageId);
    const mode=r.on?'on':'off';
    assert.deepEqual(r.hashes,load(mode+'-build').hashes);
    for(const path of ['host','app',...(r.on?['probe']:[])]) {
      assert.equal(r.hashes['/'+path+'.js'],sha(join(data,(path==='app'?mode:path)+'.js')));
    }
    const states = r.business.map(({name,state:{pageId,probe,...state}})=>[name,state]);
    controls.add(digest([r.hashes['/host.js'],states]));
    const retired=r.facts.filter(f=>f.role==='retired');
    assert.equal(retired.length,6);
    const facts = r.facts.map(({objectId,...fact})=>fact);
    const remaining = subject=>retired.filter(f=>f.subject===subject && f.alive).length;
    const session = {name,ms:r.elapsedMs,editor:remaining('editor'),document:remaining('document'),facts:digest(facts),
      checks:r.business.length,active:facts.filter(f=>f.role==='companion' && f.alive).length};
    if(!r.on) return session;
    assert.equal(r.journal.at,'followup');
    const sources=verifyWrites(r.journal,built.sites,bundle,readSource);
    assert.deepEqual(sources,r.sources);
    assert.deepEqual(projection(r.counts,r.report,r.journal),r.projection);
    compare(assessOwnership(r.journal,sources,r.facts),r.prediction);
    // A non-empty list would require a separate human review against the original key.
    assert.deepEqual(r.prediction.top,[],'This archive documents empty rankings only');
    const phases=plan.settings.phases;
    const tally=phase=>Object.values(r.counts[phase].resources ?? {}).reduce((n,c)=>n+c.kept,0);
    const intervals=phases.slice(2,5).map(phase=>{
      const c=r.counts[phase].resources?.setInterval;
      return [c?.received??0,c?.kept??0,r.projection.byPhase[phase].resources?.setInterval?.kept??0];
    });
    session.probe={top:r.prediction.top,prediction:digest(r.prediction),verifiedSites:Object.keys(sources).length,
      insufficient:r.prediction.outcomes.filter(o=>o.status==='insufficient-evidence').length,
      protectedWrites:r.journal.protected,used:r.projection.used,resourceSlots:phases.map(tally),intervals,
      nativeDrops:r.report.coverage.dropped};
    return session;
  });
  assert.equal(new Set(sessions.map(r=>r.facts)).size,1);
  assert.ok(sessions.every(t=>t.active===2 && t.checks===13));
  const off=median(sessions.slice(0,3).map(r=>r.ms)),on=median(sessions.slice(3).map(r=>r.ms));
  return {dir,...tree,manifest:sha(join(root,'SHA256SUMS')),plan:start.planDigest,
    frozenAt:plan.frozenAt,started:start.startedAt,checkedAt:verification.checkedAt,off,on,deltaMs:on-off,sessions};
}
const old=arm('old','before'), fixed=arm('fixed','driver');
assert.ok(old.checkedAt < fixed.frozenAt);
assert.deepEqual([controls.size,settings.size,pages.size,profiles.size],[1,1,12,12]);
const reproduced=old.sessions.every(s=>s.editor===3 && s.document===3);
const released=fixed.sessions.every(s=>s.editor===0 && s.document===0);
const verified=reproduced && released;
const report={case:'H02',probe:freeze.probe,cache:basename(cache),version,script:planSeal.scriptDigest,
  reproduced,released,parity:true,controls:true,profiles:profiles.size,required:2,
  status:verified?'miss':'untested',hits:verified?0:null,
  grades:verified?{residualEditor:3,first:0,topThree:0,primary:0,second:0,cause:0,blamedControl:0}:null,
  resourceSlots:['setup','warmup','return-1','return-2','return-3','followup'],
  intervals:['received','retained','exported'],old,fixed};
if(output) writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
else assert.deepEqual(report,local('result.json'));
console.log(JSON.stringify({status:report.status,hits:report.hits,reproduced,released,profiles:profiles.size,
  offOnDeltasMs:[old.deltaMs,fixed.deltaMs]}));
