import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fixture} from './helpers/incoming-oracle.mjs';
import {validateSnapshotLayout,buildIncomingIndex} from '../src/incoming-index.mjs';
import {entryLedger} from '../src/paired-entry.mjs';
async function testDir(name){const root=resolve('runs/unit-entry');await mkdir(root,{recursive:true});return mkdtemp(join(root,name));}
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=async(p,v)=>{const bytes=JSON.stringify(v);await writeFile(p,bytes);return sha(bytes);};
const profile={product:'Chrome/158.0.8127.37',jsVersion:'15.8.62.31',revision:'@b8c2be851f62f6a394ec57955d7f31335d7cb6d4'};
const op={selector:'#release',region:'#main',scope:'document'},site=sha('test script'),doc=sha('test document');
async function makePair(dir,second=false){
 const pair={version:1,operation:op,arms:{}};
 for(const arm of ['usual','reference']){
  const root=join(dir,arm);await mkdir(root);const offset=arm==='reference'?2000:0,points=[],checkpoints=[];let ready;
  for(const [i,phase] of ['baseline','ready','back','back','back','followup'].entries()){
   const cycle=i<2?0:Math.min(3,i-1),path=i+'.heap',active=i===1||(arm==='usual'&&i>1);
   const nodes=[{id:1+offset,name:'native DOM'}],edges=[],entries=[];
   if(i>0){
    for(let j=0;j<18;j++)nodes.push({id:10+j+offset,name:'C'+String(j).padStart(2,'0')});
    if(active){nodes.push({id:99+offset,name:'ZZ'},{id:110+offset,type:'closure',name:'native_bind'});
     edges.push({from:110+offset,to:99+offset,type:'internal',name:'bound_this'});
     entries.push({type:'click',capture:false,handlerId:110+offset,site:{sha256:site,line:0,column:1}});}
    if(second){nodes.push({id:98+offset,name:'ZZ2'},{id:111+offset,type:'closure',name:'native_bind'});
     edges.push({from:111+offset,to:98+offset,type:'internal',name:'bound_this'});
     entries.push({type:'change',capture:false,handlerId:111+offset,site:{sha256:site,line:0,column:9}});}
   }
   const heap=fixture(nodes,edges);heap.nodes[0]=heap.snapshot.meta.node_types[0].push('native')-1;heap.testStage=i;
   const snapshotSha256=await save(join(root,path),heap),list=[{rootId:1+offset,backendNodeId:2,entries}],stage={phase,cycle,snapshotSha256,before:list,after:list};
   if(i===1)ready={...stage,path};else{checkpoints.push(stage);points.push({phase,cycle,path,epochId:arm});}
  }
  const pre={main:1,side:0,value:'active',closed:'',attachment:'1'},post=Array.from({length:4},()=>({main:0,side:0,closed:'settled'}));
  const protocol={version:1,epochId:arm,scriptDigests:[site],documentSha256:doc,build:sha(JSON.stringify([doc,site])),scopeKeys:['document'],
   route:'/screen',common:['open','use','close'],pre,post,ready,action:arm==='usual'?null:{...op,remaining:'0',completion:'done'},beforeClose:arm==='usual'?'1':'0'};
  const series={schemaVersion:'0.1.0',identity:{kind:'same-isolate',asserted:true,epochId:arm,statement:'Generated test only'},rootIds:[1+offset],
   points,selection:{maxGroups:16,maxInstances:64,maxInstancesPerGroup:8},listenerInventory:{version:1,authority:'caller-collected-cdp',epochId:arm,profile,checkpoints}};
  pair.arms[arm]={series:arm+'/series.json',protocol:arm+'/protocol.json',seriesSha256:await save(join(root,'series.json'),series),
   protocolSha256:await save(join(root,'protocol.json'),protocol)};
 }
 await save(join(dir,'pair.json'),pair);
}
async function cli(parent,kind){
 const args=[resolve('src/cli.mjs'),'candidates','--rank-retention','--series',join(parent,'usual/series.json'),'--output',join(parent,'out')];
 if(kind)args.push(kind,join(parent,'pair.json'));
 const p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true});assert.ok([0,2].includes(p.status),p.stderr+p.stdout);
 return JSON.parse(await readFile(JSON.parse(p.stdout).resultPath));
}
test('compact format control drives a genuine cold exchange through the CLI without widening the sample',async()=>{
 const p=await testDir('compact-');await makePair(p);
 const old=await cli(p,'--paired-workflow'),next=await cli(p,'--paired-entry');
 assert.ok(!old.retentionRanking.ranked.some(r=>r.nodeId===99));assert.equal(next.retentionRanking.ranked[0].nodeId,99);
 assert.equal(next.pairedEntry.status,'exchanged');assert.deepEqual(next.pairedEntry.added,[99]);
 assert.equal(next.pairedEntry.displaced.length,1);assert.equal(next.selectedInstanceCount,old.selectedInstanceCount);
 assert.equal(next.groups.length,16);assert.equal(next.pairedEntry.work.withinColdLimit,true);assert.equal(next.pairedEntry.work.verifiedHeaps,12);
 assert.equal(next.retentionRanking.anomalyAssessment.status,'unknown');
});
test('another independently mapped consumer in the same scope stays ambiguous before and after admission',async()=>{
 const p=await testDir('ambiguous-');await makePair(p,true);
 const next=await cli(p,'--paired-entry');assert.deepEqual(next.pairedEntry.added,[]);
 assert.equal(next.pairedWorkflow.decisions.find(d=>d.usualReceiver===99).reason,'another-scoped-consumer-persists');
 assert.ok(!next.retentionRanking.ranked.some(r=>r.nodeId===99));
});
test('cold meter rejects an unaffordable next stage without spending its reservation',()=>{
 const m=entryLedger('cold',199990);m.add('nodeRows',7);assert.throws(()=>m.add('slotEdges',4),/budget/);
 assert.equal(m.work.charged,7);assert.equal(m.work.slotEdges,0);
});
test('forward-only validation rejects the same malformed edge and duplicate identity as the original index',()=>{
 const a=fixture([{id:1,name:'a'},{id:2,name:'b'}],[{from:1,to:2,type:'weak',name:'x'}]);
 for(const corrupt of [h=>{h.nodes[7]=1;},h=>{h.edges[2]=3;},h=>{h.edges[0]=999;}]){
  const b=structuredClone(a);corrupt(b);assert.throws(()=>validateSnapshotLayout(b));assert.throws(()=>buildIncomingIndex(b));
 }
});
