import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {save} from '../paired-lifecycle/collect.mjs';
import {json,hash,invoke} from './cli-score.mjs';
const out=resolve(process.argv[2]??'runs/presentation');await mkdir(out,{recursive:true});
const lines=[];
for(const name of ['download-omission','indexeddb-wrongBytes']){
 const dir=resolve('runs/a',name),r=await invoke('active',join(dir,'usual/series.json'),join(dir,'pair.json'),join(out,name)),before=await json(join('runs/scored/a',name,'score.json'));
 assert.equal(r.status,'produced');assert.equal(hash(r.raw.retentionRanking),before.methods.active.rankingHash);
 const prior=await json(before.methods.active.file);assert.deepEqual(r.raw.activeRelease,prior.activeRelease);
 const md=await readFile(join(dirname(r.file),'candidates.md'),'utf8');assert.ok(md.indexOf('## Scoped delivery attribution')<md.indexOf('## Local registration changes and expanded review'));
 const cmd=spawnSync(process.execPath,['examples/active-drain/inspect.mjs',r.file],{encoding:'utf8',windowsHide:true});assert.equal(cmd.status,0);
 const view=JSON.parse(cmd.stdout);assert.deepEqual(view.humanReviewRows,r.raw.activeRelease.review);lines.push({name,output:r.file,status:view.status,reason:view.reason,expanded:view.humanReviewRows.length,unchangedRanking:true,unchangedVerdict:true,requiredEvidenceHeadings:true});
}
await save(join(out,'checks.json'),lines);console.log(lines);
