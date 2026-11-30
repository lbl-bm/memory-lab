import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
const [outArg,rep,mode='capture',only,fixture='r13']=process.argv.slice(2);
if(!['r13','disclosure'].includes(fixture))throw Error('Unknown capture fixture');if(!outArg||!['a','b'].includes(rep)||!['capture','interference'].includes(mode))throw Error('Usage: capture.mjs NEW_OUTPUT a|b capture|interference [case]');
const out=resolve(outArg);await mkdir(out);
const planBytes=await readFile(new URL(fixture==='disclosure'?'../action-attribution/plan.json':'plan.json',import.meta.url)),plan=JSON.parse(planBytes);
const cases=[],parent={rep,mode,planSha256:sha(planBytes),node:process.version,cases};
for(const [i,s] of plan.cases.entries()){
 if(only&&only!=='all'&&s.id!==only)continue;if(mode==='interference'&&!['S3','T1','F1','F5','M1'].includes(s.id))continue;
 const dir=join(out,s.id);await mkdir(dir);const rec={id:s.id,run:randomUUID(),arms:{},positive:s.positive};cases.push(rec);
 try{
  for(const arm of (i+(rep==='b'?1:0))%2?['reference','usual']:['usual','reference']){
   for(const option of mode==='interference'?['off','on']:['on']){
    const local=arm+(option==='off'?'-off':''),child=join(dir,local);
    const p=spawnSync(process.execPath,['examples/local-release/arm.mjs',child,s.id,arm,rec.run,rep,option,mode==='interference'?'interference':'score',fixture],
      {encoding:'utf8',windowsHide:true,timeout:150000,maxBuffer:2*1024**2});
    if(p.status!==0)throw Error(p.stderr||p.stdout||p.error?.message||'arm failed');
    const r=JSON.parse(await readFile(join(child,'capture.json')));assert.equal(r.heapCount,arm==='usual'?6:0);
    if(arm==='reference')assert.equal(r.heapCost,null);
    rec.arms[local]={files:r.files,receiptSha256:sha(await readFile(join(child,'capture.json'))),ms:r.ms,heapBytes:r.heapBytes,heapCount:r.heapCount};
   }
  }
  const op={scope:(JSON.parse(await readFile(join(dir,'usual/protocol.json')))).scopeKeys[0],region:'#main',selector:'#release'};
  const pair={version:'local-release/1',run:rec.run,operation:op,arms:{}};
  for(const k of ['usual','reference']){
   const a=rec.arms[k].files;
   pair.arms[k]={protocol:k+'/protocol.json',protocolSha256:a['protocol.json'],local:k+'/local.json',localSha256:a['local.json'],
    ...(k==='usual'?{series:'usual/series.json',seriesSha256:a['series.json']}:{})};
  }
  await save(join(dir,'pair.json'),pair);rec.pairSha256=sha(await readFile(join(dir,'pair.json')));
  if(mode==='interference'){
   rec.interference={};for(const a of ['usual','reference']){
    const get=async s=>JSON.parse(await readFile(join(dir,s,'capture.json'))),n=await get(a),off=await get(a+'-off');
    const samePublic=JSON.stringify(n.public)===JSON.stringify(off.public),sameWeak=JSON.stringify(n.weakPresence)===JSON.stringify(off.weakPresence);
    rec.interference[a]={samePublic,sameWeak,onWeak:n.weakPresence,offWeak:off.weakPresence,onMs:n.ms,offMs:off.ms,
     onCollectorPeak:n.nodePeakKiB,offCollectorPeak:off.nodePeakKiB,onBrowser:n.browser,offBrowser:off.browser,onProbe:n.localCost,offProbe:off.localCost,onHeap:n.heapCount,offHeap:off.heapCount};
   }
  }
  rec.status='frozen';
 }catch(e){rec.status='capture-failed';rec.error=e.stack;}
 await save(join(dir,'receipt.json'),rec);console.log(s.id,rec.status,rec.error??'');
}
await save(join(out,'freeze.json'),parent);if(cases.some(r=>r.status!=='frozen'))process.exitCode=1;
