const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
function environment(data={}){
 const storage=new Map(Object.entries(data)),localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
 const ctx=vm.createContext({localStorage});
 for(const name of ["avd.js","engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name),"utf8"),ctx);
 const raw=code=>vm.runInContext(code,ctx);
 return {raw,run:code=>JSON.parse(JSON.stringify(raw(code))),storage};
}
const goalSetup=`state=blank(START);state.mode="goal";state.rate=0;state.horizon=2030;state.goal={amount:1500,end:2029*12+11};state.parties=[{id:1,name:"A",active:true,birthDate:1960*12,retireAge:68,retireDate:2028*12,pensionGross:500}];`;
test("a one-cent last-mile shortage is flagged even for a million-euro-scale withdrawal",()=>{
 const {raw,run}=environment();
 raw(`state=blank(START);state.rate=0;state.horizon=2027;state.parties=[{id:1,name:"A",active:true}];state.assets=[{party:1,date:BASE,amount:999999999.99}];state.phases=[{party:1,type:"out",start:START,end:START,amount:1000000000}]`);
 const r=run("calculate(state)");assert.equal(r.firstShortfall,2027*12);assert.ok(Math.abs(r.missing-0.01)<1e-6);
});
test("target solver does only one full projection and a contribution passes shared ledger, one cent less fails",()=>{
 const {raw,run}=environment();
 raw(goalSetup+`state.rate=4.5;state.assets=[{id:1,party:1,kind:"start",date:BASE,amount:2000}];state.phases=[{id:1,party:1,type:"out",start:START,end:START+3,amount:1250}];let calls=0,originalCalculate=calculate;calculate=(...args)=>{calls++;return originalCalculate(...args)};const g=calculateGoal(state);`);
 assert.equal(raw("calls"),1);
 const g=run("g");assert.ok(g.capitalExtra>0);assert.ok(g.savingsExtra>0);
 for(const kind of ["capital","savings"]){
  const c=run(`goalSuggestionPlan(state,"${kind}",g)`);assert.ok(c);
  raw(`var candidate=goalSuggestionPlan(state,"${kind}",g);var trial=calculateGoal(candidate,{skipMinimum:true})`);
  assert.equal(raw("trial.covered"),true);
  raw(kind==="capital"?"candidate.assets.at(-1).amount-=.01":"candidate.phases.at(-1).amount-=.01");
  assert.equal(raw("calculateGoal(candidate,{skipMinimum:true}).covered"),false);
 }
});
test("explicit recommendation creates single contribution in independent scenario, date remains linked, no automatic re-add",()=>{
 const {raw,run}=environment();raw(goalSetup+"save();");
 const original=run("state");
 assert.equal(raw("applyGoalSuggestion('savings')"),true);
 assert.equal(raw("workspace.scenarios.length"),2);assert.deepEqual(run("workspace.scenarios[0].plan"),original);
 assert.equal(raw("state.phases.length"),1);assert.equal(raw("calculateGoal(state).covered"),true);
 assert.equal(raw("state.phases[0].dateLinks.end"),"retirement:-1");
 assert.equal(raw("applyGoalSuggestion('savings')"),false);assert.equal(raw("workspace.scenarios.length"),2);
 raw("state.parties[0].retireAge=69;recomputeLinkedDates(state)");
 assert.equal(raw("state.phases[0].end"),2029*12-1);
 assert.equal(raw("state.phases[0].amount"),2000);
 assert.equal(raw("workspace.scenarios[0].plan.phases.length"),0);
});
test("optional recommendation in distinct copy uses exact amount (not rounded overview), including AVD and no double transfer",()=>{
 const {raw,run}=environment();raw(goalSetup+`state.parties[0].avd={enabled:true,start:START,monthly:100,status:"none",taxMode:"none",fee:0,payoutRate:0,lump:30,endAge:85,children:[]};let original=calculateGoal(state);const plan=goalSuggestionPlan(state,"capital",original);const final=calculateGoal(plan);`);
 assert.equal(raw("final.covered"),true);assert.equal(raw("plan.assets[0].amount"),raw("original.capitalExtra"));
 assert.equal(raw("plan.assets[0].dateLinks.date"),"retirement:0");assert.equal(raw("final.base.avd.accounts[0].payout"),raw("original.base.avd.accounts[0].payout"));
 assert.equal(raw("state.assets.length"),0);
});
test("invalid draft numbers cannot be converted to zero and never make the next reload reject the whole workspace",()=>{
 const {raw,run,storage}=environment();
 assert.equal(raw("draftMoney('-20')"),null);assert.equal(raw("draftMoney('1e100')"),null);assert.equal(raw("draftMoney('0')"),0);
 raw("state.parties=[{id:1,name:'A',active:true,avd:{enabled:true,children:[{id:'kind',from:2027,to:2028}],yearOverrides:[{from:2027,to:2028,status:'direct'}]}}];renderResults=()=>{};");
 raw(`updateAvdInput({dataset:{party:1,avdField:"monthly"},type:"number",value:"-50"});updateAvdInput({dataset:{party:1,avdOverride:0,overrideField:"from"},value:"99999"});updateAvdInput({dataset:{party:1,avdChild:0,childField:"to"},value:"2028.5"});save()`);
 assert.equal(raw("state.parties[0].avd.monthly"),null);
 assert.equal(raw("state.parties[0].avd.yearOverrides[0].from"),null);
 assert.equal(raw("state.parties[0].avd.children[0].to"),null);
 const other=environment({"family-retirement-flex-workspace-v2":storage.get("family-retirement-flex-workspace-v2")});
 assert.equal(other.raw("storageWarning"),"");assert.equal(other.raw("state.parties[0].name"),"A");
});
test("a malformed once flow must not become a hidden recurring withdrawal",()=>{
 const {raw}=environment();raw(`state=blank(START);state.rate=0;state.horizon=2027;state.parties=[{id:1,name:"A",active:true}];state.assets=[{id:1,kind:"start",party:1,date:BASE,amount:1000}];state.phases=[{id:1,party:1,type:"out",once:true,start:START,end:START+11,amount:100}];`);
 assert.equal(raw("calculate(state).totalOut"),0);
 assert.throws(()=>raw("validateImportedPlan(state)"),/Zahlungsstrom/);
});
test("projection cache is invalidated on substantive edit and CSV headers cannot execute spreadsheet formula",()=>{
 const {raw}=environment();raw(goalSetup+"let first=planProjection(state);");
 assert.equal(raw("first===planProjection(state)"),true);
 raw("state.goal.amount+=100;");
 assert.equal(raw("first===planProjection(state)"),false);
 assert.equal(raw("csvSafeHeader('=1+1 · Entnahme')"),"'=1+1 · Entnahme");
 assert.equal(raw("csvSafeHeader('  @test')"),"'  @test");
 assert.equal(raw("csvSafeHeader('Jahr')"),"Jahr");
});
test("selected retirement links do not silently fall back to another month; explicitly estimated links can",()=>{
 const {raw,run}=environment();
 raw(goalSetup+`state.phases=[{id:1,party:1,type:"in",start:START,end:2027*12+11,amount:10,dateLinks:{end:"retirement:-1"}}];state.parties[0].birthDate=1980*12;state.parties[0].retireAge=null;recomputeLinkedDates(state);`);
 assert.equal(raw("state.phases[0].end"),null);
 assert.ok(run("dateSuggestions(state.parties[0],'out','start')").some(x=>x.rule==="retirement-estimate:0"));
 raw("state.phases[0].dateLinks.end='retirement-estimate:-1';recomputeLinkedDates(state)");
 assert.notEqual(raw("state.phases[0].end"),null);
 raw("state.parties[0].retireAge=70;recomputeLinkedDates(state)");
 assert.equal(raw("state.phases[0].end"),2050*12-1);
});
test("inactive imported scenario links resolve from own data and stale retirement partner ids cannot be assigned accidentally",()=>{
 const {raw,run}=environment();raw(goalSetup+`state.parties[0].avd={partner:2};state.assets=[{id:1,party:1,kind:"deposit",date:START,amount:300,dateLinks:{date:"retirement:0"}}];save();let old=clonePlan(state);old.parties[0].retireAge=69;importPlans(JSON.stringify(old));`);
 assert.equal(raw("workspace.scenarios[1].plan.assets[0].date"),2029*12);
 assert.equal(raw("createParty().id"),3);
});
