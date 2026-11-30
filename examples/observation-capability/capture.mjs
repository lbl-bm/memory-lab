import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const [output,rep,subset='all']=process.argv.slice(2),out=resolve(output);
assert.ok(['a','b'].includes(rep));
const json=async p=>JSON.parse(await readFile(p));
const planBytes=await readFile(new URL('plan.json',import.meta.url)),plan=JSON.parse(planBytes);
const known=(await json(new URL('../local-release/plan.json',import.meta.url))).cases;
const disclosure=(await json(new URL('../action-attribution/plan.json',import.meta.url))).cases;
const cases=[...plan.regression.map(id=>({...([...known,...disclosure].find(x=>x.id===id)),fixture:known.some(x=>x.id===id)?'r13':'disclosure'})),
  ...plan.newCases.map(x=>({...x,fixture:'select'}))];
await mkdir(out,{recursive:true});
const rows=[];
for(const [i,s] of cases.entries()){
  if(subset!=='all'&&subset!==s.id)continue;
  const folder=join(out,s.id);await mkdir(folder,{recursive:true});
  try{const rec=await json(join(folder,'receipt.json'));rows.push(rec);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
  const row={id:s.id,positive:s.positive,fixture:s.fixture,run:randomUUID(),arms:{}};rows.push(row);
  try{
    const arms=(i+Number(rep==='b'))%2?['reference','usual']:['usual','reference'];
    for(const arm of arms)for(const flag of ['Q1','Q3'].includes(s.id)?['on','off']:['on']){
      const tag=arm+(flag==='off'?'-off':''),path=join(folder,tag);
      const argv=['examples/local-release/arm.mjs',path,s.id,arm,row.run,rep,flag,'score',s.fixture];
      const p=spawnSync(process.execPath,argv,{encoding:'utf8',windowsHide:true,timeout:150000,maxBuffer:2*1024**2});
      if(p.status!==0)throw Error(p.stderr||p.error?.message||p.stdout);
      const bytes=await readFile(join(path,'capture.json')),r=JSON.parse(bytes);
      assert.equal(r.heapCount,arm==='usual'?6:0);assert.equal(r.run,row.run);
      row.arms[tag]={files:r.files,receiptSha256:sha(bytes),heapCount:r.heapCount,heapBytes:r.heapBytes,ms:r.ms};
    }
    const scope=(await json(join(folder,'usual/protocol.json'))).scopeKeys[0];
    const pair={version:'local-release/1',run:row.run,operation:{scope,region:'#main',selector:'#release'},arms:{}};
    for(const k of ['usual','reference']){
      const f=row.arms[k].files;pair.arms[k]={protocol:k+'/protocol.json',protocolSha256:f['protocol.json'],local:k+'/local.json',localSha256:f['local.json'],
        ...(k==='usual'?{series:k+'/series.json',seriesSha256:f['series.json']}:{})};
    }
    await save(join(folder,'pair.json'),pair);row.pairSha256=sha(await readFile(join(folder,'pair.json')));row.status='frozen';
  }catch(e){row.status='capture-failed';row.error=e.stack;}
  await save(join(folder,'receipt.json'),row);console.log(rep,s.id,row.status,row.error?.split('\n').slice(0,2).join(' ')??'');
}
if(subset==='all')await save(join(out,'freeze.json'),{rep,planSha256:sha(planBytes),rows});
if(rows.some(x=>x.status!=='frozen'))process.exitCode=1;
