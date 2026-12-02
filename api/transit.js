module.exports = async function(req,res){
res.setHeader('Cache-Control','no-store');if(req.method!=='GET')return res.status(405).json({error:'GET only'});
const q=req.query||{};let u;
if(q.kind==='mtr'&&/^(AEL|TCL|TWL|ISL|KTL|DRL|TML|EAL|TKL|SIL)$/.test(q.line||'')&&/^[A-Z]{3}$/.test(q.sta||'')){u='https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php?line='+q.line+'&sta='+q.sta+'&lang=EN'}
else if(q.kind==='bus'&&/^\d{6}$/.test(q.stop||'')&&/^[A-Z0-9]{1,6}$/.test(q.route||'')){u='https://rt.data.gov.hk/v2/transport/citybus/eta/CTB/'+q.stop+'/'+q.route}
else if(q.kind==='stop'&&/^\d{6}$/.test(q.stop||'')){u='https://rt.data.gov.hk/v2/transport/citybus/stop/'+q.stop}
else return res.status(400).json({error:'Invalid transport parameters'});
try{const r=await fetch(u,{signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}});if(!r.ok)throw Error('upstream '+r.status);const j=await r.json();return res.status(200).json(j)}catch(e){return res.status(502).json({error:'Official feed unavailable. Try again later.'})}
};