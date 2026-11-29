import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22||(major===22&&minor<13)){
  console.error('Tu Node.js es antiguo. Instala Node.js 24 LTS y vuelve a abrir Visual Studio Code.');process.exit(1);
}
if(!existsSync('node_modules/vinext')||!existsSync('dist/server/wrangler.json')||!existsSync('.wrangler/state/v3/d1')){
  console.error('Primera vez: ejecuta npm.cmd ci y luego npm.cmd run setup. Lee LEEME-PRIMERO.txt.');process.exit(1);
}
console.log('Mantén esta ventana abierta. CanchaYa estará en http://127.0.0.1:5173');
const child=spawn(process.execPath,['scripts/run-framework.mjs','dev'],{stdio:'inherit',env:process.env});
// The local server checks expiry even with all browser tabs closed.
const timer=setInterval(()=>{fetch('http://127.0.0.1:5173/api/courts').catch(()=>{});},10000);
child.on('exit',code=>{clearInterval(timer);process.exit(code??0);});
process.on('SIGINT',()=>{clearInterval(timer);child.kill('SIGINT');});
process.on('SIGTERM',()=>{clearInterval(timer);child.kill('SIGTERM');});
