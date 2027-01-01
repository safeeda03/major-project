export const profileFields = [
  ['dateOfBirth', 'Date of birth', 'date'], ['address', 'Home address'], ['locality', 'Village or ward'],
  ['gender', 'Gender'], ['emergencyName', 'Emergency contact or guardian'],
  ['emergencyPhone', 'Emergency phone', 'tel'], ['conditions', 'Health conditions'],
  ['allergies', 'Allergies'], ['medicines', 'Current medicines'], ['supportNeeds', 'Nutrition, mobility or other support needs'],
  ['expectedDelivery', 'Expected delivery date', 'date', 'Pregnant woman'],
  ['deliveryDate', 'Date of delivery', 'date', 'Lactating mother'],
];
export const measurements = [
  ['weight', 'Weight (kg)'], ['height', 'Height (cm)'], ['hemoglobin', 'Haemoglobin (g/dL)'],
  ['systolic', 'Systolic BP (mmHg)'], ['diastolic', 'Diastolic BP (mmHg)'],
];
export const visitFields = [['date', 'Visit date', 'date'], ...measurements, ['notes', 'Notes and advice'], ['nextVisit', 'Next visit', 'date']];
export const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const describe = visit => measurements.filter(([key]) => visit[key] != null)
  .map(([key, label]) => label + ' ' + visit[key]).join(' · ');

export const topics = ['Checkup', 'Nutrition support', 'Profile assistance', 'Home visit', 'Other support'];
export const shortDate = value => value ? new Date(value.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export function overview(profile, data) {
  const { history, messages } = data;
  const next = history[0]?.nextVisit;
  const days = next ? Math.round((Date.parse(next) - Date.parse(today())) / 86400000) : null;
  const timing = days == null ? 'No date scheduled' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow'
    : days < 0 ? Math.abs(days) + (days === -1 ? ' day overdue' : ' days overdue') : 'In ' + days + ' days';
  const [title, detail, topic] = ({
    'Pregnant woman': ['Pregnancy support', profile.expectedDelivery ? 'Expected delivery · ' + shortDate(profile.expectedDelivery) : 'Add your expected delivery date to your profile.', 'Checkup'],
    'Lactating mother': ['Mother & baby', profile.deliveryDate ? 'Delivery date · ' + shortDate(profile.deliveryDate) : 'Add your delivery date to your profile.', 'Nutrition support'],
    'Elderly person': ['Support at home', profile.emergencyName ? 'Emergency contact · ' + profile.emergencyName : 'Add an emergency contact to your profile.', 'Home visit'],
    Teenager: ['Teen support', 'Ask your worker about nutrition or a checkup.', 'Nutrition support'],
  })[profile.category] || ['Personal support', 'Tell your worker what help you need.', 'Other support'];
  const stats = measurements.map(([key, label]) => {
    const [last, previous] = history.filter(row => row[key] != null);
    if (!last) return null;
    const diff = previous && +(last[key] - previous[key]).toFixed(2);
    return { key, label, value: last[key], date: shortDate(last.date),
      change: previous ? (diff > 0 ? '+' : '') + diff + ' since ' + shortDate(previous.date) : 'First reading' };
  }).filter(Boolean);
  return { title, detail, topic, next, timing, overdue: days < 0, stats, unread: messages.filter(m => !m.read).length };
}
