const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const ctx=vm.createContext({localStorage:{getItem:()=>null}});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../app.js"),"utf8"),ctx);
const run=code=>JSON.parse(JSON.stringify(vm.runInContext(code,ctx)));
vm.runInContext("state=blank(START)",ctx);
const m=(year,month)=>year*12+month-1;
const suggested=(p,kind,key,row={},today=m(2027,1),horizon=null)=>run("dateSuggestions("+[p,kind,key,row,today,horizon].map(JSON.stringify).join(",")+")");
const map=a=>Object.fromEntries(a.map(({label,date})=>[label,date]));
test("regular retirement cohorts, birth-month and calendar rollover",()=>{
 for(const [y,years,months] of [[1946,65,0],[1947,65,1],[1958,66,0],[1959,66,2],[1960,66,4],[1963,66,10],[1964,67,0],[2020,67,0]]){
  const r=run("regularRetirement({birthDate:"+m(y,12)+"})");
  assert.deepEqual(r,{years,months,ageDate:m(y,12)+years*12+months,start:m(y,12)+years*12+months+1});
 }
 assert.equal(run("regularRetirement({birthDate:null})"),null);
});
test("child 18th birthday, prior month for end of contribution, AVD starts at 18",()=>{
 const p={birthDate:m(2020,3),retireAge:67};
 assert.equal(map(suggested(p,"in","end"))["Bis vor dem 18. Geburtstag"],m(2038,2));
 assert.equal(map(suggested(p,"in","start"))["Ab 18. Geburtstag"],m(2038,3));
 assert.equal(map(suggested(p,"avd","start"))["Ab 18. Geburtstag"],m(2038,3));
 assert.equal(suggested(p,"avd","start").some(s=>s.date===m(2027,1)),false);
});
test("adult AVD and retirement selection reflect actual selected date instead of standard age",()=>{
 const p={birthDate:m(1990,10),retireAge:65,retireMonths:3,manualDate:m(2056,12)};
 assert.equal(map(suggested(p,"out","start")).Rentenbeginn,m(2056,12));
 assert.equal(map(suggested(p,"in","end"))["Bis vor Rentenbeginn"],m(2056,11));
 assert.equal(map(suggested(p,"avd","start"))["Ab diesem Monat"],m(2027,1));
 assert.equal(map(suggested(p,"out","end"))["Bis zum 90. Geburtstag"],m(2080,10));
 assert.equal(suggested(p,"avd","start",{},m(2057,1)).length,0);
});
test("unknown chosen retirement date clearly uses optional estimated standard retirement",()=>{
 const p={birthDate:m(1990,10)};
 assert.equal(map(suggested(p,"out","start"))["Regelrente (geschätzt)"],m(2057,11));
 assert.ok(!suggested({},"out","start").some(x=>x.label.includes("Rente")));
});
test("inclusive 12-month and 5-year duration, horizon, invalid ranges, no duplicate dates",()=>{
 const p={birthDate:m(2020,1),retireAge:67},row={start:m(2030,7)};
 const a=suggested(p,"in","end",row,m(2027,1),2040);
 assert.equal(map(a)["12 Monate"],m(2031,6));assert.equal(map(a)["5 Jahre"],m(2035,6));assert.equal(map(a)["Bis Berechnungsende"],m(2040,12));
 assert.ok(a.every(x=>x.date>=row.start));
 assert.ok(suggested(p,"in","start",{end:m(2030,1)},m(2027,1)).every(x=>x.date<=m(2030,1)));
 assert.ok(suggested(p,"out","end",{start:m(2110,1)}).every(x=>x.date>=m(2110,1)));
 const all=suggested(p,"in","start",{},m(2038,1));assert.equal(new Set(all.map(x=>x.date)).size,all.length);
});
test("suggestions do not mutate saved dates and work with one-off flows",()=>{
 const p={birthDate:m(2000,1),retireAge:67},r={start:null,end:null,once:true};
 assert.equal(suggested(p,"payout","start",r)[0].date,m(2067,1));
 assert.deepEqual(r,{start:null,end:null,once:true});
 assert.equal(suggested(p,"deposit","date",{},m(2027,1))[0].date,m(2027,1));
});
test("selection writes correct party, one-off dates synchronized, other plans unchanged",()=>{
 vm.runInContext("state=blank(START);state.parties=[{id:1,name:'A',birthDate:"+m(1990,2)+",retireAge:67,avd:{},active:true},{id:2,name:'B',birthDate:"+m(2020,3)+",active:true,avd:{}}];state.phases=[{id:1,party:2,start:null,end:null,once:true},{id:2,party:1,start:null,end:null,once:false}];state.assets=[{id:1,party:1,date:null}];",ctx);
 vm.runInContext("setMonthValue({list:'phases',row:'1',date:'start'},"+m(2038,3)+");setMonthValue({party:'2',avdDate:'start'},"+m(2038,3)+");setMonthValue({list:'assets',row:'1',date:'date'},"+m(2027,1)+");",ctx);
 const s=run("state");
 assert.equal(s.phases[0].start,m(2038,3));assert.equal(s.phases[0].end,m(2038,3));assert.equal(s.phases[1].start,null);
 assert.equal(s.parties[1].avd.start,m(2038,3));assert.equal(s.parties[0].avd.start,undefined);
 assert.equal(s.assets[0].date,m(2027,1));
});
test("correct rendered quick suggestions, no existing field prefills",()=>{
 const s=run("dateField({id:9,party:2,start:null,end:null},'end','Bis','phases','extra','in')");
 assert.match(s,/Bis vor dem 18\. Geburtstag/);assert.match(s,/Februar 2038/);assert.match(s,/Monat und Jahr auswählen/);
 assert.match(s,/data-month-target="extra-phases-9-end"/);
});
