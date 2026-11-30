import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {json,save,root,home,refs,priorRoot,r11root,invoke,measured,verifyFiles,digest} from './eval-tools.mjs';
import {histories} from '../paired-entry/common.mjs';
const [outArg,rep,partition,engArg='runs/r13-local/engines']=process.argv.slice(2);
const out=resolve(outArg),eng=resolve(engArg);await mkdir(out);
const prev=await json(join(priorRoot,'examples/paired-entry/results.json')),rows=[];
for(const set of prev.sets){
 const prefix=set.name.split('-')[0],hist=prefix!=='r11'&&prefix!=='r12',side=hist?(/repeat/.test(set.name)?'b':'a'):set.name.at(-1);
 if(side!==rep||((['quality','browser','review','dispatch','r7','r8'].includes(prefix))?'early':'late')!==partition)continue;
 const base=prefix==='r12'?join(priorRoot,'runs',set.name):resolve(root,histories[prefix],set.name);
 const bytes=await readFile(join(base,'freeze.json'));assert.equal(digest(bytes),set.sha256);const freeze=JSON.parse(bytes);
 const work=join(out,set.name+'-'+set.horizon);await mkdir(work);
 for(const rec of freeze.cases){
  const key=set.name+'/'+set.horizon+'/'+rec.id,prior=prev.cases.find(r=>r.key===key),dir=join(base,rec.id);
  assert.ok(prior);const r={key,rep,positive:prior.positive,kind:prior.kind,methods:{},priorFull:{}};
  rows.push(r);
  if(!['frozen','oracle-disagreement'].includes(rec.status)){r.status=rec.status;continue;}
  const series=hist?join(dir,set.horizon==='original'?'series.json':set.horizon+'.json'):join(dir,'usual','series.json');
  assert.equal(digest(await readFile(series)),prior.inputHashes.series);
  const verify=async()=>{if(hist)await verifyFiles(dir,rec.files);else{await verifyFiles(join(dir,'usual'),rec.arms.usual.files);await verifyFiles(join(dir,'reference'),rec.arms.reference.files);assert.equal(digest(await readFile(join(dir,'pair.json'))),rec.pairSha256);}};
  await verify();
  const raw=await invoke(eng,'local13',series,null,join(work,rec.id));
  const ts=prior.methods.r4.targets,m=measured(raw,ts.map(t=>t.id),prior.positive,ts.map(t=>t.present));await verify();
  r.status=m.status;r.actual={metrics:m.metrics,targets:m.targets,ms:m.ms,selectionHash:m.selectionHash,rankingHash:m.rankingHash,evidenceHash:m.evidenceHash,markdownHash:m.markdownHash,maxRssKiB:m.resources?.r4Worker?.maxRssKiB,exit:m.exit};
  r.exact=m.evidenceHash===prior.methods.r4.evidenceHash&&m.markdownHash===prior.methods.r4.markdownHash&&m.selectionHash===prior.methods.r4.selectionHash;
  for(const k of ['r4','r11','cold','shared']){const method=prior.methods[k]??prior.methods.cold;r.priorFull[k]={source:'R12 frozen actual CLI output',metrics:method.metrics,targets:method.targets,rankingHash:method.rankingHash,selectionHash:method.selectionHash,optional:method.optional};}
 }
 console.log(set.name,set.horizon,rows.length);
}
await save(join(out,'results.json'),{rep,partition,refs,priorDigest:digest(await readFile(join(priorRoot,'examples/paired-entry/results.json'))),rows});
