// Offline research only. No database or application connections.
const fs = require('node:fs');
const { assessGrowth } = require('../services/whoGrowthService');
const day = 86400000;

// One baseline per child. Use the closest eligible follow-up to day 90.
function examples(children, withHistory = false) {
  const seen = new Set();
  const rows = [];
  for (const { id, gender, visits, start } of children) {
    if (typeof id !== 'string' || !id.trim() || seen.has(id.trim())) throw Error('Use one unique study ID per child.');
    seen.add(id.trim());
    if (!['female', 'male'].includes(gender) || !Array.isArray(visits)) throw Error('Check sex and visits.');
    const ages = new Set();
    const valid = [];
    for (const { ageDays, height, weight, position } of visits) {
      if (!Number.isInteger(ageDays) || ageDays < 0 || ages.has(ageDays) ||
          !Number.isFinite(height) || !Number.isFinite(weight)) throw Error('Check visit ages and measurements.');
      ages.add(ageDays);
      if (ageDays > 1826) continue;
      const g = assessGrowth({ gender, height, weight, position,
        dob: new Date(0), referenceDate: new Date(ageDays * day) });
      if (!g.requires_review && g.health_status !== 'unassessed') valid.push(g);
    }
    valid.sort((a,b) => a.age_days - b.age_days);
    const first = withHistory ? valid.find(v => v.age_days >= start) : valid[0];
    if (!first || first.classifications.waz.includes('underweight')) continue;
    const distance = visit => Math.abs(visit.age_days - first.age_days - 90);
    const next = valid.filter(v => distance(v) <= 15).sort((a,b) => distance(a) - distance(b))[0];
    if (!next) continue;
    const { waz, haz, baz } = first.z_scores;
    const x = [1, first.age_days / 1826, waz, haz, baz];
    if (withHistory) {
      const distanceToPrior = v => Math.abs(first.age_days - v.age_days - 60);
      const prior = valid.filter(v => distanceToPrior(v) <= 15)
        .sort((a,b) => distanceToPrior(a) - distanceToPrior(b))[0];
      const change = prior && require('../services/growthTrend')(first, prior);
      if (!change) continue;
      x.push(...change);
    }
    rows.push({ x,
      y: Number(next.classifications.waz.includes('underweight')) });
  }
  return rows;
}

const probability = (weights, x) => 1 / (1 + Math.exp(-x.reduce((sum, v, i) => sum + v * weights[i], 0)));

function train(rows) {
  const weights = rows[0].x.map(() => 0);
  for (let step = 0; step < 600; step++) {
    const gradient = weights.map(() => 0);
    for (const { x, y } of rows) {
      const error = probability(weights, x) - y;
      for (let i = 0; i < x.length; i++) gradient[i] += error * x[i];
    }
    for (let i = 0; i < weights.length; i++) {
      weights[i] -= 0.1 * (gradient[i] / rows.length + (i ? 0.01 * weights[i] : 0));
    }
  }
  return weights;
}

function evaluate(rows, predict, threshold = 0.5) {
  let tp = 0, tn = 0, fp = 0, fn = 0;
  for (const { x, y } of rows) {
    if (predict(x) >= threshold) y ? tp++ : fp++;
    else y ? fn++ : tn++;
  }
  const ratio = (a,b) => b ? a / b : null;
  return { tp, tn, fp, fn, accuracy: ratio(tp + tn, rows.length),
    precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn), f1: ratio(2*tp, 2*tp + fp + fn) };
}

function study(children) {
  // Cohorts must be assigned before training. Reject ID overlap across both groups.
  if (!Array.isArray(children) || children.some(c => !['train','test'].includes(c.group))) {
    throw Error('Assign each child to train or test.');
  }
  const ids = children.map(c => String(c.id).trim());
  if (new Set(ids).size !== ids.length) throw Error('Duplicate child across study records.');
  const cohort = group => examples(children.filter(c => c.group === group));
  const training = cohort('train'), testing = cohort('test');
  const counts = { supplied: children.length, train: training.length, test: testing.length };
  if ([training, testing].some(rows => new Set(rows.map(row => row.y)).size < 2)) {
    return { counts, status: 'Insufficient data. Both groups need children with and without the outcome.' };
  }
  const weights = train(training);
  const prevalence = training.reduce((sum, row) => sum + row.y, 0) / training.length;
  return { counts, status: 'Research only. Not validated for child care.',
    logisticRegression: evaluate(testing, x => probability(weights, x)),
    majorityBaseline: evaluate(testing, () => prevalence) };
}

if (require.main === module) {
  if (!process.argv[2]) throw Error('Supply a local study JSON file. See GROWTH_STUDY.md.');
  console.log(JSON.stringify(study(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))), null, 2));
}
module.exports = { examples, study, train, evaluate, probability };
