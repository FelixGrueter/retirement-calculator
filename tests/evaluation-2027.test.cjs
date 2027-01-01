/*
 * Evaluation fixtures, not a production tax engine.
 * Statutory reference: BGBl. 2026 I Nr. 156, Art. 2 (EStG §§ 84–86).
 * Assume eligibility/child allocation already determined; euro inputs are
 * exact, not UI-rounded. No claims about actual payment dates or taxes.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({localStorage:{getItem:()=>null}});
for(const name of ['engine.js','app.js']) vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),ctx);
const run = s => vm.runInContext(s,ctx);
const close = (a,b,tol=1e-6) => assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);

// Independently derived reference, not copied from Finanzfluss.
// Values at sub-cent boundaries are deliberately not tax-office rounding rules.
function directReference(own, children=0, bonus=false) {
  if(own<120)return [0,0,0];
  const base = own<=360 ? own/2 : 180+(Math.min(own,1800)-360)/4;
  return [base, children*Math.min(own,300), bonus?200:0];
}
function indirectReference(own, partnerEligibleContributions, children=0) {
  if(own<120 || partnerEligibleContributions<120)return [0,0];
  const [basis,child]=directReference(partnerEligibleContributions,children);
  return [Math.min(175,basis),child];
}
test('statutory subsidy boundaries; direct entitlement assumed',()=>{
  const fixtures=[
    [0,0,false,[0,0,0]],[119.99,2,true,[0,0,0]],
    [120,2,false,[60,240,0]],[300,2,false,[150,600,0]],
    [360,0,false,[180,0,0]],[361,0,false,[180.25,0,0]],
    [1800,2,true,[540,600,200]],[6840,1,false,[540,300,0]]
  ];
  for(const [amount,kids,bonus,expected] of fixtures)assert.deepEqual(directReference(amount,kids,bonus),expected);
});
test('indirect spouse; legal preconditions assumed',()=>{
  assert.deepEqual(indirectReference(120,1800,1),[175,300]);
  assert.deepEqual(indirectReference(120,300,1),[150,300]);
  assert.deepEqual(indirectReference(119.99,1800,1),[0,0]);
});
test('three-party aggregate monthly ledger, zero return; no double counting',()=>{
  const r=run(`calculate({horizon:2028,rate:0,parties:[{id:1,name:'A',active:true},{id:2,name:'B',active:true},{id:3,name:'C',active:true}], assets:[{party:1,date:BASE,amount:10000},{party:2,date:START+3,amount:500}], phases:[{party:1,type:'in',start:START,end:START+11,amount:100},{party:2,type:'in',start:START+6,end:START+11,amount:200},{party:3,type:'out',start:START+12,end:START+23,amount:100},{party:1,type:'out',start:START+15,end:START+15,amount:500}]})`);
  close(r.b,11200);close(r.savings,2400);close(r.totalOut,1700);close(r.oneOff,500);close(r.missing,0);
});
test('goal-first solver proof on existing engine: 2,500/month for 24 months',()=>{
  // 10,000 starting capital; 24 savings months; 24 monthly withdrawals
  // with 0% return. Independent answer: (60,000-10,000)/24.
  function remainingGap(cents) {
    return run(`calculate({rate:0,horizon:2030,parties:[{id:1,name:'A',active:true}],assets:[{party:1,date:BASE,amount:10000}],phases:[{party:1,type:'in',start:START,end:START+23,amount:${cents/100}},{party:1,type:'out',start:START+24,end:START+47,amount:2500}]}).missing`);
  }
  let lo=0,hi=1000000;
  assert.ok(remainingGap(hi)<1e-6);
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(remainingGap(mid)<1e-6)hi=mid;else lo=mid+1;}
  assert.equal(lo,208334);
  assert.ok(remainingGap(lo-1)>0.01);
  close(remainingGap(lo),0);
});
test('effective annual return to monthly conversion with no cash flows',()=>{
  const result=run(`calculate({rate:6,horizon:2027,parties:[{id:1,name:'A',active:true}],assets:[{party:1,date:BASE,amount:10000}],phases:[]}).b`);
  close(result,10600);
});
test('AVD annual credit fixture; 150/month + 540 annual subsidy, at zero return',()=>{
  const [base] = directReference(12*150);
  const r=run(`calculate({rate:0,horizon:2027,parties:[{id:1,name:'A',active:true}],assets:[{party:1,date:START+11,amount:${base}}],phases:[{party:1,type:'in',start:START,end:START+11,amount:150}]})`);
  close(r.b,2340);
  // Current UI rounds input amounts down to 100. This would erase 50/month.
  assert.equal(run('roundHundred(150)'),100);
});
