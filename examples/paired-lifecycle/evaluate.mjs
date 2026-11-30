import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {score,hash,digest} from './score.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),home=new URL('./',import.meta.url);
const [outArg,batch,inputs='runs',freezeMode='locked']=process.argv.slice(2);
const paths={
 h3:['quality-v1','quality-repeat','../memory-lab-retention-quality/runs'],h4:['browser-witness','browser-repeat','../memory-lab-browser-retention-witness/runs'],
 h5:['review-primary','review-repeat','../memory-lab-registration-review/runs/isolated-action'],h6:['dispatch-primary','dispatch-repeat','../memory-lab-dispatch-witness/runs'],
 h7:['r7-primary','r7-repeat','../memory-lab-lifecycle-ranking/runs'],h8:['r8-primary','r8-repeat','../memory-lab-offline-retention-paths/runs'],
 prefix:['r9-primary','r9-repeat','../memory-lab-retention-member-turnover/runs'],full:['r9-primary','r9-repeat','../memory-lab-retention-member-turnover/runs'],
 h10:['r10-primary','r10-repeat','../memory-lab-fair-path-scheduling/runs'],
 dev:['r11-dev-a','r11-dev-b',inputs],held:['r11-held-a','r11-held-b',inputs],confirm:['r11-confirm-a','r11-confirm-b',inputs]};
if(!outArg||!paths[batch]||!['locked','recapture'].includes(freezeMode))throw Error('Usage: evaluate.mjs NEW_OUTPUT h3|h4|h5|h6|h7|h8|prefix|full|h10|dev|held|confirm [CAPTURE_PARENT] [locked|recapture] [FROZEN_ENGINE]');
const out=resolve(outArg), json=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const plan=await json(new URL('plan.json',home)),previous=await json(resolve(root,'../memory-lab-fair-path-scheduling/examples/fair-paths/results.json'));
const finalEngine='ffe6653ec91520dee251753502c9a83268601f61', initialEngine='4c5e2c5d8a888127ec7fa4c73fe973802a7373c1', candidate=process.argv[6]??finalEngine;
assert.ok([initialEngine,finalEngine].includes(candidate),'Use a frozen R11 engine');
const extra=await json(new URL('confirmation-plan.json',home));
const refs={r4:plan.r4,r11:candidate},engines={};await mkdir(out);
for(const [key,ref] of Object.entries(refs)){
 const dir=join(out,key);await mkdir(dir);
 const t=spawnSync('git',['archive','--format=tar',ref,'--','src','package.json'],{cwd:root,windowsHide:true,maxBuffer:12*1024**2});
 assert.equal(t.status,0,String(t.stderr));const u=spawnSync('tar',['-xf','-','-C',dir],{input:t.stdout,windowsHide:true});assert.equal(u.status,0,String(u.stderr));
 engines[key]=join(dir,'src/cli.mjs');
}
async function run(engine,series,dst,pair){
 const args=[engines[engine],'candidates','--rank-retention','--series',series,'--output',dst];if(pair)args.push('--paired-workflow',pair);
 const now=performance.now(),r=spawnSync(process.execPath,args,{windowsHide:true,encoding:'utf8',maxBuffer:12*1024**2,timeout:175000});
 const info={ms:Math.round(performance.now()-now),exit:r.status};await save(dst+'-invocation.json',{executable:process.execPath,args,...info});
 if(![0,2].includes(r.status))return {...info,status:'process-failed',error:r.error?.message??r.stderr,stdout:r.stdout};
 try{const e=JSON.parse(r.stdout);assert.ok(e.resultPath);return {...info,status:'produced',report:await json(e.resultPath),markdownHash:digest(await readFile(e.markdownPath))};}
 catch(err){return {...info,status:'no-usable-output',error:err.message};}
}
async function verify(dir,files){for(const [p,sum] of Object.entries(files))assert.equal(digest(await readFile(join(dir,p))),sum,p);}
const [first,second,raw]=paths[batch],fresh=['dev','held','confirm'].includes(batch),horizon=['prefix','full'].includes(batch)?batch:'original',sets=[];
for(const name of [first,second]){
 const base=resolve(root,raw,name),bytes=await readFile(join(base,'freeze.json')),manifest=JSON.parse(bytes);
 const history=previous.sets.find(s=>s.name===name&&s.horizon===horizon),digestOfManifest=digest(bytes);
 if(history)assert.equal(digestOfManifest,history.manifestSha256);
 else if(freezeMode==='locked'){
   const existing=await readFile(new URL('frozen-'+name.slice(4)+'.json',home),'utf8');
   assert.equal(existing.replaceAll('\r\n','\n'),bytes.toString().replaceAll('\r\n','\n'));
 }
 const specs=history?.rows??(batch==='confirm'?extra.cases:plan.cases.filter(c=>c.split===(batch==='dev'?'development':'held-out')));
 assert.deepEqual(manifest.cases.map(c=>c.id).sort(),specs.map(c=>c.id).sort());
 const set={name,horizon,manifestSha256:digestOfManifest,node:process.version,rows:[]};sets.push(set);await mkdir(join(out,name));
 for(const spec of specs){
   const rec=manifest.cases.find(c=>c.id===spec.id),dir=join(base,spec.id),work=join(out,name,spec.id);await mkdir(work);
   const row={id:spec.id,positive:spec.positive,split:spec.split,form:spec.family??spec.form,mode:spec.mode??null};set.rows.push(row);
   if(rec.status!=='frozen'&&!(fresh&&rec.status==='oracle-disagreement')){row.status=rec.status;row.captureError=rec.error??null;continue;}
   const check=async()=>{
     if(!fresh)return verify(dir,rec.files);
     assert.equal(digest(await readFile(join(dir,'pair.json'))),rec.pairSha256);
     for(const a of ['usual','reference'])await verify(join(dir,a),rec.arms[a].files);
   };await check();
   const series=fresh?join(dir,'usual/series.json'):join(dir,horizon==='original'?'series.json':horizon+'.json');
   row.seriesSha256=digest(await readFile(series));if(history)assert.equal(row.seriesSha256,spec.seriesSha256);
   const old=await run('r4',series,join(work,'baseline')),single=await run('r11',series,join(work,'single'));
   const paired=fresh?await run('r11',series,join(work,'paired'),join(dir,'pair.json')):null;
   const ref=fresh?await run('r4',join(dir,'reference/series.json'),join(work,'reference')):null;
   await check();
   const oracle=await json(join(dir,fresh?'usual/oracle.json':'oracle.json')),labels=oracle.labels??[oracle.labelId];
   const presence=horizon==='original'?(oracle.presence??[oracle.present]):oracle.presence[horizon];
   assert.equal(labels.length,spec.positive.length);
   row.r4=score(old,labels,spec.positive,presence);row.single=score(single,labels,spec.positive,presence);
   if(fresh){
     row.r11=score(paired,labels,spec.positive,presence);
     const ro=await json(join(dir,'reference/oracle.json')),sa=await json(join(dir,'usual/protocol.json')),sb=await json(join(dir,'reference/protocol.json'));
     row.reference=score(ref,ro.labels,spec.positive,ro.presence);
     row.capture={oracleCheck:rec.status,usual:{...rec.arms.usual,files:undefined},reference:{...rec.arms.reference,files:undefined},usualIds:labels,referenceIds:ro.labels,
       armOrder:((specs.findIndex(c=>c.id===spec.id)+manifest.orderOffset)%2===0)?['usual','reference']:['reference','usual'],
       sameBuild:sa.build===sb.build,sameRoute:sa.route===sb.route,sameCommonSteps:hash(sa.common)===hash(sb.common),sameReadyUI:hash(sa.pre)===hash(sb.pre),
       usualPre:sa.pre,referencePre:sb.pre,usualBeforeClose:sa.beforeClose,referenceBeforeClose:sb.beforeClose,usualPost:sa.post,referencePost:sb.post,action:sb.action,
       predeclaredUsual:spec.expectedUsual,predeclaredReference:spec.expectedReference};
     row.pairSha256=rec.pairSha256;
   }
   const next=fresh?row.r11:row.single;
   row.status=[row.r4,row.single,next,...(fresh?[row.reference]:[])].every(a=>a.status==='produced')?'paired':'unpaired';
   if(row.status==='paired'){
     row.sameSingleEvidence=row.r4.evidenceHash===row.single.evidenceHash;row.sameSingleMarkdown=row.r4.markdownHash===row.single.markdownHash;
     row.sameSelection=next.selectionHash===row.r4.selectionHash;row.preservedRows=row.r4.order.every(id=>next.order.includes(id));
     if(history){assert.equal(row.r4.orderHash,spec.r4.orderedHash);assert.equal(row.r4.selectionHash,spec.r4.selectedHash);}
     row.delta=Object.fromEntries(Object.keys(row.r4.metrics).map(k=>[k,next.metrics[k]-row.r4.metrics[k]]));
     row.delta.conservativeMRR=row.delta.positive===0&&row.r4.metrics.positive?row.delta.worstReciprocal/row.r4.metrics.positive:null;
   }
   console.log(name,horizon,spec.id,row.status);
 }
 await save(join(out,name,'scores.json'),set);
}
await save(join(out,'results.json'),{refs,sets});
