import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {execute} from '../toolbox/cli.mjs';
import {modes, root, read, save, artifactHashes} from '../toolbox/lib.mjs';
import {policy, project, budgetFor} from '../toolbox/run.mjs';
import {compare, verifySession} from '../toolbox/review.mjs';
import {provider} from '../toolbox/mcp.mjs';
import {scan} from '../toolbox/memsafe/packet.mjs';
import {unknown} from '../toolbox/memsafe/project.mjs';
import {trace} from '../toolbox/heap.mjs';
import {manifest, select} from '../benchmarks/frontend-v1/batch.mjs';
import {inputs, home} from '../benchmarks/frontend-v1/projects.mjs';
import {score, tagged} from '../benchmarks/frontend-v1/evaluator/score.mjs';

function temporary(t) {
  const dir=mkdtempSync(join(tmpdir(),'ml-toolbox-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('agent interface advertises real defaults and rejects invalid options before launch',async()=>{
  const help=await execute([]);
  assert.equal(help.defaults.inspect,'heap');
  assert.equal(help.defaults.build,'standard');
  assert.equal(help.defaults.probe||help.defaults.memsafe||help.defaults.downloads,false);
  assert.equal(help.mode,'Standard');
  assert.match(help.tool.digest,/^[a-f0-9]{64}$/);
  assert.deepEqual(await execute(['list']),manifest);
  await assert.rejects(execute(['inspect','--mode','fast']),/Unknown capture mode/);
  await assert.rejects(execute(['inspect','--config','a','--config','b']),/duplicate/);
  await assert.rejects(execute(['build','--cases','CTL01']),/Invalid/);
  await assert.rejects(execute(['batch']),/Missing/);
  await assert.rejects(execute(['batch','--cases','P01']),/Unknown case/);
  await assert.rejects(execute(['prepare','--cases','VS02']),/No external/);
  const child=spawnSync(process.execPath,['toolbox/cli.mjs','inspect'],{cwd:root,encoding:'utf8'});
  assert.equal(child.status,1);
  assert.equal(JSON.parse(child.stdout).status,'failed');
});

test('projects accept loopback or local entries and reject ambiguous or external hosts',t=>{
  const dir=temporary(t);
  function config(url,entry) {
    const path=join(dir,'config.json');
    writeFileSync(path,JSON.stringify({format:'memory-lab-project/1',id:'test',scenario:'scene.mjs',url,entry}));
    return project(path);
  }
  for (const url of ['https://example.org','file:///tmp/page','http://localhost.example.org','http://guest@127.0.0.1']) {
    assert.throws(()=>config(url),/loopback/);
  }
  assert.throws(()=>config('http://localhost','entry.js'),/either/);
  assert.throws(()=>config(),/either/);
  assert.equal(config('http://[::1]:1234').url,'http://[::1]:1234/');
  assert.equal(config(undefined,'entry.js').app.entry,join(dir,'entry.js'));
});

test('manifest has immutable upstream pairs, independent answer keys and unscored history',()=>{
  assert.equal(manifest.repeats,3);
  assert.deepEqual(manifest.modes,modes);
  assert.equal(manifest.memsafe,false);
  assert.equal(policy.memsafe,false);
  const all=select('full'),standard=select('standard');
  assert.equal(all.length,11);
  assert.equal(standard.length,7);
  assert.equal(select('smoke')[0].status,'control');
  assert.equal(standard.filter(x=>x.driver==='legacy').length,0);
  assert.equal(all.filter(x=>x.driver==='legacy').length,4);
  assert.equal(standard.filter(x=>x.status==='candidate').length,1);
  assert.deepEqual(all.map(x=>x.id),manifest.cases.map(x=>x.id));
  for (const {file} of manifest.history) assert(existsSync(join(root,file)));
  const key=read(join(home,'evaluator/keys.json'));
  for (const spec of all) {
    assert(!spec.required && !spec.old && !spec.fixed);
    assert(key[spec.id].required.length);
  }
  for (const x of inputs) {
    assert(standard.some(s=>s.id===x.id && s.driver==='upstream'));
    for (const f of [x.old,x.fixed]) assert.match(f,/^[0-9a-f]{40}$/);
    assert.notEqual(x.old,x.fixed);
    assert(x.paths.length && x.paths.every(p=>!p.includes('..')));
  }
  assert.equal(new Set(inputs.map(x=>x.repo)).size,6);
  assert.throws(()=>select(undefined,'CTL01,CTL01'),/repeated/);
  assert.throws(()=>select('standard','CTL01'),/Choose/);
});

test('static MemSafe has its own explicit input, budget and result',async()=>{
  const dir=join(root,'toolbox/memsafe/fixtures');
  const request=join(dir,'request.json');
  const data=read(request);
  for (const source of data.sources) assert.equal(readFileSync(join(dir,source.path),'utf8'),source.text);
  const {result,scope}=await execute(['memsafe','--input',request]);
  assert.equal(scope,'static-hints-only');
  assert.equal(result.index.opaqueImports,0);
  assert.equal(result.index.typeErrors,0);
  assert.equal(result.projection.hints[0].status,'possible-escape');
  assert.equal(result.projection.limits.files,12);
  for (const stage of [unknown,{...data.stage,scope:'active'}]) {
    const {hints}=scan({...data,stage}).projection;
    assert.equal(hints.length,1);
    assert.equal(hints[0].status,'unknown');
  }
});

test('MCP refuses unbound paths, missing sessions and unexpected tools',async()=>{
  const send=provider({before:'before.json',after:'after.json'});
  const req=(method,params)=>send({jsonrpc:'2.0',method,id:1,params});
  assert.equal((await req('tools/list')).error.code,-32002);
  const init=await req('initialize',{protocolVersion:'2025-06-18',capabilities:{}});
  assert.equal(init.result.serverInfo.name,'memory-lab');
  await send({jsonrpc:'2.0',method:'notifications/initialized'});
  const tools=(await req('tools/list')).result.tools;
  assert.equal(tools.length,5);
  assert(tools.every(t=>!t.inputSchema.additionalProperties));
  const call=(name,args)=>req('tools/call',{name:'memory_lab_'+name,arguments:args});
  assert.equal((await call('shell',{})).error.code,-32602);
  assert((await call('compare',{})).result.isError);
  assert((await call('inspect',{project:'before',mode:'heap',url:'custom'})).result.isError);
  assert((await call('inspect',{project:'project.json',mode:'heap'})).result.isError);
  assert((await call('inspect',{project:'before',mode:'custom'})).result.isError);
  assert.equal((await call('cases',{})).result.structuredContent.id,manifest.id);
});

test('stdio default has only two read tools and one JSON message per response',()=>{
  const rows=[{id:1,method:'initialize'},{method:'notifications/initialized'},{id:2,method:'tools/list'}];
  const input=rows.map(r=>JSON.stringify({jsonrpc:'2.0',...r})).join('\n')+'\ninvalid\n';
  const child=spawnSync(process.execPath,['toolbox/mcp.mjs'],{cwd:root,input,encoding:'utf8',timeout:20000});
  assert.equal(child.status,0);
  const replies=child.stdout.trim().split('\n').map(l=>JSON.parse(l));
  assert.equal(replies.length,3);
  assert.deepEqual(replies[1].result.tools.map(t=>t.name),['memory_lab_info','memory_lab_cases']);
  assert.equal(replies[2].error.code,-32700);
});

test('multi-role identities preserve native counts, validate identity and conserve total budget',()=>{
  const p={counts:{setup:{objects:{target:{received:1,kept:1,dropped:0}}}},objects:[{id:'a',roles:['target','declared-target']}],
    declarations:[{role:'target',label:'peer',objectId:'a'}],allocations:[{phase:'setup',op:'target'}],
    report:{resources:0,events:0,objects:1},journal:{rows:[{label:'peer',objectId:'a',links:[],alive:true}],protected:0,
      slots:{resources:0,events:0,identitiesUpperBound:1},ends:0}};
  p.counts.setup.links={target:{received:1,kept:1,dropped:0}};
  p.counts.setup.checks={target:{received:1,kept:1,dropped:0}};
  const facts=[{label:'peer',objectId:'a',alive:true}];
  const copy=structuredClone(p);
  const {shared,used}=budgetFor(p,facts);
  assert.equal(used.identitiesUpperBound,2);
  assert.equal(shared[0].op,'target');
  assert.deepEqual(p,copy);
  assert.throws(()=>budgetFor(p,[{...facts[0],objectId:'b'}]));
  assert.throws(()=>budgetFor(p,[{...facts[0],alive:false}]));
  p.journal.slots.identitiesUpperBound=4096;
  assert.throws(()=>budgetFor(p,facts),/shared-budget/);
  const empty={...p,counts:{},objects:[],allocations:[],declarations:[],report:{...p.report,objects:0},
    journal:{...p.journal,rows:[],slots:{resources:0,events:0,identitiesUpperBound:0}}};
  assert.equal(budgetFor(empty,[]).used.identitiesUpperBound,0);
});

test('a complete strong heap trace is distinct from a conditional or truncated path',()=>{
  const slot={id:2,complete:true,path:[{id:1,to:{id:2,type:'property',name:'item'}},{id:2}]};
  const q={slots:[slot],nodes:{1:{type:'object',name:'Store'},2:{type:'object',name:'Current'}}};
  assert.equal(trace(q,0,{}).status,'observed-path');
  for (const prop of [{conditional:true},{weak:true},{complete:false}]) {
    assert.equal(trace({...q,slots:[{...slot,...prop}]},0,{}).status,'insufficient-evidence');
  }
  slot.path[0].to.type='weak';
  assert.equal(trace(q,0,{}).status,'insufficient-evidence');
  slot.id=null;
  assert.equal(trace(q,0,{}).status,'collected');
});

function session(after) {
  const key=after?'a':'b';
  return {status:'completed',tool:{digest:'v1'},policy,mode:'baseline',chrome:'test',profile:key,isolate:key,
    project:{id:'app',revision:key,inputHash:key,scriptHash:key,scenarioHash:'task'},behavior:['action','back'],
    baselineHash:'A',dom:[],heap:null,probe:null,peer:'checked',reopen:'checked',shots:[],browserMs:10,evidenceMs:10,
    facts:[{role:'companion',alive:true},...[1,2,3].map(()=>({role:'retired',alive:!after}))]};
}
test('compare rejects mixed versions, missing identities and false release claims',()=>{
  const a=session(false),b=session(true);
  assert.equal(compare(a,b).status,'verified-for-declared-lifetime');
  assert.throws(()=>compare(a,a),/Reused/);
  assert.throws(()=>compare(a,{...b,mode:'probe'}),/modes/);
  assert.throws(()=>compare(a,{...b,baselineHash:'B'}),/states/);
  assert.throws(()=>compare(a,{...b,policy:{...policy,cycles:4}}));
  for (const [change,reason] of [
    [{facts:[]},'missing-instance-declaration'],[{facts:a.facts},'release-not-confirmed'],
    [{peer:'not-run'},'unverified-peer'],[{project:{...b.project,scriptHash:null}},'unverified-application'],
    [{project:{...b.project,scriptHash:'b'}},'same-application']
  ]) assert(compare(a,{...b,...change}).reasons.includes(reason));
});

test('review rejects a changed session or sidecar before interpreting evidence',t=>{
  const dir=temporary(t);
  save(join(dir,'session.json'),{status:'completed',format:'memory-lab-session/1'});
  save(join(dir,'checksums.json'),artifactHashes(dir));
  save(join(dir,'tampered.json'),{});
  assert.throws(()=>verifySession(dir),/Session files changed/);
});

const site=(file,line)=>({file,line,sourceHash:'a'.repeat(64)});
const tag=(write,holder=write)=>({write,holder,instances:['one','two','three']});
test('source scoring requires independent identities and all segments of a compound case',()=>{
  const first=tag(site('a.js',7)),second=tag(site('b.js',8),site('c.js',9));
  const key={required:[['a.js:7'],['b.js:8 > c.js:9']]};
  assert(tagged([first,second],key));
  assert(!tagged([first],key));
  assert(!tagged([first,{...second,instances:['one','one','two']}],key));
  assert(!tagged([first,{...second,write:{...second.write,sourceHash:null}}],key));
  assert(!tagged([first,first,first,second],key));
});

test('regression policy blocks known failures and separates unconfirmed candidates from source accuracy',()=>{
  const ctl=select('smoke')[0];
  const rows=['old','fixed'].flatMap(side=>modes.flatMap(mode=>[1,2,3].map(rep=>({
    id:ctl.id,side,rep,mode,status:'completed',subjects:3,retained:side==='old'?3:0,
    signature:side,peerAlive:true,peerBehavior:'checked',reopen:'checked',evidenceMs:100,
    top:['probe','combined'].includes(mode)?side==='old'?[tag(site('panel.js',12))]:[]:null
  }))));
  const success=score(ctl,rows);
  assert(success.gate);
  assert.equal(success.data.heap.taggedSessions,null);
  assert.equal(success.data.combined.taggedSessions,3);
  assert.throws(()=>score(ctl,rows.slice(1)));
  for (const change of [{signature:'changed'},{peerAlive:false},{blamedControls:true},{reopen:'missing'}]) {
    assert(!score(ctl,[{...rows[0],...change},...rows.slice(1)]).gate);
  }
  const missing=rows.map(r=>({...r,top:r.top?[]:null}));
  assert.equal(score(ctl,missing).status,'tagged-regression');
  const av=select(undefined,'AV01')[0];
  const pending=score(av,missing.map(r=>({...r,id:av.id,retained:3})));
  assert.equal(pending.status,'release-not-confirmed');
  assert(pending.gate && !pending.paired && pending.data.combined.taggedSessions===null);
});
