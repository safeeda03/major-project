import React, { useEffect, useMemo, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { aiAPI, beneficiaryAPI, healthAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

function formatPosition(record) {
  const automatic = !record.position || record.position === 'auto';
  const position = automatic ? record.resolved_position : record.position;
  const label = { lying: 'Lying length', standing: 'Standing height' }[position];
  return label ? label + (automatic ? ' (Auto)' : ' (Manual)') : '—';
}


const formatZ = (value) => (value === null || value === undefined ? '—' : value > 0 ? `+${value}` : String(value));

const Health = () => {
  const { user } = useAuth();
  const isParent = user?.role === 'parent';
  const [formData, setFormData] = useState({
    beneficiary_id: '',
    height: '', position: 'auto',
    weight: '',
    date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }),
  });
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [records, setRecords] = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(false);

  useEffect(() => {
    if (isParent) {
      const loadChildren = async () => {
        setRecordsLoading(true);
        setError('');
        try {
          const linkedChildren = await beneficiaryAPI.getByParent(user.id || user.user_id || user._id);
          setBeneficiaries(linkedChildren);
          setSelectedChildId(linkedChildren[0]?.beneficiary_id || '');
        } catch (err) {
          setError(err.message || 'Could not load child profiles.');
        } finally {
          setRecordsLoading(false);
        }
      };
      loadChildren();
      return;
    }

    const loadWorkerData = async () => {
      setRecordsLoading(true);
      try {
        const [allBeneficiaries, allHealth] = await Promise.all([
          beneficiaryAPI.getAll(),
          healthAPI.getAll(),
        ]);
        setBeneficiaries(allBeneficiaries);
        setRecords(allHealth);
      } catch (err) {
        setError(err.message || 'Could not load health records.');
      } finally {
        setRecordsLoading(false);
      }
    };
    loadWorkerData();
  }, [isParent, user]);

  useEffect(() => {
    if (!isParent || !selectedChildId) {
      if (isParent) setRecords([]);
      return;
    }
    const loadRecords = async () => {
      setRecordsLoading(true);
      setError('');
      try {
        setRecords(await healthAPI.getByBeneficiary(selectedChildId));
      } catch (err) {
        setError(err.message || 'Could not load health records.');
      } finally {
        setRecordsLoading(false);
      }
    };
    loadRecords();
  }, [isParent, selectedChildId]);

  const sortedRecords = useMemo(() => [...records].sort((a, b) => new Date(b.date) - new Date(a.date)), [records]);
  const beneficiaryById = useMemo(() => Object.fromEntries(beneficiaries.map((b) => [b.beneficiary_id, b])), [beneficiaries]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setPreview(null);
  };

  const handlePreviewWHO = async () => {
    if (!formData.beneficiary_id || !formData.height || !formData.weight) {
      setError('Select a beneficiary and enter height and weight to preview the WHO Z-score assessment.');
      return;
    }
    setPreviewLoading(true);
    setError('');
    try {
      const result = await aiAPI.assess(formData);
      setPreview(result);
    } catch (err) {
      setError(err.message || 'Could not compute WHO assessment.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await healthAPI.create(formData);
      const who = response.whoAssessment;
      setMessage(who
        ? `${response.message || 'Health record saved!'} WHO: ${who.who_classification} (Risk: ${who.riskLevel?.toUpperCase()}).`
        : (response.message || 'Health record saved successfully!'));
      setPreview(who || null);
      setFormData({ beneficiary_id: '', height: '', position: 'auto', weight: '', date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }) });
      setRecords(await healthAPI.getAll());
    } catch (err) {
      setError(err.message || 'Failed to save health record');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <Navbar />
      <div className="page-content">
        <Sidebar role={isParent ? 'parent' : 'worker'} />
        <main className="main-content">
          <h2>Health &amp; WHO Growth Monitoring</h2>
          {isParent ? (
            <div className="form-container records-wide">
              <h3>Health Records Added by Your Anganwadi Worker</h3>
              <p>Assessed using WHO 2006 Child Growth Standards (Z-scores) for children aged 0–60 months.</p>
              {error && <div className="error-message">{error}</div>}
              {!recordsLoading && beneficiaries.length > 0 && (
                <p><strong>Child:</strong> {beneficiaries[0].name} ({beneficiaries[0].beneficiary_id})</p>
              )}
              {recordsLoading ? <p>Loading health records...</p> : !beneficiaries.length ? (
                <p>No child profile is linked to this parent account.</p>
              ) : (
                <div className="records-table-wrapper">
                  <table className="records-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Measurement position</th>
                        <th>Height</th>
                        <th>Weight</th>
                        <th>BMI</th>
                        <th>WAZ</th>
                        <th>HAZ</th>
                        <th>BAZ</th>
                        <th>WHO Classification</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRecords.length ? sortedRecords.map((record) => (
                        <tr key={record._id}>
                          <td>{record.date ? new Date(record.date).toLocaleDateString() : '—'}</td>
                          <td>{formatPosition(record)}</td>
                          <td>{record.height} cm</td>
                          <td>{record.weight} kg</td>
                          <td>{record.bmi ?? '—'}</td>
                          <td>{formatZ(record.z_scores?.waz)}</td>
                          <td>{formatZ(record.z_scores?.haz)}</td>
                          <td>{formatZ(record.z_scores?.baz)}</td>
                          <td>{record.who_classification || '—'}</td>
                          <td>{record.health_status || '—'}</td>
                        </tr>
                      )) : <tr><td colSpan="10">No health records have been added for this child.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="form-container">
                <h3>Add Health Measurement</h3>
                <p className="form-hint">For children 0–60 months, WHO daily tables provide WAZ, HAZ and BAZ. Rule-based screening points are not a probability or a diagnosis.</p>
                <form onSubmit={handleSubmit}>
                  <div className="form-group">
                    <label>Beneficiary</label>
                    <select name="beneficiary_id" value={formData.beneficiary_id} onChange={handleChange} required>
                      <option value="">Select beneficiary</option>
                      {beneficiaries.filter(b => (b.beneficiary_type || 'child') === 'child').map((b) => (
                        <option key={b._id} value={b.beneficiary_id}>
                          {b.name} ({b.beneficiary_id} — {b.beneficiary_type?.replace('_', ' ')})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group"><label htmlFor="position">Measurement position</label>
                    <select id="position" name="position" value={formData.position} onChange={handleChange}>
                      <option value="auto">Assume age-appropriate position</option>
                      <option value="lying">Lying length</option>
                      <option value="standing">Standing height</option>
                    </select>
                  </div>
                  <div className="form-group"><label>Length or height (cm)</label><input type="number" step="0.1" min="20" max="250" name="height" value={formData.height} onChange={handleChange} required /></div>
                  <div className="form-group"><label>Weight (kg)</label><input type="number" step="0.1" min="0.5" max="250" name="weight" value={formData.weight} onChange={handleChange} required /></div>
                  <div className="form-group"><label htmlFor="health-dob">DOB</label><input id="health-dob" type="date" value={beneficiaryById[formData.beneficiary_id]?.dob?.slice(0, 10) || ''} readOnly /></div>
                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button type="button" className="secondary-btn" onClick={handlePreviewWHO} disabled={previewLoading || loading}>
                      {previewLoading ? 'Calculating...' : 'Preview WHO Z-Scores & Rule-based Risk'}
                    </button>
                    <button type="submit" className="submit-btn" disabled={loading}>
                      {loading ? 'Saving...' : 'Save Health Record'}
                    </button>
                  </div>
                  {message && <div className="success-message">{message}</div>}
                  {error && <div className="error-message">{error}</div>}
                </form>

                {preview && (
                  <div className="form-container" style={{ marginTop: '1rem', borderLeft: '4px solid #165C55' }}>
                    <h4>WHO Growth &amp; Rule-based Risk Preview</h4>
                    <p><strong>Standard:</strong> {preview.standard_used === 'who_lms_0_60m' ? `WHO 2006 LMS (${preview.age_months} months)` : 'Outside the supported child reference'}</p>
                    <p><strong>Classification:</strong> {preview.who_classification}</p>
                    {preview.adjusted_height && <p>WHO calculation uses {preview.adjusted_height} cm at {preview.age_days} days.</p>}
                    <p><strong>BMI:</strong> {preview.bmi} &nbsp;|&nbsp; <strong>WAZ:</strong> {formatZ(preview.z_scores?.waz)} &nbsp;|&nbsp; <strong>HAZ:</strong> {formatZ(preview.z_scores?.haz)} &nbsp;|&nbsp; <strong>BAZ:</strong> {formatZ(preview.z_scores?.baz)}</p>
                    <p><strong>Rule-based Risk Level:</strong> <span className={`severity-badge alert-${preview.riskLevel === 'critical' ? 'high' : preview.riskLevel}`}>{preview.riskLevel?.toUpperCase()}</span> (Score: {preview.riskScore}/100)</p>
                    {preview.factors?.length > 0 && (
                      <>
                        <p><strong>Risk Factors:</strong></p>
                        <ul className="recommendation-list">{preview.factors.map((f, i) => <li key={i}>{f}</li>)}</ul>
                      </>
                    )}
                    <p><strong>Recommendations:</strong></p>
                    <ul className="recommendation-list">{(preview.recommendations || []).map((r, i) => <li key={i}>{r}</li>)}</ul>
                  </div>
                )}
              </div>

              <div className="form-container records-container records-wide">
                <h3>Recent Health Records ({sortedRecords.length})</h3>
                <div className="records-table-wrapper">
                  <table className="records-table">
                    <thead>
                      <tr>
                        <th>DOB</th>
                        <th>Beneficiary</th>
                        <th>Measurement position</th>
                        <th>Height</th>
                        <th>Weight</th>
                        <th>BMI</th>
                        <th>WAZ</th>
                        <th>HAZ</th>
                        <th>BAZ</th>
                        <th>WHO Classification</th>
                        <th>Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRecords.length ? sortedRecords.slice(0, 50).map((record) => (
                        <tr key={record._id}>
                          <td>{beneficiaryById[record.beneficiary_id]?.dob ? new Date(beneficiaryById[record.beneficiary_id].dob).toLocaleDateString(undefined, { timeZone: 'UTC' }) : '—'}</td>
                          <td>{beneficiaryById[record.beneficiary_id]?.name ? `${beneficiaryById[record.beneficiary_id]?.name} (${record.beneficiary_id})` : record.beneficiary_id}</td>
                          <td>{formatPosition(record)}</td>
                          <td>{record.height} cm</td>
                          <td>{record.weight} kg</td>
                          <td>{record.bmi ?? '—'}</td>
                          <td>{formatZ(record.z_scores?.waz)}</td>
                          <td>{formatZ(record.z_scores?.haz)}</td>
                          <td>{formatZ(record.z_scores?.baz)}</td>
                          <td>{record.who_classification || record.health_status || '—'}</td>
                          <td>{record.risk_level ? `${record.risk_level} (${record.risk_score ?? 0})` : '—'}</td>
                        </tr>
                      )) : <tr><td colSpan="11">No health records yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default Health;
