import { spawn } from 'node:child_process';
const child=spawn(process.execPath,['scripts/astro.mjs','build'],{
  stdio:'inherit',env:{ ...process.env,TINGO_BUILD_TARGET:'server' },
});
child.on('error',()=>{ process.exitCode=1; });
child.on('exit',(code)=>{ process.exitCode=code??1; });
