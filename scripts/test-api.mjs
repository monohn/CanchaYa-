import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const base='http://127.0.0.1:5173';
const suffix=Date.now();
const cleanup=[];
function sql(file,content) {
  writeFileSync(file,content);
  const run=spawnSync(process.execPath,['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state','--file',file],{encoding:'utf8'});
  if(run.status!==0)throw new Error(run.stderr||run.stdout);
}
async function call(path,body,cookie='') {
  const res=await fetch(`${base}/api/${path}`,{method:body?'POST':'GET',headers:{Origin:base,'Content-Type':'application/json',Cookie:cookie,Connection:'close'},body:body?JSON.stringify(body):undefined});
  return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
}
async function register(role) {
  const r=await call('register',{name:`Prueba automática ${role}`,email:`qa-${role}-${suffix}@example.test`,password:'Temporary-Test-2026!',role});
  assert.equal(r.status,200);cleanup.push(`DELETE FROM sessions WHERE user_id='${r.data.user.id}';`,`DELETE FROM users WHERE id='${r.data.user.id}';`);return r;
}
try {
  assert.equal((await call('me')).data.user,null);
  const client=await register('client'),owner=await register('owner');
  const owner2=await call('login',{email:'dueno@canchaya.test',password:'CanchaYa2026!'});assert.equal(owner2.status,200);
  const local={name:`QA-${suffix}`,district:'Ica',address:'Dirección de prueba',description:'Local temporal para comprobar reservas.',opening:8,closing:22,price:100,capacity:7,responseMinutes:15,amenities:'Iluminación'};
  assert.equal((await call('courts',local,client.cookie)).status,403);
  assert.equal((await call('courts',local,owner.cookie)).status,200);
  const court=(await call('my-courts',null,owner.cookie)).data.courts[0];
  cleanup.unshift(`DELETE FROM bookings WHERE court_id='${court.id}';`,`DELETE FROM courts WHERE id='${court.id}';`);
  assert.equal((await call('courts',{...local,id:court.id},owner2.cookie)).status,403);
  const date=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
  const booking={courtId:court.id,date,hour:12,payment:'test',amount:1};
  const race=await Promise.all([call('book',booking,client.cookie),call('book',booking,client.cookie)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const id=race.find(r=>r.status===200).data.id;
  let row=(await call('bookings',null,owner.cookie)).data.bookings.find(b=>b.id===id);
  assert.equal(row.amount,100);assert.equal(row.status,'pending');
  assert.equal((await call('respond',{id,decision:'accept'},client.cookie)).status,403);
  assert.equal((await call('respond',{id,decision:'accept'},owner2.cookie)).status,403);
  assert.equal((await call('respond',{id,decision:'accept'},owner.cookie)).status,200);
  assert.equal((await call('bookings',null,client.cookie)).data.bookings.find(b=>b.id===id).status,'confirmed');
  assert.equal((await call('cancel',{id},client.cookie)).status,200);
  assert.equal((await call(`availability?court=${court.id}&date=${date}`)).data.occupied.length,0);
  const second=await call('book',booking,client.cookie);
  assert.equal(second.status,200);
  assert.equal((await call('respond',{id:second.data.id,decision:'reject',reason:'Prueba de rechazo'},owner.cookie)).status,200);
  row=(await call('bookings',null,client.cookie)).data.bookings.find(b=>b.id===second.data.id);
  assert.equal(row.status,'rejected');assert.equal(row.payment,'test_refunded');
  const expiring=await call('book',booking,client.cookie);assert.equal(expiring.status,200);
  sql('work/expire-test.sql',`UPDATE bookings SET deadline=1 WHERE id='${expiring.data.id}';`);
  row=(await call('bookings',null,client.cookie)).data.bookings.find(b=>b.id===expiring.data.id);
  assert.equal(row.status,'expired');assert.equal(row.payment,'test_refunded');
  assert.equal((await call('respond',{id:row.id,decision:'accept'},owner.cookie)).status,409);
  assert.equal((await call(`availability?court=${court.id}&date=${date}`)).data.occupied.length,0);
  assert.equal((await call('book',{...booking,date:'2026-11-31'},client.cookie)).status,400);
  assert.equal((await call('book',{...booking,hour:4},client.cookie)).status,400);
  assert.equal((await call('book',{...booking,date:'2020-01-01'},client.cookie)).status,400);
  assert.equal((await call('book',booking,owner.cookie)).status,403);
  assert.equal((await call('logout',{},client.cookie)).status,200);
  assert.equal((await call('me',null,client.cookie)).data.user,null);
  console.log('PASS: registro, roles, aislamiento, reserva simultánea, precio servidor, aceptación, cancelación, rechazo, vencimiento, devolución de prueba, fechas y cierre de sesión.');
} finally {
  if(cleanup.length)sql('work/cleanup-test.sql',cleanup.join('\n'));
}
