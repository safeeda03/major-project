import React from 'react';
import { Link } from 'react-router-dom';

export function position(centre) {
  const { latitude, longitude } = centre;
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180 ? [latitude, longitude] : null;
}

export function counts(summary, id) {
  if (!summary?.centreRisks) return null;
  return summary.centreRisks.find(row => row.centre_id === id) ||
    { children: 0, high: 0, moderate: 0, pending: 0, growthConcerns: 0 };
}

export const colors = {
  'High or critical': '#b91c1c',
  'Needs review': '#b45309',
  'Low risk': '#047857',
  'No results': '#64748b',
};

export function priority(row) {
  if (!row || row.children === row.pending) return 'No results';
  if (row.high) return 'High or critical';
  return row.moderate || row.growthConcerns || row.pending ? 'Needs review' : 'Low risk';
}

export function MapLink({ centre }) {
  return position(centre)
    ? <Link className="centre-map-link" to={'/map?centre=' + encodeURIComponent(centre.centre_id)}>View map</Link>
    : <span>Location missing</span>;
}

export function RiskCount({ row }) {
  if (!row) return 'Unavailable';
  if (!row.children) return 'No children';
  if (row.pending === row.children) return 'Not checked yet';
  return <strong style={{ color: colors[priority(row)] }}>{row.high} of {row.children - row.pending} checked</strong>;
}
