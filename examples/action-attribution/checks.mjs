import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,cp} from 'node:fs/promises';
import {join,resolve,dirname,basename} from 'node:path';
import {spawnSync} from 'node:child_process';
import {prior,root,refs,json,save,call,hash,digest} from './tools.mjs';
const [destination,engineArg,kind,rawArg='runs']=process.argv.slice(2),out=resolve(destination),eng=resolve(engineArg);await mkdir(out);
if(kind==='suite'){
  const opts={cwd:root,encoding:'utf8',windowsHide:true,timeout:300000,maxBuffer:48*1024**2};
  assert.equal(spawnSync('git',['diff','--exit-code',refs.r14,'--','src','test','package.json'],opts).status,0);
  const paths=spawnSync('git',['ls-tree','-rz','--name-only',refs.r14,'--','test'],opts).stdout.split('\0').filter(s=>s.endsWith('.test.mjs'));
  const result={};for(const [name,tests] of [['focused',['test/local-release.test.mjs','test/paired-entry.test.mjs','test/paired-workflow.test.mjs','test/retention-ranking.test.mjs']],['full',paths]]){
    const p=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-reporter=tap',...tests],opts);
    const log=(p.stdout??'')+'\n'+(p.stderr??'');await writeFile(join(out,name+'.tap'),log,{flag:'wx'});
    const count=k=>Number(log.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1]??NaN);
    result[name]={status:p.status,files:tests.length,tests:count('tests'),pass:count('pass'),fail:count('fail'),failures:log.split(/\r?\n/).filter(s=>s.startsWith('not ok '))};
  }
  await save(join(out,'results.json'),result);console.log(result);
} else if(kind==='defaults'){
  const rows=[];
  for(const [name,series] of [['historical',resolve(root,'../memory-lab-retention-quality/runs/quality-v1/A01/series.json')],['fresh',resolve(rawArg,'r14-a/N3/usual/series.json')]]){
    for(const rank of [false,true]){
      const values={};for(const m of ['r4','r11','r13','r14']){
        const raw=await call(eng,m,series,null,join(out,name+'-'+rank+'-'+m),rank);assert.ok(raw.report,raw.error);
        const {resources,...semantic}=raw.report;values[m]={exit:raw.exit,json:hash(semantic),markdown:raw.markdownHash};
      }rows.push({name,rank,values,identical:Object.values(values).every(v=>hash(v)===hash(values.r4))});
    }
  }await save(join(out,'results.json'),rows);console.log(rows.map(v=>v.identical));
} else if(kind==='guards'){
  const rows=[],old=await json(join(prior,'examples/local-release/results.json'));
  for(const before of old.guards){
    const {rep,id,which}=before,base=join(prior,'runs/r13-local/r13-'+rep,id);
    const inv=await json(join(prior,'runs/r13-local/verified/guards',rep+id,which+'-invocation.json'));
    const path=inv.argv[inv.argv.indexOf('--local-reference')+1];assert.equal(digest(await readFile(path)),before.inputDigest);
    const c=await call(eng,'r14',join(base,'usual/series.json'),path,join(out,rep+id+'-'+which));
    const p=c.report?.pairedWorkflow,was=old.cases.find(r=>r.rep===rep&&r.id===id);
    rows.push({rep,id,which,status:c.status,expected:before.expected,reason:p?.reason,requiredPairLine:c.markdown?.includes('| P0 | unknown | required |')??false,
      retainedSingle:!!c.report&&hash(c.report.retentionRanking)===was.methods.r4.rankingHash,inputDigest:before.inputDigest});
  }
  // Remove only the public side-work witness from both protocol arms. Original bytes and
  // outputs are read-only; local copies have their own new descriptor and SHA bindings.
  for(const rep of ['a','b'])for(const id of ['F3','M3']){
    const src=join(prior,'runs/r13-local/r13-'+rep,id),base=join(out,rep+id+'-masked');await mkdir(base);
    const pair=await json(join(src,'pair.json'));
    for(const a of ['usual','reference']){
      const desc=pair.arms[a];const d=join(base,a);await mkdir(d);
      const rec=await json(join(src,'receipt.json'));
      for(const key of Object.keys(rec.arms[a].files)){
        if(!['oracle.json','protocol.json'].includes(key))await cp(join(src,a,key),join(d,key),{errorOnExist:true,force:false});
      }
      const p=await json(join(src,a,'protocol.json'));p.pre.other='';for(const s of p.post)s.other='';
      await save(join(d,'protocol.json'),p);desc.protocolSha256=digest(await readFile(join(d,'protocol.json')));
    }
    const path=join(base,'pair.json');await save(path,pair);
    const c=await call(eng,'r14',join(base,'usual/series.json'),path,join(base,'cli')),p=c.report?.pairedWorkflow;
    rows.push({rep,id,which:'withheld-public-sibling-response',status:c.status,expected:'retain-all-four-rows-for-review',pairStatus:p?.status,
      outcomes:p?.transitions.map(t=>t.actionEvidence.outcome),required:p?[...p.transitions,...p.decisions].filter(v=>v.actionEvidence.requiresReview).length:null,
      attributed:p?.decisions.filter(d=>d.status==='scoped-path-contrast').length,ranked:c.report?.retentionRanking.ranked.map(x=>x.nodeId),inputDigest:digest(await readFile(path))});
  }
  await save(join(out,'results.json'),rows);console.log(rows.length);
}else throw Error('Unknown check');
