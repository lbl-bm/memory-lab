import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha} from '../paired-lifecycle/collect.mjs';
const home=resolve('examples/observation-capability'),accepted=resolve(process.argv[2]??home);
const raw=resolve(process.argv[3]??'runs'),json=async p=>JSON.parse(await readFile(p));
const d=await json(join(accepted,'results.json'));
const git=args=>execFileSync('git',args,{encoding:'utf8',windowsHide:true});
const engines=resolve('../memory-lab-action-attribution/configs/r14-engines');
const engineFiles={};
for(const [method,ref] of [['r4',d.versions.default],['r14',d.versions.r14Scorer]]){
  const lines=git(['ls-tree','-rz',ref,'--','src','package.json']).split('\0').filter(Boolean);
  let exact=0,crlf=0;const archive=createHash('sha256');
  for(const entry of lines){
    const [,hash,path]=entry.match(/^\d+ blob ([a-f0-9]+)\t(.+)$/s);
    const bytes=await readFile(join(engines,method,path));
    const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
    archive.update(path+'\0'+bytes.length+'\0').update(bytes);
    if(blob(bytes)===hash)exact++;
    else{const lf=Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n'));assert.equal(blob(lf),hash,method+' '+path);crlf++;}
  }engineFiles[method]={files:lines.length,exact,crlf,actualArchiveSha256:archive.digest('hex')};
}
assert.equal(git(['diff','--name-only',d.versions.r15,'--','src','examples/paired-lifecycle/collect.mjs','examples/local-release/arm.mjs','examples/observation-capability/ledger.mjs','examples/observation-capability/provider.mjs']).trim(),'');
let inputFiles=0,retained=0,unknown=0;
for(const rep of ['a','b']){
  const manifest=await json(join(home,'bounded-'+rep+'.json')),folder=join(raw,'bounded-'+rep);
  assert.equal(sha(await readFile(join(folder,'freeze.json'))),manifest.manifestSha256);
  assert.equal(d.inputManifests[rep].sha256,manifest.manifestSha256);
  for(const c of manifest.cases){
    const row=d.rows.find(r=>r.rep===rep&&r.set==='fresh'&&r.id===c.id);assert.equal(row.input.pair,c.pairSha256);
    const dir=join(folder,c.id);assert.equal(sha(await readFile(join(dir,'pair.json'))),c.pairSha256);inputFiles++;
    for(const [arm,a] of Object.entries(c.arms)){
      const root=join(dir,arm);assert.equal(sha(await readFile(join(root,'capture.json'))),a.receiptSha256);inputFiles++;
      for(const [name,h] of Object.entries(a.files)){assert.equal(sha(await readFile(join(root,name))),h);inputFiles++;}
      const obs=row.collection[arm];
      if(arm.endsWith('-off')||c.id==='Q6')assert.equal(obs.localNativeQueries+obs.legacyNativeQueries,0);
    }
    const r=row.methods.r15;
    if(r.pairStatus==='unknown'){unknown++;assert.equal(r.rankingHash,row.methods.r4.rankingHash);assert.equal(r.expanded.pairs,1);}
    if(['S3','T1','F1','M1'].includes(c.id)){retained++;assert.equal(r.targets.find(t=>t.positive).tie[1],1);}
    assert.equal(r.anomaly,'unknown');
  }
}
for(const k of ['allProduced','allHistoricalFallback','nineFirsts','sameNewRanksAs14','allInterference','noAmbientNative','budgets','guards','single'])assert.equal(d.checks[k],true,k);
assert.equal(d.rows.length,72);assert.equal(retained,8);assert.equal(unknown,8);
console.log(JSON.stringify({engineFiles,windows:d.rows.length,inputFiles,retained,unknown,
  originalByteFallback:d.rows.filter(r=>r.set==='old'&&r.sameAsR4).length,suite:d.suite},null,2));
