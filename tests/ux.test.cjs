const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
function environment(){
 const storage=new Map(),localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},ctx=vm.createContext({localStorage});
 for(const name of ["avd.js","engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name),"utf8"),ctx);
 const raw=code=>vm.runInContext(code,ctx);
 return {raw,run:code=>JSON.parse(JSON.stringify(raw(code)))};
}
const goalSetup=`state=blank(START);state.mode="goal";state.rate=0;state.horizon=2030;state.goal={amount:1500,end:2029*12+11};state.parties=[{id:1,name:"A",active:true,birthDate:1960*12,retireAge:68,retireDate:2028*12,pensionGross:500}];`;

test("guided readiness requires only applicable inputs and never writes missing values",()=>{
 const {raw,run}=environment();
 raw("state=blank(START)");
 assert.deepEqual(run("planningTasks(state).map(t=>t.key)"),["mode"]);
 raw('state.mode="forward"');
 assert.deepEqual(run("planningTasks(state).map(t=>t.key)"),["main","rate","horizon"]);
 raw('state.parties=[{id:1,name:"A",active:true}];state.rate=0;state.horizon=2027');
 assert.deepEqual(run("planningTasks(state)"),[]); // age not needed for a free-plan projection
 raw(goalSetup);
 assert.deepEqual(run("planningTasks(state)"),[]);
 raw('state.parties[0].pensionGross=null;state.horizon=2028;state.parties.push({id:2,name:"B",active:false});state.phases=[{id:1,party:2,type:"out",start:null,end:null,amount:null}]');
 const plan=run("state"),tasks=run("planningTasks(state)");
 assert.deepEqual(tasks.map(t=>t.key),["pension-1","horizon"]);
 assert.equal(tasks[0].step,2);assert.equal(tasks[1].field,"horizon");
 assert.deepEqual(run("state"),plan);
});
test("guided tasks identify capital, savings, withdrawal and party-specific AVD entries",()=>{
 const {raw,run}=environment();raw(goalSetup);
 raw(`state.parties.push({id:2,name:"B",active:true,pensionGross:0,avd:{enabled:true}},{id:3,name:"C",active:false,pensionGross:0});
 state.assets=[{id:1,party:2,kind:"start",date:BASE,amount:null},{id:2,party:2,kind:"deposit",date:null,amount:10}];
 state.phases=[{id:1,party:2,type:"out",start:null,end:null,amount:100},{id:2,party:3,type:"in",start:null,end:null,amount:null}]`);
 const tasks=run('planningTasks(state,{result:{avd:{errors:["B: Betrag fehlt."]}}})');
 assert.deepEqual(tasks.map(t=>[t.key,t.party,t.step]),[["capital-2",2,3],["in-2",2,4],["out-2",2,5],["avd-2",2,6]]);
 assert.match(tasks.find(t=>t.key==="avd-2").detail,/B: Betrag fehlt/);
});
test("explicit horizon shortcut proposes only a missing or too-short target horizon",()=>{
 const {raw,run}=environment();raw(goalSetup);
 assert.equal(raw("minimumHorizon(state)"),null);
 raw("state.horizon=null");
 assert.equal(raw("minimumHorizon(state)"),2029);
 assert.match(raw("horizonQuickMarkup(state)"),/data-horizon-quick="2029"/);
 assert.equal(raw("state.horizon"),null);
 raw("state.goal.end=2032*12+6;state.horizon=2031");
 assert.equal(raw("minimumHorizon(state)"),2032);
 assert.match(raw("horizonQuickMarkup(state)"),/einmalig/);
 assert.equal(raw("state.horizon"),2031);
 raw("state.horizon=2040");
 assert.equal(raw("horizonQuickMarkup(state)"),"");
 raw('state.mode="forward";state.horizon=null');
 assert.equal(raw("minimumHorizon(state)"),null);
});
test("guidance navigation opens exactly the requested wizard step or calculation field",()=>{
 const {raw,run}=environment();raw(goalSetup);
 raw('state.parties.push({id:2,name:"B",active:true});let target=null,focus=null;navigate=t=>{target=t};focusWizard=t=>{focus=t};');
 raw('openPlanningTask({party:2,step:5})');
 assert.deepEqual(run("[target,focus,currentExtra,extraStep]"),["parties","extra",2,5]);
 raw('openPlanningTask({party:1,step:7})');
 assert.deepEqual(run("[target,focus,startStep]"),["start","start",7]);
 raw('var document={getElementById:id=>({focus:()=>{focus=id}})};openPlanningTask({field:"horizon"})');
 assert.deepEqual(run("[target,focus]"),["display","horizon"]);
});
test("mode chooser collapses after selection while keeping an explicit switch and resume action",()=>{
 const {raw}=environment();
 raw("state=blank(START)");assert.match(raw("modeSelection()"),/data-mode="goal"/);
 raw(goalSetup);assert.match(raw("modeSelection()"),/data-resume-plan/);
 assert.doesNotMatch(raw("modeSelection()"),/data-mode="goal"/);
 raw("modeExpanded=true");assert.match(raw("modeSelection()"),/data-mode="forward"/);
 assert.match(raw("modeSelection()"),/bleiben deine eingegebenen Angaben gespeichert/);
});
test("recommendation cards show exact amounts and explicit independent copy action, not rounded savings",()=>{
 const {raw}=environment();raw(goalSetup+'state.goal.amount=1500.01;');
 const html=raw("goalSuggestionActions(calculateGoal(state))");
 assert.match(html,/data-goal-suggestion="savings"/);assert.match(html,/data-goal-suggestion="capital"/);
 assert.match(html,/unabhängige Szenariokopie/);
 assert.ok(html.includes(raw("exactMoney(calculateGoal(state).savingsExtra)")));
 assert.ok(html.includes(raw("exactMoney(calculateGoal(state).capitalExtra)")));
 assert.equal(raw("state.phases.length"),0);
 raw("state.assets=[{id:1,party:1,date:BASE,kind:'start',amount:1000000}]");
 assert.equal(raw("goalSuggestionActions(calculateGoal(state))"),"");
});
test("optional AVD fields are progressive and explicit; retirement editing stays accessible",()=>{
 const {raw}=environment();raw(goalSetup+'state.parties[0].avd={enabled:true,children:[],yearOverrides:[]}');
 const html=raw('avdFields(state.parties[0],"start")');
 assert.match(html,/<details class="avd-optional" ><summary>Kinderzulagen · 0 Kinder/);
 assert.match(html,/<details class="avd-optional" ><summary>Abweichende Jahresannahmen · 0 Zeiträume/);
 assert.match(html,/data-edit-retirement="1"/);
 raw('state.parties[0].avd.children.push({id:"A",from:2027,to:2028})');
 assert.match(raw('avdFields(state.parties[0],"start")'),/<details class="avd-optional" open><summary>Kinderzulagen · 1 Kind/);
});
