import { env } from 'cloudflare:workers';

const db = () => env.DB as D1Database;
type User = {id:string; name:string; email:string; role:string; password?:string};
const fail = (message:string,status=400):never => {throw Object.assign(new Error(message),{status});};
const json = (data:unknown,status=200,headers:Record<string,string>={}) => Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
const encoder=new TextEncoder();
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
async function hash(password:string,salt:string) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256));
}
async function current(request:Request):Promise<User|null> {
  const token=request.headers.get('cookie')?.match(/(?:^|;\s*)cy_session=([a-f0-9]+)/)?.[1];
  if(!token)return null;
  return db().prepare('SELECT u.id,u.name,u.email,u.role FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token=? AND s.expires>?').bind(token,Date.now()).first<User>();
}
function text(body:Record<string,unknown>,key:string,max=200):string {
  const v=body[key];if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(`Revisa el campo ${key}.`);
  return (v as string).trim();
}
function number(body:Record<string,unknown>,key:string,min:number,max:number) {
  const n=Number(body[key]);if(!Number.isInteger(n)||n<min||n>max)fail(`El valor de ${key} no es válido.`);return n;
}
function slot(date:unknown,hour:unknown) {
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))fail('Selecciona una fecha válida.');
  const day=new Date(`${date}T12:00:00Z`);
  if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==date)fail('Selecciona una fecha válida.');
  const h=Number(hour);if(!Number.isInteger(h)||h<0||h>23)fail('Selecciona una hora válida.');
  const timestamp=new Date(`${date}T${String(h).padStart(2,'0')}:00:00-05:00`).getTime();
  if(!Number.isFinite(timestamp)||timestamp<=Date.now()||timestamp>Date.now()+90*86400000)fail('Elige un horario futuro dentro de los próximos 90 días.');
  return {date:date as string,hour:h};
}
async function handle(request:Request) {
  try {
    const url=new URL(request.url),action=url.pathname.replace(/^\/api\//,'');
    if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return json({error:'Origen no permitido.'},403);
    if(Number(request.headers.get('content-length')||0)>20000)fail('Solicitud demasiado grande.',413);
    await db().prepare("UPDATE bookings SET status='expired',payment='test_refunded',reason='El dueño no respondió dentro del plazo.' WHERE status='pending' AND deadline<=?").bind(Date.now()).run();
    const user=await current(request);
    if(request.method==='GET') {
      if(action==='me')return json({user});
      if(action==='courts')return json({courts:(await db().prepare('SELECT c.*,u.name AS owner_name FROM courts c JOIN users u ON u.id=c.owner_id WHERE c.active=1 ORDER BY c.demo,c.name').all()).results});
      if(action==='availability')return json({occupied:(await db().prepare("SELECT hour FROM bookings WHERE court_id=? AND date=? AND status IN ('pending','confirmed')").bind(url.searchParams.get('court'),url.searchParams.get('date')).all()).results.map(r=>r.hour)});
      if(action==='bookings') {
        if(!user)fail('Inicia sesión para ver tus reservas.',401);
        const filter=user!.role==='owner'?'c.owner_id':'b.user_id';
        return json({bookings:(await db().prepare(`SELECT b.*,c.name AS court_name,c.address,c.district,u.name AS client_name FROM bookings b JOIN courts c ON c.id=b.court_id JOIN users u ON u.id=b.user_id WHERE ${filter}=? ORDER BY b.created DESC`).bind(user!.id).all()).results});
      }
      if(action==='my-courts') {
        if(user?.role!=='owner')fail('Acceso exclusivo para dueños.',403);
        return json({courts:(await db().prepare('SELECT * FROM courts WHERE owner_id=? ORDER BY name').bind(user!.id).all()).results});
      }
      return json({error:'Sección no encontrada.'},404);
    }
    const raw=await request.text();if(raw.length>20000)fail('Solicitud demasiado grande.',413);
    let body;
    try {body=JSON.parse(raw||'{}');} catch {fail('Solicitud inválida.');}
    if(!body||typeof body!=='object'||Array.isArray(body))fail('Solicitud inválida.');
    if(action==='register'||action==='login') {
      const email=text(body,'email').toLowerCase(),password=text(body,'password',128);
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Escribe un correo válido.');
      let person:User|null=null;
      if(action==='register') {
        if(password.length<8)fail('Usa una contraseña de al menos 8 caracteres.');
        const name=text(body,'name',70),role=body.role==='owner'?'owner':'client';
        if(await db().prepare('SELECT id FROM users WHERE email=?').bind(email).first())fail('Este correo ya tiene cuenta. Inicia sesión.');
        const salt=crypto.randomUUID(),encrypted=`${salt}:${await hash(password,salt)}`;
        person={id:crypto.randomUUID(),name,email,role};
        await db().prepare('INSERT INTO users(id,name,email,password,role) VALUES(?,?,?,?,?)').bind(person.id,name,email,encrypted,role).run();
      } else {
        person=await db().prepare('SELECT * FROM users WHERE email=?').bind(email).first<User>();
        if(!person)fail('Correo o contraseña incorrectos.',401);
        const [salt,expected]=person!.password!.split(':'),actual=await hash(password,salt);
        let difference=0;for(let i=0;i<actual.length;i++)difference|=actual.charCodeAt(i)^(expected.charCodeAt(i)||0);
        if(difference||actual.length!==expected.length)fail('Correo o contraseña incorrectos.',401);
      }
      const token=hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
      await db().prepare('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)').bind(token,person!.id,Date.now()+7*86400000).run();
      const safe={id:person!.id,name:person!.name,email:person!.email,role:person!.role};
      return json({user:safe},200,{'Set-Cookie':`cy_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${url.protocol==='https:'?'; Secure':''}`});
    }
    if(action==='logout') {
      const token=request.headers.get('cookie')?.match(/(?:^|;\s*)cy_session=([a-f0-9]+)/)?.[1];
      if(token)await db().prepare('DELETE FROM sessions WHERE token=?').bind(token).run();
      return json({ok:true},200,{'Set-Cookie':'cy_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});
    }
    if(!user)fail('Inicia sesión para continuar.',401);
    if(action==='courts') {
      if(user!.role!=='owner')fail('Solo los dueños pueden registrar canchas.',403);
      const name=text(body,'name',80),district=text(body,'district',50),address=text(body,'address',160),description=text(body,'description',600);
      if(!['Ica','La Tinguiña','Parcona','Subtanjalla','Los Aquijes','Salas'].includes(district))fail('Selecciona un distrito de Ica.');
      const opening=number(body,'opening',5,22),closing=number(body,'closing',6,24);
      if(opening>=closing)fail('La hora de cierre debe ser posterior a la apertura.');
      const price=number(body,'price',10,1000),capacity=number(body,'capacity',5,11),response=number(body,'responseMinutes',15,150);
      const amenities=typeof body.amenities==='string'?body.amenities.slice(0,200):'';
      if(body.id) {
        const result=await db().prepare('UPDATE courts SET name=?,district=?,address=?,description=?,price=?,opening=?,closing=?,capacity=?,amenities=?,response_minutes=? WHERE id=? AND owner_id=?').bind(name,district,address,description,price,opening,closing,capacity,amenities,response,body.id,user!.id).run();
        if(!result.meta.changes)fail('No puedes editar este local.',403);
      } else await db().prepare('INSERT INTO courts(id,owner_id,name,district,address,description,price,opening,closing,capacity,amenities,response_minutes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),user!.id,name,district,address,description,price,opening,closing,capacity,amenities,response).run();
      return json({ok:true});
    }
    if(action==='book') {
      if(user!.role!=='client')fail('Usa una cuenta de cliente para reservar.',403);
      const {date,hour}=slot(body.date,body.hour);
      const court=await db().prepare('SELECT * FROM courts WHERE id=? AND active=1').bind(text(body,'courtId')).first();
      if(!court)fail('Esta cancha no está disponible.',404);
      if(hour<Number(court!.opening)||hour>=Number(court!.closing))fail('Horario fuera de la atención del local.');
      if(body.payment!=='test')fail('Confirma el pago de prueba.');
      const id=crypto.randomUUID();
      try {await db().prepare("INSERT INTO bookings(id,court_id,user_id,date,hour,amount,status,payment,reason,created,deadline) VALUES(?,?,?,?,?,?,'pending','test_paid','',?,?)").bind(id,court!.id,user!.id,date,hour,court!.price,Date.now(),Date.now()+Number(court!.response_minutes)*60000).run();}
      catch(error) {if(String(error).includes('UNIQUE'))fail('Alguien acaba de solicitar este horario. Elige otro.',409);throw error;}
      return json({id});
    }
    if(action==='respond'||action==='cancel') {
      const row=await db().prepare('SELECT b.*,c.owner_id FROM bookings b JOIN courts c ON c.id=b.court_id WHERE b.id=?').bind(text(body,'id')).first();
      if(!row)fail('Reserva no encontrada.',404);
      let status='cancelled',reason='Cancelada por el cliente.';
      if(action==='respond') {
        if(user!.role!=='owner'||row!.owner_id!==user!.id)fail('No puedes responder esta solicitud.',403);
        if(row!.status!=='pending'||Number(row!.deadline)<=Date.now())fail('Esta solicitud ya fue resuelta o venció.',409);
        if(!['accept','reject'].includes(body.decision))fail('Selecciona aceptar o rechazar.');
        status=body.decision==='accept'?'confirmed':'rejected';reason=status==='rejected'?text(body,'reason',300):'El dueño confirmó tu horario.';
      } else {
        if(row!.user_id!==user!.id)fail('Esta reserva pertenece a otra cuenta.',403);
        if(!['pending','confirmed'].includes(String(row!.status)))fail('La reserva ya está cerrada.',409);
        slot(row!.date,row!.hour);
      }
      const payment=status==='confirmed'?'test_paid':'test_refunded';
      const result=await db().prepare("UPDATE bookings SET status=?,payment=?,reason=? WHERE id=? AND status=? AND (?!='pending' OR deadline>?)").bind(status,payment,reason,row!.id,row!.status,row!.status,Date.now()).run();
      if(!result.meta.changes)fail('El estado cambió. Actualiza la lista.',409);
      return json({ok:true});
    }
    return json({error:'Acción no encontrada.'},404);
  } catch(error) {
    const err=error as Error&{status?:number};if(err.status)return json({error:err.message},err.status);
    console.error(err);return json({error:'No pudimos completar la operación. Inténtalo nuevamente.'},500);
  }
}
export const GET=handle;
export const POST=handle;
