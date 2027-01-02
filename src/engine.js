// Marsons Energy — production scheduling engine (pure functions, no UI)
(function(){
const STAGES=[
 {key:'lv',name:'LV Winding',short:'LV',color:'#3566D6'},
 {key:'hv',name:'HV Winding',short:'HV',color:'#7B4FCF'},
 {key:'core',name:'Core Assembly',short:'Core',color:'#C98310'},
 {key:'cca',name:'CCA',short:'CCA',color:'#11907F'},
 {key:'tankf',name:'Tank Fabrication',short:'Tank Fab',color:'#8A6D3B'},
 {key:'tank',name:'Tank Up',short:'Tank',color:'#56698A'},
 {key:'oven',name:'Ovening',short:'Oven',color:'#D2542F'},
 {key:'test',name:'Testing',short:'Test',color:'#1A9447'},
 {key:'disp',name:'Dispatch',short:'Disp',color:'#9C4F8F'}];
const UNLIMITED={tankf:50,disp:50};
const KIND={lv:'machine',hv:'machine',core:'manpower',cca:'manpower',tankf:'manpower',tank:'manpower',oven:'machine',test:'machine',disp:'manpower'};
const deptKind=(d,k)=>((d&&d.settings&&d.settings.deptKind)||{})[k]||KIND[k]||'machine';
const CUSTOM_COLORS=['#9A6B2F','#B0407A','#4B7F2A','#2F7FA0','#7A5C99'];
const SHEDS=[
 {id:'s1',name:'C-13 · Shed 1',unit:'C-13',makes:'Smaller IDT and exports'},
 {id:'s2',name:'C-13 · Shed 2',unit:'C-13',makes:'Higher ratings (12.5, 17.6 MVA…)'},
 {id:'e17',name:'E-17',unit:'E-17',makes:'Distribution transformers for utilities and govt. tenders'}];
const FIRST_MONTH='2026-12';
// Months the app offers: from the first data month (or Nov-26) to 12 months past today or the last order, whichever is later.
const monthAdd=(mk,n)=>{let [y,m]=mk.split('-').map(Number);m+=n;while(m>12){m-=12;y++}while(m<1){m+=12;y--}return y+'-'+String(m).padStart(2,'0')};
const monthRange=(a,b)=>{const out=[];let m=a;for(let g=0;m<=b&&g<400;g++){out.push(m);m=monthAdd(m,1)}return out};
function monthsFor(d){const t=new Date();const cur=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0');let lo=cur<FIRST_MONTH?cur:FIRST_MONTH,hi=monthAdd(cur,12);
 ((d&&d.orders)||[]).forEach(o=>{if(o.month&&o.month<lo)lo=o.month;if(o.month&&o.month>hi)hi=o.month});((d&&d.plans)||[]).forEach(p=>{if(p.month&&p.month<lo)lo=p.month;if(p.month&&p.month>hi)hi=p.month});
 const extra=+((d&&d.settings&&d.settings.extraMonths)||0);return monthRange(lo,monthAdd(hi,extra))}
const MONTHS=monthsFor(null);
const ST={'Completed':['#EAF5EE','#1E7A46'],'In progress':['#EEF3FC','#2549A6'],'Delayed':['#FCEEEC','#B4232A'],'Scheduled':['#F1F2F5','#4A5163'],'Paused':['#FFF5DF','#8A5A00'],'Planned':['#F1F2F5','#4A5163'],'In production':['#EEF3FC','#2549A6']};

const pad=n=>String(n).padStart(2,'0');
const todayISO=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const iso=d=>d.toISOString().slice(0,10);
const addDays=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return iso(d)};
const nextMonth=mk=>{let [y,m]=mk.split('-').map(Number);m++;if(m>12){m=1;y++}return y+'-'+pad(m)};
const prevMonth=mk=>{let [y,m]=mk.split('-').map(Number);m--;if(m<1){m=12;y--}return y+'-'+pad(m)};
const mLabel=(mk,short)=>new Date(mk+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:short?'short':'long',year:short?'2-digit':'numeric',timeZone:'UTC'});
const fmt=s=>s?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}):'—';
const MON3=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];const fmtS=s=>s?(s.slice(8,10)+'-'+MON3[+s.slice(5,7)-1]+'-'+s.slice(2,4)):'—'; const fmtL=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const wdShort=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'});
const mva=r=>{const m=/([\d.]+)\s*(mva|kva)/i.exec(r||'');if(!m)return 0;return m[2].toLowerCase()==='kva'?(+m[1])/1000:+m[1]};
const ratingBoth=r=>{const m=mva(r);if(!m)return r||'';const kva=Math.round(m*1000);return m>=1?(+m.toFixed(3))+' MVA · '+kva.toLocaleString('en-IN')+' kVA':kva+' kVA · '+(+m.toFixed(3))+' MVA'};
const lb=(a,x)=>{let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>1;if(a[m]<x)lo=m+1;else hi=m}return lo};
const shortCust=c=>{c=(c||'').replace(/^M\/s\s*/i,'');const w=c.split(/\s+/);return w[0].length<=4&&w[1]?w[0]+' '+w[1]:w[0]};
const shedName=id=>(SHEDS.find(s=>s.id===id)||{name:id||'—'}).name;
const deptName=(k,d)=>{const s=STAGES.find(x=>x.key===k);return s?s.name:((d&&d.customDepts&&d.customDepts[k])||k)};
const deptColor=(k,d)=>{const s=STAGES.find(x=>x.key===k);if(s)return s.color;const keys=Object.keys((d&&d.customDepts)||{});return CUSTOM_COLORS[Math.max(0,keys.indexOf(k))%CUSTOM_COLORS.length]};
const depts=d=>STAGES.map(s=>s.key).concat(Object.keys(d.customDepts||{}));
const machinesOf=(d,sh,dp)=>{const r=(d.resources[sh]||{})[dp];return r?Math.max(0,+r.m||0):(UNLIMITED[dp]||1)};
// Installed (original) machine count; 'm' is what is working now.
const installedOf=(d,sh,dp)=>{const r=(d.resources[sh]||{})[dp];return r?Math.max(0,r.base!=null?+r.base||0:+r.m||0):(UNLIMITED[dp]||1)};

function buildCal(st,lastMonth){const out=[];const hol=new Set((st.holidays||[]).map(h=>h.date));let t=Date.UTC(2026,10,2);
 const lm=monthAdd(lastMonth&&lastMonth>'2027-12'?lastMonth:'2027-12',18);const end=Date.UTC(+lm.slice(0,4),+lm.slice(5,7),0);
 while(t<=end){const d=new Date(t);const w=d.getUTCDay();const s=iso(d);const off=(st.week!==7&&w===0)||(st.week===5&&w===6);if(!off&&!hol.has(s))out.push(s);t+=864e5}return out}

const BANDS=[['p1','Up to 3 MVA'],['p2','3 to 8 MVA'],['p3','8 to 15 MVA'],['p4','15 MVA and above'],['d1','Distribution · up to 100 kVA'],['d2','Distribution · above 100 kVA']];
const BAND_DEF={d1:[1,2,1,1,1,1,1,1,0.5],d2:[1.5,2.5,1,1.5,1,1,1,1,0.5],p4:[2,3,1,3,2,2,2,1,1],p3:[1.5,2.5,1,2,1.5,1.5,2,1,0.5],p2:[1,1.5,0.5,1.5,1,1,1.5,0.5,0.5],p1:[0.5,1,0.5,1,1,0.5,1,0.5,0.5]};
// How many transformers a process can make in a day, per rating band (set in Stage days). Built-in values come from the old stage days (1 ÷ days).
// Starting values: C-13 has 5 LV winding machines (4 strip & disc + 1 foil), 4 HV winding machines, the VPD oven for large jobs and 2 ovens for jobs up to 10 MVA.
// Other processes use the earlier crew sizes. Value = how many at once × (1 ÷ days per transformer), rounded.
// Distribution (E-17) works in lots of about 25, so its starting value is 25 ÷ days per lot.
const AT_ONCE={c13:{lv:5,hv:4,core:4,cca:5,tankf:10,tank:4,oven:1,test:2,disp:10},e17:{lv:3,hv:4,core:2,cca:2,tankf:10,tank:2,oven:2,test:2,disp:10}};
const rnd=v=>v>=1?Math.round(v*2)/2:Math.round(v*100)/100;
const PER_DAY_DEF={};BANDS.forEach(([b])=>{const u=b[0]==='d'?'e17':'c13';PER_DAY_DEF[b]={};STAGES.forEach((st,i)=>{let n=AT_ONCE[u][st.key]||1;if(st.key==='oven'&&u==='c13')n=(b==='p1'||b==='p2')?2:1;if(u==='e17')n=25;const days=BAND_DEF[b][i];PER_DAY_DEF[b][st.key]=days>0?rnd(n/days):0})});PER_DAY_DEF.p4.tank=1.33;BANDS.forEach(([b])=>{['lv','hv'].forEach(k=>{PER_DAY_DEF[b][k]=rnd(PER_DAY_DEF[b][k]*3)})});
// What each process counts: LV/HV in coils (3 per 3-phase transformer, 1 per single phase); the rest per transformer (core, tank, etc.).
const UNIT_OF={lv:['coil','coils'],hv:['coil','coils'],core:['core','cores'],cca:['core-coil assembly','core-coil assemblies'],tankf:['tank','tanks'],tank:['transformer tanked up','transformers tanked up'],oven:['transformer in the oven','transformers in the oven'],test:['transformer tested','transformers tested'],disp:['transformer dispatched','transformers dispatched']};
const perTOf=(key,o)=>(key==='lv'||key==='hv')?(String((o&&o.phase)||'3')==='1'?1:3):1; // owner: tank up of a 17.6 MVA takes about 3/4 day
function perDayOf(d,band,key,fallbackDays){const x=(((d&&d.settings)||{}).perDayU||{})[band]||{};if(x[key]!=null&&x[key]!==''&&!isNaN(+x[key]))return Math.max(0,+x[key]);if(PER_DAY_DEF[band]&&PER_DAY_DEF[band][key]!=null)return PER_DAY_DEF[band][key];const days=+fallbackDays||1;return days>0?Math.round(100/days)/100:0}
const laneOf=sh=>sh==='e17'?'e17':'c13';
function bandOf(m,type){return type==='Distribution'?(m<=0.1?'d1':'d2'):m>=15?'p4':m>=8?'p3':m>=3?'p2':'p1'}
function stdDays(m,type,std){const b=bandOf(m,type);const x=std&&std[b]||{};return STAGES.map((st,i)=>x[st.key]!=null&&x[st.key]!==''&&!isNaN(+x[st.key])?+x[st.key]:BAND_DEF[b][i])}
function defaultStages(m,type,std){
 const t=stdDays(m,type,std);
 const after={lv:[],hv:[],core:[],cca:['lv','hv','core'],tankf:[],tank:['cca','tankf'],oven:['tank'],test:['oven'],disp:['test']};
 return STAGES.map((s,i)=>({key:s.key,name:s.name,dept:s.key,days:t[i],need:(m>=15&&type!=='Distribution'&&(s.key==='hv'))?2:1,on:true,after:after[s.key].slice()}));
}
function defaultShed(o,r){r=r||{mva:10,big:'s2',small:'s1'};const m=mva(o.rating);return o.type==='Distribution'?'e17':(o.type==='Export'||m<(+r.mva||10))?r.small:r.big}
function MQ0(p){const k=p.mq?Object.keys(p.mq).filter(x=>+p.mq[x]>0).sort():[];return k[0]||''}
function newPlan(o,seq,std){const m=mva(o.rating);const dist=o.type==='Distribution';
 const shed=o.prodShed||o.shed||defaultShed(o);
 const batch=dist?(o.qty>=50?25:10):1;
 return {id:'p'+o.id.slice(1),orderId:o.id,flex:false,vars:{},seq,qty:o.qty,batch,shed,month:o.month,start:o.startPlan||'',added:todayISO(),target:o.delivery||'',paused:false,remarks:'',stages:defaultStages(m,o.type,std)}}

function schedule(d){
 const MS=monthsFor(d);const cal=buildCal(d.settings,MS[MS.length-1]);const T=s=>Math.min(lb(cal,s),cal.length-1);
 const today=todayISO();const todayI=lb(cal,today);
 const mach={};const getM=(sh,dp)=>{const k=laneOf(sh)+'|'+dp;if(!mach[k])mach[k]=[0];return mach[k]};
 const orders={};d.orders.forEach(o=>orders[o.id]=o);
 const plans=d.plans.filter(p=>orders[p.orderId]).slice().sort((a,b)=>(a.month<b.month?-1:a.month>b.month?1:0)||((+a.seq||0)-(+b.seq||0)));
 const tasks=[],P={},byId={};
 const ctxs=[];for(const p of plans){const o=orders[p.orderId];const byKey={};p.stages.forEach(s=>byKey[s.key]=s);
  const depsOf=(k,seen)=>{seen=seen||{};const s=byKey[k];if(!s)return[];let out=[];(s.after||[]).forEach(a=>{if(seen[a])return;seen[a]=1;const sa=byKey[a];if(!sa)return;if(sa.on&&+sa.days>0)out.push(a);else out=out.concat(depsOf(a,seen))});return out};
  const on=p.stages.filter(s=>s.on&&+s.days>0);const order=[];const placed={};let rest=on.slice(),g=0;
  while(rest.length&&g++<60){const nx=[];rest.forEach(s=>{if(depsOf(s.key).every(k=>placed[k]||!on.find(x=>x.key===k))){order.push(s);placed[s.key]=1}else nx.push(s)});if(nx.length===rest.length){nx.forEach(s=>order.push(s));break}rest=nx}
  const batch=Math.max(1,Math.round(+p.batch||1));const MQ=p.mq?Object.keys(p.mq).filter(k=>+p.mq[k]>0).sort():[];
  // Only quantities with a month are scheduled. Lots are built inside each month and never cross months (110 → 4×25 + 1×10).
  const lots=[];MQ.forEach(k=>{let n=Math.max(0,Math.round(+p.mq[k]));while(n>0){const t=Math.min(batch,n);lots.push({m:k,n:t});n-=t}});
  const qty=lots.reduce((a,l)=>a+l.n,0),jobs=lots.length;
  const band=bandOf(mva(o.rating),o.type);
  const mStart=(MQ0(p)?monthAdd(MQ0(p),-1):p.month)+'-01';const earliest=T(p.start||(p.added&&p.added>mStart?p.added:mStart));const units=[],pTasks=[];
  const unitMonth=u=>lots[u]?lots[u].m:null;const tp=p.tp||{};
  const uEarly=u=>{const x=p.ustart&&p.ustart[u];if(x)return T(x);const m=unitMonth(u);return m?Math.max(earliest,T(monthAdd(m,-1)+'-01')):earliest};
  const runUnit=(u,shed,commit)=>{const earliest=uEarly(u);const ends={},uT=[],loc={};const uIn=lots[u]?lots[u].n:0;
   const getL=dp=>{const k=laneOf(shed)+'|'+dp;if(!loc[k])loc[k]=commit?getM(shed,dp):getM(shed,dp).slice();return loc[k]};
   for(const s of order){const id=p.id+'|'+u+'|'+s.key;const ov=d.overrides[id]||{};
    if(ov.skip){let r0=earliest;depsOf(s.key).forEach(k=>{if(ends[k]!=null&&ends[k]>r0)r0=ends[k]});ends[s.key]=r0;continue}
    const rate=perDayOf(d,band,s.key,s.days)/perTOf(s.key,o);if(!(rate>0)){let r0=earliest;depsOf(s.key).forEach(k=>{if(ends[k]!=null&&ends[k]>r0)r0=ends[k]});ends[s.key]=r0;continue}
    const dur=Math.max(0.05,(uIn||1)/rate)+(+ov.delay||0);
    let ready=Math.max(earliest,ov.done?0:todayI);depsOf(s.key).forEach(k=>{if(ends[k]!=null&&ends[k]>ready)ready=ends[k]});
    const ms=getL(s.dept);let need=1;
    let st,en,ch=[],fixed=false,un=false,paused=false;
    if(ov.aStart){st=(ov.aSx!=null&&cal[Math.floor(ov.aSx+1e-9)]===ov.aStart)?ov.aSx:T(ov.aStart);en=ov.done&&ov.aEnd?((ov.aEx!=null&&cal[Math.max(0,Math.ceil(ov.aEx-1e-9)-1)]===ov.aEnd)?ov.aEx:Math.max(st+0.1,T(ov.aEnd)+1)):Math.max(st+dur,ov.done?0:todayI+1);fixed=true}
    else if(ov.pin){st=Math.max(T(ov.pin),todayI);en=st+dur;fixed=true}
    else if(p.paused){st=Math.max(ready,todayI);en=st+dur;paused=true}
    else if(!ms.length){st=ready;en=st+dur;un=true}
    else{const idx=ms.map((f,i)=>i).sort((x,y)=>Math.max(ms[x],ready)-Math.max(ms[y],ready)||x-y);ch=idx.slice(0,need);st=Math.max(...ch.map(i=>Math.max(ms[i],ready)));en=st+dur}
    if(fixed&&ms.length){const fits=ms.map((f,i)=>i).filter(i=>ms[i]<=st+1e-9).sort((x,y)=>ms[y]-ms[x]);ch=fits.slice(0,need);if(ch.length<need){const rest=ms.map((f,i)=>i).filter(i=>!ch.includes(i)).sort((x,y)=>ms[x]-ms[y]);ch=ch.concat(rest.slice(0,need-ch.length))}}
    if(!paused)ch.forEach(i=>{ms[i]=Math.max(ms[i],en)});
    ends[s.key]=en;
    if(commit){const sI=Math.floor(st+1e-9),eI=Math.max(sI,Math.ceil(en-1e-9)-1);
     const tKey=u+'|'+s.key,plE=tp[tKey],endD=cal[Math.min(eI,cal.length-1)],slip=plE&&endD>plE?Math.max(0,eI-T(plE)):0;
     const status=ov.done?'Completed':paused?'Paused':(slip>0||(+ov.delay>0))?'Delayed':ov.aStart?'In progress':'Scheduled';
     const t={id,planId:p.id,orderId:o.id,u,jobs,unitsIn:uIn,key:s.key,name:s.name,dept:s.dept,deptName:deptName(s.dept,d),color:deptColor(s.dept,d),shed,machine:ch.length?Math.min(...ch)+1:0,machines:ch.map(i=>i+1),need:ch.length||need,s:st,e:en,sI,eI,startDate:cal[Math.min(sI,cal.length-1)],endDate:endD,planned:plE||null,slip,dur,ov,done:!!ov.done,status,pinned:!!ov.pin,unassigned:un,paused,shifted:shed!==p.shed,cust:o.cust,rating:o.rating,pri:o.pri,job:(batch>1?'Lot '+(u+1)+'/'+jobs+' ('+uIn+' nos)':'No. '+(u+1)+'/'+qty)};
     tasks.push(t);uT.push(t);pTasks.push(t);byId[id]=t}}
   const end=Math.max(earliest+0.0001,...Object.values(ends));return {uT,end,uIn}};
  ctxs.push({p,o,jobs,units,pTasks,earliest,key:u=>unitMonth(u)||p.month,run:u=>{
   let shed=p.shed;
   let lockShed=null;const locked=order.some(s=>{const ov=d.overrides[p.id+'|'+u+'|'+s.key];if(ov&&ov.shed&&!lockShed)lockShed=ov.shed;return ov&&(ov.aStart||ov.pin)});if(locked&&lockShed)shed=lockShed;
   if(p.flex==='auto'&&!locked&&!p.paused&&o.type!=='Distribution'){const alts=['s1','s2'].filter(x=>x!==p.shed);let best=runUnit(u,p.shed,false).end;alts.forEach(x=>{const e2=runUnit(u,x,false).end;if(e2<best-0.5){best=e2;shed=x}})}
   const r=runUnit(u,shed,true);const uT=r.uT;const uIn=r.uIn;
   const end=uT.length?Math.max(...uT.map(t=>t.e)):uEarly(u)+1;const eI=Math.max(0,Math.ceil(end-1e-9)-1);
   units.push({u,cm:unitMonth(u)||'',from:(p.ustart&&p.ustart[u])||'',shed,tasks:uT,e:end,eI,endDate:cal[Math.min(eI,cal.length-1)],done:uT.length>0&&uT.every(t=>t.done),started:uT.some(t=>t.done||t.ov.aStart),unitsIn:uIn})}});}
  const queue=[];ctxs.forEach((c,ci)=>{for(let u=0;u<c.jobs;u++)queue.push({c,ci,u,k:c.key(u)})});
  queue.sort((x,y)=>(x.k<y.k?-1:x.k>y.k?1:0)||((+x.c.p.seq||0)-(+y.c.p.seq||0))||(x.ci-y.ci)||(x.u-y.u));
  queue.forEach(q=>q.c.run(q.u));
  for(const c of ctxs){const {p,o,jobs,units,pTasks,earliest}=c;units.sort((x,y)=>x.u-y.u);
  const startI=pTasks.length?Math.min(...pTasks.map(t=>t.sI)):earliest;const endI=pTasks.length?Math.max(...pTasks.map(t=>t.eI)):earliest;
  let status=p.paused?'Paused':pTasks.length&&pTasks.every(t=>t.done)?'Completed':pTasks.some(t=>t.status==='Delayed')?'Delayed':pTasks.some(t=>t.done||t.ov.aStart)?'In production':'Planned';
  const running=[...new Set(pTasks.filter(t=>t.ov.aStart&&!t.done).map(t=>t.name))];
  const next=pTasks.filter(t=>!t.done).sort((a,b)=>a.s-b.s)[0];
  const stage=status==='Completed'?'Ready for dispatch':running.length?running.join(', '):next?(pTasks.some(t=>t.done)?'Next: ':'Starts with ')+next.name:'—';
  const endDate=cal[Math.min(endI,cal.length-1)];
  P[p.id]={plan:p,order:o,units,tasks:pTasks,jobs,startI,endI,startDate:cal[Math.min(startI,cal.length-1)],endDate,status,stage,late:!!(p.target&&endDate>p.target)}}
 const lanes={};tasks.forEach(t=>{if(t.paused||t.unassigned||!t.machine)return;const k=t.shed+'|'+t.dept+'|'+t.machine;(lanes[k]=lanes[k]||[]).push(t)});
 Object.values(lanes).forEach(a=>{a.sort((x,y)=>x.s-y.s);let mx=-1,prev=null;a.forEach(t=>{if(t.s<mx-1e-6){t.conflict=true;if(prev)prev.conflict=true}if(t.e>mx){mx=t.e;prev=t}})});
 return {cal,T,todayI,today,tasks,P,byId,plans};
}

function util(S,d,mk){const w0=S.T(mk+'-01'),w1=S.T(nextMonth(mk)+'-01'),days=Math.max(1,w1-w0),used={};
 S.tasks.forEach(t=>{if(t.paused||t.unassigned)return;const o=Math.min(t.e,w1)-Math.max(t.s,w0);if(o>0){const k=laneOf(t.shed)+'|'+t.dept;used[k]=(used[k]||0)+o}});
 const cell=(sh,dp)=>{const u=used[laneOf(sh)+'|'+dp]||0,a=days;return {used:u,avail:a,pct:a?u/a*100:(u?999:0),m:1,base:1,availBase:a,pctBase:a?u/a*100:(u?999:0)}};
 return {days,cell,w0,w1}}

function progress(S,d){const out={};d.orders.forEach(o=>out[o.id]={qty:+o.qty||0,planned:0,done:0,started:0});
 Object.values(S.P).forEach(P=>{const r=out[P.order.id];if(!r)return;r.planned+=+P.plan.qty||0;P.units.forEach(u=>{if(u.done)r.done+=u.unitsIn;else if(u.started)r.started+=u.unitsIn})});
 Object.values(out).forEach(r=>{r.balance=Math.max(0,r.qty-r.done);r.unplanned=Math.max(0,r.qty-r.planned)});return out}
// Freeze the month's plan as the 'original' to compare against later.
function snapshot(S,d,mk){const U=util(S,d,mk),units={},cap={};let total=0,mv=0;
 Object.values(S.P).forEach(P=>P.units.forEach(u=>{if(u.endDate.slice(0,7)===mk){units[P.plan.id]=(units[P.plan.id]||0)+u.unitsIn;total+=u.unitsIn;mv+=mva(P.order.rating)*u.unitsIn}}));
 SHEDS.forEach(sh=>depts(d).forEach(k=>{const c=U.cell(sh.id,k);cap[sh.id+'|'+k]={pct:Math.round(c.pct),m:c.m}}));
 return {units,cap,total,mva:+mv.toFixed(2)}}

function sampleSeed(){
 const R=[
]; // sample orders removed for launch (brief section 6)
 const orders=[],plans=[];
 R.forEach((r,i)=>{const [m,cust,rating,type,qty,status,rem]=r;const id='o'+(i+1);
  const parts=(rem||'').split(' · ').filter(Boolean);const kvP=parts.find(x=>/kV/.test(x))||'';const matP=parts.find(x=>x==='AL'||x==='CU')||'';const UT={'UPPCL':'DVVNL','CESC-Rajasthan':'CESC','NPCL-Noida':'NPCL','HG Infra':'Gujarat'};const utP=parts.find(x=>x==='Gujarat'||/VVNL/.test(x));
  const o={id,pri:i+1,cust,epc:type==='Distribution'||type==='Export'?'':cust,utility:utP||UT[cust]||'',rating,kv:kvP||(type==='Distribution'?'11/0.433 kV':''),material:matP||(type==='Distribution'?'CU':'AL'),phase:'3',bis:type==='Distribution'?'Level 1':'',type,qty,delivery:addDays(nextMonth(m)+'-01',9),month:m,status,remarks:parts.filter(x=>x!==kvP&&x!==matP&&x!==utP).join(' · '),extra:{}};o.shed=defaultShed(o);
  orders.push(o);{const np=newPlan(o,i+1);delete np.added;plans.push(np)}});
 const mk=(a,b)=>{const r={};STAGES.filter(s=>!UNLIMITED[s.key]).forEach((s,i)=>r[s.key]={m:a[i],ops:b[i]});return r};
 const d={v:7,orders,plans,customDepts:{},
  resources:{s1:mk([3,4,2,3,2,2,1],[6,8,4,5,4,2,3]),s2:mk([3,3,2,2,2,2,1],[6,6,4,4,4,2,3]),e17:mk([3,4,2,2,2,2,2],[6,8,4,4,4,2,3])},
  shedCap:{s1:87.5,s2:58.5,e17:29},
  settings:{week:6,shifts:1,target:85,rules:{mva:10,big:'s2',small:'s1'},infoFields:[],holidays:[{date:'2026-12-25',name:'Christmas'},{date:'2027-01-26',name:'Republic Day'},{date:'2027-03-04',name:'Holi'}]},
  overrides:{},
  perms:{sales:{sales:true,prod:false,progress:false,setup:false},pm:{sales:true,prod:true,progress:true,setup:true},dept:{sales:false,prod:false,progress:true,setup:false},mgmt:{sales:false,prod:false,progress:false,setup:false}},
  history:[{t:new Date().toISOString(),who:'System',what:'Sample data loaded from Sales Plan (18-Nov-26) and Monthly Production Plan (MEPL/Prod./PP/05)'}]};
 const S=schedule(d),ti=S.todayI;
 S.tasks.forEach(t=>{if(t.eI<ti)d.overrides[t.id]={done:true,aStart:t.startDate,aEnd:t.endDate,pEnd:t.endDate,aSx:t.s,aEx:t.e,shed:t.shed};else if(t.sI<ti)d.overrides[t.id]={aStart:t.startDate,aSx:t.s,shed:t.shed}});
 S.tasks.filter(t=>t.eI===ti-1&&Math.abs(t.e-Math.round(t.e))<1e-6&&t.key==='hv').slice(0,2).forEach(t=>{d.overrides[t.id]={aStart:t.startDate,aSx:t.s,shed:t.shed,note:'HV copper conductor delivery late'}});
 return d}

function seed(){const d=sampleSeed();d.orders=[];d.plans=[];d.overrides={};d.baselines={};d.settings.holidays=(d.settings.holidays||[]).filter(h=>h.date>=todayISO());d.history=[{t:new Date().toISOString(),who:'System',what:'Fresh start - empty plan from '+todayISO()}];return d}
window.MarsonsEngine={perDayOf,perTOf,UNIT_OF,laneOf,PER_DAY_DEF,sample:sampleSeed,UNLIMITED,KIND,deptKind,STAGES,BANDS,BAND_DEF,bandOf,stdDays,SHEDS,MONTHS,monthsFor,monthAdd,monthRange,installedOf,progress,snapshot,ST,CUSTOM_COLORS,todayISO,ratingBoth,addDays,nextMonth,prevMonth,mLabel,fmt,fmtS,fmtL,wdShort,mva,lb,shortCust,shedName,deptName,deptColor,depts,machinesOf,buildCal,defaultStages,defaultShed,newPlan,schedule,util,seed};
})();

// Marsons Energy — three-way merge used to combine edits from several tablets.
// base = last copy this device got from the server, local = this device now, server = server now.
(function(){
const J=x=>JSON.stringify(x);
const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const keyOf=a=>{if(!Array.isArray(a)||!a.length||!a.every(isObj))return null;for(const k of ['id','key','date']){if(a.every(x=>x[k]!=null))return k}return null};
function mergeArr(b,l,s,k){const m=a=>{const r=new Map();(a||[]).forEach(x=>r.set(String(x[k]),x));return r};const B=m(b),Lm=m(l),Sm=m(s);
 const keys=[...Sm.keys()];[...Lm.keys()].forEach(x=>{if(!Sm.has(x))keys.push(x)});const out=[];
 keys.forEach(x=>{const v=merge3(B.get(x),Lm.get(x),Sm.get(x));if(v!==undefined)out.push(v)});return out}
function mergeHist(b,l,s){const seen=new Set(),out=[];[...(s||[]),...(l||[])].forEach(h=>{const k=h.t+'|'+h.who+'|'+h.what;if(!seen.has(k)){seen.add(k);out.push(h)}});
 return out.sort((x,y)=>x.t<y.t?1:x.t>y.t?-1:0).slice(0,600)}
function merge3(b,l,s,path){
 const jl=J(l),js=J(s),jb=J(b);
 if(jl===js)return l; if(jl===jb)return s; if(js===jb)return l;
 if(path==='history')return mergeHist(b,l,s);
 if(isObj(l)&&isObj(s)){const out={};const bb=isObj(b)?b:{};new Set([...Object.keys(s),...Object.keys(l)]).forEach(k=>{const v=merge3(bb[k],l[k],s[k],k);if(v!==undefined)out[k]=v});return out}
 if(Array.isArray(l)&&Array.isArray(s)){const k=keyOf(l.concat(s));if(k)return mergeArr(Array.isArray(b)?b:[],l,s,k)}
 return l; // true conflict on one value: the latest edit on this device wins
}
window.MarsonsSync={merge3:(b,l,s)=>merge3(b,l,s,'')};
})();
