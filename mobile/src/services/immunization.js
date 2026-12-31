// India National Immunization Schedule, January 2023. Reference ages only.
const groups = [
  ['Birth', 0, 0, ['BCG', 'OPV-0', 'Hepatitis B birth dose']],
  ['6 weeks', 42, 0, ['OPV-1', 'RVV-1', 'fIPV-1', 'Pentavalent-1', 'PCV-1']],
  ['10 weeks', 70, 0, ['OPV-2', 'RVV-2', 'Pentavalent-2']],
  ['14 weeks', 98, 0, ['OPV-3', 'RVV-3', 'fIPV-2', 'Pentavalent-3', 'PCV-2']],
  ['9-12 months', 0, 9, ['MR-1', 'fIPV-3', 'PCV booster', 'JE-1'], 12],
  ['16-24 months', 0, 16, ['OPV booster', 'MR-2', 'DPT booster 1', 'JE-2'], 24],
  ['5-6 years', 0, 60, ['DPT booster 2'], 72],
  ['10 years', 0, 120, ['Td (10 years)']],
  ['16 years', 0, 192, ['Td (16 years)']],
];

export const doses = groups.flatMap(group => group[3]);

export function schedule(child, records, today) {
  const dob = child?.dob?.slice(0, 10);
  if (!dob || dob > today || (child.beneficiary_type && child.beneficiary_type !== 'child')) return [];
  const birth = new Date(dob);
  if (!Number.isFinite(+birth) || birth.toISOString().slice(0, 10) !== dob) return [];
  function target(days, months) {
    const date = new Date(birth);
    // Clamp month-end birthdays instead of rolling into the following month.
    date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    date.setUTCDate(Math.min(date.getUTCDate(), birth.getUTCDate()) + days);
    return date.toISOString().slice(0, 10);
  }
  const history = new Map(records.filter(r => r.beneficiary_id === child.beneficiary_id &&
    r.date?.slice(0, 10) >= dob && r.date.slice(0, 10) <= today)
    .map(r => [r.vaccine.trim().toLowerCase(), r.date.slice(0, 10)]));
  return groups.map(([age, days, months, names, end]) => {
    const start = target(days, months);
    const until = end && target(0, end);
    const status = today < start ? 'Upcoming' : today === start ? 'Starts today'
      : until && today <= until ? 'In age range' : 'Review history';
    return { age, start, until, status, entries: names.map(name => ({
      name, given: history.get(name.toLowerCase()), regional: name.startsWith('JE-')
    })) };
  });
}
