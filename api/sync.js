const {get,put}=require('@vercel/blob');
const pulse=require('../lib/pulse');
const flightPlan=require('../flight-plan-engine');
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto');
const token=()=>randomBytes(32).toString('hex'),hash=s=>createHash('sha256').update(s).digest('hex'),hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const same=(a,b)=>hex(a,64)&&hex(b,64)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
const path=id=>'sync02/'+id+'.json';
const safeText=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
function fail(status,message){throw Object.assign(new Error(message),{status})}
function publicRoom(r,role){const other=role===0?1:0,now=Date.now();const location=r.locations[other];return {paired:!!r.members[1],role,expires:r.expires,done:r.done,food:r.food,saved:r.saved[role],matches:r.saved[role].filter(x=>r.saved[other].includes(x)),meeting:r.meeting,proposal:r.proposal,partnerLocation:location&&now-location.at<45000?location:null,sharing:!!r.locations[role]&&now-r.locations[role].at<45000,revision:r.revision,pulse:pulse.publicPulse(r,role),flightPlan:r.flightPlan||null}}
async function read(id){const b=await get(path(id),{access:'private',useCache:false});if(!b||b.statusCode!==200)fail(404,'Trip unavailable');return {r:JSON.parse(await new Response(b.stream).text()),etag:b.blob.etag||b.etag}}
async function write(id,r,etag){return put(path(id),JSON.stringify(r),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!etag,...(etag?{ifMatch:etag}:{})})}
function auth(r,t){const h=hash(t);const role=r.members.findIndex(x=>same(x,h));if(role<0)fail(403,'Invalid device');return role}
function init(){return {members:[null,null],invite:null,inviteUntil:0,expires:Date.now()+14*86400000,done:{},food:{},saved:[[],[]],meeting:null,proposal:null,locations:[null,null],locationStamp:[0,0],pulse:[null,null],revision:0}}
function change(r,role,op,d){
if(op==='done'){if(!/^[0-4]-[0-9]$/.test(d.key)||typeof d.value!=='boolean')fail(400,'Invalid activity');r.done[d.key]=d.value}
else if(op==='food'){if(!Number.isInteger(d.i)||d.i<0||d.i>11||typeof d.value!=='boolean')fail(400,'Invalid dish');r.food[d.i]=d.value}
else if(op==='save'){const n=safeText(d.name,150);if(!n||typeof d.value!=='boolean')fail(400,'Invalid place');r.saved[role]=d.value?[...new Set([...r.saved[role],n])].slice(0,150):r.saved[role].filter(x=>x!==n)}
else if(op==='meeting'||op==='proposal'){if(!r.members[1])fail(409,'Pair another device first');const name=safeText(d.name,150),time=safeText(d.time,50);if(!name)fail(400,'Enter a suggestion');r[op]={name,time,by:role,status:'pending',id:randomBytes(8).toString('hex')}}
else if(op==='respond'){const k=d.kind;if(!['meeting','proposal'].includes(k)||!r[k]||r[k].id!==d.id||r[k].status!=='pending'||r[k].by===role||!['accepted','declined'].includes(d.status))fail(400,'Invalid response');r[k].status=d.status}
else if(op==='location'){if(!r.members[1])fail(409,'Pair another device first');const {lat,lng,accuracy,stamp}=d;if(!Number.isFinite(stamp)||Math.abs(Date.now()-stamp)>60000)fail(400,'Stale position');r.locationStamp||=[0,0];if(stamp<=r.locationStamp[role])return;r.locationStamp[role]=stamp;if(![lat,lng,accuracy].every(Number.isFinite)||lat<22.1||lat>22.6||lng<113.8||lng>114.45||accuracy<0||accuracy>5000)fail(400,'Location outside Hong Kong or too inaccurate');r.locations[role]={lat,lng,accuracy,at:Date.now()}}
else if(op==='stop'){r.locationStamp||=[0,0];r.locationStamp[role]=Math.max(r.locationStamp[role],Math.min(Date.now()+5000,Number(d.stamp)||Date.now()));r.locations[role]=null}
else if(op==='flight-plan'){const f=flightPlan.clean(d);f.updated=Date.now();r.flightPlan=f}
else if(op==='push-config'){r.pulse||=[null,null];if(d.enabled===false){r.pulse[role]=null}else{const sub=pulse.subscription(d.subscription);if(!sub)fail(400,'Unsupported push subscription');r.pulse[role]={subscription:sub,prefs:pulse.prefs(d.prefs),lastBrief:r.pulse[role]?.lastBrief||''}}}
else if(op==='push-prefs'){if(!r.pulse?.[role]?.subscription)fail(409,'Enable notifications first');r.pulse[role].prefs=pulse.prefs(d.prefs)}
else if(op==='leave'){r.pulse=[null,null];r.members[role]=null;r.invite=null;r.locations=[null,null];r.expires=0}
else fail(400,'Unknown operation');r.revision++}
module.exports=async(req,res)=>{res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');if(req.method!=='POST')return res.status(405).json({error:'POST only'});try{
if(!process.env.BLOB_READ_WRITE_TOKEN)fail(503,'Private storage not configured');
const b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||typeof b!=='object'||JSON.stringify(b).length>15000)fail(400,'Invalid request');
if(b.op==='create'){const id=randomBytes(16).toString('hex'),t=token(),invite=token(),r=init();r.members[0]=hash(t);r.invite=hash(invite);r.inviteUntil=Date.now()+86400000;await write(id,r);return res.json({id,token:t,invite,state:publicRoom(r,0)})}
if(!hex(b.id,32))fail(400,'Invalid trip');
for(let tries=0;tries<4;tries++){const {r,etag}=await read(b.id);if(!etag)fail(503,'Storage revision unavailable');if(r.expires<Date.now())fail(410,'Trip expired or disconnected');
if(b.op==='join'){if(!hex(b.invite,64)||!same(r.invite,hash(b.invite))||r.inviteUntil<Date.now()||r.members[1])fail(403,'Invitation expired or already used');const before=JSON.parse(JSON.stringify(r));const t=token();r.members[1]=hash(t);r.invite=null;r.revision++;try{await write(b.id,r,etag);await pulse.notify(before,r,1,'join');return res.json({id:b.id,token:t,state:publicRoom(r,1)})}catch(e){if(e.name==='BlobPreconditionFailedError')continue;throw e}}
if(!hex(b.token,64))fail(403,'Invalid device');const role=auth(r,b.token);if(b.op==='read')return res.json({state:publicRoom(r,role)});
if(b.op==='push-key')return res.json({publicKey:(await pulse.keys()).publicKey});
if(b.op==='push-test'){if(!r.pulse?.[role]?.subscription)fail(409,'Enable notifications first');if(Date.now()-(r.pulse[role].lastTest||0)<30000)fail(429,'Wait 30 seconds between tests');r.pulse[role].lastTest=Date.now();r.revision++;try{await write(b.id,r,etag)}catch(e){if(e.name==='BlobPreconditionFailedError')continue;throw e}const accepted=await pulse.send(r.pulse[role],'PULSE / HK','Notifications are connected. Welcome to Hong Kong Travel OS.','pulse','pulse-test');return res.json({accepted,state:publicRoom(r,role)})}
const before=['meeting','proposal','respond','save'].includes(b.op)?JSON.parse(JSON.stringify(r)):null;change(r,role,b.op,b.data||{});try{await write(b.id,r,etag);if(before)await pulse.notify(before,r,role,b.op,b.data||{});return res.json({state:publicRoom(r,role)})}catch(e){if(e.name==='BlobPreconditionFailedError')continue;throw e}}
fail(409,'Concurrent update. Please retry.')
}catch(e){return res.status(e.status||503).json({error:e.status?e.message:'Sync temporarily unavailable. Try again.'})}};
