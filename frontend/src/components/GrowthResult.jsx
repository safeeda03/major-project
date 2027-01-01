import React from 'react';

export const metrics = { waz: 'Weight for age', haz: 'Height for age', baz: 'BMI for age', whz: 'Weight for height' };
const labels = {
  normal: 'In range', underweight: 'Underweight', severely_underweight: 'Very underweight',
  above_expected_weight: 'Above expected weight', stunted: 'Short for age',
  severely_stunted: 'Very short for age', very_tall: 'Very tall for age',
  wasted: 'Low weight for height', severely_wasted: 'Very low weight for height',
  thinness: 'Thin for age', severe_thinness: 'Very thin for age',
  low_bmi_for_age: 'Low BMI for age', very_low_bmi_for_age: 'Very low BMI for age',
  risk_of_overweight: 'At risk of overweight', overweight: 'Overweight', obese: 'Obesity range',
};

export function resultFor(record, key) {
  if (record.requires_review) return { text: 'Recheck measurements', level: 'review' };
  const code = record.classifications?.[key];
  if (!labels[code]) return { text: 'Not available', level: 'missing' };
  const severe = code.startsWith('severe') || ['very_low_bmi_for_age', 'obese'].includes(code);
  return { text: labels[code], level: code === 'normal' ? 'normal' : severe ? 'severe' : 'review' };
}

export function overall(record) {
  if (record.requires_review) return 'Check dates and measurements again';
  const results = Object.keys(metrics).map(key => resultFor(record, key));
  const concerns = results.filter(r => r.level === 'severe');
  if (concerns.length) return concerns.map(r => r.text).join(', ') + '. Needs follow-up';
  const review = results.filter(r => r.level === 'review');
  if (review.length) return review.map(r => r.text).join(', ') + '. Check growth';
  if (record.health_status === 'unassessed' || !results.some(r => r.level === 'normal')) return 'Check missing measurements or child details';
  return 'Available results in range';
}

export function GrowthResult({ record, metric }) {
  const { text, level } = resultFor(record, metric);
  return <span className={'growth-result ' + level}>{text}</span>;
}

export function GrowthSummary({ record, expanded = false }) {
  return <div className="growth-summary">
    <strong>{overall(record)}</strong>
    {expanded && Object.entries(metrics).map(([key, title]) =>
      <div key={key}>{title} <GrowthResult record={record} metric={key} /></div>)}
    <details>
      <summary>View details</summary>
      {record.adjusted_height && <div>Height used for scoring {record.adjusted_height} cm</div>}
      <div>BMI {record.bmi ?? '—'}</div>
      <strong>WHO Z-scores</strong>
      {Object.entries(metrics).map(([key, title]) => {
        const score = record.z_scores?.[key];
        return <div key={key}>{title} {Number.isFinite(score) ? score.toFixed(2) : '—'}</div>;
      })}
      <small>{record.who_classification}</small>
    </details>
  </div>;
}
