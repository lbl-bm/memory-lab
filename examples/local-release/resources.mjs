import {execFileSync} from 'node:child_process';
// Chrome reports its own process identities. Windows supplies the live per-process high-water marks.
export async function browserMemory(browser){
 const session=await browser.newBrowserCDPSession();
 try{
  const info=await session.send('SystemInfo.getProcessInfo'),ids=info.processInfo.map(p=>Number(p.id)).filter(v=>Number.isSafeInteger(v)&&v>0);
  if(!ids.length)return {status:'unmeasured'};
  const script='Get-Process -Id '+ids.join(',')+' -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64,PeakWorkingSet64 | ConvertTo-Json -Compress';
  const raw=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',windowsHide:true,timeout:10000});
  const v=JSON.parse(raw),rows=[v].flat().map(p=>({id:p.Id,type:info.processInfo.find(x=>x.id===p.Id)?.type,workingKiB:Math.ceil(p.WorkingSet64/1024),peakKiB:Math.ceil(p.PeakWorkingSet64/1024)}));
  return {status:'measured',rows,sampledTotalKiB:rows.reduce((n,p)=>n+p.workingKiB,0),maxIndividualPeakKiB:Math.max(...rows.map(p=>p.peakKiB)),
   source:'SystemInfo.getProcessInfo + Windows Get-Process. Summed live RSS is a point sample. Peak is an OS per-process high-water mark, not a simultaneous tree maximum.',
   monitoringCDP:{calls:1,responseRows:ids.length,responseBytes:Buffer.byteLength(JSON.stringify(info))}};
 }catch(e){return {status:'unmeasured',error:e.message};}finally{await session.detach();}
}
