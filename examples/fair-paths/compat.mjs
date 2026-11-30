import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {digest,fingerprint} from './score.mjs';
const [outArg,archives='runs/eval-fresh',inputs='runs']=process.argv.slice(2);
if(!outArg)throw Error('Usage: compat.mjs NEW_OUTPUT [ARCHIVES] [CAPTURE_PARENT]');
const out=resolve(outArg),json=async p=>JSON.parse(await readFile(p,'utf8'));await mkdir(out);
const seriesDir=resolve(inputs,'r10-primary/D1'),series=await json(join(seriesDir,'series.json')),o=await json(join(seriesDir,'oracle.json'));
for(const p of series.points)p.path=resolve(seriesDir,p.path);
const unsafeEvidence={...series,points:series.points.map((p,i)=>i===2?{...p,epochId:'different-capture-epoch'}:p)};
const invalid=join(out,'mixed-epochs.json');await writeFile(invalid,JSON.stringify(unsafeEvidence),{flag:'wx'});
const snapshot=series.points.at(-2).path,byMethod={};
for(const k of ['r4','r10']){
  const cli=resolve(archives,k,'src/cli.mjs'), results=byMethod[k]={};
  for(const [name,args] of Object.entries({
    help:['--help'],incoming:['incoming','--snapshot',snapshot,'--node-id',String(o.labels[0])],
    paths:['paths','--snapshot',snapshot,'--root-ids',series.rootIds.join(','),'--node-id',String(o.labels[0])],
    zero:['paths','--snapshot',snapshot,'--root-ids',series.rootIds.join(','),'--node-id',String(o.labels[0]),'--max-edges','0'],
    invalid:['candidates','--series',invalid,'--rank-retention']})){
    const full=name==='help'?args:[...args,'--output',join(out,k,name)];
    const p=spawnSync(process.execPath,[cli,...full],{windowsHide:true,timeout:90000,encoding:'utf8'});
    assert.ok([0,2].includes(p.status),p.stderr);
    if(name==='help'){results[name]={hash:digest(p.stdout),exit:p.status};continue;}
    const env=JSON.parse(p.stdout),report=await json(env.resultPath);delete report.resources;delete report.searchElapsedMs;
    results[name]={exit:p.status,hash:fingerprint(report),outcome:report.evidence?.outcome??null,
      stop:report.evidence?.stopReason??null,rankStatus:report.retentionRanking?.status??null,
      reason:report.retentionRanking?.reason??null,anomaly:report.retentionRanking?.anomalyAssessment.status??null,
      selected:report.retentionRanking?.ranked.length??null};
  }
}
const equal=Object.fromEntries(Object.keys(byMethod.r4).map(k=>[k,byMethod.r4[k].hash===byMethod.r10[k].hash]));
await writeFile(join(out,'results.json'),JSON.stringify({byMethod,equal},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({byMethod,equal}));
