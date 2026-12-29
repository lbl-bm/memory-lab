import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const services=globalThis.lab.services();
    const main=services.get('rack').views.get('main');
    globalThis.__waveCheck={
      main:new WeakRef(main),mix:new WeakRef(main.mix),clip:new WeakRef(main.mix.clip),
      screen:new WeakRef(main.surface),shell:new WeakRef(main.root),
      seen:new WeakSet([main,main.mix]),records:[],previews:[]
    };
  });
}

export function subject(role){
  const services=globalThis.lab.services(),check=globalThis.__waveCheck;
  const {views}=services.get('rack');
  const {sinks,position}=services.get('transport');
  const {free,clips}=services.get('waves');
  const {pending,recent}=services.get('presets');
  const opened=role==='opened',main=views.get('main');
  if(main!==check.main.deref()||main.surface!==check.screen.deref()||
     main.root!==check.shell.deref()||main.mix!==check.mix.deref()||
     clips.get('harbour')!==check.clip.deref())throw Error('master changed');
  if(views.size!==(opened?2:1)||position!==(opened?75:0)||pending.size||
     sinks.size!==views.size)throw Error('unfinished transition');
  for(const name of opened?['main','compare']:['main']){
    const strip=views.get(name);
    if(strip.name!==name||strip.constructor!==main.constructor||strip.input.signal.aborted||
       strip.root!==document.getElementById(name)||!strip.root.isConnected||
       strip.surface!==strip.root.querySelector('canvas')||strip.mix.clip!==check.clip.deref()||
       typeof sinks.get(name)!=='function')throw Error('inactive editor');
    const master=strip===main;
    const expected=master?100:125+25*(recent.length%3);
    if(strip.mix.gain!==expected||strip.mix.fade!==(master?0:40)||
       services.get('edits').available(strip.mix)===master)throw Error('invalid mix');
    if(strip.surface.getContext('2d').getImageData(10,56,1,1).data[3]!==255)
      throw Error('blank wave');
  }
  if(recent.length!==check.records.length)throw Error('preset count changed');
  for(const [index,record] of recent.entries()){
    const i=recent.length-index-1;
    if(record!==check.records[i].deref()||record.preview!==check.previews[i].deref()||
       record.preview!==document.querySelectorAll('#shelf canvas')[index]||
       record.mix.clip!==check.clip.deref()||record.mix.gain!==125+25*(i%3)||
       record.mix.fade!==40)throw Error('preset changed');
  }
  if(!opened){
    if(free.length!==(recent.length?1:0)||free[0]!==check.canvas?.deref())
      throw Error('unexpected surface pool');
    return main;
  }
  const strip=views.get('compare');
  if(strip===main||strip.mix===main.mix||strip.surface===main.surface||free.length||
     (check.canvas&&strip.surface!==check.canvas.deref()))throw Error('surface not reused');
  return strip;
}

export async function action(page,n){
  await ui.action(page,n);
  const active=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate((strip)=>{
      const check=globalThis.__waveCheck;
      for(const object of [strip,strip.mix]){
        if(check.seen.has(object))throw Error('reused editor');
        check.seen.add(object);
      }
      check.active=new WeakRef(strip);
      check.canvas=new WeakRef(strip.surface);
    },active);
  }finally{await active.dispose();}
}

export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const check=globalThis.__waveCheck,strip=check.active.deref();
    if(strip&&(strip.root.isConnected||!strip.input.signal.aborted))return false;
    const {recent}=globalThis.lab.services().get('presets');
    const record=recent[0],image=record.preview;
    if(image.width!==160||image.height!==28||!image.isConnected||
       image.getContext('2d').getImageData(8,14,1,1).data[3]!==255)return false;
    check.records.push(new WeakRef(record));
    check.previews.push(new WeakRef(image));
    return !check.canvas.deref().isConnected;
  }));
  const original=await page.evaluateHandle(subject,'peer');
  await original.dispose();
}
