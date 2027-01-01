// End-of-month real amount in the purchasing power of the model's base month.
// This is a presentation conversion only: never feed real values into nominal cash flows.
function purchasingPower(amount,date,baseMonth,inflation){
 if(!Number.isFinite(amount)||!Number.isInteger(date)||!Number.isInteger(baseMonth)||date<baseMonth||!validInflation(inflation))return null;
 const real=amount/(1+inflation/100)**((date-baseMonth)/12);
 return Number.isFinite(real)?real:null;
}
// Free cash flows are modelled in euros (full floating-point precision), while AVD
// is an integer-cent ledger. Keep shortage detection absolute, not ratio-based.
const FREE_EPSILON=1e-7;
function settleFreeMonth(balance,rate,inflow,planned){
 const growth=balance*rate,beforeOut=balance+growth+inflow;
 const shortfall=Math.max(0,planned-beforeOut),missing=shortfall<=FREE_EPSILON?0:shortfall;
 const paid=missing===0?planned:Math.min(planned,beforeOut);
 return {growth,beforeOut,planned,paid,missing,free:Math.max(0,beforeOut-paid)};
}
function modelParameters(s,options={}){
 const startMonth=planStart(s),modelRate=validSensitivityRate(options.rateOverride)?options.rateOverride:Math.min(20,num(s.rate));
 return {startMonth,baseMonth:startMonth-1,end:Math.min(2150,Math.max(year(startMonth),Math.trunc(s.horizon))),modelRate,r:Math.pow(1+modelRate/100,1/12)-1};
}
function modelAvd(ps,params,options={}){
 return options.avdResult??(typeof AVD!=="undefined"?AVD.simulate(ps,params.end,params.modelRate,params.startMonth):{enabled:0,accounts:[],monthly:{},annual:{},errors:[],warnings:[]});
}
function calculate(s,options={}){
 const params=modelParameters(s,options),{startMonth,baseMonth,end,r}=params;
 const ps=activeParties(s),ids=new Set(ps.map(p=>p.id)),assets=s.assets.filter(a=>ids.has(a.party)&&validCashAmount(a.amount)&&Number.isInteger(a.date)&&a.date>=baseMonth&&a.date<=MAX),phases=s.phases.filter(q=>ids.has(q.party)&&validCashAmount(q.amount)&&valid(q,s));
 const avd=modelAvd(ps,params,options);
 const totals=Object.fromEntries(ps.map(p=>[p.id,{capital:0,savings:0,out:0,missing:0}]));
 const startAssets=assets.filter(a=>a.date===baseMonth);for(const a of startAssets)totals[a.party].capital+=num(a.amount);
 let start=sum(startAssets.map(a=>num(a.amount))),b=start,growth=0,oneOff=0,savings=0,firstShortfall=null;
 const empty=()=>Object.fromEntries(ps.map(p=>[p.id,0]));
 const annual=[{year:year(baseMonth),date:baseMonth,initial:true,b,free:b,oneOff:0,savings:0,out:empty(),growth:0}],monthly=[{date:baseMonth,b,free:b}];let avdBalance=0;
 const payoutDates=phases.filter(q=>q.type==="out"&&q.amount>0&&q.start<=(end+1)*12-1).map(q=>q.start);
 const firstPayout=payoutDates.length?Math.min(...payoutDates):null,anniversaries=[];
 for(let y=year(startMonth);y<=end;y++){let yo=0,ys=0,yg=0,pout=empty();for(let m=y===year(startMonth)?mon(startMonth):0;m<12;m++){
  const t=y*12+m;let inflow=0;
  for(const a of assets.filter(a=>a.date===t)){let v=a.amount;inflow+=v;oneOff+=v;yo+=v;totals[a.party].capital+=v}
  const out=empty();
  for(const q of phases.filter(q=>active(q,t,s))){let v=q.amount;if(q.type==="in"){inflow+=v;savings+=v;ys+=v;totals[q.party].savings+=v}else if(q.type==="out")out[q.party]+=v}
  const am=avd.monthly[t];if(am){inflow+=am.transfer;avdBalance=am.balance;}
  const step=settleFreeMonth(b,r,inflow,sum(Object.values(out))),ratio=step.planned?step.paid/step.planned:1;
  growth+=step.growth;yg+=step.growth;if(step.missing>0&&firstShortfall===null)firstShortfall=t;
  for(const p of ps){const v=out[p.id]*ratio;pout[p.id]+=v;totals[p.id].out+=v;totals[p.id].missing+=out[p.id]-v}
  b=step.free;monthly.push({date:t,b:b+avdBalance,free:b,avd:avdBalance,inflow,beforeOut:step.beforeOut,planned:step.planned,paid:step.paid,missing:step.missing});
  if(firstPayout!==null&&t>=firstPayout&&(t-firstPayout)%12===0)anniversaries.push({date:t,b:b+avdBalance});
 }annual.push({year:y,date:y*12+11,b:b+avdBalance,free:b,avd:avd.annual[y],oneOff:yo,savings:ys,out:pout,growth:yg})}
 return {ps,end,start,startMonth,baseMonth,inflation:validInflation(s.inflation)?s.inflation:null,b:b+avdBalance,free:b,avd,phases,growth,oneOff,savings,totals,totalOut:sum(Object.values(totals).map(t=>t.out)),missing:sum(Object.values(totals).map(t=>t.missing)),firstShortfall,annual,monthly,firstPayout,anniversaries};
}

// A target is a household-wide nominal gross monthly income, not a second pension product.
function calculateGoal(s,options={}){
 const startMonth=planStart(s),baseMonth=startMonth-1;
 const errors=[],ps=activeParties(s),main=s.parties[0],g=s.goal??{},start=main?.retireDate,end=g.end;
 const validMoney=validCashAmount;
 if(!main||!ps.includes(main))errors.push("Hauptpartei und Name fehlen.");
 if(!validMoney(g.amount)||g.amount<=0)errors.push("Positive monatliche Wunschrente angeben.");
 if(!Number.isInteger(start)||start<startMonth||start>MAX)errors.push("Rentenbeginn der Hauptpartei im Berechnungszeitraum festlegen.");
 if(!Number.isInteger(end)||end<start||end>MAX)errors.push("Gültigen Zielendmonat ab Rentenbeginn auswählen.");
 if(!Number.isFinite(s.rate)||s.rate<0||s.rate>20)errors.push("Jährliche Rendite (0–20 %) angeben.");
 if(!Number.isInteger(s.horizon)||s.horizon<year(end)||s.horizon>2150)errors.push("Berechnungshorizont bis mindestens zum Zielende wählen.");
 for(const p of ps){
  if(!validMoney(p.pensionGross))errors.push(p.name+": erwartete monatliche Bruttorente eingeben (0 € falls keine).");
  else if(p.pensionGross>0&&(!Number.isInteger(p.retireDate)||p.retireDate>MAX))errors.push(p.name+": Rentenmonat für bestehenden Rentenanspruch festlegen.");
 }
 // Omitting incomplete user transactions would misrepresent a savings recommendation.
 const ids=new Set(ps.map(p=>p.id));
 if(s.assets.some(a=>ids.has(a.party)&&(!Number.isInteger(a.date)||a.date<baseMonth||a.date>MAX||!validMoney(a.amount)))||s.phases.some(q=>ids.has(q.party)&&(!valid(q,s)||!validMoney(q.amount))))errors.push("Unvollständige Kapitalbausteine oder Zahlungsströme ergänzen oder entfernen.");
 if(errors.length)return {errors};
 const params=modelParameters(s,options),avd=modelAvd(ps,params,options);
 if(avd.errors.length)return {errors:["AVD-Angaben korrigieren, bevor die Wunschrente berechnet wird.",...avd.errors]};
 const rows=[],targetPhases=[];
 // AVD distributions are endogenous transfers into the free pot. Deduct ONLY external
 // pension claims from gross target; regular AVD payments remain available to meet it.
 for(let t=start;t<=end;t++){
  const pension=sum(ps.filter(p=>Number.isInteger(p.retireDate)&&p.retireDate<=t).map(p=>p.pensionGross));
  const avdRegular=avd.monthly[t]?.regular??0,withdrawal=roundCent(Math.max(0,g.amount-pension));
  rows.push({date:t,pension,avdRegular,withdrawal,privateGap:roundCent(Math.max(0,withdrawal-avdRegular))});
  if(withdrawal>0){const prev=targetPhases.at(-1);if(prev&&prev.end===t-1&&prev.amount===withdrawal)prev.end=t;
   else targetPhases.push({party:main.id,type:"out",start:t,end:t,amount:withdrawal,goalGenerated:true})}
 }
 const modeled={...s,phases:[...s.phases,...targetPhases]};
 const base=calculate(modeled,{avdResult:avd,rateOverride:options.rateOverride}),inGoal=m=>m.date>=start&&m.date<=end;
 const missing=sum(base.monthly.filter(inGoal).map(m=>m.missing)),covered=missing===0;
 const targetMissing=sum(rows.map((row,i)=>{const m=base.monthly[start-baseMonth+i];return row.withdrawal*(m.planned?m.missing/m.planned:0)}));
 // Reuse the monthly model's scheduled inflows and demands. Trial contributions
 // have no effect on AVD entitlements; replay only the free-capital recurrence,
 // with the same settlement function, without building dozens of full ledgers.
 function coversContribution(amount,kind){
  let balance=base.start;
  for(const m of base.monthly.slice(1)){
   if(m.date>end)break;
   const extra=kind==="capital"?m.date===start:kind==="savings"&&m.date<start;
   const step=settleFreeMonth(balance,params.r,m.inflow+(extra?amount:0),m.planned);
   if(m.date>=start&&step.missing>0)return false;
   balance=step.free;
  }
  return true;
 }
 const maxCents=100000000000; // bounded search, 1bn EUR; beyond that report no result
 function minimum(kind){
  if(covered)return 0;let lo=0,hi=10000,ok=coversContribution(hi/100,kind);
  while(hi<maxCents&&!ok){hi=Math.min(maxCents,hi*2);ok=coversContribution(hi/100,kind)}
  if(!ok)return null;
  while(hi-lo>1){let mid=Math.floor((lo+hi)/2);if(coversContribution(mid/100,kind))hi=mid;else lo=mid;}
  return hi/100;
 }
 const capitalExtra=options.skipMinimum?null:minimum("capital");
 const savingsExtra=options.skipMinimum?null:covered?0:start<=startMonth?null:minimum("savings");
 const capitalAvailable=base.monthly[start-baseMonth].beforeOut,priorShortfall=base.firstShortfall!==null&&base.firstShortfall<start?base.firstShortfall:null;
 return {errors:[],base,start,end,rows,capitalAvailable,capitalExtra,savingsExtra,missing,targetMissing,priorShortfall,
  requiredCapital:capitalExtra===null?null:capitalAvailable+capitalExtra,covered};
}
// Sensitivity compares three constant annual rates without modifying the original plan.
// AVD accumulation follows the varied rate; the contract's distinct payout rate does not.
function calculateSensitivity(s,knownResult,knownGoal){
 const {low,high}=s.sensitivity??{};
 if(low==null&&high==null)return {rows:[],message:"Optional: zwei Renditeannahmen zum Vergleich eingeben."};
 if(!validSensitivityRate(low)||!validSensitivityRate(high))return {rows:[],error:"Bitte beide Vergleichsrenditen von −50 bis 20 % angeben."};
 if(!Number.isFinite(s.rate)||s.rate<0||s.rate>20||!Number.isInteger(s.horizon)||s.horizon<year(planStart(s))||s.horizon>2150||!activeParties(s).length)return {rows:[],error:"Zuerst die Planungsdaten und Berechnungsannahmen vervollständigen."};
 if(low>s.rate||high<s.rate)return {rows:[],error:"Die untere Rendite darf nicht über, die obere nicht unter der Basisrendite liegen."};
 const ids=new Set(activeParties(s).map(p=>p.id));
 const validAmount=validCashAmount;
 if(s.assets.some(a=>ids.has(a.party)&&(!validAmount(a.amount)||!Number.isInteger(a.date)||a.date<planStart(s)-1||a.date>MAX))||s.phases.some(q=>ids.has(q.party)&&(!validAmount(q.amount)||!valid(q,s))))return {rows:[],error:"Unvollständige Kapitalbausteine oder Zahlungsströme ergänzen."};
 const rows=[];
 for(const [kind,rate] of [["lower",low],["base",s.rate],["upper",high]]){
  const goal=s.mode==="goal"?(rate===s.rate&&knownGoal?knownGoal:calculateGoal(s,{rateOverride:rate,skipMinimum:true})):null;
  if(goal?.errors.length)return {rows:[],error:"Wunschrente und AVD-Angaben zuerst vervollständigen."};
  const r=goal?.base??(rate===s.rate&&knownResult?knownResult:calculate(s,{rateOverride:rate}));
  if(r.avd.errors.length)return {rows:[],error:"AVD-Angaben korrigieren, bevor die Renditen verglichen werden."};
  const planned=r.totalOut+r.missing;
  rows.push({kind,rate,capital:r.b,free:r.free,planned,paid:r.totalOut,missing:r.firstShortfall===null?0:r.missing,firstShortfall:r.firstShortfall,goalCovered:goal?.covered??null,targetMissing:goal?.targetMissing??null});
 }
 return {rows,end:s.horizon};
}
let lastCapitalWidth=0;
function niceCapitalStep(max){
 const rough=Math.max(100,max/4),scale=10**Math.floor(Math.log10(rough));
 const factor=[1,2,2.5,5,10].find(f=>f*scale>=rough)??10;
 return Math.max(100,Math.ceil(factor*scale/100)*100);
}
function capitalAxisMoney(n){
 if(n>=1e12&&n%1e12===0)return (n/1e12).toLocaleString("de-DE")+" Bio. €";
 if(n>=1e9&&n%1e9===0)return (n/1e9).toLocaleString("de-DE")+" Mrd. €";
 if(n>=1e6&&n%1e6===0)return (n/1e6).toLocaleString("de-DE")+" Mio. €";
 return money(n);
}
function yearTicks(first,last,plotWidth){
 const span=last-first;if(span<=0)return [first];
 const target=Math.max(2,Math.floor(plotWidth/78)),step=[1,2,5,10,20,25,50,100].find(s=>span/s<=target)??100;
 const ticks=[first],minGap=43;
 for(let yr=Math.ceil((first+1)/step)*step;yr<last;yr+=step){
  if((yr-ticks[ticks.length-1])/span*plotWidth>=minGap&&(last-yr)/span*plotWidth>=minGap)ticks.push(yr);
 }
 ticks.push(last);return ticks;
}
function renderCapitalChart(result){
 const {ps,annual}=result,chart=$("chart"),hasReal=validInflation(result.inflation),realLabel="Kaufkraft in Euro von "+fmtFullMonth(result.baseMonth);
 $("chartSubtitle").textContent=(result.avd?.enabled?"Freies Vermögen und AVD zum Jahresende · brutto, nominal":"Vermögen zum Jahresende · nominal, vor Steuern")+(hasReal?" · "+realLabel:"");
 const points=annual.map(a=>({year:a.year,date:a.date,initial:a.initial,xYear:a.year-(11-mon(a.date))/12,b:a.b,real:purchasingPower(a.b,a.date,result.baseMonth,result.inflation),free:a.free,avd:a.avd?.balance??0,precise:result.avd?.enabled>0}));
 if(!points.length){chart.innerHTML='<p class="empty-state">Noch keine Berechnungsdaten.</p>';$("legend").innerHTML="";return}
 const first=points[0].xYear,last=points[points.length-1].xYear,span=Math.max(1/12,last-first);
 const W=Math.max(280,Math.round(chart.clientWidth||800)),H=W<480?270:W<750?310:350;
 lastCapitalWidth=chart.clientWidth||W;
 const maxPoint=Math.max(0,...points.map(a=>Math.max(a.b,a.real??0))),step=niceCapitalStep(maxPoint),max=Math.max(step,Math.ceil(maxPoint/step)*step),rows=Math.round(max/step);
 const yLabels=Array.from({length:rows+1},(_,i)=>capitalAxisMoney(i*step));
 const L=Math.min(Math.max(66,Math.max(...yLabels.map(s=>s.length))*6.2+16),W*.42),R=28,T=22,B=40,plotW=W-L-R,plotH=H-T-B;
 const x=yr=>L+(yr-first)/span*plotW,y=v=>T+(1-v/max)*plotH;
 const ticks=yearTicks(first,last,plotW);
 let grid="";
 for(let i=0;i<=rows;i++){const value=i*step;grid+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(value)+'" y2="'+y(value)+'" class="chart-grid"/><text x="'+(L-9)+'" y="'+(y(value)+4)+'" text-anchor="end" class="chart-axis-text">'+esc(yLabels[i])+'</text>'}
 const xLabels=ticks.map(yr=>'<text x="'+x(yr)+'" y="'+(H-13)+'" text-anchor="middle" class="chart-axis-text">'+(Number.isInteger(yr)?yr:'Start')+'</text>').join("");
 const line=points.map(a=>x(a.xYear)+","+y(a.b)).join(" "),realLine=hasReal?points.map(a=>x(a.xYear)+","+y(a.real)).join(" "):"";
 const area='<polygon points="'+x(first)+','+(H-B)+' '+line+' '+x(last)+','+(H-B)+'" fill="url(#capital-fill)"/>';
 const retirement=ps.filter(p=>Number.isInteger(p.retireDate)?p.retireDate>=result.baseMonth&&p.retireDate<=(result.end+1)*12-1:Number.isInteger(p.year)&&p.year>=first&&p.year<=last);
 const retirementX=p=>x(Number.isInteger(p.retireDate)?year(p.retireDate)-(11-mon(p.retireDate))/12:p.year);
 const markers=retirement.map(p=>'<line x1="'+retirementX(p)+'" x2="'+retirementX(p)+'" y1="'+T+'" y2="'+(H-B)+'" stroke="'+p.color+'" stroke-dasharray="4 5" opacity=".55"><title>'+esc(p.name)+' · Rente '+esc(retirementText(p))+'</title></line>').join("");
 chart.innerHTML='<div class="capital-chart-wrap" tabindex="0" role="group" aria-label="Vermögensentwicklung. Mit Maus, Berührung oder Pfeiltasten ein Jahr auswählen.">'+
 '<svg class="capital-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Vermögen von '+fmtFullMonth(result.baseMonth)+' bis '+last+'"><defs><linearGradient id="capital-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#279b83" stop-opacity=".20"/><stop offset="1" stop-color="#279b83" stop-opacity=".025"/></linearGradient></defs>'+grid+markers+area+
 '<polyline points="'+line+'" fill="none" stroke="#167e71" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'+(hasReal?'<polyline points="'+realLine+'" fill="none" stroke="#9c641e" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round"/>':'')+xLabels+
 '<g class="chart-selection" visibility="hidden" aria-hidden="true"><line class="chart-guide" y1="'+T+'" y2="'+(H-B)+'" stroke="#518d83" stroke-width="1" stroke-dasharray="4 4"/><circle class="chart-selected-point" r="5" fill="#167e71" stroke="#fff" stroke-width="2"/><rect class="chart-year-bg" y="'+(H-29)+'" width="54" height="25" rx="6" fill="#153b48"/><text class="chart-year-label" y="'+(H-12)+'" text-anchor="middle"></text></g></svg>'+
 '<div class="capital-tooltip" hidden><span class="tooltip-year"></span><strong class="tooltip-capital"></strong><small class="tooltip-detail">Kapital zum Jahresende</small><span class="tooltip-real" hidden></span></div></div>';
 $("legend").innerHTML='<span><i class="dot" style="background:#167e71"></i>Familienvermögen · nominal</span>'+(hasReal?'<span><i class="real-legend"></i>'+esc(realLabel)+'</span>':'')+retirement.map(p=>'<span><i class="dot" style="background:'+p.color+'"></i>'+esc(p.name)+' · Rente '+esc(retirementText(p))+'</span>').join("");
 bindCapitalChart(chart,{points,W,H,L,R,T,B,plotW,x,y,realLabel});
}
function bindCapitalChart(chart,g){
 const wrap=chart.querySelector?.(".capital-chart-wrap");if(!wrap)return;
 const svg=wrap.querySelector("svg"),selection=svg.querySelector(".chart-selection"),guide=svg.querySelector(".chart-guide"),point=svg.querySelector(".chart-selected-point"),yearBg=svg.querySelector(".chart-year-bg"),yearLabel=svg.querySelector(".chart-year-label");
 const tooltip=wrap.querySelector(".capital-tooltip"),tipYear=tooltip.querySelector(".tooltip-year"),tipMoney=tooltip.querySelector(".tooltip-capital");
 let index=-1;
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
 function hide(){index=-1;selection.setAttribute("visibility","hidden");tooltip.hidden=true;}
 function show(i){
  index=clamp(i,0,g.points.length-1);const a=g.points[index],px=g.x(a.xYear),py=g.y(a.b);
  guide.setAttribute("x1",px);guide.setAttribute("x2",px);
  point.setAttribute("cx",px);point.setAttribute("cy",py);
  const labelX=clamp(px,27,g.W-27);yearBg.setAttribute("x",labelX-27);yearLabel.setAttribute("x",labelX);yearLabel.textContent=a.initial?"Start":a.year;
  selection.setAttribute("visibility","visible");
  tipYear.textContent=a.initial?fmtFullMonth(a.date):String(a.year);tipMoney.textContent=a.precise?exactMoney(a.b):money(a.b);
  tooltip.querySelector(".tooltip-detail").textContent=a.initial?"Startkapital":a.precise?"Frei: "+exactMoney(a.free)+" · AVD: "+exactMoney(a.avd):"Kapital zum Jahresende";
  const realTip=tooltip.querySelector(".tooltip-real");realTip.hidden=a.real===null;realTip.textContent=a.real===null?"":g.realLabel+": "+(a.precise?exactMoney(a.real):money(a.real));
  tooltip.hidden=false;
  const scale=svg.getBoundingClientRect().width/g.W||1;
  const left=clamp(px*scale-tooltip.offsetWidth/2,4,Math.max(4,wrap.clientWidth-tooltip.offsetWidth-4));
  const top=py*scale-tooltip.offsetHeight-13>=0?py*scale-tooltip.offsetHeight-13:py*scale+14;
  tooltip.style.left=left+"px";tooltip.style.top=clamp(top,0,Math.max(0,wrap.clientHeight-tooltip.offsetHeight))+"px";
 }
 function selectPointer(e){
  const bounds=svg.getBoundingClientRect();if(!bounds.width)return;
  const px=(e.clientX-bounds.left)/bounds.width*g.W,py=(e.clientY-bounds.top)/bounds.height*g.H;
  if(px<g.L-10||px>g.W-g.R+10||py<g.T-8||py>g.H-g.B+28){hide();return}
  show(g.points.reduce((best,a,i)=>Math.abs(g.x(a.xYear)-px)<Math.abs(g.x(g.points[best].xYear)-px)?i:best,0));
 }
 wrap.addEventListener("pointermove",e=>{if(e.pointerType!=="touch")selectPointer(e)});
 wrap.addEventListener("pointerdown",e=>{if(e.pointerType==="touch")selectPointer(e)});
 wrap.addEventListener("pointerleave",e=>{if(e.pointerType!=="touch")hide()});
 wrap.addEventListener("focus",()=>{if(index<0)show(0)});
 wrap.addEventListener("blur",hide);
 wrap.addEventListener("keydown",e=>{
  if(!["ArrowLeft","ArrowRight","Home","End","Escape"].includes(e.key))return;e.preventDefault();
  if(e.key==="Escape"){hide();return}
  if(e.key==="Home")show(0);else if(e.key==="End")show(g.points.length-1);
  else show((index<0?0:index)+(e.key==="ArrowRight"?1:-1));
 });
}

function renderCharts(){
 const {ps,end,start,b,growth,oneOff,savings,totals,totalOut,missing,firstShortfall,annual}=result;
 renderCapitalChart(result);
 // Keep the payout timeline on its calendar-year scale independently.
 const W=720,R=20;
 const startMonth=result.startMonth,baseMonth=result.baseMonth,firstYear=year(startMonth);
 let ticks=[firstYear],interval=end-firstYear>85?20:end-firstYear>40?10:end-firstYear>12?5:1;
 for(let yr=firstYear+interval;yr<end;yr+=interval)if(end-yr>=interval*.5)ticks.push(yr);ticks.push(end);
 const bad=hasIncomplete(),partial=bad||result.goalIncomplete||result.avd.errors.length>0,hasWithdrawals=result.monthly.some(m=>m.planned>0);
 $("status").innerHTML=(bad?'<div class="status warn">Unvollständige oder ungültige Einträge werden noch nicht berücksichtigt.</div>':'')+(firstShortfall!==null?'<div class="status warn">Ab '+fmtMonth(firstShortfall)+' reicht das Kapital nicht für alle berücksichtigten Entnahmen. Fehlbetrag: '+exactMoney(missing)+'.</div>':partial?'<p class="input-note">Eine Aussage zur vollständigen Finanzierung ist erst nach Korrektur der offenen Angaben möglich.</p>':hasWithdrawals?'<div class="status">Alle berücksichtigten Auszahlungen sind unter den gewählten Modellannahmen finanzierbar (keine Garantie).</div>':'<p class="input-note">Im gewählten Zeitraum sind keine Auszahlungen geplant.</p>');
 $("milestones").innerHTML=ps.filter(p=>Number.isInteger(p.retireDate)?p.retireDate>=baseMonth&&p.retireDate<=(end+1)*12-1:Number.isInteger(p.year)&&p.year>=year(baseMonth)&&p.year<=end).map(p=>{
 const exact=Number.isInteger(p.retireDate),balance=exact?result.monthly.find(a=>a.date===p.retireDate)?.b:annual.find(a=>!a.initial&&a.year===p.year)?.b;
 return '<div class="milestone"><span>'+(exact?esc(fmtFullMonth(p.retireDate)):"Ende "+p.year+" · Monat offen")+'</span><strong style="color:'+p.color+'">'+(Number.isFinite(balance)?money(balance):"–")+'</strong><span>'+esc(p.name)+'</span></div>'
 }).join("");
 const tl=135,tw=W-tl-R,xT=t=>tl+(t-startMonth)/((end+1)*12-startMonth)*tw,th=34+ps.length*34;
 $("timeline").innerHTML='<svg viewBox="0 0 720 '+th+'" role="img" aria-label="Zeitleiste der Entnahmephasen">'+[...new Set(ticks)].map(yr=>{let xx=xT(Math.max(startMonth,yr*12));return '<line x1="'+xx+'" x2="'+xx+'" y1="18" y2="'+(th-4)+'" stroke="#e1e9e9"/><text x="'+xx+'" y="12" text-anchor="middle">'+yr+'</text>'}).join("")+ps.map((p,j)=>'<text x="0" y="'+(43+j*34)+'">'+esc(p.name.length>21?p.name.slice(0,19)+"…":p.name)+'<title>'+esc(p.name)+'</title></text><rect x="'+tl+'" y="'+(27+j*34)+'" width="'+tw+'" height="20" rx="4" fill="#edf2f2"/>'+(result.phases??state.phases).filter(q=>q.party===p.id&&q.type==="out"&&valid(q,state)&&q.amount>0&&q.end>=startMonth&&q.start<=(end+1)*12-1).map(q=>{let a=Math.max(startMonth,q.start),z=Math.min((end+1)*12,q.end+1);return '<rect x="'+xT(a)+'" y="'+(27+j*34)+'" width="'+Math.max(1,xT(z)-xT(a))+'" height="20" rx="4" fill="'+p.color+'"><title>'+(q.once?fmtMonth(q.start):fmtMonth(q.start)+' bis '+fmtMonth(q.end))+' · '+money(q.amount)+(q.once?'':'/Monat')+'</title></rect>'}).join("")).join("")+'</svg>';
 $("payments").innerHTML=ps.map(p=>{const t=totals[p.id];return '<div class="payment"><div class="paymentline"><span><i class="dot" style="background:'+p.color+'"></i> '+esc(p.name)+'</span><strong>'+money(t.out)+'</strong></div><div class="bar"><div style="width:'+(t.out/Math.max(1,...ps.map(p=>totals[p.id].out))*100)+'%;background:'+p.color+'"></div></div><div class="payment-details"><div>Kapitalbausteine<strong>'+money(t.capital)+'</strong></div><div>Sparraten<strong>'+money(t.savings)+'</strong></div><div>Entnommen<strong>'+money(t.out)+'</strong></div></div>'+(t.missing>0.01?'<p class="phaseinfo error">Nicht finanzierbar: '+money(t.missing)+'</p>':'')+'</div>'}).join("");
 const avd=result.avd,has=avd.enabled>0;
 const avdOwn=sum(avd.accounts.map(a=>a.own)),grants=sum(avd.accounts.map(a=>a.grant)),refunds=sum(avd.accounts.map(a=>a.transfer-a.payout)),avdGrowth=sum(avd.accounts.map(a=>a.growth-a.fees));
 const fmt=has?exactMoney:money;
 $("balance").innerHTML=[["Startkapital "+fmtFullMonth(baseMonth),start],["Weitere Einmalanlagen",oneOff],["Freie Sparraten",savings],["Wertzuwachs freier Topf",growth],...(has?[["AVD-Eigenbeiträge",avdOwn],["AVD-Zulagen gutgeschrieben",grants],["Steuerentlastung reinvestiert",refunds],["AVD-Wertzuwachs nach Kosten",avdGrowth]]:[]),["Auszahlungen aus freiem Topf",-totalOut],...(has?[["Freies Restkapital",result.free],["Gebundenes AVD",b-result.free]]:[]),["Restkapital "+end,b]].map(([l,v])=>'<div class="balance-row"><span>'+l+'</span><strong>'+fmt(v)+'</strong></div>').join("");
 const tab=annualTable(result);
 $("yearHead").innerHTML='<tr>'+tab.headers.map(v=>'<th>'+esc(v)+'</th>').join("")+'</tr>';
 $("yearRows").innerHTML=tab.rows.map(row=>'<tr><td>'+row[0]+'</td>'+row.slice(1).map(v=>'<td>'+exactMoney(v)+'</td>').join("")+'</tr>').join("");
}
function annualTable(result){
 const {ps,annual,start,avd}=result,has=avd.enabled>0,columns=[["AVD-Eigenbeitrag","own"],["Grundzulage Anspruch","base"],["Kinderzulage Anspruch","child"],["Einsteigerbonus Anspruch","bonus"],["Steuerplus Anspruch","earnedRefund"],["Zulagen gutgeschrieben","grant"],["Steuerplus erhalten","refund"],["AVD-Bruttoauszahlung (Transfer)","payout"],["AVD-Wertzuwachs","growth"],["AVD-Kosten","fees"],["AVD-Restkapital","balance"]];
 return {headers:["Jahr","Einmalanlagen","Freie Sparraten",...ps.map(p=>p.name+" · Entnahme"),"Freier Wertzuwachs",...(has?[...columns.map(c=>c[0]),"Freies Restkapital"]:[]),"Kapital Ende Jahr",...(validInflation(result.inflation)?["Kapital · Kaufkraft in Euro von "+fmtFullMonth(result.baseMonth)]:[])],rows:annual.map(a=>[a.initial&&mon(a.date)!==11?fmtFullMonth(a.date)+" (Start)":a.year,a.initial?start:a.oneOff,a.savings,...ps.map(p=>a.out[p.id]),a.growth,...(has?[...columns.map(c=>a.avd?.[c[1]]??0),a.free]:[]),a.b,...(validInflation(result.inflation)?[purchasingPower(a.b,a.date,result.baseMonth,result.inflation)]:[])])};
}
