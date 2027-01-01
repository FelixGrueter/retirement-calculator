const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const ctx=vm.createContext({localStorage:{getItem:()=>null}});
for(const file of ["engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),ctx);
const raw=code=>vm.runInContext(code,ctx),run=code=>JSON.parse(JSON.stringify(raw(code)));
const m=(y,month)=>y*12+month-1;
function seed(){raw(`state=blank(START);state.rate=0;state.horizon=2100;state.parties=[{id:1,name:"A",active:true,birthDate:${m(1980,3)},retireAge:67,avd:{}},{id:2,name:"B",active:true,birthDate:${m(2020,4)},retireAge:67,avd:{}}];state.phases=[{id:1,party:1,type:"in",start:START,end:null,amount:100},{id:2,party:1,type:"out",start:null,end:null,amount:50},{id:3,party:1,type:"out",start:${m(2047,3)},end:${m(2050,1)},amount:10},{id:4,party:2,type:"out",once:true,start:null,end:null,amount:1}];state.assets=[{id:1,party:1,kind:"deposit",date:null,amount:500}];recomputeLinkedDates(state)`)}
const select=(list,row,date,value,rule)=>raw(`setMonthValue(${JSON.stringify({list,row:String(row),date})},${value},${JSON.stringify(rule)})`);
test("retirement-linked savings end, withdrawals and deposits follow subsequent age changes; manual dates fixed",()=>{
 seed();select("phases",1,"end",m(2047,2),"retirement:-1");select("phases",2,"start",m(2047,3),"retirement:0");select("phases",2,"end",m(2048,2),"duration:11");select("assets",1,"date",m(2047,3),"retirement:0");
 raw("state.parties[0].retireAge=65;recomputeLinkedDates(state)");
 const s=run("state");assert.equal(s.phases[0].end,m(2045,2));assert.equal(s.phases[1].start,m(2045,3));assert.equal(s.phases[1].end,m(2046,2));assert.equal(s.phases[2].start,m(2047,3));assert.equal(s.assets[0].date,m(2045,3));
});
test("manual picker, even same month, removes link and fixes value",()=>{
 seed();select("phases",1,"end",m(2047,2),"retirement:-1");select("phases",1,"end",m(2047,2),null);raw("state.parties[0].retireAge=65;recomputeLinkedDates(state)");
 assert.equal(run("state.phases[0].end"),m(2047,2));assert.equal(raw("state.phases[0].dateLinks"),undefined);
});
test("manual retirement date has priority and dependent dates follow the effective date",()=>{
 seed();select("phases",2,"start",m(2047,3),"retirement:0");raw(`setMonthValue({party:"1",partyDate:"manualDate"},${m(2049,8)});state.parties[0].retireAge=64;recomputeLinkedDates(state)`);
 assert.equal(run("state.phases[1].start"),m(2049,8));assert.equal(run("state.parties[0].manualDate"),m(2049,8));
 raw("setMonthValue({party:'1',partyDate:'manualDate'},null)");assert.equal(run("state.phases[1].start"),m(2044,3));
});
test("regular date selection does not freeze age; next-month convention follows desired age",()=>{
 seed();raw(`setMonthValue({party:"1",partyDate:"manualDate"},${m(2047,4)},"regular-start")`);select("phases",2,"start",m(2047,4),"retirement:0");
 raw("state.parties[0].retireAge=65;recomputeLinkedDates(state)");
 assert.equal(run("state.parties[0].retireDate"),m(2045,4));assert.equal(run("state.phases[1].start"),m(2045,4));assert.equal(run("state.parties[0].manualDate"),null);
});
test("birthday, end horizon, once and AVD links are independent of unrelated retirement changes",()=>{
 seed();select("phases",4,"start",m(2087,4),"retirement:0");raw(`setMonthValue({party:"2",avdDate:"start"},${m(2038,4)},"birthday:18:0")`);select("phases",2,"end",m(2100,12),"horizon");
 raw("state.parties[0].retireAge=64;state.horizon=2090;recomputeLinkedDates(state)");
 assert.equal(run("state.phases[3].start"),m(2087,4));assert.equal(run("state.phases[3].end"),m(2087,4));assert.equal(run("state.parties[1].avd.start"),m(2038,4));assert.equal(run("state.phases[1].end"),m(2090,12));
 raw(`state.parties[1].birthDate=${m(2021,5)};recomputeLinkedDates(state)`);assert.equal(run("state.parties[1].avd.start"),m(2039,5));assert.equal(run("state.phases[3].end"),m(2088,5));
});
test("invalid derived interval doesn't alter fixed date; unresolved source is not clamped",()=>{
 seed();select("phases",2,"start",m(2047,3),"retirement:0");select("phases",2,"end",m(2048,3),null);raw("state.parties[0].retireAge=70;recomputeLinkedDates(state)");
 assert.equal(run("state.phases[1].end"),m(2048,3));assert.equal(raw("valid(state.phases[1])"),false);
 raw("state.parties[0].birthDate=null;recomputeLinkedDates(state)");assert.equal(run("state.phases[1].start"),null);
});
test("links survive JSON persistence while legacy and manually entered values stay fixed",()=>{
 seed();select("phases",1,"end",m(2047,2),"retirement:-1");raw("state=migrate(JSON.parse(JSON.stringify(state)));state.parties[0].retireAge=64;recomputeLinkedDates(state)");
 assert.equal(run("state.phases[0].end"),m(2044,2));assert.equal(run("state.phases[2].start"),m(2047,3));
 assert.match(raw("dateField(state.phases[0],'end','Bis','phases','start','in')"),/Verknüpft: Monat vor Rentenbeginn/);
 assert.match(raw("dateField(state.phases[0],'end','Bis','phases','start','in')"),/data-unlink-month/);
});
test("resolved dates are effective in the shared monthly calculation",()=>{
 seed();select("phases",1,"end",m(2047,2),"retirement:-1");
 const earlier=raw("state.horizon=2055;state.parties[0].retireAge=65;recomputeLinkedDates(state);calculate(state).savings");
 const later=raw("state.parties[0].retireAge=67;recomputeLinkedDates(state);calculate(state).savings");
 assert.equal(later-earlier,2400);
});
