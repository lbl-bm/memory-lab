import assert from 'node:assert/strict';
import {mkdir,readFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,call,independentOracle} from './score.mjs';
const out=resolve(process.argv[2]??'runs/bench');await mkdir(out,{recursive:true});
const raw=resolve('runs'),lock=await json('examples/terminal-receipts/inputs.json'),rows=[],io=[];
const profiles=['r4','strict','conditional'];
for(const rep of ['a','b']){
  const wins=lock.windows.filter(x=>x.rep===rep&&x.flag==='on');
  for(const [i,x] of wins.entries()){
    const dir=join(raw,x.set,x.name),o=await independentOracle(dir,x.paths),s=join(dir,'series.json'),d=join(out,rep+'-'+x.name);
    try{const prior=await json(join(d,'timing.json'));assert.equal(prior.input,x.paths['series.json']);rows.push(prior);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
    const j=(i+(rep==='a'?0:1))%3,order=[...profiles.slice(j),...profiles.slice(0,j)],methods={};
    for(const mode of order){
      const result=await call(mode==='r4'?'r4':'r17',s,join(d,mode),o,{conditional:mode==='conditional'});
      assert.equal(result.status,'produced');methods[mode]={ms:result.ms,workerMs:result.workerMs,peakKiB:result.peakKiB,order:result.order,metrics:result.metrics,
        rankingHash:result.rankingHash,selectionHash:result.selectionHash,proof:result.proof,expansion:result.expansion,source:result.result};
    }
    const measured={rep,id:x.name,input:x.paths['series.json'],order,methods};await save(join(d,'timing.json'),measured);rows.push(measured);
  }
}
for(const rep of ['a','b'])for(const f of ['abort','stream'])for(const id of ['omission','released','standby','second-owner']){
  const name=f+'-'+id,dir=join(raw,rep+'-on',name),cap=await json(join(dir,'capture.json')),o=await independentOracle(dir,cap.files),methods={};
  for(const mode of profiles){
    const d=join(out,'io-v2',rep+'-'+name,mode);await mkdir(d,{recursive:true});
    const env={...process.env,MEMLAB_R17_IO_DIR:d,NODE_OPTIONS:((process.env.NODE_OPTIONS??'')+' --require="'+resolve('examples/terminal-receipts/io-probe.cjs').replaceAll('\\','/')+'"').trim()};
    const result=await call(mode==='r4'?'r4':'r17',join(dir,'series.json'),join(d,'cli'),o,{env,conditional:mode==='conditional'});assert.equal(result.status,'produced',result.error);
    const parts=await Promise.all((await readdir(d)).filter(n=>n.startsWith('io-')).map(n=>json(join(d,n))));assert.ok(parts.length>=2);
    methods[mode]=Object.fromEntries(Object.keys(parts[0]).map(k=>[k,parts.reduce((v,x)=>v+x[k],0)]));
  }
  io.push({rep,id:name,methods});
}
await save(join(out,'results.json'),{rows,io});console.log(rows.length,'cold windows',io.length,'metered windows');
