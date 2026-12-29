// Keep the old frozen experiments runnable. Build the study-specific entry
// points under runs/ from their verified source, then check them on each call.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {root,read,digest,save} from '../../toolbox/lib.mjs';
import {hash} from '../../src/config.mjs';

const [cmd]=process.argv.splice(2,1),pilot=cmd.startsWith('pilot-');
process.env.MEMORY_LAB_STUDY='refutation';
process.env.MEMORY_LAB_PILOT=pilot?'1':'0';
const {frozenVersion}=await import('../operation-identity/freeze.mjs');
const here=import.meta.dirname,dir=join(root,'runs/rivals');
const entry=join(here,'frozen.json');
const inputs=['study.mjs','protocol.md','lib.mjs','review.mjs','../../tools/contrast.mjs','../refutation/locator.md'];
const tasks={...Object.fromEntries(['desk','stage','controls','blind','assess','export','run'].map(k=>[k,'holdout-225'])),
  record:'ablation',classify:'refutation',audit:'operation-identity',packets:'evidence-next',regrade:'evidence-next'};

function source(name){
  const folder=tasks[name];
  let s=readFileSync(join(here,'..',folder,name+'.mjs'),'utf8').replaceAll('\r\n','\n');
  // Only change module routing for the reused actions, including runSession.
  s=s.replace(/'(\.\.?\/[^']+\.mjs)'/g,(whole,path)=>{
    if(path.startsWith('../../')||path==='./run.mjs')return whole;
    if(path==='../holdout-225/lib.mjs'||(folder==='holdout-225'&&path==='./lib.mjs'))return "'../../experiments/rivals/lib.mjs'";
    if(path==='../ablation/record.mjs')return "'./record.mjs'";
    return "'../../experiments/"+(path.startsWith('../')?path.slice(3):folder+'/'+path.slice(2))+"'";
  });
  function change(from,to){
    assert.equal(s.split(from).length,2,'Unexpected baseline for '+name+' '+from);
    s=s.replace(from,()=>to);
  }
  if(name==='record'){
    change("onDemand&&arm==='C'?'E':arm","onDemand&&['B','C'].includes(arm)?'E':arm");
    change("onDemand&&meta.arm==='C'","onDemand&&['B','C'].includes(meta.arm)");
    change('const used=new Set();',`const plans=rows.filter(r=>r.op==='contrast');
  assert.equal(plans.length,arm==='C'?1:0);
  if(plans.length)assert.equal(rows[boundary+1],plans[0]);
  const used=new Set();`);
    change("if(['open','files','find','view','lock'].includes(op))return;", "if(['open','files','find','view','lock','contrast'].includes(op))return;");
    change('initial.bytes+final.bytes<=budget.submission','initial.bytes+final.bytes+(log.find(r=>r.op===\'contrast\')?.input??0)<=budget.submission');
  }
  if(name==='desk'){
    s="import {validate,guide as contrastGuide,forecast} from '../../experiments/rivals/review.mjs';\n"+s;
    change("if(ablation){\n  if(!['open'",`if(meta.arm==='C'){
  const err=validate(rows,locked,op,a,raw,locked?read(initial).bytes:0,budget.submission);
  if(err)stop(err);
}
if(ablation){
  if(!(op==='contrast'&&meta.arm==='C'&&locked)&&!['open'`);
    change("meta.arm==='C'||ablation&&['D','E']","meta.arm==='C'||ablation&&['B','D','E']");
    change("if(refutation&&meta.arm==='C'){","if(refutation&&['B','C'].includes(meta.arm)){");
    change("return '初稿已封存，终稿余 '+(budget.submission-Buffer.byteLength(raw))+' 字节。先想", "return (meta.arm==='C'?contrastGuide:'')+'初稿已封存，终稿余 '+(budget.submission-Buffer.byteLength(raw))+' 字节。先想");
    change('async function data(){',"async function data(){\n  if(op==='contrast')return forecast(a);");
    change('valid,bytes,sha:hash(out)',"valid,bytes,input:op==='contrast'?Buffer.byteLength(raw):undefined,sha:hash(out)");
  }
  if(name==='export'){
    change("['C','D','E'].includes(arm)","['B','C','D','E'].includes(arm)");
    change('row.prepaid=prepaid;',`row.prepaid=prepaid;
        if(arm==='C'){
          const p=log[boundary+1];
          row.contrast={plan:p.a,observed:a.answer.observed,input:p.input,output:p.bytes,page:p.sha};
        }`);
  }
  return s;
}

const scripts=Object.keys(tasks);
const version={baseline:'01f5d218e0f21ef202c0cb138396849189c6bd17',collection:frozenVersion().tool,
  input:Object.fromEntries(inputs.map(f=>[f,hash(readFileSync(join(here,f),'utf8').replaceAll('\r\n','\n'))])),
  driver:Object.fromEntries(scripts.map(k=>[k,hash(source(k))]))};
if(cmd==='check'){
  console.log('Verified collection',version.collection);
}else if(cmd==='freeze'){
  save(entry,version);
  console.log('Frozen',digest(entry));
}else{
  assert.deepEqual(version,read(entry));
  if(cmd==='install'){
    mkdirSync(dir,{recursive:true});
    for(const k of scripts)writeFileSync(join(dir,k+'.mjs'),source(k),{flag:'wx'});
    console.log('Ready',dir);
  }else{
    const action=pilot?cmd.slice(6):cmd;
    assert(scripts.includes(action)&&!['run','record'].includes(action));
    if(pilot)assert(['stage','blind','assess','classify'].includes(action));
    for(const k of scripts)assert.equal(hash(readFileSync(join(dir,k+'.mjs'),'utf8')),version.driver[k]);
    await import(pathToFileURL(join(dir,action+'.mjs')).href);
  }
}
