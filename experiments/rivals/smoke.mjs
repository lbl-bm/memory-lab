// Exercise the command surface in a fresh checkout without real tickets or browsers.
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {mkdirSync,existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {root,save} from '../../toolbox/lib.mjs';

const dir=join(root,'runs/rivals');
assert(!existsSync(dir),'Use a fresh checkout');
const run=(args,input={})=>execFileSync(process.execPath,['experiments/rivals/study.mjs',...args],
  {cwd:root,input:JSON.stringify(input),encoding:'utf8',windowsHide:true});
run(['install']);
mkdirSync(join(dir,'R99'));
save(join(dir,'R99','sources.json'),{brief:'Smoke test',files:[]});
const {verifyPair}=await import('../../runs/rivals/record.mjs');
const draft={decision:'unknown',top:[],plan:'verify first',edits:[]};
for(const arm of ['A','B','C']){
  const id=randomBytes(6).toString('hex'),folder=join(dir,'desks',id);
  mkdirSync(folder,{recursive:true});
  save(join(folder,'meta.json'),{id,q:'R99',round:1,arm,prepay:arm==='A'?0:2000});
  const desk=(op,a)=>run(['desk',id,op],a);
  assert.doesNotMatch(desk('open'),/contrast|trace|services/);
  const lock=desk('lock',draft);
  assert.equal(lock.includes('trace'),arm!=='A');
  assert.equal(lock.includes('contrast'),arm==='C');
  const p={test:'Does the retired record survive?',claims:['record','owner only'],predictions:['yes','no']};
  if(arm==='C'){
    assert.match(desk('files'),/Seal contrast/);
    assert.match(desk('contrast',p),/"distinguishes":true/);
    assert.match(desk('contrast',p),/already sealed/);
    assert.match(desk('submit',draft),/Expected observed/);
  }else assert.match(desk('contrast',p),/Unavailable/);
  desk('files');
  assert.match(desk('submit',arm==='C'?{...draft,observed:'unknown'}:draft),/sealed/);
  verifyPair(folder,{seconds:420,bytes:98304,reads:22,submission:12288},undefined,true);
  console.log(arm,'verified');
}
