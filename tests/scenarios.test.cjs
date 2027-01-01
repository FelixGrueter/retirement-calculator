const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
function environment(data={}){
 const store=new Map(Object.entries(data)),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const ctx=vm.createContext({localStorage});
 for(const name of ["avd.js","engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name),"utf8"),ctx);
 const raw=code=>vm.runInContext(code,ctx);
 return {raw,run:code=>JSON.parse(JSON.stringify(raw(code))),store};
}
const legacyKey="family-retirement-flex-v1",newKey="family-retirement-flex-workspace-v2";
const plan={mode:"forward",rate:0,horizon:2027,parties:[{id:1,name:"A",active:true}],assets:[{id:1,party:1,date:2027*12-1,kind:"start",amount:1000}],phases:[{id:1,party:1,type:"in",start:2027*12,end:2027*12+11,amount:10}]};
test("old plans retain January 2027 basis and untouched v1 migration backup",()=>{
 const original=JSON.stringify(plan),{raw,run,store}=environment({[legacyKey]:original});
 assert.equal(raw("planStart(state)"),2027*12);assert.equal(run("calculate(state).b"),1120);
 raw("save()");assert.equal(store.get(legacyKey),original);
 const other=environment({[newKey]:store.get(newKey)});assert.equal(other.raw("calculate(state).b"),1120);
});
test("new scenarios use current month at creation, fixed basis persisted, partial year monthly ledger correct",()=>{
 const {raw,run}=environment();
 raw("state=blank(2028*12+6);state.rate=0;state.horizon=2028;state.parties=[{id:1,name:'A',active:true}];state.assets=[{id:1,party:1,kind:'start',date:planStart(state)-1,amount:1000}];state.phases=[{id:1,party:1,type:'in',start:planStart(state),end:2028*12+11,amount:100}];");
 const r=run("calculate(state)");assert.equal(r.b,1600);assert.equal(r.monthly.length,7);assert.equal(r.monthly[0].date,2028*12+5);assert.equal(r.annual[0].initial,true);assert.equal(r.annual[1].year,2028);
 assert.match(raw("annualTable(calculate(state)).rows[0][0]"),/Juni 2028/);
 raw("state=migrate(JSON.parse(JSON.stringify(state)))");assert.equal(raw("state.baseMonth"),2028*12+6);
});
test("AVD annual grant and target solver respect partial first year",()=>{
 const {raw,run}=environment();
 raw("state=blank(2027*12+6);state.rate=0;state.horizon=2028;state.mode='goal';state.goal={amount:500,end:2028*12};state.parties=[{id:1,name:'A',active:true,birthDate:1960*12,retireDate:2028*12,pensionGross:0,avd:{enabled:true,start:2027*12+6,monthly:100,fee:0,payoutRate:0,lump:0,endAge:85,status:'direct',taxMode:'none',children:[]}}]");
 const r=run("calculate(state)");assert.equal(r.avd.annual[2027].own,600);assert.equal(r.avd.annual[2027].base,240);
 const g=run("calculateGoal(state)");assert.deepEqual(g.errors,[]);assert.equal(g.rows.length,1);assert.equal(g.savingsExtra,Math.ceil(g.capitalExtra/6*100)/100);
});
test("duplicates and imports are independent and persisted; invalid import is atomic",()=>{
 const {raw,run,store}=environment({[legacyKey]:JSON.stringify(plan)});
 raw("duplicateScenario(1);state.assets[0].amount=2000;save();switchScenario(1)");
 assert.equal(raw("state.assets[0].amount"),1000);assert.equal(raw("workspace.scenarios[1].plan.assets[0].amount"),2000);
 assert.equal(raw("importPlans(JSON.stringify(workspace))"),2);assert.equal(raw("workspace.scenarios.length"),4);
 assert.throws(()=>raw("importPlans(JSON.stringify({...workspace,version:99}))"),/Unbekannt/);
 assert.throws(()=>raw("importPlans(JSON.stringify({...workspace,scenarios:[workspace.scenarios[0],{id:99,name:'invalid',plan:{parties:[],assets:[{id:1,party:99}],phases:[]}}]}))"),/Kapitalbaustein/);
 assert.equal(raw("workspace.scenarios.length"),4);
 const other=environment({[newKey]:store.get(newKey)});assert.equal(other.raw("workspace.scenarios.length"),4);assert.equal(other.raw("state.assets[0].amount"),1000);
});
test("corrupt local data is never overwritten by automatic saving",()=>{
 const broken="{bad json", {raw,store}=environment({[newKey]:broken});
 assert.match(raw("storageWarning"),/nicht gelesen/);raw("save()");assert.equal(store.get(newKey),broken);
});

test("annual AVD assumptions survive scenario duplication, export/import and validation",()=>{
 const {raw,run}=environment();
 raw("state.parties=[{id:1,name:'A',active:true,avd:{enabled:true,yearOverrides:[{from:2028,to:2029,status:'none',zve:0}]}}];save();duplicateScenario(1)");
 assert.deepEqual(run("state.parties[0].avd.yearOverrides"),[{from:2028,to:2029,status:"none",zve:0}]);
 raw("state.parties[0].avd.yearOverrides[0].zve=1000;save();switchScenario(1)");
 assert.equal(raw("state.parties[0].avd.yearOverrides[0].zve"),0);
 assert.throws(()=>raw("validateImportedPlan({...state,parties:[{id:1,avd:{yearOverrides:[{from:'2028',to:2029,status:'none'}]}}]})"),/jährliche AVD-Annahmen/);
 assert.equal(raw("importPlans(JSON.stringify(workspace))"),2);
});
