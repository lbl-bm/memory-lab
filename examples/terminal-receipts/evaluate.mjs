import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,call,engines,independentOracle} from './score.mjs';
const [kind,rep,dest,lockPath='examples/terminal-receipts/inputs.json',rawArg='runs']=process.argv.slice(2);
const out=resolve(dest),raw=resolve(rawArg);await mkdir(out,{recursive:true});const lock=await json(lockPath),rows=[];
if(kind==='new'){
  const selected=lock.windows.filter(r=>r.rep===rep&&r.flag==='on');assert.equal(selected.length,20);
  for(const [i,x] of selected.entries()){
    const dir=join(raw,x.set,x.name),where=join(out,x.name);await mkdir(where,{recursive:true});
    const series=join(dir,'series.json');for(const [f,h] of Object.entries(x.paths))assert.equal(sha(await readFile(join(dir,f))),h);
    const oracle=await independentOracle(dir,x.paths),row={rep,id:x.name,positive:x.positive,input:x.paths['series.json'],oracle,methods:{}};rows.push(row);
    const base=['r4','r14','r15','r16','r17'],j=(i+(rep==='b'?2:0))%base.length;
    for(const m of [...base.slice(j),...base.slice(0,j)])row.methods[m]=await call(m,series,join(where,m),oracle,{conditional:m==='r17'});
    // The descriptor is removed without altering any heap or action bytes.
    const s=await json(series);delete s.terminalReceipt;s.points.forEach(p=>p.path=join(dir,p.path));
    const unbound=join(where,'no-receipt.json');await save(unbound,s);row.without=await call('r17',unbound,join(where,'without'),oracle);
    row.status=[...Object.values(row.methods),row.without].every(m=>m.status==='produced')?'produced':'failed';
    await save(join(where,'score.json'),row);console.log(rep,x.name,row.status,row.methods.r17.proof?.reason??'joined',row.methods.r17.order);
  }
}else if(kind==='history'){
  const prior=await json(join(engines.r16,'examples/aba-ownership/results.json'));
  for(const x of prior.rows.filter(r=>r.rep===rep)){
    const p=await json(join(engines.r16,x.methods.r4.localResult)),o={labels:x.oracle.ids,positive:x.positive,presence:x.oracle.presence},where=join(out,x.cohort+'-'+x.id);
    const series=p.input.seriesPath;assert.equal(sha(await readFile(series)),x.input.seriesSha256);
    const next=await call('r17',series,where,o),row={rep,id:x.id,cohort:x.cohort,positive:x.positive,input:x.input.seriesSha256,oldMetrics:x.methods.r4.metrics,
      oldRank:x.methods.r4.conservativeHash,oldSelection:x.methods.r4.selectionHash,next,archivedPaired:{r14:x.methods.r14Paired?.metrics??null,r15:x.methods.r15Paired?.metrics??null}};
    row.same=next.rankingHash===row.oldRank&&next.selectionHash===row.oldSelection;
    if(x.counterfactual)row.twin={same:x.counterfactual.sameAlgorithmOutput,alternatePositive:x.positive.map(()=>false),noReceipt:next.proof?.reason,added:next.proof?.added??null};
    rows.push(row);
  }
}else throw Error('bad set');
await save(join(out,'results.json'),{kind,rep,rows});
if(rows.some(r=>kind==='new'?r.status!=='produced':!r.same))process.exitCode=1;
