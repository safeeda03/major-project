import React, { useState } from 'react';
import { GrowthResult, overall } from './GrowthResult';

const indicators = {
  haz: 'Height or length for age',
  waz: 'Weight for age',
  whz: 'Weight for length or height',
  baz: 'BMI for age',
};

const explanations = {
  haz: 'Compares height with children of the same age and sex. A falling score can mean slower growth even when height increases.',
  waz: 'Compares weight at the same age and sex. Weight alone cannot identify overweight.',
  whz: 'Compares weight at the same length or height and sex. Check height for age separately to assess stunting.',
  baz: 'Compares body mass index with children of the same age and sex. The upper cutoffs change with the WHO reference.',
};

function chartBands(metric, older, limit) {
  const high = { haz: 3, waz: 2, whz: 1, baz: 1 }[metric];
  const severe = metric === 'whz' || metric === 'baz' ? (older ? 2 : 3) : limit;
  return [
    [-limit, -3, '#fee2e2'], [-3, -2, '#fef3c7'], [-2, high, '#dcfce7'],
    [high, severe, '#fef3c7'], [severe, limit, '#fee2e2'],
  ];
}

export default function GrowthHistory({ records, profiles }) {
  const [child, setChild] = useState('');
  const [metric, setMetric] = useState('haz');
  const ids = [...new Set(records.map(r => r.beneficiary_id))];
  if (!ids.length) return null;
  const id = ids.includes(child) ? child : ids[0];
  const visits = records.filter(r => r.beneficiary_id === id).slice().reverse();
  const points = visits.filter(r => Number.isFinite(r.z_scores?.[metric]) && Number.isFinite(r.age_days));
  const start = points[0]?.age_days;
  const span = points.at(-1)?.age_days - start;
  const limit = Math.max(4, ...points.map(r => Math.ceil(Math.abs(r.z_scores[metric]))));
  const x = r => span ? 50 + 600 * (r.age_days - start) / span : 350;
  const y = z => 122 - 98 * z / limit;
  const date = r => r.date.slice(0, 10);
  const last = points.at(-1);
  const previous = points.at(-2);
  const older = last?.standard_used === 'who_2007';
  const mixed = metric === 'baz' && points.some(r => r.standard_used !== last.standard_used);
  const change = previous && previous.standard_used === last.standard_used
    ? Number((last.z_scores[metric] - previous.z_scores[metric]).toFixed(2)) : 0;
  const ticks = [...new Set([-limit, -3, -2, -1, 0, 1, 2, 3, limit])];
  return <section className="growth-history">
    <h3>WHO Z-score history</h3>
    <div className="growth-controls">
      <select aria-label="Chart child" value={id} onChange={e => setChild(e.target.value)}>
        {ids.map(key => <option key={key} value={key}>{profiles[key]?.name} ({key})</option>)}
      </select>
      <select aria-label="Growth indicator" value={metric} onChange={e => setMetric(e.target.value)}>
        {Object.entries(indicators).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {!last ? <p>No scores available for this indicator.</p> : <>
      <p aria-live="polite"><GrowthResult record={last} metric={metric} />
        {' · '}{date(last)} · WHO {older ? '2007' : '2006'}</p>
      <p>Overall result for this visit · <strong>{overall(last)}</strong></p>
      <details><summary>View details</summary>WHO Z-score {last.z_scores[metric].toFixed(2)}</details>
      {last !== visits.at(-1) && <p>The latest visit has no score for this indicator. Showing the last available result.</p>}
      {last.requires_review && <p className="growth-notice">{last.warnings?.join(' ')}</p>}
      {Math.abs(change) >= 2 && <p className="growth-notice">
        The score {change < 0 ? 'fell' : 'rose'} by {Math.abs(change).toFixed(2)} between {date(previous)} and {date(last)}.
        {' '}Recheck dates and measurements. This reminder uses a 2-point change between recorded scores, regardless of time elapsed.
      </p>}
      <svg viewBox="0 0 700 264" role="img" aria-label={indicators[metric] + ' Z-scores by measurement date for ' + id}>
        {!mixed && chartBands(metric, older, limit).map(([low, high, fill]) =>
          <rect key={low} x="42" width="618" y={y(high)} height={y(low)-y(high)} fill={fill} />)}
        {ticks.map(z => <g key={z}>
          <line x1="42" x2="660" y1={y(z)} y2={y(z)} stroke={z ? '#cbd5e1' : '#47768a'} strokeDasharray={z ? '4 4' : undefined} />
          <text x="30" y={y(z)+5} textAnchor="end" fill="#405569">{z}</text>
        </g>)}
        <polyline points={points.map(r => [x(r),y(r.z_scores[metric])].join(',')).join(' ')} fill="none" stroke="#1463ad" strokeWidth="3" />
        {points.map(r => <circle key={r._id} cx={x(r)} cy={y(r.z_scores[metric])} r="6" fill="#1463ad" stroke="white" strokeWidth="2">
          <title>{`${date(r)} · ${r.age_days} days · Z ${r.z_scores[metric]}`}</title>
        </circle>)}
        {span > 0 && <text x="42" y="251">{date(points[0])}</text>}
        <text x={span ? 660 : 350} y="251" textAnchor={span ? 'end' : 'middle'}>{date(last)}</text>
      </svg>
      <small>{mixed ? 'Shading hidden because these visits use different BMI cutoffs.' :
        'Green = expected range · Yellow = review · Red = severe low score or obesity range.'}</small>
      <p>{explanations[metric]}</p>
      <small>Zero marks the WHO median. Labels use scores before rounding. {points.length === 1 && 'Add another visit to see a trend.'}</small>
    </>}
  </section>;
}
