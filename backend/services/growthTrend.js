// Compare age-adjusted scores over a common 60-day interval.
function trend(current, earlier) {
  const gap = current.age_days - earlier.age_days;
  if (!(gap >= 45 && gap <= 75) || earlier.requires_review ||
      earlier.health_status === 'unassessed') return null;
  const changes = [];
  for (const key of ['waz', 'haz']) {
    const before = earlier.z_scores?.[key], now = current.z_scores?.[key];
    if (!Number.isFinite(before) || !Number.isFinite(now)) return null;
    changes.push((now - before) * 60 / gap);
  }
  return changes;
}
module.exports = trend;
