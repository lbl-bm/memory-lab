import assert from 'node:assert/strict';
import {join,resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {directory,root,parse,read,save,digest,ms,buildInfo} from '../../toolbox/lib.mjs';
import {policy,prepare,project,runSession} from '../../toolbox/run.mjs';
import {compare,verifySession,summary} from '../../toolbox/review.mjs';
import {freezePlan,inspectPaths,reconcile} from './paths.mjs';
import {inspectBindings} from './bound.mjs';

const intake=read(join(import.meta.dirname,'intake.json'));
export async function capture(p,claims,parent,mode='baseline',onConsole) {
  assert.equal(process.versions.node,intake.node);
  const prepared=await prepare(p,false);
  const original=prepared.scenario;
  assert(original.subject && original.peer,'Requires explicit identity and peer');
  let observed,wall;
  if(onConsole) {
    prepared.scenario={...original,async setup(page){
      page.on('console',onConsole);
      return original.setup(page);
    }};
  }
  if (claims) {
    const paths=claims.map(({id,anchor,path})=>({id,anchor,path}));
    // The last action is reopen. At this point the normal runner has already
    // finalized all weak observations and disposed of its CDP handles.
    prepared.scenario={...prepared.scenario,async action(page,cycle){
      if (cycle===policy.cycles+1) {
        const start=performance.now();
        if(paths.some(c=>c.path.at(-1).startsWith('@bound'))) {
          observed=await inspectBindings(page,original.anchors,paths);
        } else {
          const handle=original.anchors?await page.evaluateHandle(original.anchors):null;
          try {observed=await page.evaluate(inspectPaths,{anchors:handle??{},claims:paths});}
          finally {await handle?.dispose();}
        }
        wall=ms(start);
      }
      return original.action(page,cycle);
    }};
  }
  const {dir,report}=await runSession(prepared,mode,parent,intake.chrome);
  if (report.status!=='completed') throw Error([report.stage,report.error,dir].join(' '));
  return {dir,report,wall,observed};
}

export async function checkSession(p,claims,parent,mode='baseline') {
  const {dir,observed,wall}=await capture(p,claims,parent,mode);
  const r=verifySession(dir);
  const outcome={session:basename(dir),sha256:digest(join(dir,'session.json')),script:r.project.scriptHash,
    policy:r.policy,profile:r.profile,isolate:r.isolate,summary:summary(r),elapsedMs:r.elapsedMs};
  if (claims) {
    outcome.checkMs=wall;
    outcome.walkMs=observed.elapsedMs;
    outcome.checks=reconcile(observed,r.facts);
  }
  return {r,outcome};
}

export async function paired({before,fixed,claims,folder,repeats=3,mode='baseline'}) {
  assert([1,3].includes(repeats));
  assert(['baseline','heap'].includes(mode));
  const out=directory(folder,'check-');
  const inputs={format:'holder-check/1',tool:buildInfo(),claims,mode,repeats,chrome:intake.chrome,
    verifier:digest(join(import.meta.dirname,'paths.mjs')),bindingReader:digest(join(import.meta.dirname,'bound.mjs')),
    driver:digest(import.meta.filename)};
  save(join(out,'plan.json'),inputs);
  const rows=[],profiles=new Set(),isolates=new Set();
  for(const instrument of [false,true]) for(let round=1;round<=repeats;round++) {
    const runs=[];
    for (const [kind,p] of [['before',before],['fixed',fixed]]) {
      const {r,outcome}=await checkSession(p,instrument?claims:null,out,mode);
      assert(!profiles.has(r.profile)&&!isolates.has(r.isolate));
      profiles.add(r.profile);isolates.add(r.isolate);
      const row={kind,instrument,round,...outcome};
      save(join(out,'row-'+rows.length+'.json'),row);
      rows.push(row);runs.push(r);
      if(instrument) {
        const ref=rows.find(x=>x.round===round&&!x.instrument&&x.kind===kind);
        assert.equal(ref.script,outcome.script);
        assert.equal(ref.summary.retained,outcome.summary.retained);
        assert.equal(ref.summary.peerAlive,outcome.summary.peerAlive);
        assert(!row.checks.some(c=>c.states.some(s=>s.status==='observation-mismatch')));
      }
    }
    const verdict=compare(...runs);
    if(verdict.reasons.length) throw Error('Pair not admitted: '+verdict.reasons.join(','));
  }
  save(join(out,'results.json'),{...inputs,rows});
  return {out,rows};
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const o=parse(process.argv.slice(2),['before','fixed','plan','output','mode','repeats','source']);
  const before=project(o.before),fixed=project(o.fixed);
  const claims=freezePlan(read(o.plan),resolve(o.source??before.app.root));
  const {out,rows}=await paired({before,fixed,claims,folder:o.output??join(root,'runs/holder-v2'),
    repeats:Number(o.repeats??3),mode:o.mode});
  const evidence=rows.filter(x=>x.kind==='before'&&x.instrument).map(x=>
    x.checks.map(c=>({id:c.id,reason:c.problem,states:c.states.map(s=>s.status)})));
  console.log(JSON.stringify({report:join(out,'results.json'),sessions:rows.length,evidence,
    scope:'Ordered retired identities then live peer. Exact declared paths only. Source lines are hypotheses.'}));
}
