import React, { useEffect, useMemo, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { beneficiaryAPI, healthAPI, nutritionAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const Nutrition = () => {
  const { user } = useAuth();
  const isParent = user?.role === 'parent';
  const [formData, setFormData] = useState({ beneficiary_id: '', meals: '', recommendations: '' });
  const [loading, setLoading] = useState(false); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const [children, setChildren] = useState([]); const [selectedChildId, setSelectedChildId] = useState(''); const [records, setRecords] = useState([]); const [recordsLoading, setRecordsLoading] = useState(false);

  useEffect(() => {
    if (!isParent) {
      beneficiaryAPI.getAll().then(list => setChildren(list.filter(c => !c.beneficiary_type || c.beneficiary_type === 'child'))).catch(err => setError(err.message));
      return;
    }
    const loadChildren = async () => { setRecordsLoading(true); setError(''); try {
      const linkedChildren = await beneficiaryAPI.getByParent(user.id || user.user_id || user._id); setChildren(linkedChildren); setSelectedChildId(linkedChildren[0]?.beneficiary_id || '');
    } catch (err) { setError(err.message || 'Could not load child profiles.'); } finally { setRecordsLoading(false); } };
    loadChildren();
  }, [isParent, user]);
  useEffect(() => {
    if (!isParent || !selectedChildId) { if (isParent) setRecords([]); return; }
    const loadRecords = async () => { setRecordsLoading(true); setError(''); try { setRecords(await nutritionAPI.getByBeneficiary(selectedChildId)); } catch (err) { setError(err.message || 'Could not load nutrition records.'); } finally { setRecordsLoading(false); } };
    loadRecords();
  }, [isParent, selectedChildId]);
  const [assessment, setAssessment] = useState(null);
  useEffect(() => {
    let active = true;
    setAssessment(null);
    if (formData.beneficiary_id) {
      healthAPI.getByBeneficiary(formData.beneficiary_id).then(rows => {
        if (active) setAssessment(rows.sort((a,b) => new Date(b.date) - new Date(a.date))[0] || {});
      }).catch(err => { if (active) setError(err.message); });
    }
    return () => { active = false; };
  }, [formData.beneficiary_id]);
  const sortedRecords = useMemo(() => [...records].sort((a, b) => new Date(b.date) - new Date(a.date)), [records]);
  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });
  const handleSubmit = async (e) => { e.preventDefault(); setLoading(true); setError(''); setMessage(''); try { await nutritionAPI.create(formData); setMessage('Nutrition record saved successfully!'); setFormData({ beneficiary_id: '', meals: '', recommendations: '' }); } catch (err) { setError(err.message || 'Failed to save nutrition record'); } finally { setLoading(false); } };

  return <div className="page"><Navbar /><div className="page-content"><Sidebar role={isParent ? 'parent' : 'worker'} /><main className="main-content"><h2>Nutrition Records</h2>
    {isParent ? <div className="form-container records-wide"><h3>Nutrition Records Added by Your Anganwadi Worker</h3><p>These records are view-only and show only children linked to your parent account.</p>{error && <div className="error-message">{error}</div>}
      {!recordsLoading && children.length > 0 && <p><strong>Child:</strong> {children[0].name} ({children[0].beneficiary_id})</p>}
      {recordsLoading ? <p>Loading nutrition records...</p> : !children.length ? <p>No child profile is linked to this parent account.</p> : <div className="records-table-wrapper"><table className="records-table"><thead><tr><th>Date</th><th>Status</th><th>Meals</th><th>Recommendations</th></tr></thead><tbody>{sortedRecords.length ? sortedRecords.map((record) => <tr key={record._id}><td>{record.date ? new Date(record.date).toLocaleDateString() : '—'}</td><td>{record.assessment_label || record.nutrition_status || '—'}</td><td>{record.meals || '—'}</td><td>{[...(record.guidance || []), record.recommendations].filter(Boolean).join(' ') || '—'}</td></tr>) : <tr><td colSpan="4">No nutrition records have been added for this child.</td></tr>}</tbody></table></div>}
    </div> : <div className="form-container"><h3>Add Nutrition Assessment</h3><form onSubmit={handleSubmit}>
      <div className="form-group">
        <label htmlFor="meal-child">Child</label>
        <select id="meal-child" name="beneficiary_id" value={formData.beneficiary_id} onChange={handleChange} required>
          <option value="">Choose a child</option>
          {children.map(c => <option key={c.beneficiary_id} value={c.beneficiary_id}>{c.name} ({c.beneficiary_id})</option>)}
        </select>
      </div>
      {formData.beneficiary_id && <section aria-live="polite" className="form-group">
        <h4>Latest WHO assessment</h4>
        {!assessment ? <p>Loading assessment...</p> : !assessment.date ? <p>Unassessed. Add a health measurement to get nutrition guidance.</p> :
          <><p>{assessment.date.slice(0,10)} - {assessment.who_classification}</p>
            <ul>{assessment.recommendations?.map(text => <li key={text}>{text}</li>)}</ul></>}
      </section>}
      <div className="form-group"><label>Meals Provided</label><textarea name="meals" value={formData.meals} onChange={handleChange} placeholder="Breakfast, Lunch, Snacks details..." /></div><div className="form-group"><label>Additional worker notes</label><textarea name="recommendations" value={formData.recommendations} onChange={handleChange} placeholder="Optional follow-up notes" /></div><button type="submit" className="submit-btn" disabled={loading || !assessment}>{loading ? 'Saving...' : 'Save Nutrition Record'}</button>{message && <div className="success-message">{message}</div>}{error && <div className="error-message">{error}</div>}
    </form></div>}
  </main></div></div>;
};

export default Nutrition;
