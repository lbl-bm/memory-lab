// Read the key only after collection. This module never runs in the browser
// or in a tool command that produces findings.
import assert from 'node:assert/strict';
import { read, modes } from '../../../toolbox/lib.mjs';
import { median } from '../../../experiments/memlab-route/evidence.mjs';
const point=s=>s.file+':'+s.line;
export function tagged(top,key) {
  if (!Array.isArray(top) || top.length>3) return false;
  return key.required.every(choices=>top.some(g=>{
    if (![g.write,g.holder].every(s=>/^[a-f0-9]{64}$/.test(s?.sourceHash)) ||
        g.instances.length!==3 || new Set(g.instances).size!==3) return false;
    const a=point(g.write),b=point(g.holder);
    return choices.includes(a===b?a:a+' > '+b);
  }));
}

const sum=(rows,key)=>rows.reduce((n,x)=>n+x[key],0);
const count=(rows,key)=>rows.every(r=>r[key]!=null)?sum(rows,key):null;
const med=(rows,key)=>median(rows.map(r=>r[key]));
export function score(spec,rows) {
  const keys=read(new URL('./keys.json',import.meta.url));
  assert.equal(rows.length,24,'Unexpected session count');
  const old=rows.filter(x=>x.side==='old'),fixed=rows.filter(x=>x.side==='fixed');
  const data={},costs={};
  const group=(side,mode)=>side.filter(r=>r.mode===mode).sort((a,b)=>a.rep-b.rep);
  for (const side of [old,fixed]) {
    for (const mode of modes) {
      const batch=group(side,mode);
      assert.deepEqual(batch.map(r=>r.rep),[1,2,3],'Unexpected repeat set');
      assert(batch.every(r=>r.id===spec.id && r.status==='completed' && r.subjects===3));
    }
    assert.equal(side.length,12);
  }
  const controls=rows.every(r=>r.peerAlive===true && r.peerBehavior==='checked' && r.reopen==='checked');
  const parity=[old,fixed].every(set=>new Set(set.map(r=>r.signature)).size===1);
  const safe=rows.every(r=>!r.blamedControls && !r.blamedReleased && (r.side==='old' || !r.top?.length));
  const retained=old.every(r=>r.retained===3),released=fixed.every(r=>r.retained===0);
  const paired=retained && released && controls && safe && parity;
  for (const mode of modes) {
    const before=group(old,mode),after=group(fixed,mode);
    const verified=paired && before.every(r=>r.top!==null)?before.filter(r=>tagged(r.top,keys[spec.id])).length:null;
    data[mode]={old:sum(before,'retained'),fixed:sum(after,'retained'),
      defaultEndpoint:count(before,'defaultEndpoint'),defaultOnPath:count(before,'defaultOnPath'),
      direct:count(before,'observedPaths'),nativeJoin:count(before,'joined'),
      domOld:count(before,'domLeads'),domFixed:count(after,'domLeads'),taggedSessions:verified,
      oldMs:med(before,'evidenceMs'),fixedMs:med(after,'evidenceMs')};
  }
  for (const [name,set] of [['old',old],['fixed',fixed]]) {
    const delta=(a,b)=>median(group(set,a).map((r,i)=>r.evidenceMs-group(set,b)[i].evidenceMs));
    costs[name]={probeMinusBaseline:delta('probe','baseline'),combinedMinusHeap:delta('combined','heap')};
  }
  const repeatGate=spec.requireTagged===true;
  const passes=!repeatGate || (data.probe.taggedSessions===3 && data.combined.taggedSessions===3);
  const status=!controls || !safe || !parity?'control-failure':!retained?'not-reproduced':!released?'release-not-confirmed':
    !passes?'tagged-regression':'paired';
  return {id:spec.id,name:spec.name,category:spec.status,status,sessions:rows.length,
    gate:controls&&parity&&safe&&(spec.status==='candidate'||(paired&&passes)),
    controls,parity,safe,retained,released,paired,data,costs};
}
