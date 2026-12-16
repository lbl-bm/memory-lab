import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { SourceMap } from 'node:module';
import { esbuild } from '../src/build-dependencies.mjs';
import { writePlugin } from '../src/write-sites.mjs';
import { hash } from '../src/config.mjs';
import { root, portable, digest, inside } from './lib.mjs';

const assets={'.svg':'dataurl','.gif':'dataurl','.png':'dataurl','.jpg':'dataurl','.woff':'dataurl','.woff2':'dataurl'};
export async function bootstrap(on) {
  return (await esbuild.build({stdin:{contents:"import {install} from './browser.mjs'; install("+on+");",
    resolveDir:import.meta.dirname},bundle:true,write:false,platform:'browser',logLevel:'silent'})).outputFiles[0].text;
}

export async function compileApp(app, instrument) {
  const base=resolve(app.root), sites=[];
  const js=resolve(base,'memory-lab-bundle.js');
  const result=await esbuild.build({
    entryPoints:[resolve(app.entry)],outfile:js,absWorkingDir:base,write:false,
    bundle:true,metafile:true,platform:'browser',format:'iife',logLevel:'silent',
    sourcemap:'external',target:'es2022',loader:assets,
    nodePaths:app.nodePaths??[join(root,'node_modules')],alias:app.alias??{},
    tsconfigRaw:{compilerOptions:{experimentalDecorators:true,useDefineForClassFields:false}},
    plugins:instrument?[writePlugin(base,sites)]:[]
  });
  const file=suffix=>result.outputFiles.find(f=>f.path.endsWith(suffix))?.text;
  const code=file('.js'), raw=JSON.parse(file('.js.map'));
  const map=new SourceMap(raw);
  const css=[file('.css')??'',app.style?readFileSync(app.style,'utf8'):''].join('\n');
  const body=app.html?readFileSync(app.html,'utf8'):'<main id="app"></main>';
  const html='<!doctype html><meta charset=utf-8><link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css">'+
    '<body>'+body+'<script src="/app.js"></script>';
  const inputs=Object.keys(result.metafile.inputs).sort().map(f=>[portable(f),digest(resolve(base,f))]);
  const sourceDigest=hash(JSON.stringify({inputs,body,style:app.style?digest(app.style):null}));
  // Only project a generated definition when the unmodified source matches.
  // Insertions from the probe change offsets. The write registry has its own checks.
  const definition=loc=>{
    if (!loc || instrument) return null;
    const entry=map.findEntry(loc.line-1,loc.column-1);
    if (!entry.originalSource || !Number.isInteger(entry.originalLine)) return null;
    const index=raw.sources.indexOf(entry.originalSource);
    if (index<0) return null;
    const path=resolve(dirname(js),entry.originalSource);
    const name=portable(relative(base,path));
    if (name.startsWith('../') || !raw.sourcesContent?.[index]) return null;
    const file=inside(base,name);
    const sha256=digest(file);
    if (sha256!==hash(raw.sourcesContent[index])) return null;
    return {file:name,line:entry.originalLine+1,column:entry.originalColumn+1,sha256,kind:'definition-hint'};
  };
  return {code,sites,base,definition,sourceDigest,hash:hash(code),warnings:result.warnings.length,
    assets:new Map([['/',['text/html',html]],['/app.js',['text/javascript',code]],['/app.css',['text/css',css]]])};
}

export async function serve(app) {
  const server=createServer((req,res)=>{
    const file=app.assets.get(req.url);
    if (!file || req.method!=='GET') {res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':file[0]+';charset=utf-8','Cache-Control':'no-store'});
    res.end(file[1]);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {url:'http://127.0.0.1:'+server.address().port+'/',close:async()=>{
    const done=once(server,'close'); server.close(); server.closeAllConnections(); await done;
  }};
}
