const model = require('../data/growthForecast.json');
const { assessGrowth } = require('./whoGrowthService');
const trend = require('./growthTrend');

function features(growth) {
  if (!growth || growth.requires_review || growth.health_status === 'unassessed' ||
      !Number.isInteger(growth.age_days) || growth.age_days < 180 || growth.age_days > 548 ||
      growth.classifications?.waz !== 'normal' && growth.classifications?.waz !== 'above_expected_weight') return null;
  const { waz, haz, baz } = growth.z_scores;
  if (![waz,haz,baz].every(Number.isFinite)) return null;
  return [1, growth.age_days / 1826, waz, haz, baz];
}

function probability(weights, x) {
  return 1 / (1 + Math.exp(-x.reduce((sum, v, i) => sum + v * weights[i], 0)));
}

// The public API returns only fixed examples. No profile data is accepted.
function forecastDemo() {
  const examples = [[8, 8.9], [9.3, 10]].map(([earlierWeight, weight]) => {
    const ageDays = 450, height = 78;
    const previous = { ageDays:390, height:76, weight:earlierWeight };
    const earlier = assessGrowth({ gender:'male', height:previous.height, weight:previous.weight,
      position:'lying', dob:new Date(0), referenceDate:new Date(previous.ageDays * 86400000) });
    const growth = assessGrowth({ gender: 'male', height, weight, position: 'lying',
      dob: new Date(0), referenceDate: new Date(ageDays * 86400000) });
    const x = features(growth);
    const changes = trend(growth, earlier);
    return { ageDays, height, weight, previous, current: growth.classifications.waz,
      singleFlagged: x ? probability(model.single.weights, x) >= model.single.threshold : null,
      flagged: x && changes ? probability(model.weights, x.concat(changes)) >= model.threshold : null };
  });
  return { examples, counts: model.counts, metrics: model.metrics, single: model.single.metrics,
    baseline: model.baseline, sensitive: model.sensitive.metrics, countries: model.countries };
}

module.exports = { features, probability, forecastDemo };
