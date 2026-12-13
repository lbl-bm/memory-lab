import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { scan } from './packet.mjs';
import { unknown } from './project.mjs';

const [command,...args]=process.argv.slice(2);
assert.equal(command,'scan');
const json=n=>JSON.parse(readFileSync(n,'utf8'));
function request(){
  if(args.length===1 && args[0]==='--stdin') return json(0);
  const stage=args[0]==='--stage'?json(args.splice(0,2)[1]):unknown;
  return {stage,sources:args.map(n=>({path:basename(n),text:readFileSync(n,'utf8')}))};
}
console.log(JSON.stringify(scan(request())));
