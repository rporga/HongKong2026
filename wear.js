/* Weather-responsive wardrobe: city forecast + activity-specific outfit rules. */
const wearWindows=[[11,17,18,23],[8,17,18,23],[8,17,18,22],[8,16,18,22],[6,11,null,null]];
const wearContexts=['Travel, harbour walks & evening dining','Peak, city walking & smarter dinner','Disneyland: all-day walking','Outlets, fitting rooms & dinner','Early airport transfer & flight'];
const wearShoes=[
['Comfortable loafers or trainers','Clean trainers or loafers'],
['Walking-friendly flats or trainers; smarter shoes for dinner if desired','Cushioned trainers; smart casual shoes for dinner if desired'],
['Cushioned trainers, broken in','Cushioned trainers, broken in'],
['Easy-on trainers for fitting rooms','Easy-on trainers for fitting rooms'],
['Comfortable slip-on shoes or trainers','Comfortable trainers']
];
const wearLooks={
hot:[
['Fitted breathable tee or tank, airy trousers','Breathable tee or polo, lightweight trousers'],
['Sleeveless or short-sleeve top, skirt or airy trousers','Linen shirt or tee, relaxed lightweight trousers'],
['Breathable tee, shorts or light trousers','Breathable tee, shorts or light chinos'],
['Tank or tee, loose trousers or shorts','Light tee, relaxed shorts or trousers'],
['Breathable tee and relaxed trousers','Breathable tee and relaxed trousers']],
mild:[
['Fitted tee, straight-leg trousers','Polo or tee, chinos or relaxed trousers'],
['Fitted top, skirt or tailored trousers','Oxford shirt or tee, relaxed trousers'],
['Tee, jeans or lightweight trousers','Tee, light chinos or jeans'],
['Fitted tee, relaxed trousers','Tee, tapered or relaxed trousers'],
['Tee and tailored trousers','Tee and relaxed trousers']],
cool:[
['Long-sleeve top, trousers, light knit','Long-sleeve tee, trousers, light knit'],
['Long-sleeve top, trousers or skirt with tights, knit','Oxford shirt or long-sleeve tee, trousers, knit'],
['Long-sleeve tee, jeans or trousers, sweatshirt','Long-sleeve tee, trousers, sweatshirt'],
['Long-sleeve top, relaxed trousers, cardigan','Long-sleeve tee, relaxed trousers, sweatshirt'],
['Long-sleeve tee, trousers, cardigan','Long-sleeve tee, trousers, sweatshirt']],
cold:[
['Warm knit, trousers, lined jacket','Warm knit, trousers, lined jacket'],
['Warm knit, trousers or skirt with warm tights, coat','Warm knit, trousers, coat'],
['Thermal or warm top, trousers, insulated jacket','Thermal or warm top, trousers, insulated jacket'],
['Warm knit, trousers, removable jacket','Warm knit, trousers, removable jacket'],
['Warm top, trousers, coat','Warm top, trousers, coat']]};
function wearNumber(v){return typeof v==='number'&&Number.isFinite(v)}
function wearStats(values){const a=values.filter(wearNumber);return a.length?{min:Math.min(...a),max:Math.max(...a),mean:a.reduce((s,n)=>s+n,0)/a.length}:null}
function wearConditions(i,forecast){const h=forecast?.hourly,d=forecast?.daily,date='2026-12-0'+(i+4),di=d?.time?.indexOf(date)??-1,w=wearWindows[i];if(di<0)return null;const all=(h?.time||[]).map((t,j)=>({t,j,hour:Number(t.slice(11,13))})).filter(x=>x.t.startsWith(date));const select=(a,b)=>all.filter(x=>x.hour>=a&&x.hour<=b);const day=select(w[0],w[1]),night=w[2]===null?[]:select(w[2],w[3]);const stats=(key,slots)=>wearStats(slots.map(x=>h[key]?.[x.j]));const temp=stats('temperature_2m',day),daily=wearStats([d.temperature_2m_min?.[di],d.temperature_2m_max?.[di]]);if(!temp&&!daily)return null;const actual=temp||daily,evening=stats('temperature_2m',night),felt=stats('apparent_temperature',day),feltNight=stats('apparent_temperature',night),active=day.concat(night),rain=stats('precipitation_probability',active),wind=stats('wind_speed_10m',active),humidity=stats('relative_humidity_2m',day);return {actual,evening,felt,feltNight,rain:rain?.max??(wearNumber(d.precipitation_probability_max?.[di])?d.precipitation_probability_max[di]:null),wind:wind?.max??null,humidity:humidity?.mean??null,hourly:!!temp,day,date,stale:!wearNumber(forecast.loaded)||Date.now()-forecast.loaded>3600000}}
function wearRecommend(i,c){const feel=c.felt||c.actual;const low=Math.min(feel.min,c.feltNight?.min??c.evening?.min??feel.min);const high=feel.max;const band=high>=27?'hot':high>=21?'mild':high>=15?'cool':'cold';const wet=c.rain!==null&&c.rain>=45,windy=c.wind!==null&&c.wind>=25,muggy=c.humidity!==null&&c.humidity>=75&&high>=23;const shoes=wet?['Water-resistant, grippy walking shoes','Water-resistant, grippy walking shoes']:wearShoes[i];const layers=low<13?'Warm outer layer':low<18?'Cardigan, knit or light jacket':low<21?'Light overshirt or cardigan':'Thin removable layer for air-con';const shared=[];if(wet)shared.push('Compact umbrella or packable rain shell');else if(c.rain!==null&&c.rain>=25)shared.push('Pack a small umbrella just in case');if(windy)shared.push('Wind-resistant outer layer');if(muggy)shared.push('Breathable fabrics; avoid heavy layers');if(i===0)shared.push('Bring a layer for the exposed harbour at night');if(i===1)shared.push('The Peak can be cooler and windier than the city forecast; bring a layer. Smart casual for dinner');if(i===2)shared.push('Cushioned shoes and a removable layer for queues and shows');if(i===3)shared.push('Removable layer for mall air-con; easy outfits for fitting rooms');if(i===4)shared.push('Keep a warm layer in hand luggage for the flight');return {her:wearLooks[band][i][0]+'. '+shoes[0]+'.',him:wearLooks[band][i][1]+'. '+shoes[1]+'.',layers,shared,band}}
function wearRange(x){return Math.round(x.min)+'–'+Math.round(x.max)+'°C'}
function updateWearCard(){if(mode!=='plan')return;const el=app.querySelector('.wear');if(!el)return;const c=wearConditions(day,wx);if(!c){el.innerHTML='<small>WHAT TO WEAR / ORIGINAL PLAN</small><div><b>Her</b> · '+esc(days[day][5])+'</div><div><b>Him</b> · '+esc(days[day][6])+'</div><small class="wearSource">Forecast unavailable · original outfit suggestions, not live advice.</small>';return}
const p=wearRecommend(day,c),cached=wxError||c.stale;const metrics=[(c.hourly?'Day':'Daily range')+' '+wearRange(c.actual)];if(c.evening)metrics.push('Evening '+wearRange(c.evening));if(c.felt)metrics.push('Feels '+wearRange(c.felt));if(c.rain!==null)metrics.push('Rain '+Math.round(c.rain)+'%');if(c.wind!==null)metrics.push('Wind '+Math.round(c.wind)+' km/h');if(c.humidity!==null)metrics.push('Humidity '+Math.round(c.humidity)+'%');el.innerHTML='<div class="wearHead"><small>WHAT TO WEAR / '+(cached?'CACHED FORECAST':'FORECAST-BASED')+'</small><small class="wearIndicator">● '+(cached?'CACHED':'ADAPTIVE')+'</small></div><div class="wearContext">'+esc(wearContexts[day])+'</div><div class="wearMetrics">'+metrics.map(m=>'<span>'+esc(m)+'</span>').join('')+'</div><div><b>Her</b> · '+esc(p.her)+'</div><div><b>Him</b> · '+esc(p.him)+'</div><div class="wearLayer"><b>Layer</b> · '+esc(p.layers)+'</div><details class="wearExtras"><summary>Why this outfit? / What to pack</summary><p>'+esc(p.shared.join('. '))+'.</p><small>Based on '+(c.hourly?'planned daytime and evening hours':'daily forecast ranges')+' in Hong Kong. City-level forecast; not a separate mountain or venue forecast.</small></details><small class="wearSource">Open-Meteo · '+(wearNumber(wx.loaded)?'Updated '+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hong_Kong',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(wx.loaded))+' HKT':'Update time unknown')+' · '+(cached?'Cached; refresh when online.':'Refreshes with weather.')+'</small>'}
const wearOldWeather=updateWeatherCard;updateWeatherCard=function(){wearOldWeather();updateWearCard()};
const wearOldRender=render;render=function(){wearOldRender();if(mode==='plan')updateWearCard()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='plan'){updateWearCard();loadWeather()}});
setInterval(()=>{if(mode==='plan'&&!document.hidden){updateWearCard();loadWeather()}},60000);
if(mode==='plan'){updateWearCard();loadWeather()}
