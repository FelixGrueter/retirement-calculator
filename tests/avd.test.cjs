const test=require("node:test"),assert=require("node:assert/strict"),AVD=require("../avd.js");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const start=2027*12, euro=v=>Math.round(v*100);
const party=(id=1,over={},personal={})=>({id,name:"P"+id,active:true,birthDate:1980*12,retireDate:2045*12,...personal,avd:{enabled:true,start,monthly:150,status:"direct",taxMode:"none",fee:0,payoutRate:0,lump:0,endAge:85,children:[],...over}});
const calc=(ps,end=2028,r=0)=>{const a=AVD.simulate(ps,end,r);assert.deepEqual(a.errors,[]);return a};
const c=(own,kids,bonus)=>AVD.direct(own,kids,bonus);
test("direct grant boundaries, exact cents and half-up fractional grant",()=>{
 for(const [own,kids,bonus,expected] of [
 [0,0,false,[0,0,0]],[11999,2,true,[0,0,0]],[12000,2,false,[6000,24000,0]],
 [30000,2,false,[15000,60000,0]],[36000,0,false,[18000,0,0]],
 [36001,0,false,[18000,0,0]],[36002,0,false,[18001,0,0]],[36100,0,false,[18025,0,0]],
 [179999,0,false,[54000,0,0]],[180000,2,true,[54000,60000,20000]],[684000,1,false,[54000,30000,0]]
 ])assert.deepEqual(Object.values(c(own,kids,bonus)),expected);
});
test("indirect grant minimum, cap, children",()=>{
 assert.deepEqual(AVD.indirect(11999,180000,1),{base:0,child:0,bonus:0});
 assert.deepEqual(AVD.indirect(12000,11999,1),{base:0,child:0,bonus:0});
 assert.deepEqual(AVD.indirect(12000,12000,1),{base:6000,child:12000,bonus:0});
 assert.deepEqual(AVD.indirect(12000,180000,2),{base:17500,child:60000,bonus:0});
});
test("tax reference tariff thresholds and splitting from §32a",()=>{
 for(const [z,t] of [[0,0],[12348,0],[12349,0],[17799,1034],[69878,18213],[69879,18213],[100000,30864],[277825,105550],[277826,105551],[300000,115529]])assert.equal(AVD.tariff(z*100),t*100,String(z));
 assert.equal(AVD.tax(10000000,true),2*AVD.tariff(5000000));
 assert.equal(AVD.taxRefund(10000000,234000,54000),44300);
 assert.equal(AVD.taxRefund(1000000,234000,54000),0);
});
test("annual contribution, credit delay and grant entitlement independent",()=>{
 let a=calc([party()],2028);assert.equal(a.annual[2027].own,1800);assert.equal(a.annual[2027].base,540);assert.equal(a.annual[2027].grant,0);assert.equal(a.annual[2027].balance,1800);
 assert.equal(a.monthly[2028*12+4].grant,0);assert.equal(a.monthly[2028*12+5].grant,540);assert.equal(a.annual[2028].balance,4140);
});
test("partial calendar year with 119.99 then >=120 and annual special contribution",()=>{
 const a=calc([party(1,{start:start+11,monthly:119.99,extra:0.01,extraMonth:11})],2027);
 assert.equal(a.annual[2027].own,120);assert.equal(a.annual[2027].base,60);
 const b=calc([party(1,{start:start+11,monthly:119.99})],2027);assert.equal(b.annual[2027].base,0);
});
test("bonus once, child eligibility by calendar year; January birth boundary",()=>{
 const a=calc([party(1,{bonus:true,children:[{id:"A",from:2027,to:2027}]},{birthDate:2003*12+1,retireDate:2070*12+1})],2029);
 assert.equal(a.annual[2027].bonus,200);assert.equal(a.annual[2028].bonus,0);assert.equal(a.annual[2027].child,300);assert.equal(a.annual[2028].child,0);
 const b=calc([party(1,{bonus:true,janBonus:true},{birthDate:2002*12,retireDate:2069*12})],2027);assert.equal(b.annual[2027].bonus,200);
 const d=calc([party(1,{bonus:true},{birthDate:2002*12,retireDate:2069*12})],2027);assert.equal(d.annual[2027].bonus,0);
});
test("single income tax extra only after allowance, no double count, reinvest option",()=>{
 const a=calc([party(1,{taxMode:"single",zve:100000,reinvest:true})]);
 assert.equal(a.annual[2027].earnedRefund,443);assert.equal(a.annual[2028].refund,443);assert.equal(a.annual[2028].transfer,443);
 const b=calc([party(1,{taxMode:"single",zve:100000})]);assert.equal(b.annual[2028].transfer,0);
 const d=calc([party(1,{taxMode:"single",zve:100000,start:start+11,monthly:100})],2027);assert.equal(d.annual[2027].earnedRefund,42);
});
test("joint direct spouses: one Günstigerprüfung, split by contribution",()=>{
 const a=calc([party(1,{taxMode:"joint",taxPartner:2,zve:100000}),party(2,{taxMode:"joint",taxPartner:1,zve:100000})]);
 assert.equal(a.annual[2027].earnedRefund,886);assert.equal(a.accounts[0].refund,443);assert.equal(a.accounts[1].refund,443);
});
test("joint indirect spouse: own contribution cap 1920, one refund",()=>{
 const a=calc([party(1,{taxMode:"joint",taxPartner:2,zve:150000}),party(2,{status:"indirect",partner:1,monthly:10,taxMode:"joint",taxPartner:1,zve:0})]);
 assert.equal(a.annual[2027].base,715);assert.equal(a.annual[2027].own,1920);
 assert.equal(euro(a.annual[2027].earnedRefund),AVD.taxRefund(15000000,263500,71500,true));
 assert.equal(euro(a.accounts[0].refund+a.accounts[1].refund),euro(a.annual[2028].refund));
});
test("joint indirect with lower direct contribution includes indirect paid up to combined limit",()=>{
 const a=calc([party(1,{monthly:50,taxMode:"joint",taxPartner:2,zve:200000}),party(2,{status:"indirect",partner:1,monthly:50,taxMode:"joint",taxPartner:1,zve:0})]);
 assert.equal(euro(a.annual[2027].earnedRefund),AVD.taxRefund(20000000,161500,41500,true));
});
test("invalid inputs, duplicate children, over limit, missing partner, retirement ages",()=>{
 const cases=[[party(1,{monthly:570.01})],[party(1,{status:"indirect",partner:9})],[party(1,{taxMode:"joint",taxPartner:2,zve:10000})],[party(1,{lump:30.01})],[party(1,{endAge:84})],[party(1,{}, {retireDate:2044*12})],[party(1,{children:[{id:"X",from:2027,to:2028}]}),party(2,{children:[{id:"x",from:2028,to:2029}]})]];
 for(const ps of cases){const a=AVD.simulate(ps,2030,0);assert.ok(a.errors.length);assert.equal(a.accounts.length,0)}
 assert.equal(calc([party(1,{monthly:570})],2027).annual[2027].own,6840);
});
test("no entitlement, early statutory start, no fees or interest, disbursement and late credits",()=>{
 const p=party(1,{status:"none",monthly:100.01,lump:30,early:true,endAge:85,start}, {birthDate:1963*12,retireDate:2028*12});
 const a=calc([p],2048);
 assert.equal(a.annual[2027].balance,1200.12);assert.equal(a.annual[2027].base,0);assert.ok(a.monthly[2028*12].payout>360.03);
 assert.equal(a.accounts[0].payout,1200.12);assert.equal(a.accounts[0].balance,0);
});
test("month by month accounting identity for 4 rates and several decades",()=>{
 for(const r of [0,2,7,20]){
 const a=calc([party(1,{monthly:123.45,extra:99.99,fee:0.75,payoutRate:2.5,lump:30,taxMode:"single",zve:100000,reinvest:true})],2070,r);
 let prev=0;for(const m of Object.values(a.monthly)){assert.equal(euro(m.balance),prev+euro(m.own)+euro(m.grant)+euro(m.growth)-euro(m.fees)-euro(m.payout));assert.ok(m.balance>=0);prev=euro(m.balance)}
 assert.equal(prev,0);
 }
});
test("integration: bound AVD doesn't cover free withdrawals until transfer, no double counting",()=>{
 const ctx=vm.createContext({localStorage:{getItem:()=>null}});
 for(const file of ["avd.js","engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),ctx);
 const p=party(1,{monthly:100,fee:0,payoutRate:0,lump:30},{birthDate:1962*12,retireDate:2028*12});
 ctx.s={rate:0,horizon:2048,parties:[p],assets:[],phases:[{party:1,type:"out",start,end:start,amount:50},{party:1,type:"out",start:2028*12,end:2028*12,amount:100}]};
 const result=vm.runInContext("calculate(s)",ctx);assert.equal(result.firstShortfall,start);assert.equal(result.missing,50);assert.equal(result.totalOut,100);
 assert.equal(euro(result.b),euro(result.avd.accounts[0].own+result.avd.accounts[0].grant-100));
 assert.equal(result.avd.accounts[0].balance,0);
 const table=vm.runInContext("annualTable(calculate(s))",ctx);for(const row of table.rows)assert.equal(row.length,table.headers.length);
 ctx.s.parties[0].active=false;assert.equal(vm.runInContext("calculate(s).avd.enabled",ctx),0);
});
