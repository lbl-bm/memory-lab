// A reproducible measurement report. The Codex reading and its adjudication
// are separate artifacts. No answer file participates in extraction.
import assert from 'node:assert/strict';
import { join,basename,relative,resolve } from 'node:path';
import { existsSync,readdirSync,readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { read } from './offline.mjs';
import { cases,load,digest } from './receipts.mjs';
import { evidence,costs,timing } from './evidence.mjs';
import { base } from './hosts.mjs';

const here=import.meta.dirname;
const sum=(arr,key)=>arr.reduce((n,item)=>n+key(item),0);
const short=f=>relative(process.cwd(),f).replaceAll('\\','/');
function integrity(home,ids,rows) {
  const files=new Set(['start.json','end.json'].map(path=>join(home,path)));
  const start=read(join(home,'start.json'));
  assert.equal(start.base,base);
  assert.match(start.launch,/^[0-9a-f]{40}$/);
  for (const [name,d] of Object.entries(start.seals)) {
    assert.match(name,/^[\w.-]+$/);
    const source=execFileSync('git',['show',start.launch+':experiments/memlab-route/'+name],{windowsHide:true});
    assert.equal(createHash('sha256').update(source).digest('hex'),d);
  }
  for (const {folder,file} of rows) {
    files.add(resolve(file));
    const batch=resolve(folder,'../..');
    for (const f of ['adaptations.json','batch.json']) files.add(join(batch,f));
    for (const f of readdirSync(folder)) files.add(join(folder,f));
    for (const dir of [join(batch,'evidence'),resolve(file,'..')]) if (existsSync(dir))
      for (const f of readdirSync(dir)) if (f.endsWith('.json')) files.add(join(dir,f));
  }
  const sha=createHash('sha256');
  for (const f of [...files].sort()) sha.update(short(f)+' '+digest(f)+'\n');
  return {home:short(home),ids,launch:start.launch,files:files.size,sha256:sha.digest('hex')};
}
function totals(group) {
  const records=group.map(evidence);
  const slots=records.flatMap(a=>a.slots);
  const active=slots.filter(x=>x.role==='companion'||x.role==='live');
  const main=slots.filter(x=>x.primary);
  const count=(arr,k)=>arr.filter(s=>s[k]).length;
  const result={retained:count(main,'alive'),peerAlive:count(active,'alive'),peerTotal:active.length};
  if (group[0].offline) {
    assert.ok(group.every(x=>x.display && x.q));
    result.groups=group.map(x=>x.display.length);
    result.mainOnPath=count(main,'appears');
    result.mainEndpoint=count(main,'endpoint');
    result.mainMarked=count(main,'marked');
    result.mainDirectTrace=count(main,'usable');
    result.controlOnPath=count(active,'appears');
    result.controlMarked=count(active,'marked');
    result.controlEndpoint=count(active,'endpoint');
  }
  if (group[0].probe) {
    result.top=records.map((x,i)=>group[i].error?null:x.top.length);
    result.blamedControls=count(slots.filter(s=>s.role!=='retired'),'blamed');
    result.blamedReleased=count(slots.filter(s=>!s.alive),'blamed');
    if (group[0].q) result.registeredOnMainPath=main.filter(s=>s.joins.length).length;
  }
  return result;
}
// Tiny extracts for readers without the local run directories. Include the
// actual node IDs, the last edges, and any join to a declared primary subject.
function excerpts(r) {
  const {slots}=evidence(r);
  const {id,arm,rep,q,probe}=r;
  const records=[];
  const add=(label,kind,detail)=>records.push([id,arm,rep,label,kind,detail]);
  if (q) for (const [i,s] of slots.entries()) {
    if (s.role!=='retired' || !s.alive) continue;
    const row=q.slots[i];
    const related=q.slots.flatMap((other,j)=>!slots[j].primary?[]:(other.incoming??[])
      .filter(e=>e.id===row.id && e.type==='property').map(e=>e.name+'→'+other.id));
    if (!s.primary && !related.length) continue;
    const chain=row.path.slice(-6).map(p=>{
      const n=q.nodes[p.id];
      const name=n.name.split(' / ')[0].replace(/[:/].*$/,'').slice(0,24);
      const fn=(p.callees??[]).filter(e=>e.type==='internal').map(e=>q.nodes[e.id].name);
      const edge=p.to?.name;
      return (name||n.type)+'@'+n.id+(fn.length?'('+fn.join(',')+')':'')+
        (edge?' —'+(edge.length>40?'[long edge]':edge)+'→ ':'');
    }).join('');
    add(s.label,s.usable?'trace-tail':'excluded-tail',chain+(related.length?' '+related.join(','):''));
    for (const j of s.joins) add(s.label,'registration',
      [j.registration,'event '+j.sequence,j.kind,j.wrapper+'→'+j.callback+'→'+j.target,'source '+j.site,'certain '+j.certain].join(' '));
  }
  for (const [i,g] of (probe?.prediction.top??[]).entries()) {
    const where=k=>probe.sources[k].file+':'+probe.sources[k].line;
    for (const p of g.instances) add(p.label,'probe-'+(i+1),
      [where(g.site),where(g.holdingSite),p.identity,p.owner,p.member,p.timer?'tickets '+(p.previous??'-')+'→'+p.timer:
        'write '+p.write+' holder '+p.holder+(p.storageWrite?' storage '+p.storageWrite:'')].join(' '));
  }
  return records;
}
export function compile(sets) {
  const inputs=[],excluded=[],sessions=[],batches=[];
  for (const [home,ids] of sets) {
    const records=load(home,ids);
    sessions.push(...records);
    inputs.push(integrity(home,ids,records));
    const end=read(join(home,'end.json'));
    for (const b of end.batches) {
      if (!ids.includes(b.id)) {
        assert.ok(b.errors.length && b.id==='VS02');
        const trials=read(b.vs).cases[0].trials;
        assert.ok(trials.length===2 && trials.every(r=>r.error==='cdp is not defined' && !r.probe &&
          r.cycles.length===1 && r.cycles[0].cycle===0));
        excluded.push({file:b.vs,sha256:digest(b.vs),starts:trials.length,error:trials[0].error});
        continue;
      }
      const group=records.filter(r=>basename(resolve(r.folder,'../..'))===b.label);
      assert.equal(group.length,b.id==='VS02'?12:6);
      const setup={label:b.label,ms:b.elapsedMs,exportMs:b.exportMs,installMs:b.steps.install?.ms??0,
        measureMs:b.steps.measure.ms,nonSessionInMeasureMs:b.steps.measure.ms-sum(group,r=>r.ms)};
      if (b.vs) {
        const v=read(b.vs).cases[0];
        setup.buildMs=Object.values(v.builds).map(x=>x.ms);
        setup.instrumentedBuildMs=Object.values(v.instrumented).map(x=>x.ms);
        setup.file=b.vs;
      }
      batches.push(setup);
    }
  }
  for (const key of ['profile','isolate']) assert.equal(new Set(sessions.map(r=>r.meta[key])).size,sessions.length);
  const start=read(join(sets[0][0],'start.json'));
  for (const [dir] of sets.slice(1)) {
    const next=read(join(dir,'start.json'));
    assert.deepEqual(start.inputs,next.inputs);
    assert.deepEqual(start.runtime,next.runtime);
  }
  const sessionsTsv=[['case','version','mode','repeat','targetLive','peerLive','defaultClusters','targetDisplayed',
    'traceToTarget','nativeJoin','probeTop','browserMs','snapshotMs','bridgeMs','bytes','defaultMs','queryMs',
    'throughDefaultMs','throughQueryMs','peakKiB','receipt','sidecar','status']];
  const results={};
  for (const id of cases) {
    const rows=sessions.filter(r=>r.id===id).sort((a,b)=>a.rep-b.rep);
    if (!rows.length) continue;
    assert.equal(rows.length,24);
    const item=results[id]={};
    for (const side of ['old','fixed']) {
      const group=rows.filter(x=>x.side===side);
      const byArm=Object.fromEntries(['baseline','B','C','D'].map(m=>[m,totals(group.filter(r=>r.arm===m))]));
      item[side]={...byArm,...costs(group)};
      for (const r of group) {
        const t=timing(r),e=totals([r]);
        sessionsTsv.push([id,side,r.arm,r.rep,e.retained,e.peerAlive,e.groups?.[0],e.mainOnPath,e.mainDirectTrace,
          e.registeredOnMainPath,e.top?.[0],t.browser,t.capture,t.bridge,t.bytes,t.defaultMs,t.queryMs,t.throughDefault,
          t.throughQuery,t.workerPeakKiB,r.file,short(r.folder),r.error??'complete']);
      }
    }
  }
  const bytes=sum(sessions,r=>timing(r).bytes);
  const current={version:1,inputs,excluded,base,started:start.start,
    finished:read(join(sets.at(-1)[0],'end.json')).finished,applications:start.inputs,runtime:start.runtime,memlab:start.memlab,
    sessions:sessions.length,partial:sessions.filter(r=>r.error).map(({file,name,error})=>({file,name,error})),
    shots:sum(sessions,r=>r.meta.shots.length),bytes,batches,results};
  const traces=[['case','mode','repeat','subject','type','detail'],...sessions
    .filter(s=>s.side==='old').flatMap(excerpts)];
  return {'results.json':JSON.stringify(current,null,2)+'\n',
    'witnesses.tsv':traces.map(row=>row.join('\t')).join('\n')+'\n',
    'sessions.tsv':sessionsTsv.map(row=>row.join('\t')).join('\n')+'\n'};
}

if (process.argv[1]===import.meta.filename) {
  const [root,vs]=process.argv.slice(2);
  const sets=root?(vs?[[root,cases.slice(1)],[vs,['VS02']]]:[[root,read(join(root,'start.json')).ids]]):
    read(join(here,'results.json')).inputs.map(x=>[x.home,x.ids]);
  const output=compile(sets.map(([home,ids])=>[resolve(home),ids]));
  for (const [name,text] of Object.entries(output)) {
    if (!root) assert.equal(readFileSync(join(here,name),'utf8'),text,name);
    else writeFileSync(join(root,name),text,{flag:'wx'});
  }
  const result=JSON.parse(output['results.json']);
  console.log(root?'Created result files in '+root:'Verified stored results',result.sessions,'sessions',result.shots,'snapshots',result.bytes,'bytes');
}
