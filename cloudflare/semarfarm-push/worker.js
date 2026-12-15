// SEMARfarm Push Worker (Cloudflare). Secret binding: FIREBASE_SERVICE_ACCOUNT_JSON.
const PROJECT='semarapp99',OWNER_UID='GhqnPDV3irNvLraaUfY303zDZSi2',FARM='semarfarm-main';
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json',...CORS}});
const b64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const b64uStr=s=>new TextDecoder().decode(b64u(s));
const enc=o=>btoa(typeof o==='string'?o:JSON.stringify(o)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

async function verifyIdToken(h){
  const m=/^Bearer (.+)$/.exec(h);if(!m)throw new Error('Tidak ada token login');
  const [hd,pl,sg]=m[1].split('.');if(!sg)throw new Error('Token tidak valid');
  const head=JSON.parse(b64uStr(hd)),p=JSON.parse(b64uStr(pl));
  const jwks=await (await fetch('https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com',{cf:{cacheTtl:3600,cacheEverything:true}})).json();
  const jwk=jwks.keys.find(k=>k.kid===head.kid);if(!jwk)throw new Error('Kunci token tidak dikenal');
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  const ok=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64u(sg),new TextEncoder().encode(hd+'.'+pl));
  const now=Math.floor(Date.now()/1000);
  if(!ok||p.aud!==PROJECT||p.iss!=='https://securetoken.google.com/'+PROJECT||p.exp<now||!p.sub)throw new Error('Token ditolak');
  return p.sub;
}
let saCache={t:'',exp:0};
async function saToken(env){
  if(saCache.exp>Date.now()+60000)return saCache.t;
  const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON || env.FIREBASE_SA),now=Math.floor(Date.now()/1000);
  const unsigned=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
  const pem=sa.private_key.replace(/-----[^-]+-----/g,'').replace(/\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const sig=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(unsigned)));
  const jwt=unsigned+'.'+btoa(String.fromCharCode(...sig)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const r=await (await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion='+jwt})).json();
  if(!r.access_token)throw new Error('Gagal token service account');
  saCache={t:r.access_token,exp:Date.now()+(r.expires_in||3600)*1000};return saCache.t;
}
const FS=`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/farms/${FARM}/pushTokens`;
async function listTokens(at){
  const r=await (await fetch(FS+'?pageSize=300',{headers:{Authorization:'Bearer '+at}})).json();
  return (r.documents||[]).map(d=>({id:d.name.split('/').pop(),token:d.fields?.token?.stringValue,uid:d.fields?.uid?.stringValue})).filter(x=>x.token);
}
async function deliver(env,pick,msg){
  const at=await saToken(env),all=await listTokens(at),targets=all.filter(pick);let sent=0,removed=0;
  await Promise.all(targets.map(async t=>{
    const r=await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`,{method:'POST',headers:{Authorization:'Bearer '+at,'Content-Type':'application/json'},
      body:JSON.stringify({message:{token:t.token,data:msg,webpush:{headers:{Urgency:'high',TTL:'86400'}}}})});
    if(r.ok)sent++;else if(r.status===404){removed++;await fetch(FS+'/'+encodeURIComponent(t.id),{method:'DELETE',headers:{Authorization:'Bearer '+at}})}
  }));
  return{sent,removed,targets:targets.length};
}
const clip=(s,n)=>String(s||'').slice(0,n);
export default{async fetch(req,env){
  if(req.method==='OPTIONS')return new Response(null,{headers:CORS});
  if(req.method!=='POST')return json({ok:true,service:'semarfarm-push'});
  let uid;try{uid=await verifyIdToken(req.headers.get('Authorization')||'')}catch(e){return json({error:e.message},401)}
  try{
    const b=await req.json(),path=new URL(req.url).pathname;
    if(path==='/notify-log')return json(await deliver(env,t=>t.uid===OWNER_UID&&t.uid!==uid,{title:clip(b.title,80),body:clip(b.body,200),tag:'log-'+Date.now(),url:'/'}));
    if(path==='/notify-chat')return json(await deliver(env,t=>t.uid!==uid,{title:clip(b.title,40),body:clip(b.body,200),tag:'chat-'+Date.now(),url:'/'}));
    if(path==='/remind'){
      if(uid!==OWNER_UID)return json({error:'Hanya owner'},403);
      const text=clip(b.text,200);if(!text)return json({error:'Pesan kosong'},400);
      return json(await deliver(env,t=>t.uid!==OWNER_UID,{title:'Pengingat dari Owner',body:text,tag:'remind-'+Date.now(),url:'/'}));
    }
    return json({error:'Tidak ditemukan'},404);
  }catch(e){return json({error:String(e.message||e)},500)}
}};
