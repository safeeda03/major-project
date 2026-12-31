// Reproducible public-data experiment. No app records or personal data are exported.
const { createHash } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { examples, train, evaluate, probability } = require('./growthStudy');
const source = 'https://raw.githubusercontent.com/byuidatascience/data4childhealth/master/data-raw/childhealth_maled/childhealth_maled.csv';
const sha256 = '6ada7056247970fe6d0760cff44f3d39a0e3d3ea1aa3505aaebf40af67fbaffe';

function cohorts(csv) {
  const children = new Map();
  for (const line of csv.trim().split(/\r?\n/).slice(1)) {
    const [id, sex, country, age, kg, cm, , , type] = line.split(',');
    if (!id || !country || !['Male','Female'].includes(sex)) throw Error('Unexpected source columns');
    if (!children.has(id)) {
      // Choose a target age before looking at any outcomes. One example per child.
      const seed = createHash('sha256').update('growth-v1:' + id).digest();
      children.set(id, { id, gender: sex.toLowerCase(), country, visits: [],
        start: 180 + seed.readUInt16BE(0) % 339,
        split: seed[2] < 51 ? 'validation' : 'training' });
    }
    const child = children.get(id);
    if (child.country !== country || child.gender !== sex.toLowerCase()) throw Error('Inconsistent subject');
    if (!Number.isInteger(+age) || +age < child.start - 75 || !(+cm > 0 && +kg > 0) ||
        !['Length','Height'].includes(type) || child.visits.some(v => v.ageDays === +age)) continue;
    child.visits.push({ ageDays:+age, weight:+kg, height:+cm, position:type === 'Length' ? 'lying' : 'standing' });
  }
  const sets = { training: [], validation: [], test: [] };
  for (const child of children.values()) {
    const [example] = examples([child], true);
    if (example && Math.round(example.x[1] * 1826) <= 548) {
      sets[child.country === 'India' ? 'test' : child.split].push({
        ...example, country: child.country, split: child.split,
      });
    }
  }
  return sets;
}

async function run() {
  const response = await fetch(source, { signal:AbortSignal.timeout(45000) });
  if (!response.ok) throw Error('Study download failed');
  const csv = await response.text();
  if (createHash('sha256').update(csv).digest('hex') !== sha256) throw Error('Review changed study data before training.');
  const sets = cohorts(csv);
  const counts = {};
  for (const [name, rows] of Object.entries(sets)) {
    if (new Set(rows.map(row => row.y)).size !== 2) throw Error('Missing outcome class');
    counts[name] = { total:rows.length, cases:rows.filter(row => row.y).length };
  }
  const history = fit(sets);
  const single = fit(Object.fromEntries(Object.entries(sets).map(([name, rows]) =>
    [name, rows.map(({x,y}) => ({ x:x.slice(0,5), y }))])));
  const baseline = evaluate(sets.test, () => 0);
  const countries = compareCountries(Object.values(sets).flat());
  const model = { version:3, source, sha256, counts, ...history, single, baseline, countries };
  writeFileSync(path.join(__dirname, '../data/growthForecast.json'), JSON.stringify(model, null, 2) + '\n');
  console.log({counts, history:history.metrics, sensitive:history.sensitive});
  console.table(countries);
}

function countrySplit(rows, country) {
  const sets = { training: [], validation: [], test: [] };
  for (const row of rows) sets[row.country === country ? 'test' : row.split].push(row);
  return sets;
}

function compareCountries(rows) {
  return [...new Set(rows.map(r => r.country))].sort().map(country => {
    const sets = countrySplit(rows, country);
    const { metrics, sensitive } = fit(sets);
    return { country, total:sets.test.length, cases:metrics.tp + metrics.fn,
      found:metrics.tp, falseAlarms:metrics.fp,
      sensitiveFound:sensitive.metrics.tp, sensitiveFalseAlarms:sensitive.metrics.fp };
  });
}

// Choose the highest cutoff that detects at least 80% of validation cases.
// This is an exploratory comparison, not a clinical target.
function sensitivityCutoff(validation, predict) {
  const scores = validation.filter(r => r.y === 1).map(r => predict(r.x)).sort((a,b) => b-a);
  if (!scores.length) throw Error('Cannot choose a cutoff without validation cases.');
  return scores[Math.ceil(scores.length * 0.8) - 1];
}

function fit(sets) {
  const weights = train(sets.training);
  const predict = x => probability(weights, x);
  let threshold = 0.5, best = -1;
  for (let i = 1; i <= 99; i++) {
    const { f1 } = evaluate(sets.validation, predict, i / 100);
    if (f1 > best) { best = f1; threshold = i / 100; }
  }
  const cutoff = sensitivityCutoff(sets.validation, predict);
  const metrics = evaluate(sets.test, predict, threshold);
  const sensitive = { threshold:cutoff, metrics:evaluate(sets.test, predict, cutoff) };
  return { weights, threshold, metrics, sensitive };
}
if (require.main === module) run().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { cohorts, countrySplit, sensitivityCutoff };
