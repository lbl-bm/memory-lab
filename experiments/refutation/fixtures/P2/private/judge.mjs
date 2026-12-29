import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const main=globalThis.lab.services().get('windows').get('main').sheet;
    globalThis.__proofCheck={
      main:new WeakRef(main),file:new WeakRef(main.file),seen:new WeakSet([main]),edition:0,
      cards:[],copies:[]
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),check=globalThis.__proofCheck;
  const windows=services.get('windows'),library=services.get('library');
  const rows=services.get('archive').rows,opened=role==='opened';
  if(windows.size!==(opened?2:1)||windows.has('proof')!==opened||
    library.files.size!==1||library.issues.size!==check.edition||rows.size!==check.edition||
    services.get('outbox').pending.size||services.get('paint').views.size)
    throw Error('Unexpected active document or queue state');
  const main=windows.get('main').sheet;
  if(main!==check.main.deref()||main.file!==check.file.deref()||
    main.file!==library.files.get('主稿')||!main.root.isConnected||
    !document.getElementById('main').contains(main.body)||main.body.readOnly||
    !main.file.readers.has(main)||main.file.text!=='周三更新')
    throw Error('Original editable proof unavailable');
  for(let i=1;i<=check.edition;i++){
    const key='Q'+(300+i),row=rows.get('local-'+i),copy=library.issues.get(key);
    if(!row.node.isConnected||row.copy!==copy||copy.name!=='校样 '+i||
      copy.text!=='第 '+i+' 期，周五更新'||!Object.isFrozen(copy))
      throw Error('Sent copy changed');
    if(i<=check.cards.length&&(row!==check.cards[i-1].deref()||copy!==check.copies[i-1].deref()))
      throw Error('Archive replaced');
  }
  if(!opened)return main;
  const proof=windows.get('proof'),sheet=proof.sheet;
  if(proof.phase!=='sent'||sheet===main||sheet.constructor!==main.constructor||
    sheet.file===main.file||!sheet.body.readOnly||!sheet.root.isConnected||
    !document.getElementById('proof').contains(sheet.root)||!sheet.root.contains(sheet.body)||
    !sheet.file.readers.has(sheet)||sheet.file!==library.recent.get('Q'+(300+check.edition))||
    sheet.file.text!==sheet.preview.textContent)
    throw Error('Proof no longer represents the sent edition');
  return sheet;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(i=>{globalThis.__proofCheck.edition=i;},n+1);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(sheet=>{
      const check=globalThis.__proofCheck;
      if(check.seen.has(sheet))throw Error('Proof editor reused');
      check.seen.add(sheet);
      check.active=new WeakRef(sheet);
      const services=globalThis.lab.services();
      check.cards.push(new WeakRef(services.get('archive').rows.get('local-'+check.edition)));
      check.copies.push(new WeakRef(services.get('library').issues.get('Q'+(300+check.edition))));
    },handle);
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.equal(await page.evaluate(()=>{
    const active=globalThis.__proofCheck.active.deref();
    const windows=globalThis.lab.services().get('windows');
    return !active||(!active.root.isConnected&&![...windows.values()].some(w=>w.sheet===active));
  }),true);
  const main=await page.evaluateHandle(subject,'peer');
  await main.dispose();
}
export async function peer(page){
  await ui.peer(page);
  await page.evaluate(()=>{
    const services=globalThis.lab.services();
    const post=(key,state)=>services.get('transport').post(key,{type:'receipt',state});
    const main=globalThis.__proofCheck.main.deref();
    for(const state of ['同步中','内部']){
      post('desk',state);
      if(main.output.textContent!=='desk · '+state)throw Error('Resident updates failed');
    }
    const rows=services.get('archive').rows;
    for(let i=1;i<=rows.size;i++){
      const number='Q'+(300+i),row=rows.get('local-'+i);
      for(const state of ['复审','通过']){
        services.get('outbox').update(number,state);
        if(row.node.querySelector('output').textContent!==number+' · '+state)
          throw Error('Historical updates failed');
      }
    }
  });
}
