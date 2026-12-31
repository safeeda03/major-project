import React from 'react';
import { schedule } from '../services/immunization.mjs';

export default function ChildSchedule({ child, records, today }) {
  if (!child) return null;
  const rows = schedule(child, records, today);
  return <section className="form-container records-wide" aria-label="Age-based schedule">
    <h3>Age-based schedule for {child.name}</h3>
    {!rows.length ? <p>Check the child's date of birth to generate dates.</p> : <>
      <p>Based on birth date {child.dob.slice(0, 10)} and India's <a href="https://www.smc.gov.in/Content/Documents/Departments/Health/ImmunizationSchedule.pdf" target="_blank" rel="noreferrer">2023 National Immunization Schedule</a>.</p>
      <p>Planning dates only. Verify the vaccination card and local guidance with a health worker, especially for delayed doses. Only exact dose names are matched. An unmatched entry does not mean a dose was missed.</p>
      <div className="records-table-wrapper"><table className="records-table">
        <thead><tr><th>Age</th><th>Reference dates</th><th>Vaccines</th><th>Timing</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.age}>
          <td>{row.age}</td><td>{row.start}{row.until && ' to ' + row.until}</td>
          <td>{row.entries.map(entry => <div key={entry.name}>{entry.name}
            {entry.regional && ' (selected districts only)'}
            {entry.given && <strong> Recorded {entry.given}</strong>}
          </div>)}</td>
          <td>{row.entries.every(e => e.given || e.regional) ? 'Routine doses recorded' : row.status}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>;
}
