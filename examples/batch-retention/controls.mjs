import assert from 'node:assert/strict';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {call,engines,json,grade,asHash} from './score.mjs';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const [kind,rootArg='runs',outArg='runs/checks',mainArg='runs/scored']=process.argv.slice(2);
const root=resolve(rootArg),out=resolve(outArg),main=resolve(mainArg);await mkdir(out,{recursive:true});
const rows=[];
if(kind==='history'){
  const prev=engines.r17,archive=await json(join(prev,'examples/terminal-receipts/results.json'));
  const list=[...archive.history.map(x=>({rep:x.rep,case:x.cohort+'-'+x.id,input:x.input,ref:x.now,oldHash:x.oldRank,sel:x.oldSelection})),
    ...[...archive.rows,...archive.late].map(x=>({rep:x.rep,case:'r17-'+x.id,input:x.input,ref:x.methods.r4,oldHash:x.methods.r4.rankingHash,sel:x.methods.r4.selectionHash}))];
  for(const [i,x] of list.entries()){
    const dir=join(out,kind,String(i));await mkdir(dir,{recursive:true});
    try{rows.push(await json(join(dir,'row.json')));continue;}catch(e){if(e.code!=='ENOENT')throw e;}
    const raw=await json(join(prev,x.ref.result)),series=raw.input.seriesPath;assert.equal(sha(await readFile(series)),x.input);
    const target=x.ref.targets.filter(t=>t.positive).map(t=>t.id),run=await call('conservative',series,dir,target);
    const row={rep:x.rep,id:x.case,input:x.input,oldRank:x.oldHash,oldSelection:x.sel,newRank:run.rankingHash,newSelection:run.selectionHash,
      same:run.rankingHash===x.oldHash&&run.selectionHash===x.sel,reason:run.reason,status:run.status,targets:target.length,metrics:run.metrics,result:run.result};
    await save(join(dir,'row.json'),row);rows.push(row);
  }
}else if(kind==='controls'){
  for(const rep of ['a','b'])for(const family of ['channel','mutation']){
    const id=family+'-replace',dir=join(root,rep,id),s=await json(join(dir,'series.json')),ref=await json(join(main,rep,id,'score.json')),targets=ref.oracle.targets;
    const alt={
      missing:x=>{delete x.batchWork;},wrongEpoch:x=>{x.batchWork.epoch='another';},
      uneven:x=>{for(const a of x.batchWork.points[2].samples){a[0]++;a[1]++;}},
      unfinished:x=>{x.batchWork.points[4].samples[2][2]=1;},noFence:x=>{x.batchWork.points[1].taskAcks=0;},
      reordered:x=>{x.batchWork.points.reverse();},substituted:x=>{x.points[2].sha256='0'.repeat(64);x.batchWork.points[2].sha256=x.points[2].sha256;}};
    for(const [tag,mutate] of Object.entries(alt)){
      const clone=structuredClone(s);clone.points.forEach(p=>p.path=join(dir,p.path));mutate(clone);
      const d=join(out,kind,rep,id,tag);await mkdir(d,{recursive:true});const desc=join(d,'series.json');await save(desc,clone);
      const a=await call('structural',desc,d,targets),base=ref.outputs.series.r4;
      rows.push({kind:'ablation',rep,id,tag,status:a.status,reason:a.reason,same:a.rankingHash===base.rankingHash,work:a.work?.totalGraphWork,result:a.result});
    }
    for(const mode of ['accumulate','replace'])for(const horizon of ['series','extended']){
      const name=family+'-'+mode,r=await json(join(main,rep,name,'score.json')),file=join(root,rep,name,horizon+'.json');
      const d=join(out,kind,rep,name,'twin-'+horizon),v=await call('structural',file,d,[]);
      const expected=r.outputs[horizon].structural,twin=family+'-'+(mode==='accumulate'?'late':'lateReplace'),
        physical=await json(join(main,rep,twin,'score.json'));
      const profile=(o,h)=>{const idx=h==='series'?5:6,cp=[...o.stages.slice(0,5),o.stages[idx]];return cp.map(st=>Object.entries(st.lanes[0]).map(([slot,id])=>[slot,o.main.includes(id)?o.main.indexOf(id)+1:'baseline']).sort());};
      const matched=asHash(profile(r.oracle,horizon))===asHash(profile(physical.oracle,horizon));
      rows.push({kind:'identical-input-counterfactual',rep,id:name,horizon,sourceSha:sha(await readFile(file)),
        same:v.rankingHash===expected.rankingHash&&asHash((await json(v.result)).batchRetention)===asHash((await json(expected.result)).batchRetention),alternateNormalReview:v.metrics.review,independentControl:twin,matchedRouteShape:matched,
        lateWitness:physical.oracle.audit.find(a=>a.event==='exported-and-cleared'),result:v.result});
    }
  }
  // No options: compare the public default JSON and Markdown, stripping only the measured timing/RSS fields.
  for(const [rep,id] of [['a','channel-accumulate'],['b','mutation-lateReplace']]){
    const s=join(root,rep,id,'series.json'),a=await call('r4',s,join(out,kind,rep,'default-r4'),[],{plain:true}),
      b=await call('conservative',s,join(out,kind,rep,'default-new'),[],{plain:true});
    delete a.raw.resources;delete b.raw.resources;
    const md=async run=>await readFile(join(dirname(resolve(run.result)),'candidates.md'),'utf8');
    rows.push({kind:'default',rep,id,same:asHash(a.raw)===asHash(b.raw)&&a.code===b.code&&await md(a)===await md(b),original:a.result,next:b.result});
  }
}else if(kind==='io'){
  for(const rep of ['a','b'])for(const id of ['channel-replace','mutation-released','mutation-lateReplace','channel-rotate']){
    const methods={};for(const name of ['r4','r17','conservative','structural']){
      const d=join(out,kind,rep,id,name);await mkdir(d,{recursive:true});
      const env={...process.env,MEMLAB_R17_IO_DIR:d,NODE_OPTIONS:((process.env.NODE_OPTIONS??'')+' --require="'+resolve('examples/terminal-receipts/io-probe.cjs').replaceAll('\\','/')+'"').trim()};
      const v=await call(name,join(root,rep,id,'series.json'),join(d,'actual'),[],{env});assert.equal(v.status,'produced');
      const parts=await Promise.all((await readdir(d)).filter(n=>n.startsWith('io-')).map(n=>json(join(d,n))));assert.ok(parts.length>=2);
      methods[name]={result:v.result,...Object.fromEntries(Object.keys(parts[0]).map(k=>[k,parts.reduce((n,x)=>n+x[k],0)]))};
    }
    const equal=Object.values(methods).every(x=>['heapReads','heapBytes','heapParses','decodedNodes','decodedEdges'].every(k=>x[k]===methods.r4[k]));
    rows.push({rep,id,same:equal,methods});
  }
}else if(kind==='collection-io'){
  for(const [rep,id] of [['a','channel-late'],['b','mutation-lateReplace']]){
    const d=join(out,kind,rep);await mkdir(d,{recursive:true});
    const env={...process.env,MEMLAB_R17_IO_DIR:d,NODE_OPTIONS:((process.env.NODE_OPTIONS??'')+' --require="'+resolve('examples/terminal-receipts/io-probe.cjs').replaceAll('\\','/')+'"').trim()};
    const p=spawnSync(process.execPath,['examples/batch-retention/capture.mjs',join(d,'raw'),rep,id],{env,windowsHide:true,encoding:'utf8',timeout:90000});
    assert.equal(p.status,0,p.stderr);const files=(await readdir(d)).filter(f=>f.startsWith('io-')),meters=await Promise.all(files.map(f=>json(join(d,f))));
    assert.ok(meters.length);rows.push({rep,id,heaps:7,meters,same:meters.every(m=>m.heapReads===0&&m.heapParses===0)});
  }
}else if(kind==='tests'){
  const branches={r4:engines.r4,repair:resolve(process.env.LOCALAPPDATA,'MemoryLab/worktrees/r18-path-correctness'),r18:resolve('.')};
  function run(branch,which,args){
    const p=spawnSync(process.execPath,args,{cwd:branches[branch],encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024,timeout:1200000});
    const str=p.stdout+'\n'+p.stderr,n=k=>Number(str.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1]??-1);
    const receipt={which,branch,exit:p.status,argv:args,tests:n('tests'),pass:n('pass'),fail:n('fail'),skipped:n('skipped'),
      failures:[...str.matchAll(/^not ok \d+ - ([^\r\n]+)/gm)].map(m=>m[1]),logSha256:sha(Buffer.from(str))};
    return {receipt,str};
  }
  const targs=['--test','--test-concurrency=1','--test-reporter=tap'];
  const tracked=spawnSync('git',['ls-files','-z','--','test/*.test.mjs'],{encoding:'utf8'}).stdout.split('\0').filter(Boolean);
  for(const [branch,which,args] of [
    ['repair','bounded',['test/candidate-paths.test.mjs','test/fair-path-scheduling.test.mjs']],
    ['r18','original-bounded',['--test-name-pattern=bounded edge slices','test/candidate-paths.test.mjs']],
    ['r18','focused',['test/batch-retention.test.mjs','test/terminal-receipts.test.mjs','test/retention-ranking.test.mjs']],
    ['r18','full',tracked]]){
    const {receipt,str}=run(branch,which,[...targs,...args]);await writeFile(join(out,which+'.tap'),str,{flag:'wx'});rows.push(receipt);console.log(which,receipt.tests,receipt.pass,receipt.fail,receipt.failures);
  }
}else throw Error('Unknown verification group');
await save(join(out,kind+'.json'),rows);
if(rows.some(r=>r.same===false))process.exitCode=1;
console.log(kind,rows.length);
