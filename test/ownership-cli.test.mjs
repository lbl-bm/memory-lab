import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../tools/ownership.mjs';
import {read,root,save} from '../toolbox/lib.mjs';

const spec={opened:['work','live','@values'],peer:['work','peer'],witness:['details'],
  where:{kind:'current'},peerWhere:{kind:'peer'}};
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'ml-ownership-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const config=join(dir,'project.json'),file=join(dir,'selection.json'),output=join(dir,'runs','new');
  save(config,{format:'memory-lab-project/1',id:'local',entry:'app.js',scenario:'scenario.mjs'});
  const args=(value=spec,mode='trace')=>{
    writeFileSync(file,JSON.stringify(value));
    return ['--mode',mode,'--config',config,'--selection',file,'--output',output];
  };
  return {args,output,config};
}

test('ownership CLI returns JSON help and exits nonzero on invalid flags or remote projects',t=>{
  const {config,args,output}=fixture(t);
  const cli=(status,...argv)=>{
    const child=spawnSync(process.execPath,['tools/ownership.mjs',...argv],{cwd:root,encoding:'utf8',windowsHide:true});
    assert.equal(child.status,status,child.stderr);
    return JSON.parse(child.stdout);
  };
  assert.match(cli(0,'--help').usage,/trace\|check/);
  assert.equal(cli(1,'--mode','trace').status,'failed');
  assert.match(cli(1,...args(),'--mode','trace').error,/duplicate/);
  assert.match(cli(1,...args(),'--profile','default').error,/Invalid/);
  writeFileSync(config,JSON.stringify({format:'memory-lab-project/1',id:'local',scenario:'scene.mjs',url:'https://example.invalid'}));
  assert.match(cli(1,...args()).error,/loopback/);
  assert(!existsSync(output));
});

test('malformed declarations fail before capture or output creation',async t=>{
  const {args,output}=fixture(t);
  await assert.rejects(execute(args(spec,'heap')),/mode/);
  for(const invalid of [null,[],{...spec,peer:undefined},{...spec,opened:[0]},{...spec,where:[]},
    {...spec,peerWitness:[]},{...spec,unknown:true},{...spec,paths:[['a','b']]}]){
    await assert.rejects(execute(args(invalid)),/Expected|Unknown/);
  }
  for(const paths of [undefined,[],['a'],[['a']],Array(9).fill(['a','b'])]){
    await assert.rejects(execute(args({...spec,paths},'check')),/paths/);
  }
  assert(!existsSync(output));
});

test('a missing local scenario reports a failed run on disk and stdout before browser launch',t=>{
  const {args,output}=fixture(t);
  const child=spawnSync(process.execPath,['tools/ownership.mjs',...args()],{cwd:root,encoding:'utf8',windowsHide:true});
  assert.equal(child.status,1,child.stderr);
  const failure=JSON.parse(child.stdout);
  assert.equal(failure.status,'failed');
  assert.match(failure.error,/scenario\.mjs/);
  assert.deepEqual(read(join(output,'result.json')),failure);
});

test('trace maps only retired slots to actual heap paths and refuses reused output',async t=>{
  const {config,args,output}=fixture(t);
  const operation=[{round:1,exit:'left-scope'}],path=[{id:1,name:'root'},{id:3,name:'retired'}];
  const session=join(output,'session-test');
  let call;
  const result=await execute(args(),options=>{
    call=options;
    return {dir:session,receipt:{ok:true,strict:true,operation,stage:'complete',sha:'session-hash'},
      r:{peer:'checked',reopen:'checked',facts:[{role:'warmup',slot:0},{role:'companion',slot:1},
        {role:'retired',slot:2,phase:'return-1'},{role:'retired',slot:3,phase:'return-2'}],
        heap:{paths:[null,null,{status:'observed-path',id:3,path},{status:'collected'}]}}};
  });
  assert.deepEqual(call,{config,parent:output,kind:'trace',spec,chrome:read(join(root,'experiments/ownership/budget.json')).chrome});
  assert.equal(result.status,'completed');
  assert.equal(result.session,session);
  assert.deepEqual(result.operation,operation);
  assert.deepEqual(result.facts.map(f=>f.slot),[1,2,3]);
  assert.deepEqual(result.paths[0].path,path);
  assert.equal(result.paths[1].status,'collected');
  assert(!('checks' in result));
  assert.match(result.scope,/causality/);
  await assert.rejects(execute(args({...spec,where:{}})),/EEXIST/);
  assert.deepEqual(read(join(output,'selection.json')),spec);
  assert.deepEqual(read(join(output,'result.json')),JSON.parse(JSON.stringify(result)));
});

test('check preserves inconclusive states and failed sessions cannot claim results',async t=>{
  const selection={...spec,keysIn:['work','keys'],peerKeysIn:['work','active'],peerWitness:['data'],paths:[['work','old']]};
  const checks=[{id:'p1',states:[{status:'inconclusive'}]}];
  const {args}=fixture(t);
  const result=await execute(args(selection,'check'),()=>({dir:'session',r:{facts:[]},receipt:{ok:true,strict:true,checks}}));
  assert.equal(result.status,'completed');
  assert.deepEqual(result.selection,selection);
  assert.deepEqual(result.checks,checks);
  assert(!('paths' in result));
  const failed=fixture(t);
  const failure=await execute(failed.args(selection,'check'),()=>({dir:'session',
    receipt:{ok:false,strict:false,stage:'back',reason:'ambiguous-subject',checks}}));
  assert.equal(failure.status,'failed');
  assert.equal(failure.error,'ambiguous-subject');
  assert(!('checks' in failure));
  assert.equal(read(join(failed.output,'result.json')).stage,'back');
});
