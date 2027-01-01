const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
function environment(){
 const ctx=vm.createContext({localStorage:{getItem:()=>null}});
 for(const file of ["avd.js","engine.js","app.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),ctx);
 const raw=code=>vm.runInContext(code,ctx);
 raw("state=blank(START);renderAll=()=>{};renderWizards=()=>{};renderDrawer=()=>{};renderResults=()=>{}");
 return {raw,run:code=>JSON.parse(JSON.stringify(raw(code)))};
}
test("new person, cash flows and dates are not prefilled; start capital baseline intentionally fixed",()=>{
 const {raw,run}=environment();
 raw(`createParty();for(const kind of ["start","deposit","in","out","payout"])addRecord({scope:"start",addRow:kind});`);
 const s=run("state");
 assert.equal(s.rate,null);assert.equal(s.horizon,null);
 assert.equal(s.parties[0].name,"");assert.equal(s.parties[0].birthDate,null);assert.equal(s.parties[0].retireAge,null);assert.equal(s.parties[0].retireDate,null);
 assert.equal(s.assets[0].date,raw("BASE"));assert.equal(s.assets[1].date,null);
 assert.ok(s.assets.every(q=>q.amount===null));
 assert.ok(s.phases.every(q=>q.start===null&&q.end===null&&q.amount===null));
 assert.match(raw('wizardHtml(state.parties[0],"start",0)'),/placeholder="Name eingeben" autocomplete="off" value=""/);
});
test("party deletion removes only its cash flows and does not accidentally reconnect AVD to a recycled ID",()=>{
 const {raw,run}=environment();
 raw(`const a=createParty(),b=createParty(),c=createParty();a.name="A";b.name="B";c.name="C";a.avd={partner:c.id,taxPartner:c.id};b.avd={partner:a.id,taxPartner:a.id};currentExtra=c.id;extraStep=5;for(const p of [a,b,c]){state.assets.push({id:p.id,party:p.id,kind:"start",date:BASE,amount:100*p.id});state.phases.push({id:p.id,party:p.id,type:"in",start:START,end:START,amount:10*p.id})};state.rate=0;state.horizon=2027;deleteExtraParty(c.id)`);
 assert.deepEqual(run("state.parties.map(p=>p.id)"),[1,2]);
 assert.deepEqual(run("state.assets.map(p=>p.party)"),[1,2]);assert.deepEqual(run("state.phases.map(p=>p.party)"),[1,2]);
 assert.equal(run("currentExtra"),2);assert.equal(run("extraStep"),0);assert.equal(run("calculate(state).b"),330);
 assert.deepEqual(run("state.parties[0].avd"),{partner:null,taxPartner:null});
 assert.deepEqual(run("state.parties[1].avd"),{partner:1,taxPartner:1});
 raw('createParty().name="Neue Partei"');
 assert.equal(run("state.parties[2].id"),3);assert.equal(run("state.parties[0].avd.partner"),null);
 raw("deleteExtraParty(1)");assert.equal(run("state.parties.length"),3);
});
test("party removal requires confirmation and explains dependent partner assignments",()=>{
 const {raw,run}=environment();
 raw(`createParty();createParty().name="B";state.parties[0].avd={partner:2};let captured=null,action=null;showConfirm=(title,message,callback)=>{captured={title,message};action=callback};requestDeleteParty(2)`);
 assert.equal(run("state.parties.length"),2);
 assert.match(run("captured.message"),/AVD-Partnerzuordnungen/);
 raw("action()");assert.equal(run("state.parties.length"),1);
});
