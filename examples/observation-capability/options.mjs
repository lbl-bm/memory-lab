import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright-core';
import {findBrowser} from '../../src/config.mjs';
import {installLedger} from './ledger.mjs';
import {save} from '../paired-lifecycle/collect.mjs';

const browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true}),rows=[];
try{
  for(const mode of ['capture-accessor','inherited-once','duplicate-remove-dom0']){
    for(const on of [false,true]){
      const c=await browser.newContext({serviceWorkers:'block'}),token=randomUUID();
      try{
        if(on)await c.addInitScript(installLedger,token);
        const p=await c.newPage();await p.goto('data:text/html,<button>inspect</button>');
        const result=await p.evaluate(({mode,on,token})=>{
          const el=document.querySelector('button');let reads=0,responses=0,dom0=0;
          const cb=()=>responses++,census=[];
          function sample(){if(!on)return;window[token](el,'check');census.push(window[token](null,'check'));}
          if(mode==='duplicate-remove-dom0'){
            el.addEventListener('click',cb);el.addEventListener('click',cb);el.onclick=()=>dom0++;sample();
            el.click();el.removeEventListener('click',cb);sample();el.click();el.onclick=null;sample();
          }else{
            const opt=mode==='capture-accessor'?{get capture(){reads++;return true;}}:Object.create({once:true});
            el.addEventListener('click',cb,opt);sample();el.click();el.click();sample();
          }
          return {reads,responses,dom0,census};
        },{mode,on,token});
        rows.push({mode,on,...result});
      }finally{await c.close();}
    }
    const [off,on]=rows.slice(-2);
    assert.deepEqual([off.reads,off.responses,off.dom0],[on.reads,on.responses,on.dom0]);
    if(mode==='duplicate-remove-dom0')assert.deepEqual(on.census.map(v=>v.keys?.length),[2,1,0]);
    else assert.ok(on.census.every(v=>!v.ok&&v.reason==='unsupported-registration-options'));
  }
  await save(process.argv[2],{product:browser.version(),rows});
}finally{await browser.close();}
