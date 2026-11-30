import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {score,digest,fingerprint} from './score.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)), home=new URL('./',import.meta.url);
const [dest,batch,freshParent='runs',mode='locked']=process.argv.slice(2);
const map={
  h3:['quality-v1','quality-repeat','../memory-lab-retention-quality/runs'],
  h4:['browser-witness','browser-repeat','../memory-lab-browser-retention-witness/runs'],
  h5:['review-primary','review-repeat','../memory-lab-registration-review/runs/isolated-action'],
  h6:['dispatch-primary','dispatch-repeat','../memory-lab-dispatch-witness/runs'],
  h7:['r7-primary','r7-repeat','../memory-lab-lifecycle-ranking/runs'],
  h8:['r8-primary','r8-repeat','../memory-lab-offline-retention-paths/runs'],
  prefix:['r9-primary','r9-repeat','../memory-lab-retention-member-turnover/runs'],
  full:['r9-primary','r9-repeat','../memory-lab-retention-member-turnover/runs'],
  fresh:['r10-primary','r10-repeat',freshParent], orders:['r10-primary','r10-repeat',freshParent]};
if(!dest||!Object.hasOwn(map,batch)||!['locked','recapture'].includes(mode))throw Error('Usage: evaluate.mjs NEW_OUTPUT h3|h4|h5|h6|h7|h8|prefix|full|fresh|orders [R10_PARENT] [locked|recapture]');
const out=resolve(dest), json=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const hist=await json(resolve(root,'../memory-lab-retention-member-turnover/examples/member-turnover/results.json'));
const plan=await json(new URL('plan.json',home)),impl='b318fbf1c60bfc7c6d38e1c48ec91839fcc96eaa';
const refs={r4:plan.r4,r10:impl},archives={};
await mkdir(out,{recursive:false});
for(const [k,ref] of Object.entries(refs)){
  for(const diagnostic of [false,true]){
    const name=diagnostic?k+'-audit':k,dir=join(out,name);
    await mkdir(dir);
    const pack=spawnSync('git',['archive','--format=tar',ref,'--','src','package.json'],{cwd:root,maxBuffer:8*1024**2,windowsHide:true});
    assert.equal(pack.status,0,String(pack.stderr));
    const untar=spawnSync('tar',['-xf','-','-C',dir],{input:pack.stdout,windowsHide:true});
    assert.equal(untar.status,0,String(untar.stderr));
    if(diagnostic){
      const path=join(dir,'src/candidates.mjs'),source=await readFile(path,'utf8');
      const needle="from './candidate-paths.mjs'";
      assert.equal(source.split(needle).length,2);
      await writeFile(path,source.replace(needle,"from './order-audit.mjs'"));
      await writeFile(join(dir,'src/order-audit.mjs'),await readFile(new URL('order-audit.mjs',home)),{flag:'wx'});
    }
    archives[name]=join(dir,'src/cli.mjs');
  }
}
async function verify(dir,files){for(const [file,hash] of Object.entries(files))assert.equal(digest(await readFile(join(dir,file))),hash,file);}
async function run(method,series,dir,order=null,rank=true){
  const name=method+(order?'-'+order:rank?'':'-default'), auditPath=join(dir,name+'-audit.json');
  const args=[archives[method+(order?'-audit':'')],'candidates',...(rank?['--rank-retention']:[]),'--series',series,'--output',join(dir,name)];
  const start=performance.now();
  const p=spawnSync(process.execPath,args,{windowsHide:true,timeout:120000,maxBuffer:8*1024**2,encoding:'utf8',
    env:order?{...process.env,MEMORY_LAB_TEST_ORDER:order,MEMORY_LAB_TEST_AUDIT:auditPath}:process.env});
  const details={exit:p.status,ms:Math.round(performance.now()-start)};
  await save(join(dir,name+'-invocation.json'),{...details,executable:process.execPath,args});
  if(![0,2].includes(p.status)) return {...details,status:'process-failed',error:p.error?.message??p.stderr,stdout:p.stdout};
  try {
    const env=JSON.parse(p.stdout),report=await json(env.resultPath);
    assert.equal(!!report.retentionRanking,rank);
    return {...details,status:'produced',report,markdownHash:digest(await readFile(env.markdownPath)),...(order?{audit:await json(auditPath)}:{})};
  }catch(e){return {...details,status:'no-usable-output',error:e.message};}
}
const [primary,repeat,parent]=map[batch], fresh=['fresh','orders'].includes(batch),sets=[];
for(const name of [primary,repeat]){
  const horizon=fresh||batch.startsWith('h')?'original':batch;
  const history=hist.sets.find(s=>s.name===name&&s.horizon===horizon);
  const base=resolve(root,parent,name), bytes=await readFile(join(base,'freeze.json')),manifest=JSON.parse(bytes);
  const normalize=b=>b.toString().replaceAll('\r\n','\n');
  if(history) assert.equal(digest(bytes),history.manifestSha256);
  else if(mode==='locked') assert.equal(normalize(bytes),normalize(await readFile(new URL('frozen-'+name.slice(4)+'.json',home))));
  const set={name,horizon,manifestSha256:digest(bytes),browser:manifest.browser,node:process.version,rows:[]};sets.push(set);
  await mkdir(join(out,name));
  for(const spec of history?.rows??plan.cases){
    const f=manifest.cases.find(c=>c.id===spec.id),src=join(base,spec.id),dst=join(out,name,spec.id);
    const row={id:spec.id,split:spec.split,form:spec.form,source:spec.source??null,positive:spec.positive};set.rows.push(row);
    if(f?.status!=='frozen'){row.status=f?.status??'missing-capture';continue;}
    await verify(src,f.files);
    const series=join(src,horizon==='original'?'series.json':horizon+'.json');
    row.seriesSha256=digest(await readFile(series));if(history)assert.equal(row.seriesSha256,spec.seriesSha256);
    await mkdir(dst);
    const raw={};
    for(const k of Object.keys(refs)) {
      raw[k]={};
      if(batch==='orders'){
        for(const order of plan.orders) raw[k][order]=await run(k,series,dst,order);
      }else{
        raw[k].stock=await run(k,series,dst);
        if(!fresh&&k==='r4'&&raw[k].stock.report?.completeness.examinedEdges===plan.limits.maxEdges) raw[k].natural=await run(k,series,dst,'natural');
        if(fresh&&['D0','D1','D3','H0','H2'].includes(spec.id))raw[k].default=await run(k,series,dst,null,false);
      }
    }
    await verify(src,f.files);
    const oracle=await json(join(src,'oracle.json')),labels=oracle.labels??[oracle.labelId];
    const presence=horizon==='original'?(oracle.presence??[oracle.present]):oracle.presence[horizon];
    assert.equal(labels.length,spec.positive.length);
    if(fresh)row.capture={ms:oracle.ms,interferenceId:oracle.interferenceId,inDegree:oracle.interferenceInDegree,followupResponse:oracle.lastResponse,rootIds:(await json(series)).rootIds};
    for(const k of Object.keys(refs)){
      if(batch==='orders'){
        row[k]={};
        for(const order of plan.orders){
          const wire=raw[k][order],s=score(wire,spec,labels,presence);
          row[k][order]=s.status==='produced'?{status:s.status,selectedHash:s.selectedHash,orderedHash:s.orderedHash,rankingHash:s.rankingHash,pathsHash:s.pathsHash,
            targets:s.targets.map(t=>({id:t.id,rank:t.rank,stop:t.stop})),resources:s.resources,audit:wire.audit}:s;
        }
      }else{
        const s=row[k]=score(raw[k].stock,spec,labels,presence);
        if(s.status!=='produced')continue;
        const aud=raw[k].natural;
        if(aud){assert.equal(aud.status,'produced');assert.equal(score(aud,spec,labels,presence).pathsHash,s.pathsHash);}
        if(k==='r10'||aud||s.resources.charged<plan.limits.maxEdges){
          s.resources.actualEdges=aud?aud.audit.actualTotal:s.resources.charged;
          s.resources.actualSource=aud?'counted-matching-diagnostic':k==='r10'?'charged-at-iterator-yield':'search-ended-before-global-limit';
        }
        if(raw[k].default){
          const def=raw[k].default;
          if(def.report){const data={...def.report};delete data.resources;s.unrankedDefault={status:def.status,hash:fingerprint(data),markdownHash:def.markdownHash};}
          else s.unrankedDefault=def;
        }
        if(k==='r4'&&history){assert.equal(s.selectedHash,spec.r4.selectedHash);assert.equal(s.orderedHash,spec.r4.orderedHash);}
      }
    }
    row.status=Object.keys(refs).every(k=>batch==='orders'?plan.orders.every(order=>row[k][order].status==='produced'):row[k].status==='produced')?'paired':'unpaired';
    console.log(name,horizon,spec.id,row.status);
  }
  await save(join(out,name,'scores.json'),set);
}
await save(join(out,'results.json'),{refs,sets});
