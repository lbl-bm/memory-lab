import { serve } from './serve.mjs';
import { chromium } from 'playwright-core';
import { findBrowser } from '../../../../src/config.mjs';
import assert from 'node:assert/strict';
const host=await serve(process.argv[2]??'before');
const browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true,args:['--enable-automation','--disable-background-networking','--disable-extensions','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
try {
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',locale:'en-US',timezoneId:'UTC'});
  await context.route('**/*',r=>{
    if (new URL(r.request().url()).origin===new URL(host.url).origin) return r.continue();
    console.log('blocked',r.request().url());return r.abort();
  });
  await context.routeWebSocket('**/*',ws=>ws.close());
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('console',msg=>{if (['error','warning'].includes(msg.type())) console.log('console', msg.type(),msg.text().slice(0,400))});
  page.on('pageerror',err=>console.log('error',err.message));
  const cdp=await context.newCDPSession(page);
  const args=(await cdp.send('Browser.getBrowserCommandLine')).arguments;
  assert(!args.includes('--no-sandbox')&&args.some(a=>a.startsWith('--user-data-dir=')));
  console.log(browser.version());
  await page.goto(host.url);
  await page.waitForFunction(()=>globalThis.lab?.ready || globalThis.lab?.error);
  const info=async()=>console.log(await page.evaluate(()=>[lab.state?.(),lab.error,document.body.innerText.slice(0,500),lab.roots().map(x=>x?.constructor.name)]));
  await info();
  await page.locator('.explorer-folders-view').getByText('draft.txt',{exact:true}).dblclick();
  await page.waitForFunction(()=>lab.state().active==='/draft.txt');
  await info();
  await page.keyboard.press('Control+End');
  await page.waitForFunction(()=>lab.state().line===3);
  await page.locator('.tab.active .codicon-close').click();
  await page.waitForFunction(()=>lab.state().active==='/notes.txt');
  await info();
  console.log("before-context-close"); await context.close(); console.log("after-context-close"); } finally {await browser.close(); console.log('missing',host.missing); await host.close();}

