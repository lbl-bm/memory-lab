import test from 'node:test';
import assert from 'node:assert/strict';
import { displayed,identify,locations } from '../experiments/memlab-route/graph.mjs';
import { auditSlots } from '../experiments/memlab-route/receipts.mjs';
import { costs,evidence,joins,route } from '../experiments/memlab-route/evidence.mjs';
import { observationMeter } from '../src/observation-meter.mjs';
import { ownershipObserver,nativeBudget } from '../src/ownership-observer.mjs';
import { installResourceObserver } from '../src/resource-observer.mjs';
import { markWrites,writePlugin } from '../src/write-sites.mjs';
import { projection } from '../src/ownership-report.mjs';

test('only numbered representative path nodes count, not side properties, counts or arbitrary IDs',()=>{
  const p=displayed([{
    '0: [Window](native) @1 $retained-size:20':{nested:{tags:{id:5}}},
    '1: --x--> [Y](object) @3 $retained-size:10 $memLabTag:leaked':{},
  }])[0];
  assert.deepEqual(p.map(x=>[x.id,x.leaked]),[[1,false],[3,true]]);
  assert.throws(()=>displayed([{'1: flow @3 $retained-size:0':{}}]));
  assert.throws(()=>displayed([{'0: []':{}}]));
});
test('witness array follows declaration order, weak target only, and fails closed on collisions',()=>{
  const ref=(i,id)=>({type:'element',name_or_index:i,toNode:{name:'WeakRef',id:10+i,
    references:[{type:'property',name_or_index:'target',toNode:{id:33}},
      ...(id?[{type:'weak',name_or_index:'target',toNode:{id}}]:[])]}});
  const identify2=(a,b)=>identify({name:'Array',references:[ref(1,b),ref(0,a)]});
  assert.deepEqual(identify2(2,null).map(x=>x.id),[2,null]);
  assert.throws(()=>identify2(2,2));
  assert.throws(()=>auditSlots([{alive:true}],{slots:[{slot:0,id:null}]}));
});
test('Chrome location is a flat node offset and is only a definition',()=>{
  const raw={snapshot:{meta:{node_fields:['name','id','type'],location_fields:['object_index','script_id','line','column']}},
    nodes:[1,9,0,2,7,0],locations:[3,23,31,10]};
  assert.deepEqual([...locations(raw,new Set([7]))],[[7,{scriptId:'23',line:32,column:11}]]);
  raw.locations[0]=1;
  assert.throws(()=>locations(raw,new Set([7])));
});
const slot=()=>({id:7,complete:true,path:[1,3,5,7].map(id=>({id,...(id<7?{to:{id:id+2,type:'internal',name:'x'}}:{})}))});
const meta=()=>({nativeIds:{a:3,b:5},native:{
  resources:[{id:'r2',kind:'timeout',wrapperId:'a',callbackId:'b',state:'active',stateCertain:false,registrationSiteId:null}],
  events:[{resourceId:'r2',operation:'setTimeout',outcome:'registered',sequence:41}]
}});
test('one exact callback and wrapper match preserves uncertainty and missing source',()=>{
  const [j]=joins(slot(),meta());
  assert.deepEqual([j.wrapper,j.callback,j.target,j.sequence,j.certain,j.site],[3,5,7,41,false,null]);
});
test('missing events, wrong callback, clear, reversed order and duplicates cannot complete a registration',()=>{
  const changes=[m=>{m.native.events=[];},m=>{m.native.events[0].resourceId='r3';},m=>{m.nativeIds.b=11;},
    m=>{m.native.resources[0].state='released';},m=>{m.nativeIds={a:5,b:3};},m=>{m.nativeIds.b=3;},
    m=>{m.native.events.push(m.native.events[0]);},m=>{m.native.events[0].operation='setInterval';}];
  for (const change of changes) { const m=meta(); change(m); assert.deepEqual(joins(slot(),m),[]); }
});
test('refuse weak, conditional, cyclic, truncated and disconnected paths',()=>{
  for (const mutate of [s=>{s.path[0].to.type='weak';},s=>{s.path[0].to.name='part of key';},
    s=>{s.path[0].id=3;},s=>{s.complete=false;},s=>{s.path[1].to.id=7;},s=>{s.id=5;}]) {
    const s=slot();mutate(s);assert.ok(!route(s));assert.deepEqual(joins(s,meta()),[]);
  }
});
test('intermediate target on a displayed path differs from endpoint, marked leak and blame',()=>{
  const facts=[{role:'retired',label:'x',alive:true}];
  const [r]=evidence({facts,display:[[{id:7},{id:9,leaked:true}]],q:{slots:[slot()]},meta:meta()}).slots;
  assert.ok(r.appears && !r.endpoint && !r.marked && !r.blamed);
});
test('wall components are added within session before median and repeats are paired',()=>{
  const rows=['baseline','B','C','D'].flatMap(arm=>[1,2,3].map(rep=>({arm,rep,ms:[10,20,90][rep-1],
    meta:{shots:[],bridgeMs:0},offline:arm==='D'?{detection:{ms:[50,30,1][rep-1]},query:{ms:1}}:null})));
  const result=costs(rows.reverse());
  assert.equal(result.summary.D.throughQuery,61);
  assert.deepEqual(result.pairedMs.DminusB,[51,31,2]);
});
test('a failed projection cannot silently lower a reported cost or supply a matched repeat',()=>{
  const rows=['baseline','B','C','D'].flatMap(arm=>[1,2,3].map(rep=>({
    arm,rep,ms:[30,70,2][rep-1],error:arm==='D' && rep===3?'incomplete':undefined,
    meta:{shots:[],bridgeMs:0}
  })));
  const result=costs(rows);
  assert.equal(result.summary.D.n,2);
  assert.equal(result.summary.D.throughQuery,50);
  assert.deepEqual(result.pairedMs.DminusB,[0,0,null]);
});

test('an end-of-life journal agrees with same-turn counters but not a meter read after a late delivery',()=>{
  const meter=observationMeter(), jobs=[];
  const realm={EventTarget:class extends EventTarget {},AbortSignal,
    setTimeout:fn=>jobs.push(fn),clearTimeout(){},setInterval(){},clearInterval(){}};
  const writes=realm.__mlWrites=ownershipObserver(meter);
  const native=installResourceObserver({realm,registry:{sites:[]},epochId:'timing',meter,...nativeBudget});
  const build={initialOptions:{},onLoad(){}};
  writePlugin('.',[]).setup(build);
  const tagged=markWrites('function queue(obj) { globalThis.setTimeout(() => { obj.done = true; },1); }','task.js');
  const queue=new Function('globalThis',build.initialOptions.banner.js+'\n'+tagged.code+'\nreturn queue;')(realm);
  meter.phase('return-3');
  const subject={};
  assert.ok(writes.watch(subject,native.trackObject(subject,'example'),'example'));
  const read=()=>{
    const journal=writes.snapshot(), n=native.report(), counts=meter.report();
    const report={resources:n.resources.length,events:n.events.length,objects:n.objects.length};
    return {journal,report,counts};
  };
  for (let i=0;i<32;i++) { queue(subject); jobs[i](); }
  queue(subject);
  queue(subject);
  meter.phase('followup');
  const end=read();
  assert.equal(end.journal.timers.rows.length,34);
  delete realm.__mlWrites;
  meter.phase('reopen');
  jobs[32]();
  // Only one journal read is allowed. The old host read the meter much later.
  const late=meter.report();
  assert.equal(late['return-3'].timerRecords.setTimeout.kept,33);
  assert.equal(late['return-3'].timerGaps['history-evicted'].dropped,1);
  assert.throws(()=>projection(late,end.report,end.journal),/report-mismatch:timerRecords/);
  assert.ok(projection(end.counts,end.report,end.journal));
});
