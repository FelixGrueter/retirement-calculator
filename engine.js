function calculate(s){
 const ps=activeParties(s),ids=new Set(ps.map(p=>p.id)),assets=s.assets.filter(a=>ids.has(a.party)&&Number.isFinite(a.amount)&&Number.isInteger(a.date)&&a.date>=BASE&&a.date<=MAX),phases=s.phases.filter(q=>ids.has(q.party)&&Number.isFinite(q.amount)&&valid(q));
 const end=Math.min(2150,Math.max(2027,Math.trunc(s.horizon))),r=Math.pow(1+Math.min(20,num(s.rate))/100,1/12)-1;
 const avd=typeof AVD!=="undefined"?AVD.simulate(ps,end,Math.min(20,num(s.rate))):{enabled:0,accounts:[],monthly:{},annual:{},errors:[],warnings:[]};
 const totals=Object.fromEntries(ps.map(p=>[p.id,{capital:0,savings:0,out:0,missing:0}]));
 const startAssets=assets.filter(a=>a.date===BASE);for(const a of startAssets)totals[a.party].capital+=num(a.amount);
 let start=sum(startAssets.map(a=>num(a.amount))),b=start,growth=0,oneOff=0,savings=0,firstShortfall=null;
 const empty=()=>Object.fromEntries(ps.map(p=>[p.id,0]));
 const annual=[{year:2026,b,free:b,oneOff:0,savings:0,out:empty(),growth:0}],monthly=[{date:BASE,b,free:b}];let avdBalance=0;
 const payoutDates=phases.filter(q=>q.type==="out"&&q.amount>0&&q.start<=(end+1)*12-1).map(q=>q.start);
 const firstPayout=payoutDates.length?Math.min(...payoutDates):null,anniversaries=[];
 for(let y=2027;y<=end;y++){let yo=0,ys=0,yg=0,pout=empty();for(let m=0;m<12;m++){
  const t=y*12+m,g=b*r;b+=g;growth+=g;yg+=g;
  for(const a of assets.filter(a=>a.date===t)){let v=num(a.amount);b+=v;oneOff+=v;yo+=v;totals[a.party].capital+=v}
  const out=empty();
  for(const q of phases.filter(q=>active(q,t))){let v=num(q.amount);if(q.type==="in"){b+=v;savings+=v;ys+=v;totals[q.party].savings+=v}else if(q.type==="out")out[q.party]+=v}
  const am=avd.monthly[t];if(am){b+=am.transfer;avdBalance=am.balance;}
  const planned=sum(Object.values(out)),ratio=planned?Math.min(1,b/planned):1;if(ratio<1-1e-10&&firstShortfall===null)firstShortfall=t;
  for(const p of ps){const v=out[p.id]*ratio;pout[p.id]+=v;totals[p.id].out+=v;totals[p.id].missing+=out[p.id]-v;b-=v}b=Math.max(0,b);monthly.push({date:t,b:b+avdBalance,free:b,avd:avdBalance});
  if(firstPayout!==null&&t>=firstPayout&&(t-firstPayout)%12===0)anniversaries.push({date:t,b:b+avdBalance});
 }annual.push({year:y,b:b+avdBalance,free:b,avd:avd.annual[y],oneOff:yo,savings:ys,out:pout,growth:yg})}
 return {ps,end,start,b:b+avdBalance,free:b,avd,growth,oneOff,savings,totals,totalOut:sum(Object.values(totals).map(t=>t.out)),missing:sum(Object.values(totals).map(t=>t.missing)),firstShortfall,annual,monthly,firstPayout,anniversaries};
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
 const {ps,annual}=result,chart=$("chart");
 $("chartSubtitle").textContent=result.avd?.enabled?"Freies Vermögen und AVD zum Jahresende · brutto":"Vermögen zum Jahresende · nominal, vor Steuern";
 const points=annual.map(a=>({year:a.year,b:a.b,free:a.free,avd:a.avd?.balance??0,precise:result.avd?.enabled>0}));
 if(!points.length){chart.innerHTML='<p class="empty-state">Noch keine Berechnungsdaten.</p>';$("legend").innerHTML="";return}
 const first=points[0].year,last=points[points.length-1].year,span=Math.max(1,last-first);
 const W=Math.max(280,Math.round(chart.clientWidth||800)),H=W<480?270:W<750?310:350;
 lastCapitalWidth=chart.clientWidth||W;
 const maxPoint=Math.max(0,...points.map(a=>a.b)),step=niceCapitalStep(maxPoint),max=Math.max(step,Math.ceil(maxPoint/step)*step),rows=Math.round(max/step);
 const yLabels=Array.from({length:rows+1},(_,i)=>capitalAxisMoney(i*step));
 const L=Math.min(Math.max(66,Math.max(...yLabels.map(s=>s.length))*6.2+16),W*.42),R=28,T=22,B=40,plotW=W-L-R,plotH=H-T-B;
 const x=yr=>L+(yr-first)/span*plotW,y=v=>T+(1-v/max)*plotH;
 const ticks=yearTicks(first,last,plotW);
 let grid="";
 for(let i=0;i<=rows;i++){const value=i*step;grid+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(value)+'" y2="'+y(value)+'" class="chart-grid"/><text x="'+(L-9)+'" y="'+(y(value)+4)+'" text-anchor="end" class="chart-axis-text">'+esc(yLabels[i])+'</text>'}
 const xLabels=ticks.map(yr=>'<text x="'+x(yr)+'" y="'+(H-13)+'" text-anchor="middle" class="chart-axis-text">'+yr+'</text>').join("");
 const line=points.map(a=>x(a.year)+","+y(a.b)).join(" ");
 const area='<polygon points="'+x(first)+','+(H-B)+' '+line+' '+x(last)+','+(H-B)+'" fill="url(#capital-fill)"/>';
 const retirement=ps.filter(p=>Number.isInteger(p.retireDate)?p.retireDate>=first*12+11&&p.retireDate<=last*12+11:Number.isInteger(p.year)&&p.year>=first&&p.year<=last);
 const retirementX=p=>x(Number.isInteger(p.retireDate)?year(p.retireDate)-(11-mon(p.retireDate))/12:p.year);
 const markers=retirement.map(p=>'<line x1="'+retirementX(p)+'" x2="'+retirementX(p)+'" y1="'+T+'" y2="'+(H-B)+'" stroke="'+p.color+'" stroke-dasharray="4 5" opacity=".55"><title>'+esc(p.name)+' · Rente '+esc(retirementText(p))+'</title></line>').join("");
 chart.innerHTML='<div class="capital-chart-wrap" tabindex="0" role="group" aria-label="Vermögensentwicklung. Mit Maus, Berührung oder Pfeiltasten ein Jahr auswählen.">'+
 '<svg class="capital-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Vermögen von '+first+' bis '+last+'"><defs><linearGradient id="capital-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#279b83" stop-opacity=".20"/><stop offset="1" stop-color="#279b83" stop-opacity=".025"/></linearGradient></defs>'+grid+markers+area+
 '<polyline points="'+line+'" fill="none" stroke="#167e71" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'+xLabels+
 '<g class="chart-selection" visibility="hidden" aria-hidden="true"><line class="chart-guide" y1="'+T+'" y2="'+(H-B)+'" stroke="#518d83" stroke-width="1" stroke-dasharray="4 4"/><circle class="chart-selected-point" r="5" fill="#167e71" stroke="#fff" stroke-width="2"/><rect class="chart-year-bg" y="'+(H-29)+'" width="54" height="25" rx="6" fill="#153b48"/><text class="chart-year-label" y="'+(H-12)+'" text-anchor="middle"></text></g></svg>'+
 '<div class="capital-tooltip" hidden><span class="tooltip-year"></span><strong class="tooltip-capital"></strong><small>Kapital zum Jahresende</small></div></div>';
 $("legend").innerHTML='<span><i class="dot" style="background:#167e71"></i>Familienvermögen</span>'+retirement.map(p=>'<span><i class="dot" style="background:'+p.color+'"></i>'+esc(p.name)+' · Rente '+esc(retirementText(p))+'</span>').join("");
 bindCapitalChart(chart,{points,W,H,L,R,T,B,plotW,x,y});
}
function bindCapitalChart(chart,g){
 const wrap=chart.querySelector?.(".capital-chart-wrap");if(!wrap)return;
 const svg=wrap.querySelector("svg"),selection=svg.querySelector(".chart-selection"),guide=svg.querySelector(".chart-guide"),point=svg.querySelector(".chart-selected-point"),yearBg=svg.querySelector(".chart-year-bg"),yearLabel=svg.querySelector(".chart-year-label");
 const tooltip=wrap.querySelector(".capital-tooltip"),tipYear=tooltip.querySelector(".tooltip-year"),tipMoney=tooltip.querySelector(".tooltip-capital");
 let index=-1;
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
 function hide(){index=-1;selection.setAttribute("visibility","hidden");tooltip.hidden=true;}
 function show(i){
  index=clamp(i,0,g.points.length-1);const a=g.points[index],px=g.x(a.year),py=g.y(a.b);
  guide.setAttribute("x1",px);guide.setAttribute("x2",px);
  point.setAttribute("cx",px);point.setAttribute("cy",py);
  const labelX=clamp(px,27,g.W-27);yearBg.setAttribute("x",labelX-27);yearLabel.setAttribute("x",labelX);yearLabel.textContent=a.year;
  selection.setAttribute("visibility","visible");
  tipYear.textContent=a.year===2026?"Dezember 2026":String(a.year);tipMoney.textContent=a.precise?exactMoney(a.b):money(a.b);
  tooltip.querySelector("small").textContent=a.year===2026?"Startkapital":a.precise?"Frei: "+exactMoney(a.free)+" · AVD: "+exactMoney(a.avd):"Kapital zum Jahresende";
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
  show(Math.round((px-g.L)/g.plotW*(g.points.length-1)));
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
 let ticks=[2026],interval=end-2026>85?20:end-2026>40?10:end-2026>12?5:1;
 for(let yr=2026+interval;yr<end;yr+=interval)if(end-yr>=interval*.5)ticks.push(yr);ticks.push(end);
 const bad=hasIncomplete();$("status").innerHTML=(bad?'<div class="status warn">Unvollständige oder ungültige Einträge werden noch nicht berücksichtigt.</div>':'')+(firstShortfall!==null?'<div class="status warn">Ab '+fmtMonth(firstShortfall)+' reicht das Kapital nicht für alle Entnahmen. Fehlbetrag: '+money(missing)+'.</div>':'<div class="status">Alle geplanten Auszahlungen sind im gewählten Renditeszenario finanzierbar.</div>');
 $("milestones").innerHTML=ps.filter(p=>Number.isInteger(p.retireDate)?p.retireDate>=BASE&&p.retireDate<=(end+1)*12-1:Number.isInteger(p.year)&&p.year>=2026&&p.year<=end).map(p=>{
 const exact=Number.isInteger(p.retireDate),balance=exact?result.monthly.find(a=>a.date===p.retireDate)?.b:annual.find(a=>a.year===p.year)?.b;
 return '<div class="milestone"><span>'+(exact?esc(fmtFullMonth(p.retireDate)):"Ende "+p.year+" · Monat offen")+'</span><strong style="color:'+p.color+'">'+(Number.isFinite(balance)?money(balance):"–")+'</strong><span>'+esc(p.name)+'</span></div>'
 }).join("");
 const tl=135,tw=W-tl-R,xT=t=>tl+(t-START)/((end-2027+1)*12)*tw,th=34+ps.length*34;
 $("timeline").innerHTML='<svg viewBox="0 0 720 '+th+'" role="img" aria-label="Zeitleiste der Entnahmephasen">'+[...new Set(ticks.map(yr=>Math.max(2027,yr)))].map(yr=>{let xx=xT(yr*12);return '<line x1="'+xx+'" x2="'+xx+'" y1="18" y2="'+(th-4)+'" stroke="#e1e9e9"/><text x="'+xx+'" y="12" text-anchor="middle">'+Math.max(2027,yr)+'</text>'}).join("")+ps.map((p,j)=>'<text x="0" y="'+(43+j*34)+'">'+esc(p.name.length>21?p.name.slice(0,19)+"…":p.name)+'<title>'+esc(p.name)+'</title></text><rect x="'+tl+'" y="'+(27+j*34)+'" width="'+tw+'" height="20" rx="4" fill="#edf2f2"/>'+state.phases.filter(q=>q.party===p.id&&q.type==="out"&&valid(q)&&q.amount>0&&q.end>=START&&q.start<=(end+1)*12-1).map(q=>{let a=Math.max(START,q.start),z=Math.min((end+1)*12,q.end+1);return '<rect x="'+xT(a)+'" y="'+(27+j*34)+'" width="'+Math.max(1,xT(z)-xT(a))+'" height="20" rx="4" fill="'+p.color+'"><title>'+(q.once?fmtMonth(q.start):fmtMonth(q.start)+' bis '+fmtMonth(q.end))+' · '+money(q.amount)+(q.once?'':'/Monat')+'</title></rect>'}).join("")).join("")+'</svg>';
 $("payments").innerHTML=ps.map(p=>{const t=totals[p.id];return '<div class="payment"><div class="paymentline"><span><i class="dot" style="background:'+p.color+'"></i> '+esc(p.name)+'</span><strong>'+money(t.out)+'</strong></div><div class="bar"><div style="width:'+(t.out/Math.max(1,...ps.map(p=>totals[p.id].out))*100)+'%;background:'+p.color+'"></div></div><div class="payment-details"><div>Kapitalbausteine<strong>'+money(t.capital)+'</strong></div><div>Sparraten<strong>'+money(t.savings)+'</strong></div><div>Entnommen<strong>'+money(t.out)+'</strong></div></div>'+(t.missing>0.01?'<p class="phaseinfo error">Nicht finanzierbar: '+money(t.missing)+'</p>':'')+'</div>'}).join("");
 const avd=result.avd,has=avd.enabled>0;
 const avdOwn=sum(avd.accounts.map(a=>a.own)),grants=sum(avd.accounts.map(a=>a.grant)),refunds=sum(avd.accounts.map(a=>a.transfer-a.payout)),avdGrowth=sum(avd.accounts.map(a=>a.growth-a.fees));
 const fmt=has?exactMoney:money;
 $("balance").innerHTML=[["Startkapital Dez. 2026",start],["Weitere Einmalanlagen",oneOff],["Freie Sparraten",savings],["Wertzuwachs freier Topf",growth],...(has?[["AVD-Eigenbeiträge",avdOwn],["AVD-Zulagen gutgeschrieben",grants],["Steuerentlastung reinvestiert",refunds],["AVD-Wertzuwachs nach Kosten",avdGrowth]]:[]),["Auszahlungen aus freiem Topf",-totalOut],...(has?[["Freies Restkapital",result.free],["Gebundenes AVD",b-result.free]]:[]),["Restkapital "+end,b]].map(([l,v])=>'<div class="balance-row"><span>'+l+'</span><strong>'+fmt(v)+'</strong></div>').join("");
 const tab=annualTable(result);
 $("yearHead").innerHTML='<tr>'+tab.headers.map(v=>'<th>'+esc(v)+'</th>').join("")+'</tr>';
 $("yearRows").innerHTML=tab.rows.map(row=>'<tr><td>'+row[0]+'</td>'+row.slice(1).map(v=>'<td>'+exactMoney(v)+'</td>').join("")+'</tr>').join("");
}
function annualTable(result){
 const {ps,annual,start,avd}=result,has=avd.enabled>0,columns=[["AVD-Eigenbeitrag","own"],["Grundzulage Anspruch","base"],["Kinderzulage Anspruch","child"],["Einsteigerbonus Anspruch","bonus"],["Steuerplus Anspruch","earnedRefund"],["Zulagen gutgeschrieben","grant"],["Steuerplus erhalten","refund"],["AVD-Bruttoauszahlung (Transfer)","payout"],["AVD-Wertzuwachs","growth"],["AVD-Kosten","fees"],["AVD-Restkapital","balance"]];
 return {headers:["Jahr","Einmalanlagen","Freie Sparraten",...ps.map(p=>p.name+" · Entnahme"),"Freier Wertzuwachs",...(has?[...columns.map(c=>c[0]),"Freies Restkapital"]:[]),"Kapital Ende Jahr"],rows:annual.map(a=>[a.year,a.year===2026?start:a.oneOff,a.savings,...ps.map(p=>a.out[p.id]),a.growth,...(has?[...columns.map(c=>a.avd?.[c[1]]??0),a.free]:[]),a.b])};
}
