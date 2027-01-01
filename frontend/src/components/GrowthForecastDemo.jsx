import React, { useState } from 'react';
import { aiAPI } from '../services/api';

const percent = value => value == null ? 'Unavailable' : Math.round(value * 1000) / 10 + '%';

export default function GrowthForecastDemo() {
  const [study, setStudy] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function load(event) {
    if (!event.currentTarget.open || study || loading) return;
    setLoading(true);
    setFailed(false);
    try { setStudy(await aiAPI.growthDemo()); }
    catch { setFailed(true); }
    finally { setLoading(false); }
  }
  const m = study?.metrics;
  return <details className="section forecast-demo" onToggle={load}>
    <summary>Demo only · Could a child become underweight in three months?</summary>
    <p>These are made-up examples. Keep using the regular growth check for children in your centre.</p>
    {loading && <p>Loading examples…</p>}
    {failed && <p role="alert">Examples unavailable. Close and reopen this section to try again.</p>}
    {study && <>
      <p>The model compares weight and height for age at two visits. It looks for a chance of low weight for age about three months after the second visit.</p>
      <div className="forecast-examples">
        {study.examples.map((item, i) => <article key={item.weight}>
          <strong>Example {i + 1}</strong>
          <p>Two months ago · {item.previous.height} cm · {item.previous.weight} kg</p>
          <p>Today · Boy aged {item.ageDays} days · {item.height} cm · {item.weight} kg</p>
          <p>Weight today · {item.current === 'normal' ? 'In range for age' : 'Check weight for age'}</p>
          <strong>{item.flagged == null ? 'No estimate available' : item.flagged ?
            'The model flagged possible low weight in three months.' :
            'The model did not flag this example.'}</strong>
        </article>)}
      </div>
      <h4>What happens when we give more warnings?</h4>
      <p>We tested each setting on the same {study.counts.test.total} children in India. {m.tp + m.fn} became underweight.</p>
      <div className="records-table-wrapper"><table className="records-table">
        <thead><tr><th>Setting</th><th>Cases found</th><th>Cases missed</th><th>False alarms</th></tr></thead>
        <tbody>{[study.single, m, study.sensitive].map((result, index) => <tr key={index}>
          <th scope="row">{['One visit','Two visits (examples above)','Two visits with more warnings'][index]}</th>
          <td>{result.tp}</td><td>{result.fn}</td><td>{result.fp}</td>
        </tr>)}</tbody>
      </table></div>
      <p>With more warnings, only {study.sensitive.tp} of {study.sensitive.tp + study.sensitive.fp} warnings were correct.
        A false alarm means a child was flagged but was not underweight at the next study check.</p>
      <p><strong>For demonstration only.</strong> Results varied across countries. Do not use these warnings to decide a child's care.</p>
      <details>
        <summary>Compare results across countries</summary>
        <p>For each row, we trained the two-visit model using other countries. We kept children from the country shown out of training and out of the choice of warning setting.</p>
        <div className="records-table-wrapper"><table className="records-table">
          <thead><tr><th>Country</th><th>Children tested</th><th>Cases found</th><th>False alarms</th>
            <th>Cases found with more warnings</th><th>False alarms with more warnings</th></tr></thead>
          <tbody>{study.countries.map(row => <tr key={row.country}>
            <th scope="row">{row.country}</th><td>{row.total}</td>
            <td>{row.found} of {row.cases}</td><td>{row.falseAlarms}</td>
            <td>{row.sensitiveFound} of {row.cases}</td><td>{row.sensitiveFalseAlarms}</td>
          </tr>)}</tbody>
        </table></div>
        <p>Some groups had very few cases. These results can change substantially in a new group of children.</p>
      </details>
      <details>
        <summary>View study details</summary>
        <p>We used MAL-ED growth records from {study.counts.training.total} children to train the model
          and {study.counts.validation.total} others to choose when to flag a result. The Indian test records were kept separate.</p>
        <p>Both models use age and growth scores. The second also uses changes over about 60 days. For the extra warnings we chose a cutoff that found at least 8 in 10 cases in the group used to choose the setting. Results can differ in the test group.</p>
        <p>Two visits · Accuracy {percent(m.accuracy)} · Precision {percent(m.precision)} · Recall {percent(m.recall)} · F1 {m.f1?.toFixed(2)}</p>
        <p>Always predicting no new cases would give {percent(study.baseline.accuracy)} accuracy and miss every case.</p>
      </details>
    </>}
  </details>;
}
