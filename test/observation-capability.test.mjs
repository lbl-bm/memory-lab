import assert from 'node:assert/strict';
import test from 'node:test';
import {admissiblePage,approvedSource,admittedHeader,censusKeys} from '../src/observation-capability.mjs';
import {readFile} from 'node:fs/promises';
import {installControls} from '../examples/local-release/controls.mjs';
const rows=[{type:'submit',capture:false},{type:'submit',capture:true}],token='current';
test('current owner census rejects a missing, substituted, extra, or stale registration row',()=>{
  const p={ok:true,owner:5,token,keys:censusKeys(rows)};
  assert.ok(admissiblePage(p,5,rows,token));
  for(const output of [[],rows.slice(0,1),[rows[0],rows[0]],[...rows,rows[1]]])assert.ok(!admissiblePage(p,5,output,token));
  assert.ok(!admissiblePage(p,4,rows,token));assert.ok(!admissiblePage(p,5,rows,'stale'));
  assert.ok(!admissiblePage({ok:false,owner:5,token,keys:[]},5,[],token));
});
test('closed writer review excludes extra code, active markup, executable settings and unbound headers',async()=>{
  const html=await readFile(new URL('../examples/local-release/controls.html',import.meta.url),'utf8');
  const code='('+installControls.toString()+')();',settings='window.settings={"mode":"terminal"};';
  const source=approvedSource(html,[settings,code]);assert.ok(source);
  const h={version:'closed-writer-census/1',profile:'fresh-closed-single-document',source,
    build:'build',route:'page',epoch:'epoch',target:'target',isolate:'isolate',run:'run',token:'12345678-1234-1234-1234-123456789012'};
  const p={build:h.build,route:h.route,observerRun:h.run,documentSha256:source.markup,scriptDigests:['settings',source.program]};
  assert.ok(admittedHeader(h,p,h));
  assert.ok(!admittedHeader(h,{...p,scriptDigests:['settings','unreviewed-program']},h));
  assert.ok(!admittedHeader(h,{...p,documentSha256:'different-markup'},h));
  for(const files of [[settings,code,'void 0'],['window.settings=window.name;',code],[settings,code+';']])assert.equal(approvedSource(html,files),null);
  assert.equal(approvedSource(html+'<iframe></iframe>',[settings,code]),null);
  assert.ok(!admittedHeader(null,{},{}));
});
