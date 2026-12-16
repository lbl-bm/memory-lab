import { writeFileSync } from 'node:fs';
const start=performance.now();
process.on('exit',code=>{
  const {maxRSS,userCPUTime,systemCPUTime}=process.resourceUsage();
  writeFileSync(process.env.ROUTE_USAGE, JSON.stringify({code,maxRssKiB:maxRSS,
    cpuMs:Math.round((userCPUTime+systemCPUTime)/1000),processMs:Math.round(performance.now()-start)})+'\n',{flag:'wx'});
});
