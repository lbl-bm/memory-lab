import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { hash } from '../../../../src/config.mjs';
import { digest, read } from '../../../../toolbox/lib.mjs';

export async function serve(arm) {
  assert.ok(['before','fixed'].includes(arm));
  const out = join(import.meta.dirname,arm);
  const data = read(join(out,'receipt.json'));
  assert.equal(data.host,digest(join(import.meta.dirname,'host.ts')));
  const assets = new Map([['/', ['text/html','<!doctype html><html style="height:100%"><link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css"><body style="margin:0;height:100%"><script>globalThis._VSCODE_FILE_ROOT=location.origin+"/"</script><script type="module" src="/app.js"></script></body></html>']]]);
  for (const [key,path] of Object.entries({
    js:'app.js', css:'app.css', keyboard:data.layout+'.js', worker:data.workerPath+'.js',
    frame:data.framePath, extension:data.extPath+'.js'
  })) {
    const bytes = readFileSync(join(out,key));
    assert.equal(hash(bytes),data.hashes[key]);
    assets.set('/'+path,[key==='frame'?'text/html':key==='css'?'text/css':'text/javascript',bytes]);
  }
  const missing=[];
  const server=createServer((req,res)=>{
    const path = req.url.split('?')[0];
    const file=assets.get(path);
    if (req.method!=='GET' || !file) {
      missing.push(path);
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200,{'Content-Type':file[0]+';charset=utf-8','Cache-Control':'no-store'}).end(file[1]);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {url:'http://127.0.0.1:'+server.address().port+'/',missing,hash:data.hashes.js,close:async()=>{
    const done=once(server,'close'); server.close(); server.closeAllConnections(); await done;
  }};
}
