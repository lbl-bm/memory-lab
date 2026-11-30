import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const [dest,raw='runs/locked',mode='locked']=process.argv.slice(2);
if(!dest)throw Error('Usage: replay.mjs NEW_OUTPUT [CAPTURE_PARENT] [locked|recapture]');
await mkdir(dest);
async function call(script,...args){
 const c=spawn(process.execPath,[fileURLToPath(new URL(script+'.mjs',import.meta.url)),...args],{stdio:'inherit',windowsHide:true});
 const code=await new Promise((ok,fail)=>{c.once('error',fail);c.once('close',ok);});assert.equal(code,0,script);
}
const history=['h3','h4','h5','h6','h7','h8','prefix','full','h10'];
async function worker(){while(history.length){const k=history.shift();await call('evaluate',join(dest,'eval-'+k),k,raw,mode);}}
await Promise.all(Array.from({length:3},worker));
for(const k of ['dev','held','confirm'])await call('evaluate',join(dest,'eval-'+k),k,raw,mode);
await call('qa',join(dest,'qa'));
await call('audit',join(dest,'audit'),dest,raw);
await call('coverage',join(dest,'coverage'),dest,raw);
await call('guards',join(dest,'identity-checks'),raw,dest);
await call('timing',join(dest,'timing'),raw,dest);
const initial=join(dest,'initial');await mkdir(initial);
for(const k of ['dev','held'])await call('evaluate',join(initial,'eval-'+k),k,raw,mode,'4c5e2c5d8a888127ec7fa4c73fe973802a7373c1');
await call('report',dest,join(dest,'report'),raw,initial);
