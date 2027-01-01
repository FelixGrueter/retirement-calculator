"use strict";
// Rechtsstand 01.01.2027, see docs/AVD-2027.md. All ledger amounts in integer cents.
const AVD=(()=>{
 const START=2027*12, euro=c=>c/100, cents=n=>Math.round(Number(n)*100);
 const amount=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&Number.isSafeInteger(cents(n));
 const yr=t=>Math.floor(t/12), integer=Number.isInteger;
 const statuses=["direct","indirect","none"];
 function yearAssumptions(a,y){const o=(Array.isArray(a.yearOverrides)?a.yearOverrides:[]).find(o=>o&&o.from<=y&&y<=o.to);return {status:o?.status??a.status,zve:o?.zve??a.zve};}
 const possible=(a,status)=>a.status===status||(Array.isArray(a.yearOverrides)&&a.yearOverrides.some(o=>o?.status===status));
 const empty=()=>({own:0,base:0,child:0,bonus:0,refund:0,earnedRefund:0,grant:0,payout:0,regular:0,lump:0,transfer:0,growth:0,fees:0,balance:0});
 function direct(own,children=0,bonus=false){
  if(own<12000)return {base:0,child:0,bonus:0};
  return {base:Math.round(Math.min(own,36000)/2+Math.max(0,Math.min(own,180000)-36000)/4),child:children*Math.min(own,30000),bonus:bonus?20000:0};
 }
 function indirect(own,partner,children=0){
  if(own<12000||partner<12000)return {base:0,child:0,bonus:0};
  const d=direct(partner,children);return {...d,base:Math.min(17500,d.base)};
 }
 function tariff(zve){
  const x=BigInt(Math.floor(Math.max(0,zve)/100)),y=x-12348n,z=x-17799n,D=10000000000n;
  // Integer polynomial and statutory floor, no floating-point boundary errors.
  const eu=x<=12348n?0n:x<=17799n?(91451n*y*y+140000n*y*10000n)/D:x<=69878n?(17310n*z*z+239700n*z*10000n+103487n*100000000n)/D:x<=277825n?(42n*x-1113563n)/100n:(45n*x-1947038n)/100n;
  return Number(eu)*100;
 }
 function tax(zve,joint=false){return joint?2*tariff(zve/2):tariff(zve)}
 function taxRefund(zve,deduction,allowances,joint=false){return Math.max(0,tax(zve,joint)-tax(zve-deduction,joint)-allowances)}
 function simulate(parties,end,rate,startMonth=START){
  const errors=[],warnings=[],accounts=[],monthly={},annual={};
  const enabled=parties.filter(p=>p.avd?.enabled);
  const fail=(p,msg)=>errors.push(p.name+": "+msg);
  for(const p of enabled){
   const a=p.avd, before=errors.length;
   if(!integer(a.start)||a.start<startMonth||!integer(p.retireDate)||p.retireDate>2150*12+11||a.start>=p.retireDate)fail(p,"Sparbeginn und Rentenmonat müssen gültig sein.");
   if(!integer(p.birthDate)||!integer(p.retireDate)||p.retireDate<=p.birthDate||p.retireDate>p.birthDate+70*12||(p.retireDate<p.birthDate+65*12&&!a.early))fail(p,"Rentenbeginn: 65–70 Jahre oder bestätigter früherer gesetzlicher Rentenbeginn.");
   if(integer(p.birthDate)&&integer(a.start)&&a.start<p.birthDate)fail(p,"Ein Sparbeginn vor dem Geburtsmonat ist nicht möglich.");
   if(!integer(a.endAge)||a.endAge<85||a.endAge>120||!integer(p.birthDate)||p.birthDate+a.endAge*12<=p.retireDate)fail(p,"Auszahlungsende mindestens mit 85 Jahren.");
   if(!amount(a.monthly)||a.monthly>6840)fail(p,"Gültigen Monatsbeitrag eingeben.");
   if(!integer(a.creditMonth??5)||(a.creditMonth??5)<0||(a.creditMonth??5)>11)fail(p,"Zuflussmonat ungültig.");
   if(!amount(a.extra??0)||!integer(a.extraMonth??0)||(a.extraMonth??0)<0||(a.extraMonth??0)>11)fail(p,"Jahressonderbeitrag ungültig.");
   if(!amount(a.fee)||a.fee>100||!amount(a.payoutRate)||a.payoutRate>20||!amount(a.lump)||a.lump>30)fail(p,"Kosten, Auszahlungsrendite (0–20 %) und Kapitalentnahme (0–30 %) eingeben.");
   if(!statuses.includes(a.status))fail(p,"Förderberechtigung auswählen.");
   if(possible(a,"indirect")&&!enabled.some(q=>q.id===a.partner&&q.id!==p.id&&possible(q.avd,"direct")))fail(p,"Mittelbare Förderung benötigt eine direkt berechtigte Ehe-/Lebenspartnerpartei.");
   if(!["none","single","joint"].includes(a.taxMode))fail(p,"Steuerberechnung auswählen.");
   if(a.taxMode==="single"&&!amount(a.zve))fail(p,"Zu versteuerndes Jahreseinkommen eingeben.");
   if(a.taxMode==="joint"&&(!amount(a.zve)||a.taxPartner===p.id||!enabled.some(q=>q.id===a.taxPartner&&q.avd.taxMode==="joint"&&q.avd.taxPartner===p.id)))fail(p,"Zusammenveranlagung: beide Parteien gegenseitig zuordnen und jeweiliges zvE eingeben.");
   if(possible(a,"indirect")&&a.taxMode==="single")fail(p,"Mittelbare Förderung: Steuerberechnung nur für Zusammenveranlagung oder ohne Steuerberechnung verfügbar.");
   if(possible(a,"indirect")&&a.taxMode==="joint"&&a.taxPartner!==a.partner)fail(p,"Steuerpartner und Förderpartner müssen übereinstimmen.");
   if(a.yearOverrides!=null&&(!Array.isArray(a.yearOverrides)||a.yearOverrides.length>124))fail(p,"Jahresannahmen: ungültiges Datenformat.");
   const overridden=new Set();
   for(const o of Array.isArray(a.yearOverrides)?a.yearOverrides:[]){
    if(!o||!integer(o.from)||!integer(o.to)||o.from<2027||o.to<o.from||o.to>2150||
      (o.status!=null&&!statuses.includes(o.status))||(o.zve!=null&&!amount(o.zve))||
      (o.status==null&&o.zve==null)){fail(p,"Jahresannahmen: gültigen Jahreszeitraum und Förderstatus oder zvE angeben.");continue}
    for(let y=o.from;y<=o.to;y++){if(overridden.has(y)){fail(p,"Jahresannahmen dürfen sich nicht überschneiden ("+y+").");break}overridden.add(y)}
   }
   if(a.children!=null&&!Array.isArray(a.children))fail(p,"Kinderzulage: ungültiges Datenformat.");
   for(const c of Array.isArray(a.children)?a.children:[])if(!String(c?.id??"").trim()||!integer(c?.from)||!integer(c?.to)||c.from<2027||c.to<c.from||c.to>2150)fail(p,"Kinderzulage: eindeutige Kennung und gültigen Jahreszeitraum eingeben.");
   if(errors.length!==before)continue;
   const contributions={},years={};
   for(let t=a.start;t<p.retireDate;t++){const y=yr(t),v=cents(a.monthly)+(t%12===(a.extraMonth??0)?cents(a.extra??0):0);contributions[t]=v;years[y]=(years[y]??0)+v;}
   if(Object.values(years).some(v=>v>684000)){fail(p,"Eigenbeiträge überschreiten in mindestens einem Jahr 6.840 € Vertragsgrenze.");continue}
   accounts.push({p,a,contributions,years,grants:{},credits:{},refunds:{},balance:0,summary:empty(),monthly:{},payoutStart:0,firstRegular:0});
  }
  // Missing/contradictory inputs must not silently produce a misleading forecast.
  for(const c of accounts){
   if(possible(c.a,"indirect")&&!accounts.some(q=>q.p.id===c.a.partner))fail(c.p,"Förderpartner hat kein gültiges AVD.");
   if(c.a.taxMode==="joint"&&!accounts.some(q=>q.p.id===c.a.taxPartner))fail(c.p,"Steuerpartner hat kein gültiges AVD.");
  }
  const claims=new Set();
  for(const c of accounts){
   for(const child of c.a.children??[])for(let y=child.from;y<=child.to;y++){const key=String(child.id).trim().toLowerCase()+":"+y;if(claims.has(key))fail(c.p,"Kinderzulage doppelt zugeordnet: "+child.id+" / "+y);claims.add(key)}
  }
  if(errors.length)return {enabled:enabled.length,errors,warnings,accounts:[],monthly,annual};
  const lastYear=Math.max(end,...accounts.map(c=>yr(c.p.retireDate)));
  if(accounts.some(c=>c.a.taxMode==="none"&&(possible(c.a,"direct")||possible(c.a,"indirect"))))warnings.push("Für mindestens eine Partei wird die zusätzliche Einkommensteuerentlastung nicht berechnet.");
  for(let y=yr(startMonth);y<=lastYear;y++){
   const assumptions=new Map(accounts.map(c=>[c.p.id,yearAssumptions(c.a,y)])),status=c=>assumptions.get(c.p.id).status,indirectPartners=new Set();
   for(const c of accounts){
    if(status(c)==="indirect"&&(c.years[y]??0)>0){
     if(indirectPartners.has(c.a.partner))fail(c.p,"Förderpartner mehrfach zugeordnet ("+y+").");indirectPartners.add(c.a.partner);
     if(assumptions.get(c.a.partner)?.status!=="direct")warnings.push(c.p.name+": "+y+" keine mittelbare Zulage, da Partner in diesem Jahr nicht unmittelbar berechtigt ist.");
    }
    const own=c.years[y]??0, kids=(c.a.children??[]).filter(k=>y>=k.from&&y<=k.to).length;
    const bonus=c.a.bonus===true&&!c.bonusUsed&&(y*12<c.p.birthDate+25*12||(y*12===c.p.birthDate+25*12&&c.a.janBonus===true));
    const d=status(c)==="direct"?direct(own,kids,bonus):status(c)==="indirect"&&assumptions.get(c.a.partner)?.status==="direct"?indirect(own,accounts.find(q=>q.p.id===c.a.partner).years[y]??0,kids):{base:0,child:0,bonus:0};
    if(d.bonus)c.bonusUsed=true;
    c.grants[y]={...d,own,refund:0};
   }
   const done=new Set();
   for(const c of accounts){
    if(done.has(c.p.id)||c.a.taxMode==="none")continue;
    const joint=c.a.taxMode==="joint",partner=joint?accounts.find(q=>q.p.id===c.a.taxPartner):null,group=partner?[c,partner]:[c];group.forEach(q=>done.add(q.p.id));
    const eligible=group.filter(q=>status(q)==="direct"&&(q.grants[y].own>0||group.some(i=>status(i)==="indirect"&&i.a.partner===q.p.id&&i.grants[y].own>=12000)));
    if(!eligible.length)continue;
    const indirects=group.filter(q=>status(q)==="indirect"&&q.grants[y].own>=12000&&eligible.some(d=>d.p.id===q.a.partner));
    const regular=[...eligible,...indirects].reduce((s,q)=>s+q.grants[y].base+q.grants[y].child,0);
    const deduction=(indirects.length?Math.min(192000,eligible[0].grants[y].own+indirects[0].grants[y].own):eligible.reduce((s,q)=>s+Math.min(180000,q.grants[y].own),0))+regular;
    const zve=group.reduce((s,q)=>s+cents(assumptions.get(q.p.id).zve),0), refund=taxRefund(zve,deduction,regular,joint);
    // Tax refund belongs to the tax household once, under a deterministic anchor.
    const weights=eligible.map(q=>[q,Math.min(180000,q.grants[y].own)]);
    if(indirects.length){const d=weights[0];weights.push([indirects[0],Math.min(192000-d[1],indirects[0].grants[y].own)])}
    const weight=weights.reduce((n,q)=>n+q[1],0);let remainder=refund;if(!weight)continue;
    weights.forEach(([q,w],i)=>{const v=i===weights.length-1?remainder:Math.min(remainder,Math.round(refund*w/weight));q.grants[y].refund=v;remainder-=v});
   }
   for(const c of accounts){const g=c.grants[y],credit=(y+1)*12+(c.a.creditMonth??5);c.credits[credit]=g.base+g.child+g.bonus;c.refunds[credit]=g.refund}
  }
  if(errors.length)return {enabled:enabled.length,errors,warnings,accounts:[],monthly,annual};
  for(let t=startMonth;t<=(end+1)*12-1;t++){
   const m=empty(),y=yr(t);annual[y]??=empty();
   for(const c of accounts){
    const {a,p}=c,ret=p.retireDate,finish=p.birthDate+a.endAge*12, row=empty(), payout=t>=ret;
    const r=Math.pow(1+(payout?a.payoutRate:rate)/100,1/12)-1,feeRate=1-Math.pow(1-a.fee/100,1/12);
    row.growth=Math.round(c.balance*r);c.balance+=row.growth;
    row.fees=Math.round(c.balance*feeRate);c.balance-=row.fees;
    row.own=c.contributions[t]??0;row.grant=c.credits[t]??0;row.refund=c.refunds[t]??0;
    c.balance+=row.own+row.grant;
    if(payout){
     if(t===ret){c.payoutStart=c.balance;row.lump=Math.round(c.balance*a.lump/100);c.balance-=row.lump}
     const remaining=Math.max(1,finish-t+1),regular=t>=finish?c.balance:Math.round(c.balance/remaining);
     row.regular=regular;row.payout=row.lump+row.regular;c.balance-=regular;if(t===ret)c.firstRegular=regular;
    }
    row.transfer=row.payout+(a.reinvest?row.refund:0);
    if(t%12===11){const g=c.grants[y];row.base=g?.base??0;row.child=g?.child??0;row.bonus=g?.bonus??0;row.earnedRefund=g?.refund??0}
    row.balance=c.balance;
    c.monthly[t]=Object.fromEntries(Object.entries(row).map(([k,v])=>[k,euro(v)]));
    for(const k of Object.keys(row)){m[k]+=row[k];if(k==="balance")c.summary[k]=row[k];else c.summary[k]+=row[k]}
   }
   for(const k of Object.keys(m)){if(k==="balance")annual[y][k]=m[k];else annual[y][k]+=m[k]}
   monthly[t]=Object.fromEntries(Object.entries(m).map(([k,v])=>[k,euro(v)]));
  }
  return {enabled:enabled.length,errors,warnings,monthly,annual:Object.fromEntries(Object.entries(annual).map(([y,v])=>[y,Object.fromEntries(Object.entries(v).map(([k,n])=>[k,euro(n)]))])),accounts:accounts.map(c=>({id:c.p.id,name:c.p.name,monthly:c.monthly,payoutStart:euro(c.payoutStart),firstRegular:euro(c.firstRegular),...Object.fromEntries(Object.entries(c.summary).map(([k,v])=>[k,euro(v)]))}))};
 }
 return {direct,indirect,tariff,tax,taxRefund,simulate};
})();
if(typeof module!=="undefined")module.exports=AVD;
