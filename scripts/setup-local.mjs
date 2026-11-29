import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22||(major===22&&minor<13))throw new Error('Instala Node.js 24 LTS y vuelve a abrir Visual Studio Code.');
if(!existsSync('node_modules/vinext'))throw new Error('Primero ejecuta npm.cmd ci.');
function run(args){const r=spawnSync(process.execPath,args,{stdio:'inherit',env:process.env});if(r.error)throw r.error;if(r.status!==0)process.exit(r.status||1);}
console.log('Preparando CanchaYa. La primera vez puede tardar varios minutos.');
run(['scripts/run-framework.mjs','build']);
mkdirSync('work',{recursive:true});
// Initial schema only. IF NOT EXISTS lets setup be repeated without deleting data.
const schema=readFileSync('drizzle/0000_curious_living_mummy.sql','utf8')
  .replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS ')
  .replaceAll('CREATE UNIQUE INDEX ','CREATE UNIQUE INDEX IF NOT EXISTS ');
writeFileSync('work/setup-schema.sql',schema);
const wrangler=['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state'];
run([...wrangler,'--file','work/setup-schema.sql']);
run(['scripts/seed-demo.mjs']);
run([...wrangler,'--file','work/seed.sql']);
console.log('\nLISTO. Ejecuta npm.cmd run dev y abre http://127.0.0.1:5173\n');
