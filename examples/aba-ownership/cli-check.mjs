import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
const out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
const engines={r4:resolve('../memory-lab-action-attribution/configs/r14-engines/r4/src/cli.mjs'),r16:resolve('src/cli.mjs')};
const input=resolve('runs/r16-a/svg-terminal-selective/series.json'),newRoot=dirname(input);
const seriesR3=resolve('../memory-lab-retention-quality/runs/quality-v1/A01/series.json'),rows=[];
async function invoke(method,series,name,extra=[]){
  const argv=[engines[method],'candidates','--series',series,'--output',join(out,name),...extra],p=spawnSync(process.execPath,argv,{windowsHide:true,encoding:'utf8',timeout:90000});
  const result=JSON.parse(p.stdout),path=result.resultPath;
  if(!path)return {code:p.status,error:result.error?.message,argv};
  const raw=JSON.parse(await readFile(path)),markdown=await readFile(result.markdownPath);
  const {resources,...semantic}=raw;
  return {code:p.status,argv,semanticSha:sha(Buffer.from(JSON.stringify(semantic))),markdownSha:sha(markdown),
    rankSha:raw.retentionRanking?sha(Buffer.from(JSON.stringify(raw.retentionRanking))):null,
    reason:raw.abaOwnership?.reason??null,added:raw.abaOwnership?.challenger.added.length??null,strict:raw.abaOwnership?.work.coldAudit??null};
}
for(const [caseId,series] of [['new-terminal',input],['new-parked',resolve('runs/r16-b/channel-parked-twin/series.json')],['old-r3',seriesR3]]){
  for(const rank of [false,true]){
    const ref=await invoke('r4',series,caseId+'-r4-'+rank,rank?['--rank-retention']:[]),current=await invoke('r16',series,caseId+'-r16-'+rank,rank?['--rank-retention']:[]);
    rows.push({caseId,rank,ref,current,sameJson:ref.semanticSha===current.semanticSha,sameMarkdown:ref.markdownSha===current.markdownSha,sameExit:ref.code===current.code});
  }
}
const checks={},flags=['--rank-retention','--aba-ownership'],original=JSON.parse(await readFile(input));
const ordinary=await invoke('r4',input,'unmodified',['--rank-retention']);
for(const kind of ['missing','bad-epoch','corrupt-post','reused-phase']){
  const s=structuredClone(original);s.abaActive.path=resolve(newRoot,s.abaActive.path);
  for(const p of s.points)p.path=resolve(newRoot,p.path);
  if(kind==='missing')delete s.abaActive;
  if(kind==='bad-epoch')s.abaActive.epochId+='-other';
  if(kind==='corrupt-post')s.points[2].sha256='0'.repeat(64);
  if(kind==='reused-phase')s.abaActive.path=s.points[0].path;
  const file=join(out,kind+'-series.json');await save(file,s);
  const result=await invoke('r16',file,kind,flags);checks[kind]={...result,fallback:result.rankSha===ordinary.rankSha};
}
checks.defaultStrict=await invoke('r16',input,'strict',flags);
checks.pairedRejected=await invoke('r16',input,'paired-rejected',[...flags,'--local-reference','unused.json']);
checks.missingOptIn=await invoke('r16',input,'missing-opt-in',['--rank-retention','--aba-traversal-diagnostic']);
await save(join(out,'results.json'),{rows,checks});
assert.ok(rows.every(x=>x.sameJson&&x.sameMarkdown&&x.sameExit));
for(const k of ['missing','bad-epoch','corrupt-post','reused-phase'])assert.ok(checks[k].fallback&&checks[k].added===0&&checks[k].reason);
assert.equal(checks.defaultStrict.reason,'cold-active-decoder-budget');assert.equal(checks.defaultStrict.strict,true);
assert.equal(checks.pairedRejected.code,1);assert.equal(checks.missingOptIn.code,1);
console.log('Default JSON, Markdown and exit',rows.length,'input checks',Object.keys(checks).length);
