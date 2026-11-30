import assert from 'node:assert/strict';
import {mkdir,readFile,link} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const [source,destination]=process.argv.slice(2),old=resolve(source),out=resolve(destination);
const bytes=await readFile(join(old,'freeze.json')),first=JSON.parse(bytes),rows=[],json=async p=>JSON.parse(await readFile(p));
await mkdir(out);
for(const [i,prior] of first.rows.entries()){
  const dir=join(out,prior.id),parent=join(old,prior.id);await mkdir(dir);
  const {error:priorError,...info}=prior,row={...info,arms:{},initialStatus:prior.status,initialFailure:priorError??null,armOrigins:{}};rows.push(row);
  try{
    for(const arm of (i+Number(first.rep==='b'))%2?['reference','usual']:['usual','reference']){
      for(const flag of ['Q1','Q3'].includes(prior.id)?['on','off']:['on']){
        const tag=arm+(flag==='off'?'-off':''),from=join(parent,tag),to=join(dir,tag),existing=prior.arms[tag];
        if(existing){
          const r=await json(join(from,'capture.json'));assert.equal(r.run,prior.run);assert.equal(sha(await readFile(join(from,'capture.json'))),existing.receiptSha256);
          await mkdir(to);
          for(const [name,h] of Object.entries(existing.files)){assert.equal(sha(await readFile(join(from,name))),h);await link(join(from,name),join(to,name));}
          await link(join(from,'capture.json'),join(to,'capture.json'));row.armOrigins[tag]='original-bytes';row.arms[tag]=existing;continue;
        }
        const child=spawnSync(process.execPath,['examples/local-release/arm.mjs',to,prior.id,arm,prior.run,first.rep,flag,'score',prior.fixture],
          {encoding:'utf8',windowsHide:true,timeout:150000,maxBuffer:2*1024**2});
        if(child.status!==0)throw Error(child.stderr||child.error?.message||child.stdout);
        const capture=await readFile(join(to,'capture.json')),r=JSON.parse(capture);assert.equal(r.run,prior.run);
        row.armOrigins[tag]='new-independent-process-recovery';
        row.arms[tag]={files:r.files,receiptSha256:sha(capture),heapCount:r.heapCount,heapBytes:r.heapBytes,ms:r.ms};
      }
    }
    if(prior.status==='frozen'){await link(join(parent,'pair.json'),join(dir,'pair.json'));}
    else{
      const op={scope:(await json(join(dir,'usual/protocol.json'))).scopeKeys[0],region:'#main',selector:'#release'};
      const pair={version:'local-release/1',run:prior.run,operation:op,arms:{}};
      for(const a of ['usual','reference']){
        const files=row.arms[a].files;pair.arms[a]={protocol:a+'/protocol.json',protocolSha256:files['protocol.json'],local:a+'/local.json',localSha256:files['local.json'],
          ...(a==='usual'?{series:a+'/series.json',seriesSha256:files['series.json']}:{})};
      }
      await save(join(dir,'pair.json'),pair);
    }
    row.pairSha256=sha(await readFile(join(dir,'pair.json')));if(prior.pairSha256)assert.equal(row.pairSha256,prior.pairSha256);row.status='frozen';
  }catch(e){row.status='capture-failed';row.error=e.stack;}
  await save(join(dir,'receipt.json'),row);console.log(row.id,row.status,row.error?.split('\n')[0]??'');
}
await save(join(out,'freeze.json'),{rep:first.rep,planSha256:first.planSha256,originalManifest:sha(bytes),rows});
if(rows.some(r=>r.status!=='frozen'))process.exitCode=1;
