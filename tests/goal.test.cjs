const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
function environment(){
 const ctx=vm.createContext({localStorage:{getItem:()=>null}});
 for(const file of ["avd.js","engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),ctx);
 const raw=code=>vm.runInContext(code,ctx);
 return {raw,run:code=>JSON.parse(JSON.stringify(raw(code)))};
}
const setup=`state=blank(START);state.mode="goal";state.rate=0;state.horizon=2029;state.goal={amount:1000,end:2029*12-1};state.parties=[{id:1,name:"A",active:true,birthDate:1960*12,retireAge:68,retireDate:2028*12,pensionGross:500}];`;
test("goal at zero return calculates precise capital/savings with existing savings and never mutates manual phases",()=>{
 const {raw,run}=environment();
 raw(setup+`state.assets=[{party:1,date:BASE,amount:1200}];state.phases=[{party:1,type:"in",start:START,end:START+11,amount:100},{party:1,type:"out",start:2028*12,end:2028*12,amount:100}];`);
 const before=run("state"),g=run("calculateGoal(state)");
 assert.deepEqual(g.errors,[]);assert.equal(g.rows.length,12);assert.equal(g.capitalAvailable,2400);assert.equal(g.capitalExtra,3700);assert.equal(g.requiredCapital,6100);assert.equal(g.savingsExtra,308.34);
 assert.equal(g.missing,3700);assert.deepEqual(run("state"),before);assert.equal(g.base.phases.length,3);
});
test("positive annual return formula agrees with independent end-of-month annuity at retirement",()=>{
 const {raw,run}=environment();raw(setup+"state.rate=5;");
 const g=run("calculateGoal(state)"),r=Math.pow(1.05,1/12)-1,capital=500*Array.from({length:12},(_,i)=>(1+r)**-i).reduce((a,b)=>a+b,0);
 const factor=Array.from({length:12},(_,i)=>(1+r)**(12-i)).reduce((a,b)=>a+b,0);
 assert.equal(g.capitalExtra,Math.ceil(capital*100)/100);assert.equal(g.savingsExtra,Math.ceil(capital/factor*100)/100);
});
test("different pension starts, paused party and AVD transfer counted once; lump is not monthly pension",()=>{
 const {raw,run}=environment();raw(setup+`state.goal.amount=1000;state.parties.push({id:2,name:"B",active:true,retireDate:2028*12+6,pensionGross:200},{id:3,name:"C",active:false,pensionGross:999});state.parties[0].avd={enabled:true,start:START,monthly:100,status:"none",taxMode:"none",fee:0,payoutRate:0,lump:30,endAge:85,children:[]};`);
 const g=run("calculateGoal(state)");
 assert.deepEqual(g.errors,[]);assert.equal(g.rows[0].pension,500);assert.equal(g.rows[6].pension,700);
 assert.equal(g.rows[0].withdrawal,500);assert.equal(g.rows[0].avdRegular,g.base.avd.monthly[2028*12].regular);assert.ok(g.base.avd.monthly[2028*12].lump>0);
 const transfer=g.base.avd.monthly[2028*12].transfer;
 assert.equal(g.capitalAvailable,transfer);assert.ok(g.capitalExtra>0);assert.ok(g.capitalExtra<4800);
 assert.equal(g.base.monthly[2028*12-raw("BASE")].planned,500);
});
test("no pre-retirement savings months means no rate solution; missing assumptions prevent recommendation",()=>{
 const {raw,run}=environment();raw(setup+"state.parties[0].retireDate=START;state.goal.end=START;");
 const g=run("calculateGoal(state)");assert.equal(g.savingsExtra,null);assert.equal(g.capitalExtra,500);
 raw("state.parties[0].pensionGross=null");assert.ok(run("calculateGoal(state).errors").some(e=>e.includes("Bruttorente")));
 raw("state.parties[0].pensionGross=0;state.goal.end=2030*12");assert.ok(run("calculateGoal(state).errors").some(e=>e.includes("Berechnungshorizont")));
});
test("goal setup remains empty, legacy inputs retained, explicit goal-end suggestion follows birth but manual end stays fixed",()=>{
 const {raw,run}=environment();assert.equal(raw("state.mode"),null);assert.equal(raw("state.goal.amount"),null);
 assert.match(raw("modeSelection()"),/Von der Wunschrente/);assert.match(raw("goalAmountFields()"),/data-goal-amount="2500" aria-pressed="false"/);
 raw(setup+`setMonthValue({goalDate:"end"},state.parties[0].birthDate+90*12,"birthday:90:0");state.parties[0].birthDate+=12;recomputeLinkedDates(state);`);
 assert.equal(raw("state.goal.end"),2051*12);
 raw(`setMonthValue({goalDate:"end"},state.goal.end);state.parties[0].birthDate+=12;recomputeLinkedDates(state);state=migrate(JSON.parse(JSON.stringify(state)));`);
 assert.equal(raw("state.goal.end"),2051*12);assert.equal(raw("state.goal.amount"),1000);assert.equal(raw("state.mode"),"goal");
 assert.equal(raw('migrate({parties:[{id:1,name:"A"}],assets:[],phases:[]}).mode'),"forward");
});
