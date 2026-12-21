import assert from 'node:assert/strict';

export async function setup(page) {
  await page.waitForFunction(()=>globalThis.lab?.ready || globalThis.lab?.error);
  assert.equal(await page.evaluate(()=>lab.error),undefined);
  await page.locator('.explorer-folders-view').getByText('draft.txt',{exact:true}).waitFor();
}

export async function action(page) {
  await page.locator('.explorer-folders-view').getByText('draft.txt',{exact:true}).dblclick();
  await page.waitForFunction(()=>lab.state().active==='/draft.txt' && lab.state().content==='Draft\nRevision\nEnd');
  await page.keyboard.press('Control+Home');
  await page.waitForFunction(()=>lab.state().line===1);
  await page.keyboard.press('Control+End');
  await page.waitForFunction(()=>lab.state().line===3);
  assert.deepEqual(await page.evaluate(()=>lab.state().open),['/draft.txt','/notes.txt']);
}

export async function back(page) {
  await page.locator('.tab.active .codicon-close').click();
  await page.waitForFunction(()=>lab.state().active==='/notes.txt' && lab.state().open.length===1);
}

export async function assertBaseline(page) {
  const state=await page.evaluate(()=>lab.state());
  assert.deepEqual(state,{active:'/notes.txt',open:['/notes.txt'],content:'Overview\nStatus',line:1});
  return state;
}

export async function peer(page) {
  await page.locator('.view-lines').first().click({position:{x:15,y:10}});
  await page.keyboard.press('Control+End');
  await page.keyboard.press('x');
  await page.waitForFunction(()=>lab.state().active==='/notes.txt' && lab.state().content==='Overview\nStatusx');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(()=>lab.state().content==='Overview\nStatus');
  await page.keyboard.press('Control+Home');
  await page.waitForFunction(()=>lab.state().line===1);
}
