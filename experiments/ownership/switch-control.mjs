// Unscored Golden Layout control after the freeze. Keep the group open during the extra tab switch.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {digest,directory,read,root,save} from '../../toolbox/lib.mjs';
import {policy,prepare,project,runSession} from '../../toolbox/run.mjs';
import {verifySession} from '../../toolbox/review.mjs';
import {install} from '../operation-identity/observe.mjs';

const here=import.meta.dirname,base=join(root,'runs/ownership/W0');
const dir=directory(join(root,'runs/ownership'),'switch-');
const {chrome}=read(join(here,'budget.json'));
const controls=read(join(base,'admission.json'));
const documents=['../operation-identity/n1-results.json','w0-results.json'];
const declarations=documents.map(doc=>{
  const row=read(join(here,doc)).studies[0].records.find(r=>r.arm==='C'&&r.round===1);
  return {alias:row.alias,selection:row.evidence.trace.selection};
});

async function run(side){
  const app=await prepare(project(join(base,'private',side+'.json')),false);
  assert.equal(app.details.scriptHash,controls[side].script);
  const ui=app.scenario,visits=[];
  app.scenario={...ui,
    async setup(page){
      const result=await ui.setup(page);
      await page.evaluate(()=>{globalThis.__mlSwitch=[];});
      for(const {selection} of declarations){
        await page.evaluate(install,selection);
        await page.evaluate(()=>{
          const observer=globalThis.__mlOperation;
          observer.pick('peer');
          globalThis.__mlSwitch.push(observer);
        });
      }
      return result;
    },
    async action(page,n){
      if(n>policy.cycles)return ui.action(page,n);
      await page.evaluate(()=>{for(const o of globalThis.__mlSwitch)o.before();});
      const result=await ui.action(page,n);
      // Only weak references survive the action boundary. Neither selection comes from the key.
      const handle=await page.evaluateHandle(ui.subject,'opened');
      try{
        await page.evaluate(target=>{
          globalThis.__mlSwitch.target=new WeakRef(target);
          for(const o of globalThis.__mlSwitch)o.ref=new WeakRef(o.pick('opened'));
        },handle);
      }finally{await handle.dispose();}
      const group=page.locator('#workspace .lm_stack').nth(2);
      await group.locator('.lm_tabs').getByText('正文',{exact:true}).click();
      assert.equal(await group.locator('article:visible').textContent(),'校样 '+(n+1)+' · 正文');
      const [previous,current]=await page.evaluate(()=>{
        const target=globalThis.__mlSwitch.target.deref();
        if(!target?.element[0].isConnected||target.parent.header!==target||
           target.activeContentItem!==target.parent.contentItems[0])throw Error('group not switched in place');
        return globalThis.__mlSwitch.map(o=>({
          sameAsStillActive:o.ref.deref()===target,...o.after()
        }));
      });
      visits.push({round:n,previous,current});
      // Restore the required tab for the original judge before the scheduled close.
      await group.locator('.lm_tabs').getByText('批注',{exact:true}).click();
      assert.equal(await group.locator('article:visible').textContent(),'校样 '+(n+1)+' · 批注');
      return result;
    }
  };
  const {dir:session,report}=await runSession(app,'baseline',dir,chrome);
  assert.equal(report.status,'completed',report.error);
  const checked=verifySession(session);
  return {side,script:app.details.scriptHash,sha:digest(join(session,'session.json')),visits,
    afterFullClose:checked.facts.filter(f=>f.role==='retired').map(f=>f.alive),
    peer:checked.peer,reopen:checked.reopen,ms:checked.elapsedMs};
}
const rows=[];
for(const side of ['old','fixed'])rows.push(await run(side));
save(join(dir,'result.json'),{scope:'post-freeze tab switch, not a scored submission',chrome,
  script:digest(import.meta.filename),sources:declarations.map(d=>d.alias),rows});
console.log(dir,rows.map(r=>[r.side,r.visits.length,r.afterFullClose]));
