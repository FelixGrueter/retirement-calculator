"use strict";
const START=2027*12,BASE=START-1,MAX=2150*12+11,KEY="family-retirement-flex-v1";
const MONTHS=["Jan","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"];
const COLORS=["#417dc2","#249b83","#bf862d","#8c6ab8","#ca616a","#298991","#8b9b36","#ae6842"];
const STEPS=["Name","Geburtsmonat","Renteneintritt","Startkapital","Einzahlungen","Auszahlungen","Altersvorsorgedepot"];
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num=v=>Math.max(0,Number.isFinite(Number(v))?Number(v):0);
const sum=a=>a.reduce((s,v)=>s+v,0);
// Keep cent inputs; legacy summary keeps the rounded overview.
const roundHundred=n=>{const v=Number(n);return Number.isFinite(v)?Math.floor(v/100+Number.EPSILON*Math.abs(v/100)*4)*100:0};
const exactMoney=n=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(n??0);
const roundCent=n=>Math.round(num(n)*100)/100;
function validCashAmount(v){return typeof v==="number"&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))}
function draftNumber(value,min=0,max=Number.MAX_SAFE_INTEGER,integer=false){
 if(value==null||String(value).trim()==="")return null;
 const n=Number(value);
 return Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n))?n:null;
}
function draftMoney(value){const n=draftNumber(value);return validCashAmount(n)?roundCent(n):null}

const money=n=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",minimumFractionDigits:0,maximumFractionDigits:0}).format(roundHundred(n));
const year=t=>Number.isInteger(t)?Math.floor(t/12):null,mon=t=>Number.isInteger(t)?t%12:null,fmtMonth=t=>MONTHS[mon(t)]+" "+year(t);
const FULL_MONTHS=["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
const fmtFullMonth=t=>Number.isInteger(t)?FULL_MONTHS[mon(t)]+" "+year(t):"–";
// Optional scenario price change; explicit zero differs from no assumption.
function validInflation(rate){return Number.isFinite(rate)&&rate>=-10&&rate<=30}
function validSensitivityRate(rate){return Number.isFinite(rate)&&rate>=-50&&rate<=20}
const nowMonth=()=>new Date().getFullYear()*12+new Date().getMonth();
const planStart=s=>Number.isInteger(s?.baseMonth)&&s.baseMonth>=START&&s.baseMonth<=MAX?s.baseMonth:START;
const baseLabel=s=>fmtFullMonth(planStart(s)-1);
const valid=(q,s)=>Number.isInteger(q.start)&&Number.isInteger(q.end)&&q.start>=planStart(s)&&q.start<=q.end&&q.end<=MAX&&(!q.once||q.start===q.end);
const active=(q,t,s)=>valid(q,s)&&t>=q.start&&t<=q.end;
const activeParties=s=>s.parties.filter(p=>p.active&&p.name.trim());
const nextId=a=>{const ids=new Set(a.map(p=>p.id));let id=1;while(ids.has(id))id++;return id};
const blank=(today=nowMonth())=>({baseMonth:Math.min(MAX,Math.max(START,today)),mode:null,goal:{amount:null,end:null},rate:null,inflation:null,sensitivity:{low:null,high:null},horizon:null,parties:[],assets:[],phases:[]});
const ageYear=()=>new Date().getFullYear();
function migrate(s){
 if(!s||!Array.isArray(s.parties)||!Array.isArray(s.assets)||!Array.isArray(s.phases))return blank();
 s.baseMonth=planStart(s);
 if(!["forward","goal"].includes(s.mode))s.mode=s.parties.length?"forward":null;
 if(!s.goal||typeof s.goal!=="object")s.goal={amount:null,end:null};
 s.sensitivity={low:validSensitivityRate(s.sensitivity?.low)?s.sensitivity.low:null,high:validSensitivityRate(s.sensitivity?.high)?s.sensitivity.high:null};
 s.rate=Number.isFinite(s.rate)?s.rate:null;s.inflation=validInflation(s.inflation)?s.inflation:null;s.horizon=Number.isInteger(s.horizon)?s.horizon:null;
 for(const p of s.parties){p.age??=null;p.birthDate??=null;p.retireAge??=null;p.retireMonths??=null;p.manualDate??=null;p.ageRef??=null;if(!Object.hasOwn(p,"manualYear"))p.manualYear=Number.isInteger(p.birthDate)&&Number.isInteger(p.retireAge)?null:p.year??null;p.name=String(p.name??"");p.color=COLORS[(p.id-1)%COLORS.length];}
 for(const a of s.assets){if(Number.isFinite(a.amount))a.amount=roundCent(a.amount);a.kind??=a.date===BASE||a.dateYear===2026?"start":"deposit";if(a.kind==="start")a.date=planStart(s)-1;}
 for(const q of s.phases){if(Number.isFinite(q.amount))q.amount=roundCent(q.amount);q.once??=false;}
 for(const row of [...s.assets,...s.phases]){
  const party=s.parties.find(p=>p.id===row.party);
  if(!party||Number.isInteger(computeRetirementDate(party)))continue;
  const est=regularRetirement(party)?.start;
  if(!Number.isInteger(est))continue;
  for(const key of ["date","start","end"]){const rule=row.dateLinks?.[key];if(rule?.startsWith("retirement:")&&row[key]===est+Number(rule.split(":")[1]))row.dateLinks[key]=rule.replace("retirement:","retirement-estimate:")}
 }
 return s;
}
let state=blank(),workspace,storageWarning="";
const WORKSPACE_KEY="family-retirement-flex-workspace-v2";
try{
 const saved=localStorage.getItem(WORKSPACE_KEY),legacy=localStorage.getItem(KEY);
 workspace=saved?readWorkspace(saved):{version:2,active:1,scenarios:[{id:1,name:"Meine Planung",plan:legacy?validateImportedPlan(JSON.parse(legacy)):state}]};
 state=workspace.scenarios.find(x=>x.id===workspace.active).plan;
}catch{storageWarning="Gespeicherte Planung konnte nicht gelesen werden; Originaldaten bleiben erhalten.";workspace={version:2,active:1,scenarios:[{id:1,name:"Meine Planung",plan:state}]}}

let result=null,tab="start",currentExtra=null,startStep=state.mode==="goal"&&!state.goal?.amount?-1:0,extraStep=0;
function save(){
 workspace.scenarios.find(x=>x.id===workspace.active).plan=state;
 const ui=typeof document!=="undefined";
 if(ui&&$("activeScenario")){const name=workspace.scenarios.find(x=>x.id===workspace.active).name;$("activeScenario").textContent=name;$("activeScenario").title="Aktives Szenario: "+name}
 try{
  if(storageWarning){if(ui)$("saved").textContent="Nicht gespeichert · Daten prüfen";return}
  localStorage.setItem(WORKSPACE_KEY,JSON.stringify(workspace));
  if(ui)$("saved").textContent="Lokal gespeichert";
 }catch{if(ui){$("saved").textContent="Nicht gespeichert";$("scenarioNotice").textContent="Lokaler Speicher nicht verfügbar oder voll. Bitte JSON-Sicherung exportieren."}}
}

const mainParty=()=>state.parties[0]??null;
const extras=()=>state.parties.slice(1);
const find=(list,id)=>list.find(p=>p.id===Number(id));
function createParty(){const reserved=state.parties.flatMap(p=>[p.avd?.partner,p.avd?.taxPartner]).filter(Number.isSafeInteger).map(id=>({id})),id=nextId([...state.parties,...reserved]),p={id,name:"",active:true,age:null,birthDate:null,retireAge:null,retireMonths:null,ageRef:null,manualDate:null,manualYear:null,retireDate:null,year:null,color:COLORS[(id-1)%COLORS.length]};state.parties.push(p);return p}
function partyFor(scope,create=false){if(scope==="start")return mainParty()||(create?createParty():null);if(scope==="extra"){let p=find(extras(),currentExtra);if(!p&&create){if(!mainParty())createParty();p=createParty();currentExtra=p.id}return p||null}return find(state.parties,scope)}
function computeRetirementDate(p){
 if(Number.isInteger(p.manualDate))return p.manualDate;
 if(Number.isInteger(p.manualYear))return null;
 return Number.isInteger(p.birthDate)&&Number.isInteger(p.retireAge)?p.birthDate+p.retireAge*12+(p.retireMonths??0)+(p.retireDateRule==="age-next-month"?1:0):null;
}
function computeYear(p){
 const date=computeRetirementDate(p);if(Number.isInteger(date))return year(date);
 return Number.isInteger(p.manualYear)?p.manualYear:Number.isInteger(p.age)&&Number.isInteger(p.retireAge)?(p.ageRef??ageYear())+p.retireAge-p.age:null;
}
function updateYear(p){
 if(Number.isInteger(p.birthDate)){p.age=Math.max(0,Math.floor((nowMonth()-p.birthDate)/12));p.ageRef=ageYear();}
 p.retireDate=computeRetirementDate(p);p.year=computeYear(p);
}
// Context-aware suggestions. Only explicitly linked dates follow their source.
function regularRetirement(p){
 if(!Number.isInteger(p?.birthDate))return null;
 const y=year(p.birthDate),months=y<1947?780:y<=1958?780+y-1946:y<1964?792+2*(y-1958):804;
 return {years:Math.floor(months/12),months:months%12,ageDate:p.birthDate+months,start:p.birthDate+months+1};
}
function ageMonth(p,a){return Number.isInteger(p?.birthDate)?p.birthDate+a*12:null}
function suggestedRetirement(p){
 const chosen=computeRetirementDate(p??{});
 if(Number.isInteger(chosen))return {date:chosen,approx:false};
 const regular=regularRetirement(p);return regular?{date:regular.start,approx:true}:null;
}
function dateSuggestions(p,kind,key,row={},today=nowMonth(),horizon=null){
 const current=Math.max(planStart(state),today),birth18=ageMonth(p,18),ret=suggestedRetirement(p),r=ret?.date,
  rlabel=ret?.approx?"Regelrente (geschätzt)":"Rentenbeginn",out=[];
 const push=(label,date,rule=null)=>{if(Number.isInteger(date)&&date>=planStart(state)&&date<=MAX&&!(key==="start"&&Number.isInteger(row.end)&&!row.once&&date>row.end)&&!(key==="end"&&Number.isInteger(row.start)&&date<row.start)&&!out.some(v=>v.date===date))out.push({label,date,rule})};
 const rel=(label,offset)=>{if(Number.isInteger(r))push(label,r+offset,(ret.approx?"retirement-estimate:":"retirement:")+offset)};
 if(kind==="retirement"){const reg=regularRetirement(p);if(reg&&reg.start>=1900*12&&reg.start<=MAX)return [{label:"Regulärer Rentenbeginn (vorauss.)",date:reg.start,rule:"regular-start"}];return []}
 if(kind==="avd"){
  const limit=Number.isInteger(r)?r-1:MAX,add=(label,date,rule=null)=>{if(Number.isInteger(date)&&date<=limit)push(label,date,rule)};
  if(Number.isInteger(birth18)&&birth18>=current)add("Ab 18. Geburtstag",birth18,"birthday:18:0");
  if(!Number.isInteger(birth18)||birth18<=current)add("Ab diesem Monat",current);
  return out;
 }
 if(key==="end"){
  if(kind==="in"){
   if(Number.isInteger(birth18))push("Bis vor dem 18. Geburtstag",birth18-1,"birthday:18:-1");
   rel("Bis vor "+rlabel,-1);
  }else if(kind==="out"||kind==="goal"){
   for(const a of [85,90,95])push("Bis zum "+a+". Geburtstag",ageMonth(p,a),"birthday:"+a+":0");
  }
  if(Number.isInteger(row.start)){push("12 Monate",row.start+11,"duration:11");push("5 Jahre",row.start+59,"duration:59")}
  if(Number.isInteger(horizon))push("Bis Berechnungsende",horizon*12+11,"horizon");
  return out;
 }
 if(kind==="out"||kind==="payout")rel(rlabel,0);
 if(kind==="in"||kind==="deposit"){
  if(Number.isInteger(birth18)&&birth18>=current)push("Ab 18. Geburtstag",birth18,"birthday:18:0");
  push("Ab diesem Monat",current);
  rel(rlabel,0);
 }else{
  if(kind==="payout"||kind==="out")push("Zum 18. Geburtstag",birth18,"birthday:18:0");
  push("Ab diesem Monat",current);
 }
 return out;
}
// Persist provenance separately from the resolved month. Older plans have no provenance.
function linkFor(p,kind,key,row){
 return kind==="retirement"?(p?.retireDateRule==="age-next-month"?"regular-start":null):kind==="avd"?p?.avd?.dateLinks?.[key]:row?.dateLinks?.[key];
}
function linkLabel(rule){
 if(rule==="regular-start")return "Rentenalter · Folgemonat";
 if(rule==="horizon")return "Berechnungsende";
 if(rule?.startsWith("retirement:"))return rule.endsWith(":-1")?"Monat vor Rentenbeginn":"Rentenbeginn";
 if(rule?.startsWith("retirement-estimate:"))return (rule.endsWith(":-1")?"Monat vor ":"")+"Rentenbeginn (Regelrente als Schätzung, falls kein eigener Termin)";
 if(rule?.startsWith("birthday:")){const [,age,off]=rule.split(":");return off==="-1"?"Monat vor dem "+age+". Geburtstag":age+". Geburtstag"}
 if(rule==="duration:11")return "12 Monate ab Start";
 if(rule==="duration:59")return "5 Jahre ab Start";
 return "Bezugsdatum";
}
function resolveDateLink(p,rule,row,s){
 if(typeof rule!=="string")return null;
 const [type,a,b]=rule.split(":");let date=null;
 if(type==="retirement"){const r=computeRetirementDate(p??{});if(Number.isInteger(r))date=r+Number(a)}
 else if(type==="retirement-estimate"){const r=suggestedRetirement(p);if(r)date=r.date+Number(a)}
 else if(type==="birthday"){const t=ageMonth(p,Number(a));if(Number.isInteger(t))date=t+Number(b)}
 else if(type==="duration"&&Number.isInteger(row.start))date=row.start+Number(a);
 else if(type==="horizon"&&Number.isInteger(s.horizon))date=s.horizon*12+11;
 return Number.isInteger(date)&&date>=planStart(s)&&date<=MAX?date:null;
}
function writeResolvedMonth(row,key,value){
 row[key]=value;row[key+"Year"]=year(value);row[key+"Month"]=mon(value);
}
function recomputeLinkedDates(s){
 for(const p of s.parties)updateYear(p);
 for(const row of [...s.assets,...s.phases]){
  const p=find(s.parties,row.party);if(!p)continue;
  for(const key of ["date","start","end"]){const rule=row.dateLinks?.[key];if(rule)writeResolvedMonth(row,key,resolveDateLink(p,rule,row,s))}
  if(row.once&&row.dateLinks?.start)writeResolvedMonth(row,"end",row.start);
 }
 for(const p of s.parties)if(p.avd?.dateLinks?.start)p.avd.start=resolveDateLink(p,p.avd.dateLinks.start,p.avd,s);
 if(s.goal?.dateLinks?.end)writeResolvedMonth(s.goal,"end",resolveDateLink(s.parties[0],s.goal.dateLinks.end,s.goal,s));
}
function setDateLink(owner,key,rule){
 if(rule){(owner.dateLinks??={})[key]=rule}
 else if(owner.dateLinks){delete owner.dateLinks[key];if(!Object.keys(owner.dateLinks).length)delete owner.dateLinks}
}
function retirementPickerValue(p){return p?.retireDateRule==="age-next-month"?computeRetirementDate(p):p?.manualDate}
function dateSuggestionBody(p,kind,key,row,scope,id,value){
 const suggestions=dateSuggestions(p,kind,key,row,nowMonth(),state.horizon),rule=linkFor(p,kind,key,row);
 const linked=rule?'<div class="date-link-info"><span>↔ Verknüpft: '+esc(linkLabel(rule))+(Number.isInteger(value)?'':' · Bezug fehlt')+'</span><button type="button" class="date-unlink" data-unlink-month="'+esc(id)+'">Lösen</button></div>':"";
 if(!suggestions.length)return linked;
 return linked+'<div class="date-quick-label">Schnellauswahl</div><div class="date-quick-list">'+suggestions.map(({label,date,rule:optionRule})=>'<button type="button" class="date-quick'+((optionRule?rule===optionRule&&date===value:!rule&&date===value)?' selected':'')+'" data-quick-month="'+date+'" data-quick-rule="'+esc(optionRule??"")+'" data-month-target="'+esc(id)+'" aria-pressed="'+(optionRule?rule===optionRule&&date===value:!rule&&date===value)+'"><span>'+esc(label)+'</span><strong>'+esc(fmtFullMonth(date))+'</strong></button>').join("")+'</div>';
}
function dateSuggestionBox(p,kind,key,row,scope,id,value,list=""){
 return '<div class="date-suggestions" data-suggestion-kind="'+kind+'" data-suggestion-key="'+key+'" data-suggestion-party="'+(p?.id??"")+'" data-suggestion-scope="'+esc(scope)+'" data-suggestion-id="'+esc(id)+'" data-suggestion-list="'+list+'" data-suggestion-row="'+(row?.id??"")+'">'+dateSuggestionBody(p,kind,key,row??{},scope,id,value)+'</div>';
}
function refreshDateSuggestions(p){
 for(const el of document.querySelectorAll("[data-goal-start-text]"))el.textContent=retirementText(state.parties[0]);
 for(const el of document.querySelectorAll("[data-horizon-suggestion]"))el.innerHTML=horizonQuickMarkup(state);
 for(const el of document.querySelectorAll("[data-goal-horizon-hint]"))el.textContent=Number.isInteger(state.goal?.end)?"Mindestens bis "+year(state.goal.end)+" rechnen.":"Zielende wählen, um den Mindesthorizont zu sehen.";
 for(const el of document.querySelectorAll("[data-suggestion-kind]")){
  const d=el.dataset,party=find(state.parties,d.suggestionParty);if(p&&party!==p)continue;
  const kind=d.suggestionKind,key=d.suggestionKey,row=kind==="goal"?state.goal:d.suggestionList?find(state[d.suggestionList],d.suggestionRow):{};
  const value=kind==="retirement"?retirementPickerValue(party):kind==="avd"?party?.avd?.start:row?.[key];
  el.innerHTML=dateSuggestionBody(party,kind,key,row??{},d.suggestionScope,d.suggestionId,value);
  const trigger=document.querySelector('[data-month-picker="'+d.suggestionId+'"]');
  if(trigger){const display=Number.isInteger(value)?fmtFullMonth(value):"Monat und Jahr auswählen",node=trigger.querySelector(".month-trigger-text");trigger.dataset.value=value??"";trigger.setAttribute("aria-label",trigger.getAttribute("aria-label").split(":")[0]+": "+display);if(node){node.textContent=display;node.classList.toggle("placeholder",!Number.isInteger(value))}}

 }
}
function regularAgeQuick(p,scope){
 const r=regularRetirement(p);if(!r)return '<p class="input-note">Mit dem Geburtsmonat können wir die gesetzliche Regelaltersgrenze vorschlagen.</p>';
 const age=r.years+" Jahre"+(r.months?" und "+r.months+" Monate":"");
 return '<div class="date-suggestions"><div class="date-quick-label">Regelaltersgrenze nach Geburtsjahr</div><div class="date-quick-list"><button type="button" class="date-quick" '+scopeAttr(scope,p)+' data-regular-age="1"><span>'+esc(age)+' als Rentenalter übernehmen</span><strong>'+esc(fmtFullMonth(r.ageDate))+'</strong></button></div><p class="input-note">Orientierung nach aktueller deutscher Rechtslage. Der gesetzliche Rentenbeginn liegt meist im Folgemonat; bei Geburt am Monatsersten ggf. im selben Monat. Individuelle Ansprüche und Wartezeiten sind nicht geprüft.</p></div>';
}
function avdEndText(p){const a=p.avd?.endAge;return Number.isInteger(a)&&a>=85&&a<=120&&Number.isInteger(p.birthDate)?"Voraussichtliches Auszahlungsende: "+fmtFullMonth(ageMonth(p,a)): ""}
function avdEndQuick(p,scope){
 const a=p.avd??{};
 return '<div class="date-suggestions"><div class="date-quick-label">Auszahlungsende wählen</div><div class="date-quick-list">'+[85,90,95].filter(v=>!Number.isInteger(p.birthDate)||ageMonth(p,v)<=MAX).map(v=>'<button type="button" class="date-quick'+(a.endAge===v?' selected':'')+'" data-avd-end-age="'+v+'" '+scopeAttr(scope,p)+' aria-pressed="'+(a.endAge===v)+'"><span>'+v+' Jahre'+(v===85?' · Mindestalter':'')+'</span>'+(Number.isInteger(p.birthDate)?'<strong>'+esc(fmtFullMonth(ageMonth(p,v)))+'</strong>':'')+'</button>').join("")+'</div></div>';
}

function ageText(p){
 if(!p)return "–";
 if(Number.isInteger(p.birthDate)){const n=Math.max(0,nowMonth()-p.birthDate),y=Math.floor(n/12),m=n%12;return y+" Jahre"+(m?", "+m+" Monat"+(m===1?"":"e"):"")}
 return Number.isInteger(p.age)?p.age+" Jahre (bisherige Angabe)":"–";
}
function retirementText(p){return Number.isInteger(p?.retireDate)?fmtFullMonth(p.retireDate):Number.isInteger(p?.year)?p.year+" · Monat offen":"–"}
for(const sc of workspace.scenarios)recomputeLinkedDates(sc.plan);
const opts=(a,b,selected,placeholder="Bitte wählen")=>'<option value="" '+(selected==null?"selected":"")+'>'+placeholder+'</option>'+Array.from({length:b-a+1},(_,i)=>a+i).map(y=>'<option value="'+y+'" '+(y===selected?"selected":"")+'>'+y+'</option>').join("");
const val=v=>esc(v??"");
const scopeAttr=(scope,p)=>' data-scope="'+scope+'"'+(p?' data-party="'+p.id+'"':'');
function partyInput(p,scope,k,label,type="text",attributes=""){const v=p?.[k];return '<label>'+label+'<input '+scopeAttr(scope,p)+' data-party-field="'+k+'" type="'+type+'" '+attributes+' value="'+val(v)+'"></label>'}
function monthField({id,label,value,min,max,hint=null,attrs=""}){
 const display=Number.isInteger(value)?fmtFullMonth(value):Number.isInteger(hint)?hint+" · Monat ergänzen":"Monat und Jahr auswählen";
 return '<div class="month-field"><span class="month-field-label">'+esc(label)+'</span><button type="button" class="month-trigger" aria-haspopup="dialog" aria-expanded="false" aria-label="'+esc(label+": "+display)+'" data-month-picker="'+id+'" data-value="'+val(value)+'" data-min="'+min+'" data-max="'+max+'" data-hint="'+val(hint)+'" '+attrs+'><span class="month-trigger-text '+(Number.isInteger(value)?"":"placeholder")+'">'+esc(display)+'</span><span class="calendar-icon" aria-hidden="true"></span></button></div>';
}
let monthContext=null;
function positionMonthPopup(){
 if(!monthContext)return;
 const popup=$("monthPopup"),r=monthContext.trigger.getBoundingClientRect?.();if(!r)return;
 const w=popup.offsetWidth,h=popup.offsetHeight,vw=window.innerWidth,vh=window.innerHeight;
 popup.style.left=Math.max(8,Math.min(vw-w-8,r.left))+"px";
 const below=r.bottom+8,above=r.top-h-8;popup.style.top=Math.max(8,Math.min(vh-h-8,below+h<=vh-8?below:above>=8?above:below))+"px";
}
function renderMonthPopup(){
 const c=monthContext;if(!c)return;
 const minYear=year(c.min),maxYear=year(c.max);
 $("monthYear").innerHTML=Array.from({length:maxYear-minYear+1},(_,i)=>minYear+i).map(y=>'<option value="'+y+'" '+(y===c.year?"selected":"")+'>'+y+'</option>').join("");
 $("monthPrev").disabled=c.year<=minYear;$("monthNext").disabled=c.year>=maxYear;
 $("monthGrid").innerHTML=MONTHS.map((m,i)=>{
  const t=c.year*12+i,selected=c.value===t;
  return '<button type="button" class="month-option'+(selected?" selected":"")+'" data-pick-month="'+i+'" aria-label="'+esc(fmtFullMonth(t))+'" aria-pressed="'+selected+'" '+(t<c.min||t>c.max?"disabled":"")+'>'+m+'</button>'
 }).join("");
 $("clearMonth").hidden=c.value===null&&!Number.isInteger(c.hint);
 positionMonthPopup();
}
function openMonthPicker(trigger){
 const d=trigger.dataset,min=Number(d.min),max=Number(d.max),value=d.value===""||d.value==null?null:Number(d.value),hint=d.hint===""||d.hint==null?null:Number(d.hint);
 const y=Math.min(year(max),Math.max(year(min),Number.isInteger(value)?year(value):Number.isInteger(hint)?hint:Math.min(year(max),Math.max(year(min),ageYear()))));
 monthContext={trigger,data:{...d},min,max,value,hint,year:y};
 trigger.setAttribute("aria-expanded","true");
 $("monthPopupTitle").textContent=trigger.getAttribute?.("aria-label")?.split(":")[0]||"Monat und Jahr auswählen";
 $("monthOverlay").hidden=false;
 renderMonthPopup();$("monthYear").focus();
}
function closeMonthPicker(restore=true){
 const trigger=monthContext?.trigger;monthContext=null;$("monthOverlay").hidden=true;
 if(trigger){trigger.setAttribute("aria-expanded","false");if(restore&&trigger.isConnected)trigger.focus()}
}
function setMonthValue(d,value,rule=null){
 if(d.goalDate){const g=state.goal??=( {amount:null,end:null} );writeResolvedMonth(g,d.goalDate,value);setDateLink(g,d.goalDate,rule)}else if(d.avdDate){const p=find(state.parties,d.party);if(p?.avd){p.avd[d.avdDate]=value;setDateLink(p.avd,d.avdDate,rule)}}else if(d.partyDate){
  const p=targetParty(d,true);if(!p)return;
  if(d.partyDate==="manualDate"&&rule==="regular-start"){
   const reg=regularRetirement(p);if(reg){p.retireAge=reg.years;p.retireMonths=reg.months;p.retireDateRule="age-next-month";p.manualDate=null;p.manualYear=null}
  }else{p[d.partyDate]=value;if(d.partyDate==="manualDate")delete p.retireDateRule;}

  if(d.partyDate==="birthDate"&&value===null){p.age=null;p.ageRef=null}
  if(d.partyDate==="manualDate")p.manualYear=null;
  updateYear(p);
 }else if(d.list&&d.row&&d.date){
  const q=find(state[d.list],d.row);if(!q)return;
  const k=d.date;writeResolvedMonth(q,k,value);setDateLink(q,k,rule);
  if(q.once){q.end=q.start;q.endYear=q.startYear;q.endMonth=q.startMonth}
 }
 recomputeLinkedDates(state);
}
function applyMonth(value){
 const c=monthContext;if(!c)return;
 if(value!==null&&(!Number.isInteger(value)||value<c.min||value>c.max))return;
 setMonthValue(c.data,value);
 const id=c.data.monthPicker;closeMonthPicker(false);renderAll();
 document.querySelector('[data-month-picker="'+id+'"]')?.focus();
}
function chooseQuickMonth(d){
 const trigger=document.querySelector('[data-month-picker="'+d.monthTarget+'"]'),value=Number(d.quickMonth);
 if(!trigger||!Number.isInteger(value)||value<Number(trigger.dataset.min)||value>Number(trigger.dataset.max))return;
 setMonthValue(trigger.dataset,value,d.quickRule||null);renderAll();
 document.querySelector('[data-month-picker="'+d.monthTarget+'"]')?.focus();
}

function unlinkMonth(id){
 const trigger=document.querySelector('[data-month-picker="'+id+'"]');if(!trigger)return;
 const value=trigger.dataset.value===""?null:Number(trigger.dataset.value);
 setMonthValue(trigger.dataset,value,null);renderAll();
 document.querySelector('[data-month-picker="'+id+'"]')?.focus();
}
function personalFields(p,scope,k){
 if(k===0)return partyInput(p,scope,"name","Name der Person oder Partei","text",'maxlength="60" placeholder="Name eingeben" autocomplete="off"')+(p&&!p.active?'<div class="status warn">Diese Partei ist pausiert. <button class="text-button" data-toggle-party="'+p.id+'">Partei aktivieren</button></div>':"");
 const attrs=scopeAttr(scope,p);
 if(k===1)return monthField({id:scope+"-birth",label:"Geburtsmonat und Geburtsjahr",value:p?.birthDate,min:1900*12,max:nowMonth(),hint:null,attrs:attrs+' data-party-date="birthDate"'})+
 '<div class="computed"><span>Aktuelles Alter</span><strong>'+esc(ageText(p))+'</strong></div>'+
 '<p class="input-note">Wähle deinen Geburtsmonat und das Geburtsjahr. Ein genauer Geburtstag ist nicht erforderlich.</p>';
 return regularAgeQuick(p,scope)+partyInput(p,scope,"retireAge","Gewünschtes Rentenalter (Jahre)","number",'min="0" max="120" step="1" placeholder="Rentenalter eingeben"')+
 partyInput(p,scope,"retireMonths","Zusätzliche Monate (optional)","number",'min="0" max="11" step="1" placeholder="Monate eingeben"')+
 '<div class="computed"><span>Voraussichtlicher Renteneintritt</span><strong data-computed="'+scope+'" '+(p?'data-party="'+p.id+'"':'')+'>'+esc(retirementText(p))+'</strong></div>'+
 '<p class="input-note">Planungsdatum: Monat, in dem das gewünschte Rentenalter erreicht wird. Ein manuell festgelegter Rentenmonat hat Vorrang. Lösche ihn im Kalender, wenn stattdessen das Rentenalter bestimmen soll. Verknüpfte Zeiten folgen dem gewählten Renteneintritt.</p>'+
 monthField({id:scope+"-retirement",label:"Konkreter Rentenmonat (optional, überschreibt Berechnung)",value:retirementPickerValue(p),min:1900*12,max:MAX,hint:p?.manualYear,attrs:attrs+' data-party-date="manualDate"'})+dateSuggestionBox(p,"retirement","manualDate",{},scope,scope+"-retirement",retirementPickerValue(p));
}
function dateField(row,k,label,list,scope,kind){
 const t=row[k],hint=!Number.isInteger(t)&&Number.isInteger(row[k+"Year"])?row[k+"Year"]:null;
 const id=scope+"-"+list+"-"+row.id+"-"+k,p=find(state.parties,row.party);
 return '<div class="date-with-suggestions">'+monthField({id,label,value:t,min:planStart(state),max:MAX,hint,attrs:'data-list="'+list+'" data-row="'+row.id+'" data-date="'+k+'"'})+dateSuggestionBox(p,kind,k,row,scope,id,t,list)+'</div>';
}
function recordHtml(row,i,list,kind,scope){
 const recurring=kind==="in"||kind==="out",start=kind==="start",title=start?"Kapitalbaustein":recurring?"Regelmäßige "+(kind==="in"?"Einzahlung":"Auszahlung"):kind==="deposit"?"Einmalige Einzahlung":"Einmalige Auszahlung";
 let html='<div class="record"><div class="record-top"><strong>'+title+' '+(i+1)+'</strong><button class="icon-button" data-remove-row="'+row.id+'" data-list="'+list+'" aria-label="Eintrag entfernen">×</button></div>';
 if(list==="assets")html+='<label>Bezeichnung (optional)<input type="text" maxlength="100" data-row="'+row.id+'" data-list="assets" data-row-field="name" value="'+val(row.name)+'" placeholder="Bezeichnung"></label>';
 html+='<label>'+(recurring?"Monatlicher Betrag (€)":"Betrag (€)")+'<input type="number" step="0.01" min="0" data-row="'+row.id+'" data-list="'+list+'" data-row-field="amount" value="'+val(row.amount)+'" placeholder="Betrag eingeben"></label>';
 if(recurring)html+='<div class="dates">'+dateField(row,"start","Von",list,scope,kind)+dateField(row,"end","Bis (inklusive)",list,scope,kind)+'</div>';
 else if(!start)html+=dateField(row,list==="assets"?"date":"start","Zeitpunkt",list,scope,kind);
 if(recurring&&valid(row,state)&&Number.isFinite(row.amount))html+='<p class="phaseinfo" data-row-info="'+row.id+'">'+(row.end-row.start+1)+' Monate · '+money((row.end-row.start+1)*row.amount)+' geplant</p>';
 else if(recurring)html+='<p class="phaseinfo" data-row-info="'+row.id+'">'+(Number.isInteger(row.start)&&Number.isInteger(row.end)&&row.start>row.end?"Start liegt nach Ende – bitte Zeitraum korrigieren.":"")+'</p>';
 return html+'</div>';
}
const groups={
 start:{title:"Startkapital",button:"+ Kapitalbaustein",list:"assets",filter:a=>a.kind==="start"},
 deposit:{title:"Einmalige Einzahlungen",button:"+ Einmalige Einzahlung",list:"assets",filter:a=>a.kind==="deposit"},
 in:{title:"Regelmäßige Einzahlungen",button:"+ Sparphase",list:"phases",filter:q=>q.type==="in"&&!q.once},
 out:{title:"Regelmäßige Auszahlungen",button:"+ Entnahmephase",list:"phases",filter:q=>q.type==="out"&&!q.once},
 payout:{title:"Einmalige Auszahlungen",button:"+ Einmalige Auszahlung",list:"phases",filter:q=>q.type==="out"&&q.once}
};
function recordGroup(p,scope,kind){
 const g=groups[kind],rows=p?state[g.list].filter(r=>r.party===p.id&&g.filter(r)):[];
 return '<div class="record-group"><div class="group-header"><h3>'+g.title+'</h3><button class="small" '+scopeAttr(scope,p)+' data-add-row="'+kind+'">'+g.button+'</button></div>'+(rows.map((r,i)=>recordHtml(r,i,g.list,kind,scope)).join("")||'<p class="empty">Keine Einträge angelegt.</p>')+'</div>';
}
function avdFields(p,scope="avd"){
 if(!p)return '<p class="empty">Bitte zuerst eine Partei anlegen.</p>';
 const a=p.avd??{},attr=' data-party="'+p.id+'"',field=(k,label,type="number",extra="")=>'<label>'+label+'<input '+attr+' data-avd-field="'+k+'" type="'+type+'" '+extra+' value="'+val(a[k])+'"></label>',
 select=(k,label,options)=>'<label>'+label+'<select '+attr+' data-avd-field="'+k+'"><option value="">Bitte auswählen</option>'+options.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(a[k])===String(v)?"selected":"")+'>'+esc(l)+'</option>').join("")+'</select></label>',
 check=(k,label)=>'<label class="avd-check"><input type="checkbox" '+attr+' data-avd-field="'+k+'" '+(a[k]?"checked":"")+'> '+label+'</label>',
 parties=activeParties(state).filter(q=>q.id!==p.id).map(q=>[q.id,q.name]),
 months=FULL_MONTHS.map((m,i)=>[i,m]),statuses=[["direct","Unmittelbar berechtigt"],["indirect","Mittelbar berechtigt (Ehe-/Lebenspartner)"],["none","Nicht förderberechtigt"]],
 overrides=a.yearOverrides??[],couldBe=k=>a.status===k||overrides.some(o=>o.status===k);
 const overrideFields=()=>'<details class="avd-optional" '+(overrides.length?"open":"")+'><summary>Abweichende Jahresannahmen · '+overrides.length+(overrides.length===1?' Zeitraum':' Zeiträume')+'</summary><div class="avd-optional-body"><div class="group-header"><h3>Abweichende Jahresannahmen</h3><button class="small" data-avd-override-add="'+p.id+'" '+(overrides.length>=124?"disabled":"")+'>+ Zeitraum</button></div><p class="input-note">Optional: für bestimmte Kalenderjahre den Förderstatus und/oder das eigene zvE abweichend angeben. Leerer Förderstatus und leeres zvE behalten die obigen Grundannahmen. zvE wirkt nur bei gewählter Steuerberechnung. Zeiträume dürfen sich nicht überschneiden.</p>'+
 overrides.map((o,i)=>{
  const attrs=attr+' data-avd-override="'+i+'"',input=(k,l,extra)=>'<label>'+l+'<input '+attrs+' data-override-field="'+k+'" type="number" '+extra+' value="'+val(o[k])+'"></label>';
  return '<div class="record"><div class="record-top"><strong>Zeitraum '+(i+1)+'</strong><button class="icon-button" aria-label="Zeitraum entfernen" data-avd-override-remove="'+i+'"'+attr+'>×</button></div>'+
   input("from","Ab Jahr (inklusive)",'min="2027" max="2150" step="1"')+input("to","Bis Jahr (inklusive)",'min="2027" max="2150" step="1"')+
   '<label>Förderstatus<select '+attrs+' data-override-field="status"><option value="">Wie Grundannahme</option>'+statuses.map(([v,l])=>'<option value="'+v+'" '+(o.status===v?"selected":"")+'>'+esc(l)+'</option>').join("")+'</select></label>'+
   input("zve","Eigenes jährliches zvE (€), optional",'min="0" step="0.01" placeholder="Wie Grundannahme"')+'</div>';
 }).join("")+'</div></details>';
 if(!a.enabled)return '<p class="input-note">Optional: separates steuerlich gefördertes Altersvorsorgedepot ab 2027.</p><button class="primary" data-avd-toggle="'+p.id+'">+ Altersvorsorgedepot hinzufügen</button>';
 return '<div class="avd-fields"><button class="danger-outline" data-avd-toggle="'+p.id+'">AVD deaktivieren</button><p class="input-note">Ein neuer zertifizierter Vertrag je Person. Beträge in Euro und Cent, zusätzliche Sparbeiträge neben dem freien Depot.</p>'+
 monthField({id:scope+"-avd-start-"+p.id,label:"Sparbeginn",value:a.start,min:planStart(state),max:MAX,hint:null,attrs:attr+' data-avd-date="start"'})+dateSuggestionBox(p,"avd","start",{},scope,scope+"-avd-start-"+p.id,a.start)+'<p class="input-note">Ab 18 ist ein Planungsvorschlag, keine automatische Förderberechtigung. Sparphase bis zum Monat vor Rentenbeginn. <span data-avd-until="'+p.id+'">'+(Number.isInteger(p.retireDate)?'Letzter Sparmonat: '+esc(fmtFullMonth(p.retireDate-1))+'.':'Rentenmonat noch nicht festgelegt.')+'</span></p>'+
 field("monthly","Monatlicher Eigenbeitrag (€)","number",'min="0" max="6840" step="0.01" placeholder="Betrag"')+
 field("extra","Jährlicher Sonderbeitrag (€), optional","number",'min="0" max="6840" step="0.01"')+select("extraMonth","Monat des Sonderbeitrags (ohne Auswahl: Januar)",months)+
 select("status","Förderberechtigung (Grundannahme)",statuses)+
 '<p class="input-note">Wähle nur eine rechtlich bestehende Berechtigung nach §§ 10a, 79 EStG. Keine automatische Statusprüfung. Unter 120 € Eigenbeitrag pro Jahr keine direkte Zulage.</p>'+
 (couldBe("indirect")?select("partner","Direkt berechtigte Partnerpartei",parties):"")+
 (couldBe("direct")?check("bonus","Einsteigerbonus noch nie erhalten und bei Anspruch unter 25")+(p.birthDate%12===0?check("janBonus","Geburtstag nach dem 1. Januar (für Bonus im 25. Lebensjahr)"):""):"")+
 '<details class="avd-optional" '+(a.children?.length?"open":"")+'><summary>Kinderzulagen · '+(a.children?.length??0)+((a.children?.length??0)===1?' Kind':' Kinder')+'</summary><div class="avd-optional-body"><div class="group-header"><h3>Kinderzulagen</h3><button class="small" data-avd-child-add="'+p.id+'">+ Kind</button></div><p class="input-note">Nur rechtlich zugeordnete Kindergeldjahre; dieselbe Kennung pro Kind in allen Parteien verwenden.</p>'+
 (a.children??[]).map((c,i)=>'<div class="record"><div class="record-top"><strong>Kind</strong><button class="icon-button" data-avd-child-remove="'+i+'" aria-label="Kind entfernen"'+attr+'>×</button></div>'+[["id","Kennung","text"],["from","Anspruch ab (Jahr)","number"],["to","Anspruch bis (Jahr, inklusive)","number"]].map(([k,l,t])=>'<label>'+l+'<input type="'+t+'" '+attr+' data-avd-child="'+i+'" data-child-field="'+k+'" value="'+val(c[k])+'" '+(t==="number"?'min="2027" max="2150" step="1"':"")+'></label>').join("")+'</div>').join("")+'</div></details>'+
 select("taxMode","Günstigerprüfung (zusätzliche Einkommensteuerentlastung)",[["single","Einzelveranlagung"],["joint","Zusammenveranlagung"],["none","Nicht berechnen"]])+
 (a.taxMode==="joint"?select("taxPartner","Steuerpartner (gegenseitig auswählen)",parties):"")+
 (["single","joint"].includes(a.taxMode)?field("zve","Jährliches eigenes zu versteuerndes Einkommen vor AVD-Abzug (€), Grundannahme","number",'min="0" step="0.01"')+check("reinvest","Zusätzliche Steuerentlastung in freies Depot einzahlen"):"")+
 '<p class="input-note">Bei Zusammenveranlagung jeweils eigenes zvE angeben, nicht zweimal das gemeinsame Einkommen. Steuerentlastung nach Tarif, ohne Soli und Kirchensteuer. Ehepartnerzuordnung und Veranlagungsart gelten im gesamten Szenario.</p>'+overrideFields()+
 select("creditMonth","Angenommener Zuflussmonat der Förderung im Folgejahr (ohne Auswahl: Juni)",months)+
 field("fee","Jährliche Depotkosten (% des Bestands)","number",'min="0" max="100" step="0.01"')+
 '<h3>Auszahlung</h3><div class="computed"><span>Rentenbeginn</span><strong data-computed="'+scope+'" data-party="'+p.id+'">'+esc(retirementText(p))+'</strong></div><button class="text-button" data-edit-retirement="'+p.id+'">Rentenbeginn bearbeiten</button>'+
 check("early","Früherer gesetzlicher Altersrentenbeginn ist bestätigt (unter 65)")+
 field("endAge","Auszahlungsende im Alter (mindestens 85)","number",'min="85" max="120" step="1"')+'<p class="input-note" data-avd-end-text="'+p.id+'">'+esc(avdEndText(p))+'</p>'+avdEndQuick(p,scope)+
 field("payoutRate","Jährliche Rendite in der Auszahlungsphase (%)","number",'min="0" max="20" step="0.01"')+
 field("lump","Einmalige Kapitalauszahlung bei Rentenbeginn (%)","number",'min="0" max="30" step="0.01"')+
 '<p class="input-note">AVD-Auszahlungen sind brutto und gehen in den freien Topf über. Zulage und Steuerplus werden modellhaft im selben Monat des Folgejahres angesetzt. Geplante Entnahmen daraus werden wie bisher separat erfasst. Keine verbindliche Anbieter- oder Steuerprognose.</p></div>';
}
function updateAvdInput(el){
 const d=el.dataset,p=find(state.parties,d.party);if(!p?.avd)return;
 if(d.avdField){
  const k=d.avdField;
  p.avd[k]=el.type==="checkbox"?el.checked:el.value===""?null:["status","taxMode"].includes(k)?el.value:
   ["partner","taxPartner"].includes(k)?draftNumber(el.value,1,999999999,true):
   ["extraMonth","creditMonth"].includes(k)?draftNumber(el.value,0,11,true):
   k==="endAge"?draftNumber(el.value,0,120,true):draftMoney(el.value);
 }
 else if(d.overrideField){const o=p.avd.yearOverrides?.[Number(d.avdOverride)];if(o)o[d.overrideField]=el.value===""?null:d.overrideField==="status"?el.value:d.overrideField==="zve"?draftMoney(el.value):draftNumber(el.value,2027,2150,true)}
 else if(d.childField){const c=p.avd.children?.[Number(d.avdChild)];if(c)c[d.childField]=el.value===""?null:d.childField==="id"?el.value.slice(0,1000):draftNumber(el.value,2027,2150,true)}
 if(d.avdField==="endAge"){for(const el of document.querySelectorAll('[data-avd-end-text="'+p.id+'"]'))el.textContent=avdEndText(p);for(const b of document.querySelectorAll('[data-avd-end-age][data-party="'+p.id+'"]')){const selected=Number(b.dataset.avdEndAge)===p.avd.endAge;b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",String(selected))}}
 renderResults();
}

const isGoal=()=>state.mode==="goal";
let modeExpanded=false,goalCopyNotice=null;
function modeSelection(){
 const mode=state.mode,selected=mode==="goal"?"Von der Wunschrente":"Vom heutigen Vermögen";
 if(mode&&!modeExpanded)return '<section class="panel mode-panel mode-compact"><div><small>Berechnungsweg</small><strong>'+selected+'</strong></div><div class="action-row"><button type="button" class="text-button" data-resume-plan="1">Offene Angaben prüfen</button><button type="button" class="secondary" data-change-mode="1">Modus wechseln</button></div></section>';
 return '<section class="panel mode-panel"><div class="section-title"><h2>Wie möchtest du deine Rente planen?</h2>'+(mode?'<button class="text-button" data-change-mode="1">Schließen</button>':'')+'</div><div class="mode-grid"><button class="mode-choice" data-mode="forward" aria-pressed="'+(mode==="forward")+'"><strong>Vom heutigen Vermögen</strong><span>Kapital, Einzahlungen und Entnahmen vorwärts berechnen.</span></button><button class="mode-choice" data-mode="goal" aria-pressed="'+(mode==="goal")+'"><strong>Von der Wunschrente</strong><span>Zielrente auswählen und den Kapital- und Sparbedarf ermitteln.</span></button></div>'+(mode?'<p class="input-note">Beim Wechsel bleiben deine eingegebenen Angaben gespeichert. Im Wunschrentenmodus kommen automatische Zielentnahmen zu deinen manuellen Entnahmen hinzu.</p>':'')+'</section>';
}
function goalAmountFields(){
 const amount=state.goal?.amount;
 return '<p class="input-note">Gewünschte gemeinsame monatliche Bruttorente aller aktiven Parteien, in zukünftigen nominalen Euro (vor Steuern und Abgaben).</p><div class="goal-tiles">'+Array.from({length:12},(_,i)=>(i+1)*500).map(v=>'<button class="goal-tile'+(amount===v?' selected':'')+'" data-goal-amount="'+v+'" aria-pressed="'+(amount===v)+'">'+money(v)+'</button>').join("")+'</div><label>Eigener Wunschbetrag pro Monat (€)<input data-goal-field="amount" type="number" min="0.01" step="0.01" value="'+val(amount)+'" placeholder="Betrag eingeben"></label>';
}
function pensionField(p,scope){
 return '<div class="record"><h3>Bestehende Bruttorente</h3>'+partyInput(p,scope,"pensionGross","Monatliche Bruttoansprüche (€)","number",'min="0" step="0.01" placeholder="Auch 0 € möglich"')+'<p class="input-note">Summe gesetzlicher, betrieblicher und sonstiger externer Renten ab dem angegebenen Rentenbeginn. Das hier modellierte AVD und Entnahmen aus freiem Kapital nicht erneut eingeben. Wenn keine Ansprüche bekannt sind, 0 € bewusst eintragen.</p></div>';
}
function goalEndFields(scope){
 const p=mainParty(),g=state.goal??{},id=scope+"-goal-end";
 return '<div class="computed"><span>Zielbeginn (Rentenbeginn der Hauptpartei)</span><strong data-goal-start-text="1">'+esc(retirementText(p))+'</strong></div><div class="date-with-suggestions">'+monthField({id,label:"Zielende (inklusive)",value:g.end,min:planStart(state),max:MAX,attrs:'data-goal-date="end"'})+dateSuggestionBox(p,"goal","end",g,scope,id,g.end)+'</div><p class="input-note">Die Zielrente wird monatlich bis einschließlich dieses Monats geplant. Bei Auswahl eines Alters folgt das Datum dem Geburtsmonat.</p>';
}
function inflationField(){
 return '<label>Inflation p. a. (%) · optional<input type="number" min="-10" max="30" step="any" data-plan-field="inflation" value="'+val(state.inflation)+'" placeholder="Keine Annahme"></label><p class="input-note">Kaufkraft zum '+esc(baseLabel(state))+'; unveränderte nominale Ein- und Auszahlungen. 0 % ist möglich, negative Werte bedeuten Deflation (−10 bis 30 %).</p>';
}
function minimumHorizon(plan){
 if(plan.mode!=="goal"||!Number.isInteger(plan.goal?.end)||plan.goal.end<planStart(plan)||plan.goal.end>MAX)return null;
 const y=year(plan.goal.end);
 return !Number.isInteger(plan.horizon)||plan.horizon<y?y:null;
}
function horizonQuickMarkup(plan){
 const y=minimumHorizon(plan);
 return y===null?"":'<button type="button" class="date-quick" data-horizon-quick="'+y+'"><span>Bis zum Zielende rechnen</span><strong>'+y+'</strong></button><p class="input-note">Übernimmt dieses Jahr einmalig. Bei geändertem Zielende wird der Vorschlag neu angezeigt.</p>';
}
function planFields(){
 const y=year(state.goal?.end);
 return '<label>Jährliche Rendite (%)<input type="number" min="0" max="20" step="0.01" data-plan-field="rate" value="'+val(state.rate)+'" placeholder="Rendite eingeben"></label><label>Berechnung bis (Jahr)<select data-plan-field="horizon">'+opts(year(planStart(state)),2150,state.horizon)+'</select></label><div class="horizon-quick" data-horizon-suggestion>'+horizonQuickMarkup(state)+'</div>'+inflationField()+(isGoal()?'<p class="input-note" data-goal-horizon-hint>'+(y?"Mindestens bis "+y+" rechnen.":"Zielende wählen, um den Mindesthorizont zu sehen.")+'</p>':"");
}
function wizardSteps(scope){return scope==="start"&&isGoal()?[-1,0,1,2,3,4,5,6,7]:[0,1,2,3,4,5,6]}
function stepTitle(step){return step===-1?"Wunschrente":step===7?"Planungszeitraum":isGoal()&&step===5?"Weitere Auszahlungen":STEPS[step]}
function stepDescription(step){return step===-1?"Wähle die angestrebte monatliche Bruttorente.":step===7?"Lege die Dauer der gewünschten Versorgung und die Annahmen fest.":descriptions[step]}
function updateGoalAmount(value){
 (state.goal??={amount:null,end:null}).amount=value;
 for(const el of document.querySelectorAll('[data-goal-field="amount"]'))if(el!==document.activeElement)el.value=value??"";
 for(const b of document.querySelectorAll("[data-goal-amount]")){const selected=Number(b.dataset.goalAmount)===value;b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",String(selected))}
 renderResults();
}
function updatePlanField(field,value){
 if(field==="rate")state.rate=draftNumber(value,0,20);
 else if(field==="inflation")state.inflation=value!==""&&validInflation(Number(value))?Number(value):null;
 else {state.horizon=draftNumber(value,year(planStart(state)),2150,true);recomputeLinkedDates(state);refreshDateSuggestions();state.phases.forEach(updateRowInfo)}
 const el=$({rate:"rateExact",horizon:"horizon",inflation:"inflationExact"}[field]);if(el&&el!==document.activeElement)el.value=state[field]??"";
 for(const node of document.querySelectorAll('[data-plan-field="'+field+'"]'))if(node!==document.activeElement)node.value=state[field]??"";
 renderResults();
}
function stepContent(p,scope,step){
 if(step===-1)return goalAmountFields();
 if(step===7)return goalEndFields(scope)+planFields();
 if(step<3)return personalFields(p,scope,step)+(isGoal()&&step===2?pensionField(p,scope):"");
 if(step===3)return '<p class="input-note">Startkapital wird zum '+esc(baseLabel(state))+' in den gemeinsamen Topf eingebracht. Du kannst mehrere Bausteine erfassen oder diesen Schritt überspringen.</p>'+recordGroup(p,scope,"start");
 if(step===4)return recordGroup(p,scope,"in")+recordGroup(p,scope,"deposit");
 if(step===5)return (isGoal()?'<p class="input-note">Nur zusätzliche Auszahlungen neben der Wunschrente erfassen. Die Zielentnahmen werden automatisch berechnet und verändern diese manuellen Einträge nicht.</p>':"")+recordGroup(p,scope,"out")+recordGroup(p,scope,"payout");
 return avdFields(p,scope);
}
const descriptions=["Wie soll die Partei in der Planung heißen?","Wähle deinen Geburtsmonat und das Geburtsjahr.","Berechne den geplanten Renteneintritt.","Erfasse das bereits vorhandene Vermögen.","Lege regelmäßige und einmalige Einzahlungen fest.","Plane regelmäßige und einmalige Auszahlungen.","Optional: staatlich geförderte Altersvorsorge ab 2027."];
function wizardStepComplete(p,scope,step){
 if(step===-1)return validCashAmount(state.goal?.amount)&&state.goal.amount>0;
 if(step===0)return !!p?.name.trim();
 if(step===1)return Number.isInteger(p?.birthDate);
 if(step===2)return Number.isInteger(p?.retireDate)&&(!isGoal()||validCashAmount(p.pensionGross));
 if(step===7)return Number.isInteger(state.goal?.end)&&Number.isFinite(state.rate)&&Number.isInteger(state.horizon)&&state.horizon>=year(state.goal.end);
 return false; // optional payment modules have no mandatory completion state
}
function wizardHtml(p,scope,step){
 const title=scope==="start"?"Hauptpartei":p?.name||"Neue Partei",steps=wizardSteps(scope),index=Math.max(0,steps.indexOf(step));step=steps[index];
 return '<div class="wizard"><nav class="panel steps" aria-label="Formularschritte">'+steps.map((i,j)=>'<button class="step-button '+(wizardStepComplete(p,scope,i)?"done":"")+'" '+scopeAttr(scope,p)+' data-step="'+i+'" '+(i===step?'aria-current="step"':'')+' '+(i>0&&!p?.name.trim()?"disabled":"")+'><span class="step-num">'+(j+1)+'</span>'+stepTitle(i)+'</button>').join("")+'</nav><section class="panel wizard-form"><div class="form-heading"><p>'+esc(title)+'</p><h2 tabindex="-1">'+stepTitle(step)+'</h2><p>'+stepDescription(step)+'</p></div><div class="fields">'+stepContent(p,scope,step)+'</div><div class="wizard-footer"><button class="secondary" '+scopeAttr(scope,p)+' data-step="'+(steps[index-1]??step)+'" '+(index===0?"disabled":"")+'>Zurück</button><span class="step-progress">Schritt '+(index+1)+' von '+steps.length+'</span><button class="primary" '+scopeAttr(scope,p)+' data-next="'+step+'">'+(index===steps.length-1?(scope==="start"&&!isGoal()?"Weitere Parteien":"Zur Anzeige"):"Weiter")+'</button></div></section></div>';
}
function renderPartyCards(){
 $("partyCards").innerHTML=extras().map(p=>'<button class="party-card '+(p.id===currentExtra?"selected":"")+'" data-select-party="'+p.id+'"><span class="dot" style="background:'+p.color+'"></span><div><strong>'+esc(p.name||"Neue Partei")+'</strong><small>'+(p.active?"Aktiv":"Pausiert")+(p.year?" · Rente "+esc(retirementText(p)):"")+'</small></div></button>').join("");
}
function renderWizards(){
 $("startWizard").innerHTML=modeSelection()+(state.mode?wizardHtml(mainParty(),"start",startStep):"");
 renderPartyCards();
 const p=partyFor("extra");
 $("partyWizard").innerHTML=wizardHtml(p,"extra",extraStep)+(p?'<div style="max-width:1070px;display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="secondary" data-toggle-party="'+p.id+'">'+(p.active?"Partei pausieren":"Partei aktivieren")+'</button><button class="danger-outline" data-delete-party="'+p.id+'">Partei löschen</button></div>':"");
}
function renderDrawer(){
 const currentOpen=new Set(Array.from($("drawerContent").querySelectorAll("details[open]")).map(d=>d.dataset.detail));
 const first=!$("drawerContent").innerHTML;
 $("drawerContent").innerHTML='<details class="drawer-party" data-detail="assumptions" '+(currentOpen.has("assumptions")?"open":"")+'><summary>Berechnungsannahmen</summary><div class="drawer-inner">'+planFields()+'</div></details>'+(isGoal()?'<details class="drawer-party goal-drawer" data-detail="goal" '+(currentOpen.has("goal")?"open":"")+'><summary>Wunschrente und Zeitraum</summary><div class="drawer-inner">'+goalAmountFields()+goalEndFields("goal-drawer")+'</div></details>':"")+(state.parties.length?state.parties.map(p=>{
 const scope=String(p.id),sub=(id,title,body)=>'<details class="drawer-section" data-detail="'+p.id+'-'+id+'" '+(currentOpen.has(p.id+"-"+id)?"open":"")+'><summary>'+title+'</summary><div>'+body+'</div></details>';
 return '<details class="drawer-party" data-detail="p'+p.id+'" '+(currentOpen.has("p"+p.id)||(first&&p===mainParty())?"open":"")+'><summary><span class="dot" style="background:'+p.color+'"></span> <span data-party-label="'+p.id+'">'+esc(p.name||"Neue Partei")+'</span>'+(p.active?"":" (pausiert)")+'</summary><div class="drawer-inner">'+sub("person","Name, Alter und Renteneintritt",personalFields(p,scope,0)+personalFields(p,scope,1)+personalFields(p,scope,2)+(isGoal()?pensionField(p,scope):""))+sub("capital","Startkapital",recordGroup(p,scope,"start"))+sub("in","Einzahlungen",recordGroup(p,scope,"in")+recordGroup(p,scope,"deposit"))+sub("out","Auszahlungen",recordGroup(p,scope,"out")+recordGroup(p,scope,"payout"))+sub("avd","Altersvorsorgedepot",avdFields(p,scope))+(p===mainParty()?"":'<div class="party-actions"><button class="secondary" data-toggle-party="'+p.id+'">'+(p.active?"Partei pausieren":"Partei aktivieren")+'</button><button class="danger-outline" data-delete-party="'+p.id+'">Partei löschen</button></div>')+'</div></details>'
 }).join(""):'<p class="empty">Noch keine Parteien erfasst.</p><button class="primary" data-tab="start">Zur Erfassung</button>');
}
function plannedTotal(p,kind){
 const rs=state.phases.filter(q=>q.party===p.id&&q.type===kind&&valid(q,state)&&Number.isFinite(q.amount));
 return sum(rs.map(q=>(q.end-q.start+1)*q.amount));
}
function renderSummary(){
 const ps=activeParties(state);
 $("partySummary").innerHTML=ps.length?ps.map(p=>{
 const assets=state.assets.filter(a=>a.party===p.id&&Number.isFinite(a.amount)&&Number.isInteger(a.date)),capital=sum(assets.filter(a=>a.kind==="start").map(a=>a.amount)),one=sum(assets.filter(a=>a.kind==="deposit").map(a=>a.amount));
 return '<div class="summary-card"><h3><i class="dot" style="background:'+p.color+'"></i>'+esc(p.name)+'</h3><dl>'+[["Geburtsmonat",fmtFullMonth(p.birthDate)],["Alter",ageText(p)],["Renteneintritt",retirementText(p)],["Startkapital",money(capital)],["Einzahlungen geplant",money(one+plannedTotal(p,"in"))],["Auszahlungen geplant",money(plannedTotal(p,"out"))]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join("")+'</dl>'+(p===mainParty()?"":'<button class="danger-outline summary-delete" data-delete-party="'+p.id+'">Partei löschen</button>')+'</div>'
 }).join(""):'<p class="empty">Noch keine Familienpartei erfasst.</p>';
}
function planningTasks(plan,projection=null){
 const tasks=[],main=plan.parties[0],ps=activeParties(plan),goal=plan.mode==="goal",g=plan.goal??{},start=planStart(plan);
 const add=(key,title,detail,party=null,step=null,field=null)=>tasks.push({key,title,detail,party,step,field});
 if(!plan.mode){add("mode","Berechnungsweg wählen","Starte mit deiner Wunschrente oder deinem Vermögen.");return tasks}
 if(goal&&(!validCashAmount(g.amount)||g.amount<=0))add("goal","Wunschrente eintragen","Wähle einen Betrag in den Kacheln oder gib einen eigenen ein.",main?.id??null,-1);
 if(!main?.name.trim())add("main","Hauptpartei benennen","Gib der ersten Partei einen Namen.",main?.id??null,0);
 for(const p of plan.parties.slice(1))if(p.active&&!p.name.trim())add("party-"+p.id,"Weitere Partei benennen","Die unbenannte Partei wird derzeit nicht mitgerechnet.",p.id,0);
 if(main?.name.trim()&&!main.active&&(goal||!ps.length))add("parties","Hauptpartei aktivieren","Diese Partei ist pausiert und wird nicht mitgerechnet.",main.id,0);
 if(goal){
  if(main?.name.trim()&&(!Number.isInteger(main.retireDate)||main.retireDate<start||main.retireDate>MAX))add("retirement","Rentenbeginn festlegen","Die Wunschrente beginnt mit dem Renteneintritt der Hauptpartei.",main.id,2);
  for(const p of ps)if(!validCashAmount(p.pensionGross)||(p.pensionGross>0&&(!Number.isInteger(p.retireDate)||p.retireDate>MAX)))add("pension-"+p.id,"Rentenansprüche · "+p.name,"Monatliche Bruttoansprüche und Rentenmonat ergänzen. 0 € ist eine bewusste Angabe.",p.id,2);
  if(!Number.isInteger(g.end)||g.end<start||g.end>MAX||(Number.isInteger(main?.retireDate)&&g.end<main.retireDate))add("goalEnd","Zielende wählen","Lege fest, bis zu welchem Monat die Wunschrente laufen soll.",main?.id??null,7);
 }
 for(const p of ps){
  const a=plan.assets.filter(a=>a.party===p.id&&(!validCashAmount(a.amount)||!Number.isInteger(a.date)||a.date<start-1||a.date>MAX));
  const q=plan.phases.filter(q=>q.party===p.id&&(!validCashAmount(q.amount)||!valid(q,plan)));
  for(const [key,title,count,step] of [["capital","Startkapital",a.filter(a=>a.kind==="start").length,3],["in","Einzahlungen",a.filter(a=>a.kind!=="start").length+q.filter(q=>q.type==="in").length,4],["out","Auszahlungen",q.filter(q=>q.type==="out").length,5]])if(count)add(key+"-"+p.id,title+" · "+p.name,count+" unvollständige"+(count===1?"r Eintrag":" Einträge")+" – Betrag und Zeitraum prüfen oder entfernen.",p.id,step);
 }
 if(!Number.isFinite(plan.rate)||plan.rate<0||plan.rate>20)add("rate","Jährliche Rendite eingeben","Auch 0 % ist möglich.",null,null,"rate");
 if(!Number.isInteger(plan.horizon)||plan.horizon<year(start)||plan.horizon>2150||minimumHorizon(plan)!==null)add("horizon","Berechnungsende festlegen",goal&&Number.isInteger(g.end)?"Mindestens bis "+year(g.end)+" rechnen.":"Wähle das letzte Berechnungsjahr.",null,null,"horizon");
 const avdErrors=projection?.result?.avd?.errors??[];
 if(avdErrors.length)for(const p of ps.filter(p=>p.avd?.enabled)){
  const own=avdErrors.filter(msg=>msg.startsWith(p.name+":"));if(own.length||!avdErrors.some(msg=>ps.some(x=>msg.startsWith(x.name+":"))))add("avd-"+p.id,"Altersvorsorgedepot · "+p.name,own.length?own.join(" · "):"Förder- und Vertragsangaben prüfen.",p.id,6);
 }
 return tasks;
}
function taskButton(t,label="Bearbeiten"){
 return '<button type="button" class="secondary" data-fix-task="'+esc(t.key)+'">'+esc(label)+'</button>';
}
function renderPlanningGuide(projection){
 const box=$("planningGuide");if(!box)return;
 const tasks=planningTasks(state,projection);
 box.hidden=!tasks.length;if(box.hidden){box.innerHTML="";return}
 box.innerHTML='<div class="section-title"><div><h2>Deine nächsten Schritte</h2><p class="input-note">'+tasks.length+' offene '+(tasks.length===1?"Angabe":"Angaben")+' · unvollständige Bausteine werden nicht berücksichtigt.</p></div></div><ul class="task-list">'+tasks.map(t=>'<li><div><strong>'+esc(t.title)+'</strong><p>'+esc(t.detail)+'</p></div>'+taskButton(t)+'</li>').join("")+'</ul>';
}
function focusWizard(scope){
 const h=document.querySelector('#'+(scope==="start"?"startWizard":"partyWizard")+' .form-heading h2');
 if(h){h.focus({preventScroll:true});h.scrollIntoView({block:"start",behavior:"instant"})}
}
function openPlanningTask(t){
 if(!t){navigate("display");return}
 if(!state.mode){navigate("start");return}
 if(t.field){
  navigate("display");const input=$({rate:"rateExact",horizon:"horizon"}[t.field]);input?.focus();return
 }
 const extra=t.party!=null&&t.party!==mainParty()?.id;
 if(extra){currentExtra=t.party;extraStep=t.step??0;navigate("parties");focusWizard("extra")}
 else{startStep=t.step??0;navigate("start");focusWizard("start")}
}
function hasIncomplete(){
 const ids=new Set(activeParties(state).map(p=>p.id));return state.assets.some(a=>ids.has(a.party)&&(!Number.isInteger(a.date)||a.date<planStart(state)-1||!validCashAmount(a.amount)||a.date>MAX))||state.phases.some(a=>ids.has(a.party)&&(!valid(a,state)||!validCashAmount(a.amount)));
}
function renderAvd(result){
 const box=$("avdResults"),a=result?.avd;
 box.hidden=!a?.enabled;if(box.hidden){box.innerHTML="";return}
 const money=exactMoney;
 box.innerHTML='<h2>Altersvorsorgedepot · Förderung und Kapital</h2><p class="input-note">Brutto, nominal; Ansprüche pro Beitragsjahr und tatsächliche Modellzuflüsse getrennt. AVD-Guthaben ist bis zur Auszahlung gebunden.</p>'+
 [...a.errors,...a.warnings].map(v=>'<div class="status warn">'+esc(v)+'</div>').join("")+
 (a.errors.length?'<p class="input-note">AVD-Modell bis zur Korrektur aus der Gesamtrechnung ausgeschlossen.</p>':'<div class="summary-grid">'+a.accounts.map(c=>'<div class="summary-card"><h3>'+esc(c.name)+'</h3><dl>'+[["Eigenbeiträge",c.own],["Grundzulage (Anspruch)",c.base],["Kinderzulage (Anspruch)",c.child],["Einsteigerbonus (Anspruch)",c.bonus],["Zusätzliches Steuerplus (Anspruch)",c.earnedRefund],["Zulagen gutgeschrieben",c.grant],["Steuerplus erhalten",c.refund],["Wertzuwachs",c.growth],["Kosten",c.fees],["Kapital zum Rentenbeginn",c.payoutStart],["Erste monatliche Bruttoauszahlung",c.firstRegular],["Bruttoauszahlungen gesamt",c.payout],["AVD-Restkapital",c.balance]].map(([l,v])=>'<div><dt>'+l+'</dt><dd>'+money(v)+'</dd></div>').join("")+'</dl></div>').join("")+'</div>');
}
// A recommendation is an alternative, not a prefilled or recurring automatic
// decision. Always append it to an independent copy; never change the active plan.
function goalSuggestionPlan(plan,kind,g=calculateGoal(plan)){
 if(plan.mode!=="goal"||g.errors.length||!["capital","savings"].includes(kind))return null;
 const amount=kind==="capital"?g.capitalExtra:g.savingsExtra,main=plan.parties[0];
 if(!validCashAmount(amount)||amount<=0||!main)return null;
 const copy=clonePlan(plan);
 if(kind==="capital")copy.assets.push({id:nextId(copy.assets),party:main.id,kind:"deposit",name:"Zusatzkapital zur Wunschrente",amount,date:g.start,dateLinks:{date:"retirement:0"}});
 else copy.phases.push({id:nextId(copy.phases),party:main.id,type:"in",once:false,start:planStart(plan),end:g.start-1,amount,dateLinks:{end:"retirement:-1"}});
 // Re-run the actual production model using the new contribution. Refuse a
 // recommendation if the stored row cannot be represented or still leaves the gap.
 if(copy.assets.length>500||copy.phases.length>500)return null;
 const check=calculateGoal(copy,{skipMinimum:true});
 return !check.errors.length&&check.covered?copy:null;
}
function applyGoalSuggestion(kind){
 const fail=msg=>{if(typeof document!=="undefined"&&$("goalSuggestionStatus"))$("goalSuggestionStatus").textContent=msg;return false};
 if(workspace.scenarios.length>=30)return fail("Maximal 30 Szenarien möglich. Bitte einen Platz freigeben.");
 const {goal}=planProjection(state),plan=goal&&goalSuggestionPlan(state,kind,goal);
 if(!plan)return fail("Vorschlag konnte nicht sicher übernommen werden. Bitte Zahlungsströme und Berechnungsannahmen prüfen.");
 const label=kind==="capital"?"Zusatzkapital":"Zusatzsparrate",source=workspace.active,name=workspace.scenarios.find(s=>s.id===source).name;
 addScenario((name.slice(0,100-label.length-3)+" · "+label),plan);
 goalCopyNotice={source,copy:workspace.active,label};
 // Keep the new scenario's result visible; source scenario remains intact.
 if(typeof document!=="undefined")navigate("display");return true;
}
function goalSuggestionActions(g){
 if(g.covered)return "";
 if(workspace.scenarios.length>=30)return '<p class="input-note">Für eine neue Vergleichsplanung bitte zuerst einen Szenarioplatz freigeben (max. 30). <button class="text-button" data-tab="scenarios">Zu Szenarien</button></p>';
 const groups=[
  ["savings",g.savingsExtra,"Zusätzliche Sparrate","pro Monat bis "+fmtFullMonth(g.start-1),"Zusatzsparrate testen"],
  ["capital",g.capitalExtra,"Zusätzliches Kapital","einmalig im "+fmtFullMonth(g.start),"Zusatzkapital testen"]
 ].filter(([,v])=>validCashAmount(v)&&v>0);
 return groups.length?'<div class="goal-suggestion-actions"><h3>So lässt sich die Lücke im Modell schließen</h3><div class="recommendation-grid">'+groups.map(([kind,value,title,when,label])=>'<section class="recommendation-card"><div><h4>'+title+'</h4><strong>'+exactMoney(value)+'</strong><p>'+esc(when)+'</p></div><button class="primary" data-goal-suggestion="'+kind+'">'+label+'</button></section>').join("")+'</div><p class="input-note">Die Beträge sind Alternativen, nicht zu addieren. Jeder Test erstellt eine unabhängige Szenariokopie mit genau einem neuen Zahlungsstrom. Betrag ist fest; der übernommene Rententermin bleibt verknüpft. Deine ursprüngliche Planung bleibt unverändert.</p><p id="goalSuggestionStatus" role="status" class="input-note"></p></div>':'<p class="status warn">Kein sicher übernehmbarer zusätzlicher Betrag im Modellbereich ermittelt.</p>';
}
function renderGoal(g){
 const box=$("goalResults");box.hidden=!isGoal();if(box.hidden){box.innerHTML="";return}
 const heading='<div class="section-title"><div><h2>Deine Wunschrente</h2><p>Gemeinsame monatliche Bruttoversorgung · nominal</p></div><button class="text-button" data-goal-edit="1">Ziel bearbeiten</button></div>';
 if(!g||g.errors.length){box.innerHTML=heading+'<div class="status warn"><strong>Zielrechnung noch nicht vollständig</strong><details><summary>Alle Rechenhinweise anzeigen</summary><ul class="goal-error-list">'+(g?.errors??["Bitte Wunschrente und Berechnungsannahmen ergänzen."]).map(e=>'<li>'+esc(e)+'</li>').join("")+'</ul></details></div><p class="input-note">Nutze die nächsten Schritte oben. Die Vermögensgrafik zeigt vorerst nur bereits erfasste Zahlungsströme, keine Zielentnahmen.</p>';return}
 const first=g.rows[0],fmt=v=>v===null?"Nicht ermittelbar":money(v),maxGap=Math.max(...g.rows.map(r=>r.privateGap));
 const metrics=[["Wunschrente",state.goal.amount],["Bestehende Bruttorenten im ersten Zielmonat",first.pension],["Laufendes AVD im ersten Zielmonat",first.avdRegular],["Max. monatliche rechnerische Lücke nach Renten und AVD",maxGap]];
 box.innerHTML=heading+'<p class="input-note">'+esc(fmtFullMonth(g.start))+' bis '+esc(fmtFullMonth(g.end))+' · '+g.rows.length+' Monate</p>'+
 '<div class="status '+(g.covered?"":"warn")+'"><strong>'+(g.covered?"Ziel im gewählten Modell finanzierbar":"Finanzierungslücke im gewählten Modell")+'</strong><br>'+(g.covered?"Die Zielentnahmen und zusätzlich geplanten Entnahmen sind während des Zielzeitraums finanzierbar (keine Garantie).":"Nicht finanzierte Zielentnahmen gesamt: "+exactMoney(g.targetMissing)+" · Fehlbetrag einschließlich zusätzlicher Entnahmen: "+exactMoney(g.missing)+".")+'</div><div class="goal-overview">'+metrics.map(([label,value])=>'<div class="goal-stat"><small>'+label+'</small><strong>'+fmt(value)+'</strong></div>').join("")+'</div>'+
 (g.priorShortfall!==null?'<div class="status warn">Schon vor Zielbeginn besteht eine Unterdeckung (ab '+esc(fmtFullMonth(g.priorShortfall))+'). Diese wird durch eine Kapitalzahlung erst zum Renteneintritt nicht rückwirkend behoben.</div>':'')+
 goalSuggestionActions(g)+
 '<details class="goal-details"><summary>Rechenweg und weitere Kennzahlen</summary><dl>'+[["Freies Kapital vor erster Zielentnahme",money(g.capitalAvailable)],["Erforderliches freies Kapital vor erster Zielentnahme",fmt(g.requiredCapital)],["Zusätzliches Kapital zum Zielbeginn",g.capitalExtra===null?"Nicht ermittelbar":exactMoney(g.capitalExtra)],["Zusätzliche monatliche Sparrate",g.savingsExtra===null?"Nicht ermittelbar":exactMoney(g.savingsExtra)]].map(([l,v])=>'<div><dt>'+l+'</dt><dd>'+v+'</dd></div>').join("")+'</dl><p class="input-note">AVD-Auszahlungen erhöhen das freie Kapital genau einmal. Externe Renten decken einen Teil der Wunschrente, fließen aber nicht in das Depot. Zusätzliche manuelle Entnahmen sind enthalten. Die Zusatzsparrate beginnt im ersten Modellmonat und endet vor dem Rentenbeginn. Die Übersicht ist auf volle 100 € abgerundet, die erforderlichen Zusatzbeträge sind centgenau. Die Grafik enthält erfasste Zahlungsströme und Zielentnahmen, nicht den bloß vorgeschlagenen Mehrbedarf. Keine Finanzierungsgarantie.</p></details>';
}
function renderGoalCopyNotice(){
 const box=$("goalCopyNotice");if(!box)return;
 const n=goalCopyNotice,source=n&&workspace.scenarios.find(s=>s.id===n.source);
 box.hidden=!n||n.copy!==workspace.active||!source;if(box.hidden){box.innerHTML="";return}
 box.innerHTML='<strong>Du bearbeitest jetzt eine Vergleichskopie.</strong><p>Deine ursprüngliche Planung „'+esc(source.name)+'“ bleibt erhalten.</p><div class="action-row"><button class="secondary" data-return-scenario="'+source.id+'">Zur ursprünglichen Planung</button><button class="text-button" data-tab="scenarios">Szenarien vergleichen</button></div>';
}
function renderPurchasingPower(r,g){
 const box=$("purchasingPower");
 if(!box)return;
 box.hidden=!r||!validInflation(r.inflation);if(box.hidden){box.innerHTML="";return}
 const base=fmtFullMonth(r.baseMonth),real=(value,date)=>purchasingPower(value,date,r.baseMonth,r.inflation),endDate=r.monthly.at(-1).date;
 const card=(label,nominal,date)=>'<div class="summary-card"><small>'+esc(label)+'</small><small>'+esc(fmtFullMonth(date))+'</small><strong>'+money(real(nominal,date))+'</strong><span class="input-note">Nominal: '+money(nominal)+'</span></div>';
 box.innerHTML='<h2>Kaufkraft im Basiszeitpunkt</h2><p class="input-note">In Euro von '+esc(base)+' bei '+r.inflation.toLocaleString("de-DE")+' % angenommener jährlicher Preisänderung. Die tatsächliche Entwicklung kann abweichen. Nur die Darstellung wird umgerechnet; dein Rentenziel und alle Zahlungsströme bleiben nominal.</p><div class="summary-grid">'+card("Restkapital",r.b,endDate)+(g&&!g.errors.length?card("Wunschrente pro Monat · Beginn",state.goal.amount,g.start)+card("Wunschrente pro Monat · Ende",state.goal.amount,g.end):"")+'</div>';
}
function renderSensitivity(r,goal){
 const output=$("sensitivityResults");
 if(!output||tab!=="display")return;
 const bands=calculateSensitivity(state,r,goal);
 if(!bands.rows.length){output.innerHTML='<p class="'+(bands.error?"status warn":"input-note")+'">'+esc(bands.error??bands.message)+'</p>';return}
 const title={lower:"Untere Annahme",base:"Basisplanung",upper:"Obere Annahme"};
 const pct=n=>n.toLocaleString("de-DE",{maximumFractionDigits:4})+" %";
 const coverage=row=>!row.planned?"Keine Entnahmen geplant":row.firstShortfall===null?"100 %":(Math.min(99.9,Math.floor(row.paid/row.planned*1000)/10)).toLocaleString("de-DE",{maximumFractionDigits:1})+" %";
 output.innerHTML='<div class="summary-grid sensitivity-grid">'+bands.rows.map(row=>{
  const label=title[row.kind],values=[["Restkapital Ende "+bands.end,money(row.capital)],["Davon frei verfügbar",money(row.free)],["Deckung geplanter Entnahmen",coverage(row)],["Fehlbetrag aller Entnahmen",exactMoney(row.missing)],["Erste Unterdeckung",row.firstShortfall===null?"Keine im Modell":fmtFullMonth(row.firstShortfall)],...(row.goalCovered!==null?[["Finanzierung in Zielphase",row.goalCovered?"Im Modell finanzierbar":"Unterdeckung"],["Fehlbetrag Zielentnahmen",exactMoney(row.targetMissing)]]:[])];
  return '<section class="summary-card sensitivity-card '+(row.kind==="base"?"base":"")+'"><small>'+label+'</small><h3>'+pct(row.rate)+' p. a.</h3><dl>'+values.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl></section>';
 }).join("")+'</div>';
}
function updateSensitivity(el){
 const key=el.dataset.sensitivity;
 if(key!=="low"&&key!=="high")return;
 const value=el.value;
 if(el.validity?.badInput||(value!==""&&!validSensitivityRate(Number(value)))){el.reportValidity();el.value=state.sensitivity[key]??"";return}
 state.sensitivity[key]=value===""?null:Number(value);
 save();const p=planProjection(state);renderSensitivity(p.result,p.goal);
}
const projectionCache=new WeakMap();
function planProjection(plan){
 const key=JSON.stringify(plan),old=projectionCache.get(plan);
 if(old?.key===key)return old.value;
 const ready=Number.isFinite(plan.rate)&&plan.rate>=0&&plan.rate<=20&&Number.isInteger(plan.horizon)&&plan.horizon>=year(planStart(plan))&&plan.horizon<=2150&&activeParties(plan).length>0;
 const goal=plan.mode==="goal"?calculateGoal(plan):null;
 const r=ready?(goal&&!goal.errors.length?goal.base:calculate(plan)):null;
 if(r)r.goalIncomplete=!!goal?.errors.length;
 const value={ready,goal,result:r};projectionCache.set(plan,{key,value});return value;
}
function renderResults(){
 // Save every edit, but calculate charts only once their page is needed.
 if(tab==="scenarios"){result=null;save();renderScenarios();return}
 if(tab!=="display"&&tab!=="annual"){result=null;save();return}
 renderSummary();
 const projection=planProjection(state),{ready,goal}=projection;renderGoal(goal);renderPlanningGuide(projection);renderGoalCopyNotice();
 for(const el of document.querySelectorAll("[data-horizon-suggestion]"))el.innerHTML=horizonQuickMarkup(state);
 $("csv").disabled=!ready;
 $("annualEmpty").hidden=ready;
 $("annualNotice").hidden=!ready||!hasIncomplete();$("annualNotice").textContent="Unvollständige oder ungültige Einträge werden noch nicht berücksichtigt.";
 if(!ready){
  result=null;renderAvd(null);renderPurchasingPower(null,null);
  $("chartSubtitle").textContent="Vermögen zum Jahresende · nominal, vor Steuern";
  $("metrics").innerHTML=["Startkapital "+baseLabel(state),"Zusätzliche Einmalanlagen","Auszahlungen gesamt","Restkapital"].map((l,i)=>'<div class="metric '+(i===3?"primary":"")+'"><small>'+l+'</small><strong>–</strong></div>').join("");
  for(const id of ["legend","status","milestones","payments","yearHead","yearRows"])$(id).innerHTML="";
  const message="Bitte mindestens eine Partei, jährliche Rendite und Berechnungsende eingeben.";
  for(const id of ["chart","timeline","balance"])$(id).innerHTML='<p class="empty-state">'+message+'</p>';
  $("annualEmpty").innerHTML=message+' <button class="text-button" data-tab="display">Zur Anzeige</button>';
 }else{
  result=projection.result;renderAvd(result);renderPurchasingPower(result,goal);const annualNotes=[];if(hasIncomplete())annualNotes.push("Unvollständige Einträge wurden nicht berücksichtigt.");if(result.avd.errors.length)annualNotes.push("AVD ausgeschlossen: "+result.avd.errors.join(" · "));if(goal)annualNotes.push(goal.errors.length?"Wunschrente wegen fehlender Eingaben nicht enthalten.":"Wunschrenten-Zielentnahmen und erfasste Zahlungsströme enthalten; bloße Vorschläge nicht berücksichtigt.");$("annualNotice").hidden=!annualNotes.length;$("annualNotice").textContent=annualNotes.join(" · ");const {start,oneOff,totalOut,b,end}=result;
  $("metrics").innerHTML=[["Startkapital "+baseLabel(state),money(start)],["Zusätzliche Einmalanlagen",money(oneOff)],["Auszahlungen gesamt",money(totalOut)],["Restkapital Ende "+end,money(b)]].map(([l,v],i)=>'<div class="metric '+(i===3?"primary":"")+'"><small>'+l+'</small><strong>'+v+'</strong></div>').join("");
  renderCharts();
  if(goal?.errors.length)$("status").insertAdjacentHTML("afterbegin",'<div class="status warn">Zielentnahmen noch nicht berechnet.</div>');
  if(result.avd.errors.length)$("status").insertAdjacentHTML("afterbegin",'<div class="status warn">AVD nicht berechnet: Bitte Angaben korrigieren.</div>');
 }
 renderSensitivity(result,goal);save();if(tab==="scenarios")renderScenarios();
}
function renderAll(){recomputeLinkedDates(state);renderWizards();renderDrawer();renderResults()}
function updateBasics(){ if($("basisText"))$("basisText").textContent="Gemeinsamer Topf · Modellrechnung ab "+fmtFullMonth(planStart(state));if($("basisFootnote"))$("basisFootnote").textContent="Modellrechnung ab "+fmtFullMonth(planStart(state))+" mit monatlicher Verzinsung, konstanter effektiver Jahresrendite und Startkapital zum "+baseLabel(state)+". "; $("rateExact").value=state.rate??"";if($("inflationExact"))$("inflationExact").value=state.inflation??"";$("horizon").innerHTML=opts(year(planStart(state)),2150,state.horizon);if($("sensitivityLow"))$("sensitivityLow").value=state.sensitivity.low??"";if($("sensitivityHigh"))$("sensitivityHigh").value=state.sensitivity.high??"" }
function navigate(target,hash=true){
 closeMonthPicker(false);
 if(!["start","parties","display","annual","scenarios"].includes(target))target="start";tab=target;if(target!=="display")openDrawer(false);
 for(const key of ["start","parties","display","annual","scenarios"]){$("view-"+key).hidden=key!==target;}
 for(const b of $("nav").querySelectorAll("button")){if(b.dataset.tab===target)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")}
 if(target==="parties"&&currentExtra==null&&extras().length){currentExtra=extras()[0].id;extraStep=0}
 renderAll();if(hash&&location.hash!=="#"+target)history.pushState(null,"","#"+target);
 window.scrollTo({top:0,behavior:"instant"});
}
let drawerOpen=false;
function openDrawer(open){
 drawerOpen=!!open;$("analysisLayout").classList.toggle("open",drawerOpen);
 $("drawer").setAttribute("aria-hidden",String(!drawerOpen));
 if(drawerOpen){$("drawer").removeAttribute("inert");renderDrawer()}else $("drawer").setAttribute("inert","");
 $("toggleDrawer").setAttribute("aria-expanded",String(drawerOpen));
 $("toggleDrawer").setAttribute("aria-label",drawerOpen?"Schnellzugriff schließen":"Schnellzugriff öffnen");
}
function targetParty(d,create=false){return d.party?find(state.parties,d.party):partyFor(d.scope,create)}
function updatePartyInput(el){
 const d=el.dataset,p=targetParty(d,true);if(!p)return;
 if(d.partyField==="name"){p.name=el.value;for(const label of document.querySelectorAll('[data-party-label="'+p.id+'"]'))label.textContent=p.name||"Neue Partei";}
 else if(d.partyField==="pensionGross"){p.pensionGross=draftMoney(el.value)}
 else {p[d.partyField]=draftNumber(el.value,Number(el.min),Number(el.max),true);if(d.partyField==="age")p.ageRef=ageYear();}
 recomputeLinkedDates(state);
 for(const label of document.querySelectorAll("[data-computed]")){if(label.dataset.party===String(p.id)||label.dataset.computed===d.scope)label.textContent=retirementText(p)}
 for(const b of document.querySelectorAll('.step-button[data-scope="'+d.scope+'"]'))if(Number(b.dataset.step)>0)b.disabled=!p.name.trim();
 if(d.partyField!=="name"){refreshDateSuggestions(p);state.phases.filter(q=>q.party===p.id).forEach(updateRowInfo);for(const el of document.querySelectorAll('[data-avd-until="'+p.id+'"]'))el.textContent=Number.isInteger(p.retireDate)?"Letzter Sparmonat: "+fmtFullMonth(p.retireDate-1)+".":"Rentenmonat noch nicht festgelegt."; }
 renderPartyCards();renderResults();
}
function addRecord(d){
 const p=targetParty(d,true);if(!p)return;
 const kind=d.addRow,list=groups[kind].list,id=nextId(state[list]);
 if(list==="assets")state.assets.push({id,party:p.id,kind,name:"",date:kind==="start"?planStart(state)-1:null,amount:null});
 else state.phases.push({id,party:p.id,type:kind==="in"?"in":"out",once:kind==="payout",start:null,end:null,amount:null});
 renderAll();
 if(typeof document!=="undefined"){const fields=Array.from(document.querySelectorAll('[data-list="'+list+'"][data-row="'+id+'"][data-row-field="amount"]'));fields.find(el=>el.getClientRects().length&&!el.closest("[inert]"))?.focus()}
}
function updateRowInfo(q){for(const node of document.querySelectorAll('[data-row-info="'+q.id+'"]'))node.textContent=valid(q,state)&&Number.isFinite(q.amount)?(q.end-q.start+1)+" Monate · "+money((q.end-q.start+1)*q.amount)+" geplant":Number.isInteger(q.start)&&Number.isInteger(q.end)&&q.start>q.end?"Start liegt nach Ende – bitte Zeitraum korrigieren.":""}
function updateDate(el){
 const d=el.dataset,q=find(state[d.list],d.row);if(!q)return;const k=d.date,yk=k+"Year",mk=k+"Month";
 q[yk]=q[yk]??year(q[k]);q[mk]=q[mk]??mon(q[k]);q[d.part==="month"?mk:yk]=el.value===""?null:Number(el.value);
 q[k]=q[yk]===null||q[mk]===null?null:q[yk]*12+q[mk];setDateLink(q,k,null);recomputeLinkedDates(state);if(q.once){q.end=q.start;q.endYear=q.startYear;q.endMonth=q.startMonth;}
 if(d.list==="phases")updateRowInfo(q);renderResults();
}
function setStep(scope,step){const steps=wizardSteps(scope);step=Math.max(steps[0],Math.min(steps.at(-1),step));if(scope==="start")startStep=step;else extraStep=step;renderWizards();renderDrawer();renderResults();if(typeof document!=="undefined")focusWizard(scope)}
function allowStep(scope,to){if(scope==="start"&&isGoal()&&to>=0&&!(Number.isFinite(state.goal?.amount)&&state.goal.amount>0)){const field=document.querySelector('#startWizard [data-goal-field="amount"]');if(field){field.setCustomValidity("Bitte eine positive Wunschrente auswählen oder eingeben.");field.reportValidity();field.setCustomValidity("")}return false}const p=partyFor(scope);if(to>0&&!p?.name.trim()){const field=document.querySelector('[data-scope="'+scope+'"][data-party-field="name"]');if(field){field.setCustomValidity("Bitte einen Namen eingeben.");field.reportValidity();field.setCustomValidity("");}return false}return true}
function csvSafeHeader(value){const s=String(value);return /^[\s\u200b\ufeff]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s)?"'"+s:s}
function exportCSV(){if(!result)return;const {headers,rows}=annualTable(result),quote=v=>'"'+String(v).replace(/"/g,'""')+'"';const lines=[headers.map(csvSafeHeader),...rows.map(r=>[r[0],...r.slice(1).map(v=>Number(v).toFixed(2).replace(".",","))])];const blob=new Blob(["\ufeff"+lines.map(r=>r.map(quote).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="familienrente-flex-jahresuebersicht.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
// Use an in-app confirmation instead of native confirm(), which can be blocked in an embedded Site.
let pendingConfirm=null,priorFocus=null;
function showConfirm(title,message,action,label="Löschen"){
 priorFocus=document.activeElement;pendingConfirm=action;
 $("confirmTitle").textContent=title;$("confirmMessage").textContent=message;$("acceptConfirm").textContent=label;
 $("confirmOverlay").hidden=false;
 document.querySelector("header")?.setAttribute("inert","");document.querySelector("main")?.setAttribute("inert","");
 $("cancelConfirm").focus();
}
function closeConfirm(){
 const focus=priorFocus;pendingConfirm=null;priorFocus=null;
 $("confirmOverlay").hidden=true;
 document.querySelector("header")?.removeAttribute("inert");document.querySelector("main")?.removeAttribute("inert");
 if(focus?.isConnected)focus.focus();
}
function deleteExtraParty(id){
 const p=find(state.parties,id);
 if(!p||p===mainParty())return;
 id=p.id;
 state.parties=state.parties.filter(q=>q.id!==id);
 state.assets=state.assets.filter(q=>q.party!==id);
 state.phases=state.phases.filter(q=>q.party!==id);
 // Clear cross-party references before a new party can reuse the deleted ID.
 for(const q of state.parties)if(q.avd){
  if(Number(q.avd.partner)===id)q.avd.partner=null;
  if(Number(q.avd.taxPartner)===id)q.avd.taxPartner=null;
 }
 if(currentExtra===id){currentExtra=extras()[0]?.id??null;extraStep=0}
 renderAll();
}
function requestDeleteParty(id){
 const p=find(state.parties,id);if(!p||p===mainParty())return;
 const linked=state.parties.some(q=>q!==p&&q.avd&&(Number(q.avd.partner)===p.id||Number(q.avd.taxPartner)===p.id));
 showConfirm("Partei löschen?",'„'+(p.name||"Neue Partei")+'“ wird mit allen zugehörigen Kapitalbausteinen, Ein- und Auszahlungen aus der Planung entfernt.'+(linked?' Bestehende AVD-Partnerzuordnungen zu dieser Partei werden getrennt.':""),()=>deleteExtraParty(p.id));
}
// A single versioned workspace is saved atomically to the browser. The previous v1
// key is retained as a migration backup. Imports always append independent copies.
function clonePlan(p){return JSON.parse(JSON.stringify(p))}
function validateImportedPlan(p){
 const fail=msg=>{throw Error(msg)},obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),safeID=x=>Number.isSafeInteger(x)&&x>0&&x<1000000000;
 const opt=(x,predicate)=>x==null||predicate(x),month=x=>Number.isInteger(x)&&x>=1900*12&&x<=MAX,amount=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&Number.isSafeInteger(Math.round(x*100)),text=x=>typeof x==="string"&&x.length<=1000;
 const integer=x=>Number.isInteger(x)&&x>=0&&x<=2150, flag=x=>typeof x==="boolean";
 const rules=x=>obj(x)&&Object.entries(x).every(([k,v])=>["date","start","end"].includes(k)&&typeof v==="string"&&/^(retirement(-estimate)?:(0|-1)|birthday:(18|85|90|95):(0|-1)|duration:(11|59)|horizon)$/.test(v));
 if(!obj(p)||!["parties","assets","phases"].every(k=>Array.isArray(p[k])&&p[k].length<=500))fail("Ungültige Planstruktur.");
 if(!opt(p.baseMonth,x=>Number.isInteger(x)&&x>=START&&x<=MAX)||!opt(p.mode,x=>["forward","goal"].includes(x))||!opt(p.rate,x=>amount(x)&&x<=20)||!opt(p.inflation,validInflation)||!opt(p.horizon,x=>Number.isInteger(x)&&x>=2027&&x<=2150))fail("Ungültige Berechnungsannahmen.");
 if(p.sensitivity!=null&&(!obj(p.sensitivity)||!opt(p.sensitivity.low,validSensitivityRate)||!opt(p.sensitivity.high,validSensitivityRate)))fail("Ungültige Renditebandbreite.");
 if(p.goal!=null&&(!obj(p.goal)||!opt(p.goal.amount,amount)||!opt(p.goal.end,month)||!opt(p.goal.dateLinks,rules)))fail("Ungültige Wunschrente.");
 for(const key of ["parties","assets","phases"]){const ids=new Set();for(const x of p[key]){if(!obj(x)||!safeID(x.id)||ids.has(x.id))fail("Ungültige oder doppelte Kennung: "+key);ids.add(x.id)}}
 const ids=new Set(p.parties.map(x=>x.id));
 for(const x of p.parties){
  if(!opt(x.name,text)||!opt(x.active,flag)||!["birthDate","retireDate","manualDate"].every(k=>opt(x[k],month))||!["age","ageRef","retireAge","retireMonths","manualYear","year"].every(k=>opt(x[k],integer))||!opt(x.pensionGross,amount)||!opt(x.retireDateRule,v=>v==="age-next-month"))fail("Ungültige Partei.");
  if(x.avd!=null){const a=x.avd;if(!obj(a)||!["enabled","bonus","janBonus","early","reinvest"].every(k=>opt(a[k],flag))||!opt(a.start,month)||!opt(a.dateLinks,rules)||!["monthly","extra","fee","payoutRate","lump","zve"].every(k=>opt(a[k],amount))||!["extraMonth","creditMonth","endAge"].every(k=>opt(a[k],integer))||!["partner","taxPartner"].every(k=>opt(a[k],safeID))||!opt(a.status,v=>["direct","indirect","none"].includes(v))||!opt(a.taxMode,v=>["single","joint","none"].includes(v)))fail("Ungültige AVD-Daten.");
   if(a.yearOverrides!=null&&(!Array.isArray(a.yearOverrides)||a.yearOverrides.length>124||!a.yearOverrides.every(o=>obj(o)&&opt(o.from,v=>Number.isInteger(v)&&v>=2027&&v<=2150)&&opt(o.to,v=>Number.isInteger(v)&&v>=2027&&v<=2150)&&opt(o.status,v=>["direct","indirect","none"].includes(v))&&opt(o.zve,amount))))fail("Ungültige jährliche AVD-Annahmen.");
   if(a.children!=null&&(!Array.isArray(a.children)||a.children.length>500||!a.children.every(c=>obj(c)&&opt(c.id,text)&&opt(c.from,integer)&&opt(c.to,integer))))fail("Ungültige Kinderdaten.");
  }
 }
 for(const x of p.assets)if(!ids.has(x.party)||!opt(x.amount,amount)||!opt(x.date,month)||!opt(x.kind,v=>["start","deposit"].includes(v))||!opt(x.name,text)||!opt(x.dateLinks,rules))fail("Ungültiger Kapitalbaustein.");
 for(const x of p.phases)if(!ids.has(x.party)||!["in","out"].includes(x.type)||!opt(x.once,flag)||!opt(x.amount,amount)||!opt(x.start,month)||!opt(x.end,month)||!opt(x.dateLinks,rules)||(x.once&&(x.type!=="out"||x.start!==x.end)))fail("Ungültiger Zahlungsstrom.");
 return migrate(clonePlan(p));
}
function readWorkspace(json){
 const o=JSON.parse(json);
 if(o?.version!==2||!Array.isArray(o.scenarios)||!o.scenarios.length||o.scenarios.length>30)throw Error("Unbekanntes Sicherungsformat oder mehr als 30 Szenarien.");
 const ids=new Set(),scenarios=o.scenarios.map(x=>{
  if(!x||!Number.isSafeInteger(x.id)||x.id<1||x.id>=1000000000||ids.has(x.id)||typeof x.name!=="string"||!x.name.trim()||x.name.length>100)throw Error("Ungültige Szenariodaten.");
  ids.add(x.id);return {id:x.id,name:x.name,plan:validateImportedPlan(x.plan)};
 });
 if(!ids.has(o.active))throw Error("Aktives Szenario fehlt.");
 return {version:2,active:o.active,scenarios};
}
function importPlans(json){
 const parsed=JSON.parse(json),incoming=Array.isArray(parsed?.parties)&&parsed.version==null?[{name:"Importierte Planung",plan:validateImportedPlan(parsed)}]:readWorkspace(json).scenarios;
 if(workspace.scenarios.length+incoming.length>30)throw Error("Maximal 30 Szenarien. Vor dem Import andere Szenarien exportieren und löschen.");
 // Validate all entries before changing anything.
 for(const x of incoming){recomputeLinkedDates(x.plan);workspace.scenarios.push({id:nextId(workspace.scenarios),name:(x.name+" · Import").slice(0,100),plan:x.plan})}
 save();if(typeof document!=="undefined")renderScenarios();return incoming.length;
}
function addScenario(name,plan){
 if(workspace.scenarios.length>=30){$("scenarioNotice").textContent="Maximal 30 Szenarien möglich.";return}
 const id=nextId(workspace.scenarios);workspace.scenarios.push({id,name:name.slice(0,100),plan:clonePlan(plan)});switchScenario(id);
}
function switchScenario(id){
 const selected=workspace.scenarios.find(s=>s.id===id);if(!selected)return;
 workspace.scenarios.find(s=>s.id===workspace.active).plan=state;workspace.active=id;state=selected.plan;
 recomputeLinkedDates(state);modeExpanded=false;startStep=state.mode==="goal"&&!state.goal.amount?-1:0;extraStep=0;currentExtra=null;
 if(typeof document!=="undefined"){closeMonthPicker(false);openDrawer(false);updateBasics();renderAll()}else save();
}
function duplicateScenario(id){const x=workspace.scenarios.find(s=>s.id===id);if(x)addScenario(x.name+" · Kopie",x.plan)}
function requestDeleteScenario(id){
 const x=workspace.scenarios.find(s=>s.id===id);if(!x||workspace.scenarios.length<2)return;
 showConfirm("Szenario löschen?","„"+x.name+"“ wird gelöscht. Andere Szenarien bleiben unverändert.",()=>{
  if(workspace.active===id)switchScenario(workspace.scenarios.find(s=>s.id!==id).id);
  workspace.scenarios=workspace.scenarios.filter(s=>s.id!==id);save();renderScenarios();
 });
}
function downloadJSON(json,name){
 if(!json)return;
 const url=URL.createObjectURL(new Blob([json],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function downloadPlans(){workspace.scenarios.find(s=>s.id===workspace.active).plan=state;downloadJSON(JSON.stringify(workspace,null,2),"familienrente-flex-sicherung.json")}
function scenarioMetrics(plan){
 if(!Number.isFinite(plan.rate)||!Number.isInteger(plan.horizon)||plan.horizon<year(planStart(plan))||!activeParties(plan).length)return null;
 const ids=new Set(activeParties(plan).map(p=>p.id));
 if(plan.assets.some(a=>ids.has(a.party)&&(!validCashAmount(a.amount)||!Number.isInteger(a.date)||a.date<planStart(plan)-1||a.date>MAX))||plan.phases.some(a=>ids.has(a.party)&&(!valid(a,plan)||!validCashAmount(a.amount))))return null;
 const {goal:g,result:r}=planProjection(plan);if(g?.errors.length||!r||r.avd.errors.length)return null;
 return {capital:r.b,realCapital:purchasingPower(r.b,r.monthly.at(-1).date,r.baseMonth,r.inflation),missing:r.missing,savings:g?.savingsExtra??null};
}
function renderScenarios(){
 const box=$("scenarioList");if(!box)return;
 $("scenarioRecovery").hidden=!storageWarning;$("scenarioRecoveryMessage").textContent=storageWarning;
 $("activeScenario").textContent=workspace.scenarios.find(s=>s.id===workspace.active).name;
 box.innerHTML=workspace.scenarios.map(sc=>{
  const active=sc.id===workspace.active,r=scenarioMetrics(sc.plan),fmt=v=>v==null?"–":money(v);
  return '<section class="summary-card scenario-card ' +(active?"active-scenario":"")+'"><label>Szenarioname<input maxlength="100" data-scenario-name="'+sc.id+'" value="'+esc(sc.name)+'"></label><p class="input-note">'+(active?"Aktiv · ":"")+fmtFullMonth(planStart(sc.plan))+' bis '+(sc.plan.horizon??"offen")+' · '+(sc.plan.rate==null?"Rendite offen":sc.plan.rate+" % Rendite")+' · '+(sc.plan.mode==="goal"?"Wunschrente":"Vermögensplanung")+' · '+(validInflation(sc.plan.inflation)?sc.plan.inflation.toLocaleString("de-DE")+" % Inflation":"Inflation offen")+'</p><dl>'+[["Restkapital nominal",r?.capital],...(validInflation(sc.plan.inflation)?[["Restkapital in Euro von "+baseLabel(sc.plan),r?.realCapital]]:[]),["Nicht finanzierte Entnahmen",r?.missing],["Zusatzsparrate mtl. (Wunschrente)",r?.savings]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+fmt(v)+'</dd></div>').join("")+'</dl>'+(!r?'<p class="input-note">Noch nicht vollständig berechenbar.</p>':'')+'<div class="scenario-actions"><button class="primary" data-scenario-switch="'+sc.id+'" '+(active?"disabled":"")+'>Aktivieren</button><button class="secondary" data-open-scenario="'+sc.id+'">Plan bearbeiten</button><button class="secondary" data-scenario-duplicate="'+sc.id+'">Duplizieren</button><button class="danger-outline" data-scenario-delete="'+sc.id+'" '+(workspace.scenarios.length<2?"disabled":"")+'>Löschen</button></div></section>'
 }).join("");
}
function init(){
 if(typeof ResizeObserver!=="undefined"){
  const chartObserver=new ResizeObserver(()=>{const width=$("chart").clientWidth;if(result&&tab==="display"&&width>0&&Math.abs(width-lastCapitalWidth)>2)renderCapitalChart(result)});
  chartObserver.observe($("chart"));
 }else window.addEventListener("resize",()=>{if(result&&tab==="display")renderCapitalChart(result)});
 $("importFile").addEventListener("change",async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;try{if(f.size>5000000)throw Error("Datei ist größer als 5 MB.");const count=importPlans(await f.text());$("scenarioNotice").textContent=count+" Szenario(s) importiert. Vorhandene Pläne bleiben erhalten."}catch(err){$("scenarioNotice").textContent="Import abgelehnt: "+err.message}});
 updateBasics();navigate(location.hash.slice(1)||"start",false);window.addEventListener("popstate",()=>navigate(location.hash.slice(1)||"start",false));window.addEventListener("resize",()=>{if(monthContext)positionMonthPopup()});
 document.addEventListener("input",e=>{const el=e.target,d=el.dataset;if(d.goalField==="amount"){updateGoalAmount(draftMoney(el.value))}else if(d.planField==="rate"||el.id==="rateExact"){updatePlanField("rate",el.value)}else if(d.planField==="inflation"||el.id==="inflationExact"){updatePlanField("inflation",el.value)}else if(d.avdField||d.childField||d.overrideField){updateAvdInput(el)}else if(d.partyField){updatePartyInput(el)}else if(d.rowField){const q=find(state[d.list],d.row);if(!q)return;q[d.rowField]=d.rowField==="amount"?draftMoney(el.value):el.value;if(d.list==="phases")updateRowInfo(q);renderResults()}});
 document.addEventListener("change",e=>{const el=e.target,d=el.dataset;if(d.sensitivity){updateSensitivity(el);return}if(d.scenarioName){const sc=workspace.scenarios.find(x=>x.id===Number(d.scenarioName));if(sc){sc.name=el.value.trim().slice(0,100)||"Unbenannte Planung";save()}return}if(d.goalField==="amount"){el.value=state.goal.amount??""}else if(d.planField==="horizon"||el.id==="horizon"){updatePlanField("horizon",el.value)}else if(d.avdField||d.childField||d.overrideField){updateAvdInput(el);if(el.tagName==="SELECT"||el.type==="checkbox")renderAll();else if(el.type==="number"&&el.value!==""&&!el.checkValidity())el.reportValidity()}else if(el.id==="monthYear"&&monthContext){monthContext.year=Number(el.value);renderMonthPopup()}else if(d.date)updateDate(el);else if(el.id==="rateExact"||d.planField==="rate")el.value=state.rate??"";else if(el.id==="inflationExact"||d.planField==="inflation"){if(el.value!==""&&!validInflation(Number(el.value)))el.reportValidity();el.value=state.inflation??"";}else if(d.partyField){const p=targetParty(d);if(p&&d.partyField!=="name")el.value=p[d.partyField]??""}else if(d.rowField&&d.rowField==="amount"){const q=find(state[d.list],d.row);if(q)el.value=q.amount??""}});
 document.addEventListener("click",e=>{
  if(e.target.id==="monthOverlay"){closeMonthPicker();return}
  const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.scenarioSwitch){switchScenario(Number(d.scenarioSwitch));return}
  if(d.scenarioDuplicate){duplicateScenario(Number(d.scenarioDuplicate));return}
  if(d.scenarioDelete){requestDeleteScenario(Number(d.scenarioDelete));return}
  if(b.id==="newScenario"){const previous=workspace.active;addScenario("Neue Planung",blank());if(workspace.active!==previous)navigate("start");return}
  if(b.id==="exportPlans"){downloadPlans();return}
  if(b.id==="importPlans"){ $("importFile").click();return}
  if(b.id==="exportRecovery"){try{downloadJSON(localStorage.getItem(WORKSPACE_KEY)||localStorage.getItem(KEY),"familienrente-rettung.json")}catch{$("scenarioNotice").textContent="Originaldaten sind derzeit nicht lesbar."}return}
  if(b.id==="recoverStorage"){showConfirm("Lokale Speicherung wieder aktivieren?","Nur fortfahren, wenn du die Originaldaten gesichert hast. Die nicht lesbaren Daten im neuen Speicherformat werden durch die aktuelle Planung ersetzt.",()=>{storageWarning="";save();renderScenarios()},"Speicherung aktivieren");return}
  if(d.changeMode){modeExpanded=!modeExpanded;renderWizards();document.querySelector('[data-change-mode]')?.focus();return}
  if(d.mode){if(state.mode!==d.mode){state.mode=d.mode;startStep=isGoal()?-1:0}modeExpanded=false;renderAll();focusWizard("start");return}
  if(d.resumePlan){openPlanningTask(planningTasks(state)[0]);return}
  if(d.fixTask){const task=planningTasks(state,planProjection(state)).find(t=>t.key===d.fixTask);if(task)openPlanningTask(task);return}
  if(d.goalEdit){startStep=-1;navigate("start");focusWizard("start");return}
  if(d.editRetirement){openPlanningTask({party:Number(d.editRetirement),step:2});return}
  if(d.horizonQuick){const y=minimumHorizon(state);if(y===Number(d.horizonQuick)){updatePlanField("horizon",String(y));const visible=Array.from(document.querySelectorAll('[data-plan-field="horizon"],#horizon')).find(x=>x.getClientRects().length);visible?.focus()}return}
  if(d.returnScenario){switchScenario(Number(d.returnScenario));navigate("display");return}
  if(d.openScenario){switchScenario(Number(d.openScenario));navigate("start");return}
  if(d.goalAmount){updateGoalAmount(Number(d.goalAmount));return}
  if(d.goalSuggestion){applyGoalSuggestion(d.goalSuggestion);return}
  if(d.unlinkMonth){unlinkMonth(d.unlinkMonth);return}
  if(d.quickMonth!==undefined){chooseQuickMonth(d);return}
  if(d.regularAge){const p=targetParty(d),r=regularRetirement(p);if(r){p.retireAge=r.years;p.retireMonths=r.months;updateYear(p);renderAll()}return}
  if(d.avdEndAge){const p=targetParty(d);if(p?.avd){p.avd.endAge=Number(d.avdEndAge);renderAll()}return}
  if(d.monthPicker){openMonthPicker(b);return}
  if(b.id==="monthPrev"&&monthContext){monthContext.year--;renderMonthPopup();return}
  if(b.id==="monthNext"&&monthContext){monthContext.year++;renderMonthPopup();return}
  if(d.pickMonth!==undefined&&monthContext){applyMonth(monthContext.year*12+Number(d.pickMonth));return}
  if(b.id==="clearMonth"){applyMonth(null);return}
  if(b.id==="closeMonth"){closeMonthPicker();return}
  if(d.tab){navigate(d.tab);return}
  if(b.id==="toggleDrawer"){openDrawer(!drawerOpen);return}if(b.id==="closeDrawer"){openDrawer(false);return}
  if(b.id==="newParty"){if(!mainParty()?.name.trim()){navigate("start");return}currentExtra=null;extraStep=0;renderWizards();return}
  if(d.selectParty){currentExtra=Number(d.selectParty);extraStep=0;renderWizards();return}
  if(d.next!==undefined){const i=Number(d.next),scope=d.scope,steps=wizardSteps(scope),next=steps[steps.indexOf(i)+1];if(!allowStep(scope,next??i+1))return;if(next!==undefined)setStep(scope,next);else navigate(scope==="start"&&!isGoal()?"parties":"display");return}
  if(d.step!==undefined){const i=Number(d.step);if(allowStep(d.scope,i))setStep(d.scope,i);return}
  if(d.avdToggle){const p=find(state.parties,d.avdToggle);if(p){p.avd??={children:[]};p.avd.enabled=!p.avd.enabled;renderAll()}return}
  if(d.avdOverrideAdd){const p=find(state.parties,d.avdOverrideAdd);if(p?.avd&&(p.avd.yearOverrides?.length??0)<124){(p.avd.yearOverrides??=[]).push({from:null,to:null,status:null,zve:null});renderAll()}return}
  if(d.avdOverrideRemove!==undefined){const p=find(state.parties,d.party);if(p?.avd){p.avd.yearOverrides.splice(Number(d.avdOverrideRemove),1);renderAll()}return}
  if(d.avdChildAdd){const p=find(state.parties,d.avdChildAdd);if(p?.avd){(p.avd.children??=[]).push({id:"",from:null,to:null});renderAll()}return}
  if(d.avdChildRemove!==undefined){const p=find(state.parties,d.party);if(p?.avd){p.avd.children.splice(Number(d.avdChildRemove),1);renderAll()}return}
  if(d.addRow){addRecord(d);return}if(d.removeRow){state[d.list]=state[d.list].filter(r=>r.id!==Number(d.removeRow));renderAll();return}
  if(d.toggleParty){const p=find(state.parties,d.toggleParty);if(p)p.active=!p.active;renderAll();return}
  if(d.deleteParty){requestDeleteParty(Number(d.deleteParty));return}
  if(b.id==="cancelConfirm"){closeConfirm();return}
  if(b.id==="acceptConfirm"){const action=pendingConfirm;closeConfirm();if(action)action();return}
  if(b.id==="reset"){showConfirm("Planung zurücksetzen?","Alle Eingaben des aktiven Szenarios löschen und mit einer leeren Planung beginnen? Andere Szenarien bleiben erhalten.",()=>{state=blank();modeExpanded=false;goalCopyNotice=null;startStep=extraStep=0;currentExtra=null;updateBasics();openDrawer(false);navigate("start")},"Zurücksetzen");return}
  if(b.id==="csv")exportCSV()
 });
 document.addEventListener("keydown",e=>{
  if(!$("confirmOverlay").hidden){
   if(e.key==="Escape"){e.preventDefault();closeConfirm()}
   else if(e.key==="Tab"){e.preventDefault();(document.activeElement===$("cancelConfirm")?$("acceptConfirm"):$("cancelConfirm")).focus()}
   return
  }
  if(monthContext){
   if(e.key==="Escape"){e.preventDefault();closeMonthPicker();return}
   if(e.key==="Tab"){
    const focusable=Array.from($("monthPopup").querySelectorAll("button:not(:disabled):not([hidden]),select:not(:disabled)"));
    const first=focusable[0],last=focusable[focusable.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
   }
   return
  }
  if(e.key==="Escape"&&drawerOpen)openDrawer(false)
 });
}
if(typeof document!=="undefined")init();
