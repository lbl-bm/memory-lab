import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,readdir} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,engines,call,independentOracle} from './score.mjs';
const out=resolve(process.argv[2]??'runs/controls');await mkdir(out,{recursive:true});
const defaults=[],twins=[],paired=[],captureIO=[],cliGuards=[];
for(const [kind,series] of [['new',resolve('runs/a-on/abort-omission/series.json')],['sibling',resolve('runs/b-on/stream-sibling/series.json')],['old',resolve('../memory-lab-retention-quality/runs/quality-v1/A01/series.json')]]){
  for(const rank of [false,true]){
    const results={};for(const m of ['r4','r17']){
      const argv=[join(engines[m],'src/cli.mjs'),'candidates','--series',series,'--output',join(out,kind+'-'+rank+'-'+m),...(rank?['--rank-retention']:[])];
      const p=spawnSync(process.execPath,argv,{encoding:'utf8',windowsHide:true}),control=JSON.parse(p.stdout),raw=await json(control.resultPath);delete raw.resources;
      results[m]={exit:p.status,json:sha(Buffer.from(JSON.stringify(raw))),md:sha(await readFile(control.markdownPath))};
    }
    assert.deepEqual(results.r17,results.r4);defaults.push({kind,rank,results});
  }
}
for(const opts of [['--terminal-receipts'],['--rank-retention','--terminal-scope-diagnostic'],['--rank-retention','--aba-ownership','--terminal-receipts'],['--rank-retention','--terminal-receipts','--local-reference','unused']]){
  const p=spawnSync(process.execPath,[join(engines.r17,'src/cli.mjs'),'candidates','--series',resolve('runs/a-on/abort-omission/series.json'),'--output',out,...opts],{encoding:'utf8',windowsHide:true});
  assert.equal(p.status,1);cliGuards.push({opts,error:JSON.parse(p.stdout).error?.message});
}
const ref=await json(join(engines.r16,'examples/aba-ownership/results.json'));
for(const rep of ['a','b']){
  const scores=await json(resolve('runs/scored-'+rep+'/results.json'));
  for(const family of ['abort','stream']){
    const dir=resolve('runs/'+rep+'-on/'+family+'-omission'),s=join(dir,'series.json'),c=await json(join(dir,'capture.json'));
    const o=await independentOracle(dir,c.files);o.positive=o.positive.map(()=>false);
    const old=scores.rows.find(r=>r.id===family+'-omission'),candidate=await call('r17',s,join(out,rep+'-'+family+'-counter'),o,{conditional:true});
    const strict=await call('r17',s,join(out,rep+'-'+family+'-strict'),o);
    twins.push({rep,family,series:sha(await readFile(s)),receipt:c.files['terminal.json'],same:candidate.rankingHash===old.methods.r17.rankingHash,
      candidateMetrics:candidate.metrics,strictMetrics:strict.metrics,guard:strict.proof.reason});
  }
  for(const cohort of ['r13','r15']){
    const x=ref.rows.find(v=>v.rep===rep&&v.cohort===cohort&&v.id==='S3'),p=await json(join(engines.r16,x.methods.r14Paired.localResult));
    const s=p.input.seriesPath,pair=join(dirname(dirname(s)),'pair.json'),o={labels:x.oracle.ids,positive:x.positive,presence:x.oracle.presence};
    for(const m of ['r14','r15']){
      const result=await call(m,s,join(out,rep+'-'+cohort+'-'+m),o,{pair});
      assert.equal(result.rankingHash,x.methods[m+'Paired'].conservativeHash);
      paired.push({rep,cohort,id:x.id,method:m,metrics:result.metrics,digest:result.rankingHash,reason:result.pairReason});
    }
  }
}
for(const family of ['abort','stream'])for(const flag of ['off','on']){
  const path=join(out,'capture-io-'+family+'-'+flag);await mkdir(path,{recursive:true});
  const env={...process.env,MEMLAB_R17_IO_DIR:path,NODE_OPTIONS:((process.env.NODE_OPTIONS??'')+' --require="'+resolve('examples/terminal-receipts/io-probe.cjs').replaceAll('\\','/')+'"').trim()};
  const p=spawnSync(process.execPath,['examples/terminal-receipts/capture.mjs',path,'a',flag,family+'-omission'],{encoding:'utf8',env,windowsHide:true,timeout:90000});
  assert.equal(p.status,0,p.stderr||p.stdout);const parts=await Promise.all((await readdir(path)).filter(n=>n.startsWith('io-')).map(n=>json(join(path,n))));
  const sums=Object.fromEntries(Object.keys(parts[0]).map(k=>[k,parts.reduce((n,x)=>n+x[k],0)]));
  const cap=await json(join(path,family+'-omission','capture.json'));captureIO.push({family,flag,reads:sums,actualWrittenBytes:cap.heapBytes,
    cdp:cap.cdp,collectorCosts:cap.cost,wallMs:cap.wallMs});
}
await save(join(out,'results.json'),{defaults,cliGuards,twins,paired,captureIO});console.log('Defaults',defaults.length,'same-byte complete-receipt controls',twins.length);
