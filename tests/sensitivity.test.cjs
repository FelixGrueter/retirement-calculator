const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
function environment(){
 const storage=new Map(),ctx=vm.createContext({localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
 for(const file of ["avd.js","engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),ctx);
 const raw=code=>vm.runInContext(code,ctx);
 return {raw,run:code=>JSON.parse(JSON.stringify(raw(code)))};
}
const setup=`state=blank(START);state.mode="forward";state.rate=0;state.horizon=2027;state.parties=[{id:1,name:"A",active:true}];state.assets=[{id:1,party:1,kind:"start",amount:1000,date:BASE}];state.sensitivity={low:-10,high:10};`;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
test("sensitivity uses signed effective annual returns without touching the plan or base projection",()=>{
 const {raw,run}=environment();
 raw(setup);
 const before=run("state"),projection=run("calculate(state)"),rows=run("calculateSensitivity(state).rows");
 assert.equal(rows.length,3);assert.deepEqual(rows.map(r=>r.rate),[-10,0,10]);
 for(const [i,n] of [900,1000,1100].entries()){near(rows[i].capital,n);near(rows[i].free,n);assert.equal(rows[i].firstShortfall,null);assert.equal(rows[i].planned,0);}
 assert.deepEqual(run("state"),before);assert.deepEqual(run("calculate(state)"),projection);
 raw("state.baseMonth=START+6;state.assets[0].date=START+5;");
 near(raw("calculateSensitivity(state).rows[0].capital"),1000*Math.sqrt(.9));
});
test("first shortfall and actual coverage use the shared withdrawal ledger, ignoring paused parties",()=>{
 const {raw,run}=environment();raw(setup+`state.parties.push({id:2,name:"Disabled",active:false});state.phases=[{party:1,type:"out",start:START+11,end:START+11,amount:1000},{party:2,type:"out",start:START,end:START+11,amount:4000}];`);
 const rows=run("calculateSensitivity(state).rows");
 assert.equal(rows[0].planned,1000);near(rows[0].paid,900);near(rows[0].missing,100);assert.equal(rows[0].firstShortfall,raw("START+11"));
 assert.equal(rows[1].paid,1000);assert.equal(rows[1].firstShortfall,null);assert.equal(rows[1].missing,0);
 near(rows[2].capital,100);assert.equal(rows[2].missing,0);
});
test("goal and AVD use the varied accumulation rate, preserve payout assumptions, transfer cash only once",()=>{
 const {raw,run}=environment();
 raw(setup+`state.mode="goal";state.goal={amount:500,end:2028*12};state.horizon=2028;state.assets=[];state.parties[0]={id:1,name:"A",active:true,birthDate:1960*12,retireDate:2028*12,pensionGross:100,avd:{enabled:true,start:START,monthly:100,status:"none",taxMode:"none",fee:0,payoutRate:0,lump:0,endAge:85,children:[]}};`);
 const base=run("calculateGoal(state)"),rows=run("calculateSensitivity(state,calculateGoal(state).base,calculateGoal(state)).rows");
 const lastBalance=rate=>{let cents=0,r=(1+rate/100)**(1/12)-1;for(let i=0;i<12;i++)cents+=Math.round(cents*r)+10000;return cents;};
 for(let i=0;i<3;i++){const row=rows[i],first=Math.round(lastBalance(row.rate)/205)/100;
  assert.equal(row.planned,400);near(row.paid,first);near(row.targetMissing,400-first);assert.equal(row.goalCovered,false);assert.equal(row.firstShortfall,2028*12);
 }
 near(rows[1].targetMissing,base.targetMissing);
 assert.ok(rows[0].targetMissing>rows[1].targetMissing);assert.ok(rows[2].targetMissing<rows[1].targetMissing);
 assert.equal(raw("state.parties[0].avd.payoutRate"),0);
 assert.equal(raw("state.phases.length"),0);
});
test("empty, invalid, inconsistent or incomplete comparisons return no misleading figures",()=>{
 const {raw,run}=environment();assert.deepEqual(run("state.sensitivity"),{low:null,high:null});
 assert.equal(run("calculateSensitivity(state).rows").length,0);
 raw(setup+"state.sensitivity.high=null");assert.match(raw("calculateSensitivity(state).error"),/beide Vergleichsrenditen/);
 raw("state.sensitivity={low:-51,high:10}");assert.match(raw("calculateSensitivity(state).error"),/beide Vergleichsrenditen/);
 raw("state.sensitivity={low:1,high:10}");assert.match(raw("calculateSensitivity(state).error"),/Basisrendite/);
 raw("state.sensitivity={low:0,high:0}");assert.equal(raw("calculateSensitivity(state).rows.length"),3);
 raw("state.assets[0].amount=null");assert.match(raw("calculateSensitivity(state).error"),/Unvollständige/);
 raw("state.assets[0].amount=1000;state.mode='goal'");assert.match(raw("calculateSensitivity(state).error"),/Wunschrente/);
});
test("sensitivity settings are scenario-specific, backward compatible and validated on import",()=>{
 const {raw,run}=environment();raw(setup+"save();duplicateScenario(1);state.sensitivity.high=20;save();switchScenario(1);");
 assert.deepEqual(run("workspace.scenarios.map(s=>s.plan.sensitivity)"),[{low:-10,high:10},{low:-10,high:20}]);
 assert.equal(raw("importPlans(JSON.stringify(workspace))"),2);
 assert.deepEqual(run("workspace.scenarios.slice(2).map(s=>s.plan.sensitivity)"),[{low:-10,high:10},{low:-10,high:20}]);
 assert.deepEqual(run("validateImportedPlan({...state,sensitivity:undefined}).sensitivity"),{low:null,high:null});
 assert.deepEqual(run("validateImportedPlan({...state,sensitivity:{low:-50,high:20}}).sensitivity"),{low:-50,high:20});
 for(const expression of ["[]","1","{low:-51,high:20}","{low:'-10',high:10}","{low:0,high:21}"])assert.throws(()=>raw(`validateImportedPlan({...state,sensitivity:${expression}})`),/Renditebandbreite/);
});
