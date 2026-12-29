import assert from 'node:assert/strict';

async function sheet(page,slot,text,state,locked,undo){
  const editor=page.locator('#'+slot+' article');
  assert.ok(await editor.isVisible());
  const actual=await editor.evaluate(root=>{
    const q=selector=>root.querySelector(selector);
    return [q('textarea').value,q('blockquote').textContent,q('small').textContent,
      q('output').textContent,q('textarea').readOnly,!q('button.undo').disabled];
  });
  assert.deepEqual(actual,[text,text,text.length+' 字',state,locked,undo]);
  return actual;
}
const main=page=>sheet(page,'main','周三更新','desk · 内部',false,false);
const title=i=>'校样 '+i;
const content=i=>'第 '+i+' 期，周五更新';
const status=(i,state)=>'Q'+(300+i)+' · '+state;
async function archive(page,count,state){
  const rows=await page.locator('#history li').evaluateAll(items=>
    items.map(item=>Array.from(item.children,n=>n.textContent)));
  assert.deepEqual(rows,Array.from({length:count},(_,n)=>[
    title(n+1),content(n+1),status(n+1,n===count-1?state:'通过')
  ]));
}
export async function setup(page){
  await page.locator('#main article').waitFor();
  await archive(page,0);
}
export async function action(page,n){
  const i=n+1;
  await page.click('#fork');
  assert.ok(await page.isDisabled('#fork'));
  assert.ok(await page.isDisabled('#exit'));
  assert.equal(await page.textContent('#proof label'),title(i));
  await sheet(page,'proof','周三更新','',false,false);
  await page.fill('#proof textarea',content(i));
  await sheet(page,'proof',content(i),'',false,true);
  await main(page);
  await page.click('#send');
  assert.ok(await page.isDisabled('#send'));
  assert.ok(await page.isEnabled('#exit'));
  await sheet(page,'proof',content(i),status(i,'已发出'),true,false);
  await archive(page,i,'已发出');
  await page.click('#read');
  await sheet(page,'proof',content(i),status(i,'已阅'),true,false);
  await archive(page,i,'已阅');
  await main(page);
}
export async function back(page,n){
  await page.click('#exit');
  assert.equal(await page.locator('#proof article').count(),0);
  await page.click('#approve');
  await archive(page,n+1,'通过');
  const choices=await page.locator('#compare option').allTextContents();
  assert.deepEqual(choices,['查看底稿',...Array.from({length:n+1},(_,i)=>'Q'+(301+i)).slice(-3)]);
  await page.selectOption('#compare',choices[1]);
  assert.equal(await page.textContent('#base'),'周三更新');
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#fork'));
  assert.ok(await page.isDisabled('#send'));
  assert.ok(await page.isDisabled('#exit'));
  assert.equal(await page.locator('#proof article').count(),0);
  return main(page);
}
export async function peer(page){
  await page.fill('#main textarea','下周更新');
  await sheet(page,'main','下周更新','desk · 内部',false,true);
  await page.click('#main .undo');
  await main(page);
}
