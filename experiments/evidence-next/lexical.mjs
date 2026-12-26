// Known-case calibration. No part of this file is available to H1 locators.
import assert from 'node:assert/strict';
import {join,basename} from 'node:path';
import {directory,root,digest,read,save} from '../../toolbox/lib.mjs';
import {prepare,project,runSession,policy} from '../../toolbox/run.mjs';
import {verifySession,compare} from '../../toolbox/review.mjs';
import {inspectPaths,reconcile} from '../holder-v2/paths.mjs';
import {verifyFreeze,question} from '../holdout-225/lib.mjs';

const here=import.meta.dirname,chrome=read(join(here,'budget.json')).chrome;
const source=join(question('E1'),'private');
const claims=[
  {id:'current',anchor:'draft',path:['editor','_editorState','_nodeMap','@values']},
  {id:'peer',anchor:'article',path:['editor','_editorState','_nodeMap','@values']},
  {id:'dom',anchor:'draft',path:['editor','_keyToDOMMap','@values']}
];

async function trial(parent,side,round,diagnostic){
  const app=await prepare(project(join(source,side+'.json')),false);
  const control=read(join(question('E1'),'admission.json'))[side];
  assert.equal(app.details.scriptHash,control.script);
  const ui=app.scenario,visits=[];
  let observed;
  if(diagnostic)app.scenario={...ui,async action(page,n){
    if(n===policy.cycles+1){
      const anchors=await page.evaluateHandle(()=>Object.fromEntries(globalThis.lab.services()));
      try{observed=await page.evaluate(inspectPaths,{anchors,claims});}
      finally{await anchors.dispose();}
    }
    await ui.action(page,n);
    if(n>policy.cycles)return;
    const ref=await page.evaluateHandle(ui.subject,'opened');
    try{
      visits.push(await page.evaluate(node=>{
        const {editor}=globalThis.lab.services().get('draft');
        const values=Array.from(Map.prototype.values.call(editor._editorState._nodeMap));
        const seen=globalThis.lab.positionCheck??=[new WeakSet(),new WeakSet()];
        const dom=editor._keyToDOMMap.get(node.__key);
        const slots=[3,4].map((i,j)=>{
          const value=values[i],reused=seen[j].has(value);
          if(value)seen[j].add(value);
          return {same:value===node,reused};
        });
        return {position:values.indexOf(node),slots,modelIsDom:node===dom,
          correspondingStrong:dom===document.querySelector('#draft strong')};
      },ref));
    }finally{await ref.dispose();}
  }};
  const {dir}=await runSession(app,'baseline',parent,chrome);
  const r=verifySession(dir);
  const checks=diagnostic?reconcile(observed,r.facts):undefined;
  const targets=r.facts.filter(t=>t.role==='retired');
  assert.equal(targets.length,3);
  const record={round,side,diagnostic,session:basename(dir),sha:digest(join(dir,'session.json')),
    script:r.project.scriptHash,ms:r.elapsedMs,alive:targets.map(t=>t.alive),
    peer:r.facts.find(t=>t.role==='companion')?.alive,reopen:r.reopen,
    visits:diagnostic?visits:undefined,checks:checks?.map(c=>({id:c.id,status:c.states.map(s=>s.status)}))};
  console.log(round,side,diagnostic,record.alive,visits.map(v=>v.position));
  return {r,record};
}

verifyFreeze();
const parent=directory(join(root,'runs/evidence-next'),'lexical-');
console.log(parent);
const records=[],pairs=[],profiles=new Set();
for(let i=1;i<=3;i++){
  const row={};
  for(const mode of (i%2?['plain','check']:['check','plain'])){
    row[mode]={};
    for(const side of (i%2?['old','fixed']:['fixed','old'])){
      const {r,record}=await trial(parent,side,i,mode==='check');
      assert(!profiles.has(r.profile));profiles.add(r.profile);
      records.push(record);
      row[mode][side]={r,record};
    }
    pairs.push({round:i,mode,reasons:compare(row[mode].old.r,row[mode].fixed.r).reasons});
  }
}
save(join(parent,'results.json'),{chrome,policy,pairs,records});
