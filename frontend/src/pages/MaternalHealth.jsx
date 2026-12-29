import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { beneficiaryAPI, maternalAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const emptyForm = () => ({
  beneficiary_id: '',
  stage: 'pregnant',
  anc_visit_number: '',
  lmp_date: '',
  gestational_weeks: '',
  weight: '',
  blood_pressure_systolic: '',
  blood_pressure_diastolic: '',
  hemoglobin: '',
  ifa_tablets_given: '0',
  tt_dose: '',
  supplements: '',
  complications: '',
  next_anc_date: '',
  recommendations: '',
  notes: '',
  date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }),
});

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

export default function MaternalHealth() {
  const { user } = useAuth();
  const isSupervisor = user?.role === 'supervisor';
  const [editing, setEditing] = useState(null);
  const editVisit = record => {
    const values = emptyForm();
    for (const key of Object.keys(values)) {
      const value = record[key] ?? values[key];
      values[key] = key.endsWith('date') ? String(value).slice(0, 10) : value;
    }
    setEditing(record._id);
    setForm(values);
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [form, setForm] = useState(emptyForm());
  const [maternalBeneficiaries, setMaternalBeneficiaries] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [allBeneficiaries, allRecords] = await Promise.all([
        beneficiaryAPI.getAll(),
        maternalAPI.getAll(),
      ]);
      const eligible = allBeneficiaries.filter((b) => ['pregnant_woman', 'lactating_mother'].includes(b.beneficiary_type));
      setMaternalBeneficiaries(eligible);
      setRecords(allRecords);
    } catch (err) {
      setError(err.message || 'Could not load maternal health records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const nameById = Object.fromEntries(maternalBeneficiaries.map((b) => [b.beneficiary_id, b.name]));

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'beneficiary_id') {
      const selected = maternalBeneficiaries.find((b) => b.beneficiary_id === value);
      setForm((prev) => ({
        ...prev,
        beneficiary_id: value,
        stage: selected?.beneficiary_type === 'lactating_mother' ? 'lactating' : 'pregnant',
      }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const response = editing ? await maternalAPI.update(editing, form) : await maternalAPI.create(form);
      setEditing(null);
      const risk = response.record?.risk_level;
      setMessage(`Maternal checkup saved. Risk level: ${risk?.toUpperCase() || 'LOW'}.`);
      setForm(emptyForm());
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not save maternal health record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record) => {
    if (!window.confirm(`Delete maternal checkup for ${record.beneficiary_id}?`)) return;
    try {
      await maternalAPI.delete(record._id);
      setMessage('Maternal record deleted.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not delete record.');
    }
  };

  const highRiskCount = records.filter((r) => r.risk_level === 'high').length;

  return (
    <div className="page">
      <Navbar />
      <div className="page-content">
        <Sidebar role={isSupervisor ? 'supervisor' : 'worker'} />
        <main className="main-content">
          <h2>Maternal Health Monitoring</h2>
          <p>Antenatal (ANC) and postnatal care tracking with rule-based anaemia, blood pressure, and danger-sign risk screening.</p>
          {error && <div className="error-message">{error}</div>}
          {message && <div className="success-message">{message}</div>}

          <div className="stats-grid">
            <div className="stat-card"><h3>Eligible Mothers</h3><div className="stat-value">{maternalBeneficiaries.length}</div><p>Pregnant &amp; lactating</p></div>
            <div className="stat-card"><h3>Total Checkups</h3><div className="stat-value">{records.length}</div><p>Saved ANC / PNC visits</p></div>
            <div className="stat-card"><h3>High-Risk Checkups</h3><div className="stat-value">{highRiskCount}</div><p>Require ANM/doctor review</p></div>
          </div>

          {!isSupervisor && (
            <div className="form-container">
              <h3>Record ANC / Maternal Checkup</h3>
              {!loading && maternalBeneficiaries.length === 0 ? (
                <p>No pregnant women or lactating mothers are registered at your centre yet. Register one from Beneficiaries first.</p>
              ) : (
                <form onSubmit={handleSubmit}>
                  <div className="form-group">
                    <label>Beneficiary</label>
                    <select disabled={!!editing} name="beneficiary_id" value={form.beneficiary_id} onChange={handleChange} required>
                      <option value="">Select pregnant woman / lactating mother</option>
                      {maternalBeneficiaries.map((b) => (
                        <option key={b._id} value={b.beneficiary_id}>
                          {b.name} ({b.beneficiary_id} — {b.beneficiary_type === 'lactating_mother' ? 'Lactating' : 'Pregnant'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Stage</label>
                    <select name="stage" value={form.stage} onChange={handleChange}>
                      <option value="pregnant">Pregnant</option>
                      <option value="lactating">Lactating</option>
                    </select>
                  </div>
                  <div className="form-group"><label>Checkup Date</label><input type="date" name="date" value={form.date} onChange={handleChange} required /></div>
                  <div className="form-group"><label>ANC Visit Number</label><input type="number" min="1" max="12" name="anc_visit_number" value={form.anc_visit_number} onChange={handleChange} placeholder="e.g. 1, 2, 3, 4" /></div>
                  {form.stage === 'pregnant' && <>
                    <div className="form-group"><label>LMP Date (auto-calculates EDD)</label><input type="date" name="lmp_date" value={form.lmp_date} onChange={handleChange} /></div>
                    <div className="form-group"><label>Gestational Weeks</label><input type="number" min="0" max="45" name="gestational_weeks" value={form.gestational_weeks} onChange={handleChange} /></div>
                  </>}
                  <div className="form-group"><label>Weight (kg)</label><input type="number" step="0.1" min="20" max="200" name="weight" value={form.weight} onChange={handleChange} /></div>
                  <div className="form-group"><label>Hemoglobin (g/dL)</label><input type="number" step="0.1" min="2" max="22" name="hemoglobin" value={form.hemoglobin} onChange={handleChange} placeholder="e.g. 11.2" /></div>
                  <div className="form-group"><label>BP Systolic (mmHg)</label><input type="number" min="50" max="260" name="blood_pressure_systolic" value={form.blood_pressure_systolic} onChange={handleChange} placeholder="e.g. 120" /></div>
                  <div className="form-group"><label>BP Diastolic (mmHg)</label><input type="number" min="30" max="160" name="blood_pressure_diastolic" value={form.blood_pressure_diastolic} onChange={handleChange} placeholder="e.g. 80" /></div>
                  <div className="form-group"><label>IFA Tablets Given</label><input type="number" min="0" name="ifa_tablets_given" value={form.ifa_tablets_given} onChange={handleChange} /></div>
                  <div className="form-group">
                    <label>TT / Td Dose</label>
                    <select name="tt_dose" value={form.tt_dose} onChange={handleChange}>
                      <option value="">None / Not recorded</option>
                      <option value="TT1">TT1</option>
                      <option value="TT2">TT2</option>
                      <option value="TT Booster">TT Booster</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                  <div className="form-group"><label>Next ANC / Follow-up Date</label><input type="date" name="next_anc_date" value={form.next_anc_date} onChange={handleChange} /></div>
                  <div className="form-group"><label>Complications / Danger Signs</label><textarea name="complications" value={form.complications} onChange={handleChange} placeholder="e.g. swelling, dizziness, bleeding, fever..." /></div>
                  <div className="form-group"><label>Supplements / Recommendations</label><textarea name="recommendations" value={form.recommendations} onChange={handleChange} placeholder="IFA, calcium, nutrition counselling..." /></div>
                  <button type="submit" className="submit-btn" disabled={saving}>{saving ? 'Saving...' : editing ? 'Update checkup' : 'Save Maternal Checkup'}</button>
                  {editing && <button className="secondary-btn" type="button" onClick={() => { setEditing(null); setForm(emptyForm()); }}>Cancel</button>}
                </form>
              )}
            </div>
          )}

          <div className="form-container records-container records-wide">
            <h3>Maternal Checkup History</h3>
            {loading ? <p>Loading records...</p> : (
              <div className="records-table-wrapper">
                <table className="records-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Beneficiary</th>
                      <th>Stage</th>
                      <th>Hb (g/dL)</th>
                      <th>BP (mmHg)</th>
                      <th>Weight</th>
                      <th>Risk</th>
                      <th>Risk Factors</th>
                      <th>Next Visit</th>
                      {!isSupervisor && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {records.length ? records.map((r) => (
                      <tr key={r._id}>
                        <td>{formatDate(r.date)}</td>
                        <td>{nameById[r.beneficiary_id] || r.beneficiary_id}</td>
                        <td>{r.stage}</td>
                        <td>{r.hemoglobin ?? '—'}</td>
                        <td>{r.blood_pressure_systolic || r.blood_pressure_diastolic ? `${r.blood_pressure_systolic ?? '?'}/${r.blood_pressure_diastolic ?? '?'}` : '—'}</td>
                        <td>{r.weight ? `${r.weight} kg` : '—'}</td>
                        <td><span className={`severity-badge alert-${r.risk_level}`}>{r.risk_level}</span></td>
                        <td>{(r.risk_factors || []).join('; ') || 'None'}</td>
                        <td>{formatDate(r.next_anc_date)}</td>
                        {!isSupervisor && (
                          <td><button type="button" className="edit-btn" onClick={() => editVisit(r)}>Edit</button> <button type="button" className="delete-btn" onClick={() => handleDelete(r)}>Delete</button></td>
                        )}
                      </tr>
                    )) : <tr><td colSpan={isSupervisor ? '9' : '10'}>No maternal health records yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
