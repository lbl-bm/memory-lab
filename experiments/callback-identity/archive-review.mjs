// Run old receipts against their original verifier, even after the ranker changes.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
const [after, cache] = process.argv.slice(2);
const dir = mkdtempSync(resolve('runs/audit-db0d2f2-'));
const run = (file,...args) => execFileSync(file,args,{windowsHide:true,stdio:'inherit'});
try {
  const tar = join(dir,'source.tar');
  run('git','archive','-o',tar,'db0d2f2e9384889958f4dc5e28278d70026d839f','--',
    'src','package.json','pnpm-lock.yaml','windows/standard.json','experiments/probe-evidence',
    'experiments/decision/vscode-addon/evaluator');
  run('tar.exe','-xf',tar,'-C',dir);
  const path = join(dir,'experiments/probe-evidence');
  run(process.execPath,join(path,'compare.mjs'),'runs/vscode-addon-20ovVM/result.json',
    'runs/vscode-addon-rchl1l/result.json',after);
  run(process.execPath,join(path,'evaluator/verify.mjs'),cache);
  run(process.execPath,join(path,'evaluator/review.mjs'),join(cache,'driver'));
} finally {
  rmSync(dir,{recursive:true,maxRetries:3});
}
