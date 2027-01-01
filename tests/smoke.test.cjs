const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({localStorage: {getItem: () => null}});
for (const filename of ['engine.js','app.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, filename), 'utf8'), context, {filename});
}
const run = code => vm.runInContext(code, context);
test('blank initial state', () => {
  assert.equal(run('state.parties.length'), 0);
  assert.equal(run('state.rate'), null);
});
test('monthly cash flows with zero return; delete/inactive parties excluded', () => {
  const actual = run(`(() => {
    const s = {rate:0,horizon:2027,parties:[{id:1,name:'A',active:true},{id:2,name:'B',active:false}],
      assets:[{party:1,date:BASE,amount:10000},{party:2,date:BASE,amount:99999}],
      phases:[{party:1,type:'in',start:START,end:START+11,amount:100},{party:1,type:'out',start:START+5,end:START+5,amount:300}]};
    return calculate(s).b;
  })()`);
  assert.equal(actual, 10900);
});
test('retirement month and money rounding', () => {
  assert.equal(run('computeRetirementDate({birthDate:2000*12+4,retireAge:67,retireMonths:3})'), 2067*12+7);
  assert.equal(run('roundHundred(1099.99)'),1000);
});
