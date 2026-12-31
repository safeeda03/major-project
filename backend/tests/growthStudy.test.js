const test = require('node:test');
const assert = require('node:assert/strict');
const { examples, study } = require('../scripts/growthStudy');
const { features, probability } = require('../services/growthForecast');
const { cohorts, countrySplit, sensitivityCutoff } = require('../scripts/trainGrowthForecast');

test('country evaluation keeps all held-out children out of fitting and cutoff selection', () => {
  const rows = ['A','B'].flatMap(country => ['training','validation'].map(split => ({country,split})));
  const sets = countrySplit(rows,'A');
  assert.deepEqual(sets.test, rows.slice(0,2));
  assert.deepEqual(sets.training,[rows[2]]);
  assert.deepEqual(sets.validation,[rows[3]]);
});

test('extra warning setting uses the highest cutoff covering at least four of five validation cases', () => {
  const validation = [0.3,0.5,0.2,0.9,0.1].map(x => ({x,y:1}));
  validation.push({x:0.99,y:0});
  assert.equal(sensitivityCutoff(validation,x=>x),0.2);
  assert.throws(() => sensitivityCutoff([],x=>x), /without validation cases/);
});

test('demo country results match the India comparison and account for every eligible child once', () => {
  const demo = require('../services/growthForecast').forecastDemo();
  const india = demo.countries.find(row => row.country === 'India');
  assert.equal(india.found, demo.metrics.tp);
  assert.equal(india.sensitiveFound, demo.sensitive.tp);
  assert.equal(india.sensitiveFalseAlarms, demo.sensitive.fp);
  assert.equal(demo.countries.reduce((sum,row)=>sum+row.total,0),
    Object.values(demo.counts).reduce((sum,row)=>sum+row.total,0));
});

test('held-out Indian children cannot enter training or threshold selection', () => {
  const visits = Array.from({length: 19}, (_, i) =>
    ['a','Male','India',120 + i*30,9,75,'NA',75,'Length'].join(','));
  const sets = cohorts(['header',...visits].join('\n'));
  assert.equal(sets.training.length + sets.validation.length, 0);
  assert.equal(sets.test.length, 1);
  assert.equal(sets.test[0].x.length, 7);
});

test('history requires an earlier visit and cannot use follow-up weight as input', () => {
  const child = { id:'a', start:450, gender:'male', visits:[
    { ageDays:390, weight:8, height:76 }, { ageDays:450, weight:8.9, height:78 },
    { ageDays:540, weight:10, height:81 },
  ] };
  const [first] = examples([child], true);
  child.visits[2].weight = 8;
  const [second] = examples([child], true);
  assert.deepEqual(first.x, second.x);
  assert.notEqual(first.y, second.y);
  child.visits[0].weight = 8.7;
  assert.notEqual(examples([child], true)[0].x[5], first.x[5]);
  child.visits[0].ageDays = 360;
  assert.equal(examples([child], true).length, 0);
});

test('forecast excludes existing underweight, missing scores, unverified measurements and ages outside the study', () => {
  const record = { age_days:450, classifications:{waz:'normal'}, z_scores:{waz:0,haz:0,baz:0} };
  for (const patch of [{age_days:549}, {age_days:179}, {requires_review:true}, {z_scores:{}},
    { classifications:{waz:'underweight'} }]) assert.equal(features({...record,...patch}),null);
  const x = features(record);
  assert.deepEqual(x,[1,450/1826,0,0,0]);
  assert.equal(probability([0,0,0,0,0],x),0.5);
});

function sample(id, group, weight) {
  return { id, group, gender: 'male', visits: [
    { ageDays: 730, height: 87, weight: 12 },
    { ageDays: 820, height: 88, weight },
  ] };
}

test('future measurements only label the outcome and never become inputs', () => {
  const one = sample('a','train',9.5);
  const two = sample('b','test',13);
  const [a,b] = examples([one,two]);
  assert.deepEqual(a.x,b.x);
  assert.deepEqual([a.y,b.y],[1,0]);
  one.visits[1].ageDays = 900;
  assert.equal(examples([one]).length, 0);
  assert.equal(study([two]).logisticRegression, undefined);
  assert.throws(() => study([two, { ...two, group: 'train' }]), /Duplicate/);
});

test('training and evaluation use separate synthetic children', () => {
  const result = study([sample('a','train',9.5), sample('b','train',13),
    sample('c','test',9.5), sample('d','test',13)]);
  assert.equal(result.counts.test,2);
  assert.equal(result.logisticRegression.accuracy,0.5);
  assert.equal(result.majorityBaseline.accuracy,0.5);
});
