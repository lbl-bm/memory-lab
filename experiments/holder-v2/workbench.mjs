// Operator-only diagnostic for the prebuilt, digest-locked Code - OSS web workbench.
// Keep the raw receipt and strict verifier decision, including late console errors.
import assert from 'node:assert/strict';
import {join,resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {hash} from '../../src/config.mjs';
import {root,read,directory,save,digest} from '../../toolbox/lib.mjs';
import {summary,verifySession} from '../../toolbox/review.mjs';
import {capture} from './check.mjs';
import {freezePlan,reconcile} from './paths.mjs';

const folder=join(root,'runs/holder-v2/V1/private');
const plan=read(resolve(process.argv[2]));
const {serve}=await import(pathToFileURL(join(folder,'serve.mjs')));
const claims=freezePlan(plan,join(folder,'9ccad27a28/src'));
const out=directory(join(root,'runs/holder-v2'),'workbench-');
console.log(out);
const rows=[],profiles=new Set(),isolates=new Set();
save(join(out,'locked.json'),{claims,driver:digest(import.meta.filename),reader:digest(join(import.meta.dirname,'paths.mjs'))});
for(const instrument of [false,true]) for(let round=1;round<=3;round++) {
  for(const kind of ['before','fixed']) {
    const server=await serve(kind),errors=[];
    try {
      const p={id:'V1',url:server.url,scenario:join(folder,'scenario.mjs'),revision:server.hash};
      const {dir,report:r,observed,wall}=await capture(p,instrument?claims:null,out,'baseline',m=>{
        if(m.type()==='error') errors.push({hash:hash(m.text()),shutdownMessage:m.text().includes('join.stopExtensionHosts')});
      });
      let strict=true,rejection=null;
      try {verifySession(dir);} catch(e){strict=false;rejection=String(e.message).slice(0,180);}
      const control=rows.find(row=>row.kind===kind && row.revision);
      if(control)assert.equal(control.revision,server.hash);
      assert(!profiles.has(r.profile)&&!isolates.has(r.isolate));
      profiles.add(r.profile);isolates.add(r.isolate);
      const row={kind,round,instrument,strict,rejection,session:basename(dir),sha256:digest(join(dir,'session.json')),
        revision:server.hash,summary:summary(r),elapsedMs:r.elapsedMs,checkMs:wall,walkMs:observed?.elapsedMs,
        missing:server.missing.length,errors,consoleErrors:r.consoleErrors,blocked:r.blocked,pageErrors:r.pageErrors,
        temporaryProfileRemoved:r.temporaryProfileRemoved,sandbox:r.sandbox,chrome:r.chrome,baseline:r.baselineHash,
        checks:observed?reconcile(observed,r.facts):null};
      save(join(out,'row-'+rows.length+'.json'),row);rows.push(row);
      console.log(kind,round,instrument,row.summary.retained,'strict',strict,'console',r.consoleErrors);
    } catch(e) {
      const failure={kind,round,instrument,strict:false,reason:String(e.message).split('\n')[0].slice(0,130)};
      save(join(out,'row-'+rows.length+'.json'),failure);
      rows.push(failure);
      console.error(failure);
    } finally {await server.close();}
  }
}
save(join(out,'results.json'),{id:'V1',scope:'diagnostic',claims,rows});
if (rows.some(row=>!row.strict)) process.exitCode=2;
