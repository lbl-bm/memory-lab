// One unique append-only JSONL shard per project and writer. No shared write
// offset, lock, truncation or recovery write into another process's file.
import {appendFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

const [source,directory]=process.argv.slice(2),shard=randomUUID()+'.jsonl';
if(!['natural','test','replay'].includes(source))throw Error('source');
const seen=new Set();
let modules;
process.on('message',async packet=>{
  let written=0,duplicates=0,offer,error=false;
  try{
    // Install the listener before loading the heap reviewer. A short-lived
    // CLI producer may have already finished by the time it is imported.
    modules??=Promise.all([import('../lib.mjs'),import('./events.mjs')]);
    const [{buildInfo},{events}]=await modules;
    const result=events(packet,source,buildInfo().digest);
    offer=result.offer;
    for(const event of result.rows){
      if(seen.has(event.eventId)){duplicates++;continue;}
      const parent=join(directory,source,event.projectId);
      mkdirSync(parent,{recursive:true});
      appendFileSync(join(parent,shard),JSON.stringify(event)+'\n','utf8');
      if(seen.size>=8192)seen.delete(seen.values().next().value);
      seen.add(event.eventId);
      written++;
    }
  }catch{error=true;}
  if(process.connected)try{process.send({seq:packet.seq,error,written,duplicates,offer},()=>{});}catch{}
});
