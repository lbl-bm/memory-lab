import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { hash } from '../../src/config.mjs';
import { root, buildInfo, read, save, portable, ms, directory, inside, fingerprint, files, modes, digest } from '../../toolbox/lib.mjs';
import { prepare, project, runSession } from '../../toolbox/run.mjs';
import { verifySession, summary, fileDigests, compare } from '../../toolbox/review.mjs';
import { upstream, inputs, home } from './projects.mjs';
import { dependencies, verifyInputs } from './prepare.mjs';
import { runLegacy, replayLegacy } from './legacy.mjs';
import { score } from './evaluator/score.mjs';

export const manifest=read(join(home,'manifest.json'));
const json=v=>JSON.parse(JSON.stringify(v));
const sides=['old','fixed'];
const suiteDigest=()=>fingerprint(files(home).filter(f=>!f.startsWith('reports/') && !f.endsWith('.md'))
  .map(f=>'benchmarks/frontend-v1/'+f));
export function select(suite,selection) {
  assert(!suite || !selection,'Choose --suite or --cases');
  const ids=selection?.split(',') ?? (Object.hasOwn(manifest.suites,suite)?manifest.suites[suite]:null);
  assert(Array.isArray(ids) && ids.length && new Set(ids).size===ids.length,'Unknown, empty or repeated suite selection');
  return ids.map(id=>{
    const spec=manifest.cases.find(c=>c.id===id);
    assert(spec,'Unknown case '+id);
    return spec;
  });
}

function toolchain() {
  const pins=manifest.runtime;
  assert.equal(process.versions.node,pins.node);
  assert.equal(read(join(root,'node_modules/memlab/package.json')).version,pins.memlab);
  const pkg=read(join(root,'package.json'));
  for (const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies})) {
    assert.equal(read(join(root,'node_modules',name,'package.json')).version,version,name);
  }
  const win=process.platform==='win32';
  const v=execFileSync(win?'cmd.exe':'pnpm',win?['/d','/c','pnpm.cmd --version']:['--version'],
    {encoding:'utf8',cwd:root,windowsHide:true,timeout:30000}).trim();
  assert.equal(v,pins.pnpm,'Unexpected pnpm');
  assert.deepEqual(modes,manifest.modes);
  return {node:pins.node,pnpm:v,memlab:pins.memlab,expectedChrome:pins.chrome};
}

function row(dir,ref,r) {
  const s=summary(r);
  const labels=r.probe?.top.flatMap(t=>t.instances)??[];
  return {id:r.project.id,side:ref.side,mode:ref.mode,rep:ref.rep,status:r.status,
    receipt:portable(relative(dir,ref.path))+'/session.json',profile:r.profile,isolate:r.isolate,
    signature:hash(JSON.stringify([r.behavior,r.baselineHash,r.facts.map(f=>[f.phase,f.label,f.role,f.alive])])),
    subjects:s.subjects,retained:s.retained,peerAlive:s.peerAlive,peerBehavior:r.peer,reopen:r.reopen,
    defaultEndpoint:s.defaultEndpoint,defaultOnPath:s.defaultOnPath,observedPaths:s.observedPaths,joined:s.joined,
    domLeads:s.dom.removedAndLive,blamedControls:r.facts.some(f=>f.role!=='retired' && labels.includes(f.label)),
    blamedReleased:r.facts.some(f=>!f.alive && labels.includes(f.label)),top:s.top,
    browserMs:r.browserMs,evidenceMs:r.evidenceMs,snapshotBytes:s.snapshotBytes,shots:r.shots.length};
}

function target(spec,side) {
  return spec.driver==='portable'?project(join(root,'toolbox/sample',side==='old'?'before.json':'after.json')):upstream(spec.id,side);
}

async function collect(spec,dir,log) {
  const info=spec.driver==='upstream'?verifyInputs(inputs.find(x=>x.id===spec.id)):null;
  const prepared={},versions={};
  for (const side of sides) {
    const p=target(spec,side);
    for (const probe of [false,true]) {
      const compiled=await prepare(p,probe);
      prepared[side+probe]=compiled;
      if (!probe) versions[side]=compiled.details.revision;
      else assert.equal(compiled.details.inputHash,prepared[side+false].details.inputHash,'Source inputs changed with the probe');
    }
  }
  const builds=Object.values(prepared).map(p=>p.details);
  const receipts=[];
  save(join(dir,'start.json'),{info,versions,builds});
  for (const mode of modes) {
    log(spec.id+' '+mode);
    const instrument=mode==='combined'||mode==='probe';
    for (let rep=1;rep<=manifest.repeats;rep++) for (const side of sides) {
      const {dir:path,report}=await runSession(prepared[side+instrument],mode,dir,manifest.runtime.chrome);
      const ref={side,mode,rep,folder:portable(relative(dir,path)),hashes:fileDigests(path)};
      receipts.push(ref);
      if (report.status!=='completed') log(spec.id+' '+ref.folder+' incomplete '+report.stage);
    }
  }
  return {info,versions,builds,receipts};
}

function replay(spec,dir,payload,tool) {
  const {versions,builds,receipts}=payload;
  assert.deepEqual(read(join(dir,'start.json')),{info:payload.info,versions,builds});
  const before=new Map();
  return receipts.map(ref=>{
    const path=inside(dir,ref.folder);
    assert.match(ref.folder,/^session-[\w-]+$/);
    assert.deepEqual(fileDigests(path),ref.hashes,'Session evidence changed');
    const r=verifySession(path);
    assert.deepEqual(r.tool,tool);
    assert.equal(r.project.revision,versions[ref.side]);
    assert.equal(r.project.id,spec.id);
    assert.equal(r.mode,ref.mode);
    assert.equal(r.chrome,manifest.runtime.chrome);
    assert(builds.some(b=>JSON.stringify(b)===JSON.stringify(r.project)));
    if (ref.side==='old') before.set(ref.mode+ref.rep,r);
    else {
      const pair=compare(before.get(ref.mode+ref.rep),r);
      assert(pair.reasons.every(reason=>['release-not-confirmed','retention-not-reproduced','unverified-peer'].includes(reason)),
        'Unexpected pair mismatch');
    }
    return row(dir,{...ref,path},r);
  });
}

function totals(cases,rows) {
  for (const key of ['profile','isolate']) {
    assert.equal(new Set(rows.map(x=>x[key])).size,rows.length,'Duplicate '+key);
  }
  const status=cases.some(c=>c.status==='incomplete')?'incomplete':
    cases.every(c=>c.gate)?'passed':'failed';
  return {status,scope:'regression checks only, unresolved candidates are not passes',
    verifiedSessions:rows.length,paired:cases.filter(c=>c.paired).map(c=>c.id),
    unresolved:cases.filter(c=>!c.paired).map(c=>c.id),
    snapshots:rows.reduce((n,x)=>n+x.shots,0),snapshotBytes:rows.reduce((n,x)=>n+x.snapshotBytes,0)};
}

export async function evaluate(suite,selection,parent,log=console.error) {
  const specs=select(suite,selection);
  const dir=directory(parent,'build-');
  log('Running '+dir);
  const info={format:'memory-lab-build/1',tool:buildInfo(),suite:selection?'subset':suite,
    ids:specs.map(c=>c.id),dataset:manifest.id,datasetDigest:suiteDigest(),
    started:new Date().toISOString(),runtime:toolchain(),kind:manifest.kind};
  save(join(dir,'version.json'),info);
  const cases=[],rows=[],checksums={};
  let deps;
  for (const spec of specs) {
    const child=inside(dir,spec.id),t=performance.now();
    mkdirSync(child);
    log(spec.id+' preparing');
    try {
      let data;
      if (spec.driver==='legacy') {
        data=runLegacy(spec.id,child);
      } else {
        if (spec.driver==='upstream') deps??=dependencies();
        const payload=await collect(spec,child,log);
        save(join(child,'receipts.json'),payload);
        data={versions:payload.versions,rows:replay(spec,child,payload,info.tool),
          receiptsSha256:digest(join(child,'receipts.json'))};
      }
      const result=score(spec,data.rows);
      save(join(child,'evidence.json'),data);
      checksums[spec.id]=digest(join(child,'evidence.json'));
      rows.push(...data.rows);
      cases.push({...result,versions:data.versions,elapsedMs:ms(t)});
      log(spec.id+' '+result.status);
    } catch(error) {
      save(join(child,'failure.json'),{reason:String(error.message).slice(0,900)});
      cases.push({id:spec.id,status:'incomplete',gate:false,elapsedMs:ms(t)});
      log(spec.id+' incomplete '+String(error.message).slice(0,180));
    }
  }
  const result={...info,finished:new Date().toISOString(),...totals(cases,rows),cases,checksums};
  assert.equal(info.datasetDigest,suiteDigest(),'Inputs changed during the batch');
  assert.equal(info.tool.digest,buildInfo(true).digest,'Tool changed during the batch');
  save(join(dir,'result.json'),result);
  return {dir,result};
}

export function verifyBatch(path) {
  const dir=resolve(path),r=read(join(dir,'result.json')),info=read(join(dir,'version.json'));
  assert.equal(info.format,'memory-lab-build/1');
  for (const [key,value] of Object.entries(info)) assert.deepEqual(r[key],value);
  assert.equal(r.datasetDigest,suiteDigest());
  assert.equal(r.tool.digest,buildInfo().digest);
  const specs=select(r.suite==='subset'?undefined:r.suite,r.suite==='subset'?r.ids.join(','):undefined);
  assert.deepEqual(r.ids,specs.map(s=>s.id));
  assert.equal(specs.length,r.cases.length);
  const rows=[];
  for (const [i,spec] of specs.entries()) {
    const dirCase=inside(dir,spec.id);
    const file=join(dirCase,'evidence.json');
    assert.equal(r.cases[i].id,spec.id);
    if (r.cases[i].status==='incomplete') {
      assert(existsSync(join(dirCase,'failure.json')) && !r.cases[i].gate);
      continue;
    }
    assert.equal(digest(file),r.checksums[spec.id]);
    const data=read(file);
    if (spec.driver==='legacy') {
      assert.deepEqual(data,json(replayLegacy(spec.id,data.folder)));
    } else {
      const receipt=join(dirCase,'receipts.json');
      assert.equal(digest(receipt),data.receiptsSha256);
      const payload=read(receipt);
      assert.deepEqual(data.versions,payload.versions);
      assert.deepEqual(data.rows,json(replay(spec,dirCase,payload,r.tool)));
    }
    const {elapsedMs,...result}=r.cases[i];
    assert.deepEqual(result,{...score(spec,data.rows),versions:data.versions});
    rows.push(...data.rows);
  }
  const t=totals(r.cases,rows);
  for (const [key,value] of Object.entries(t)) assert.deepEqual(value,r[key]);
  return {dir,...t,verified:t.status!=='incomplete',review:'local receipts and assessment, no browser launches'};
}
