const dashboard = require('./dashboardService');

// Offline TF-IDF retrieval over a small, reviewable set of application intents.
// The index contains no patient data. Only matched read-only intents query MongoDB.
const intents = [
  ['growth', 'waz haz baz z scores zscore zscores bmi positive negative growth indicators mean meaning explain'],
  ['schedule', 'vaccination vaccinations vaccines vaccine overdue upcoming due schedule immunisation follow up pending'],
  ['attendance', 'attendance today present count attended children'],
  ['screening', 'screening risk high critical priority malnutrition alerts review'],
  ['maternal', 'maternal checkup antenatal pregnancy pregnant mothers lactating haemoglobin anc visits'],
  ['profiles', 'beneficiaries registered count dashboard total profiles'],
];
const words = text => [...new Set(text.toLowerCase().match(/[a-z]+/g) || [])];
const documents = intents.map(([, text]) => words(text));
const vocabulary = new Set(documents.flat());
const idf = new Map([...vocabulary].map(word =>
  [word, Math.log((1 + documents.length) / (1 + documents.filter(doc => doc.includes(word)).length)) + 1]));
const norm = tokens => Math.hypot(...tokens.map(key => idf.get(key)));

async function answer(message, user) {
  if (!user || /\b(add|save|create|register|delete|edit|update|mark|remove|change|record|history|report|ben\d+|diagnose|treatment|medicine|dose)\b/i.test(message)) return null;
  const query = words(message).filter(word => vocabulary.has(word));
  if (!query.length) return null;
  const matches = documents.map((doc, i) => ({
    key: intents[i][0],
    score: query.reduce((sum, word) => sum + (doc.includes(word) ? idf.get(word) ** 2 : 0), 0) / (norm(query) * norm(doc)),
  })).sort((a, b) => b.score - a.score);
  const { key, score } = matches[0];
  if (score < 0.24) return null;
  if (key === 'growth') return 'WAZ compares weight for age, HAZ compares length or height for age, and BAZ compares BMI for age. Positive means above the sex-specific reference median. Review all three together. Source: WHO Child Growth Standards.';
  if (key === 'maternal') return 'Workers can open Maternal Health, select a pregnant or lactating beneficiary, and enter a dated checkup. Review the visit history and follow-up date with a qualified health worker.';
  const stats = await dashboard(user);
  if (key === 'schedule') {
    const due = stats.vaccinationDue - stats.overdue;
    const dates = stats.schedule.slice(0, 5).map(d => d.beneficiaryId + ' / ' + d.vaccine + ' / ' + d.due);
    return ['Recorded vaccine follow-ups: ' + stats.overdue + ' overdue, ' + due + ' due today, ' + stats.upcoming + ' upcoming.', ...dates].join('\n');
  }
  if (key === 'attendance') return 'Marked present today (' + stats.today + '): ' + stats.todayAttendance + '. Half days are counted separately.';
  if (key === 'screening') return 'Rule-based screening flagged ' + stats.healthAlerts + ' high or critical profiles. These flags are for review only and do not establish a diagnosis.';
  return 'Registered profiles within your access: ' + stats.totalBeneficiaries + '.';
}
module.exports = answer;
