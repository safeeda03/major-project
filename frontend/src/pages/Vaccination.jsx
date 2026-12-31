import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { beneficiaryAPI, vaccinationAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

import ChildSchedule from '../components/ChildSchedule';
import { doses } from '../services/immunization.mjs';

const Vaccination = () => {
  const { user } = useAuth();
  const isParent = user?.role === 'parent';
  const [formData, setFormData] = useState({
    beneficiary_id: '',
    vaccine: '',
    date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }),
    next_due_date: ''
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [children, setChildren] = useState([]);
  const [linkedChild, setLinkedChild] = useState(null);
  const [records, setRecords] = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(false);

  const loadSchedule = async () => {
    try { setRecords(await vaccinationAPI.getAll()); }
    catch (err) { setError(err.message || 'Could not load vaccinations.'); }
  };
  const toggle = async record => {
    setLoading(true);
    setError('');
    try {
      await (record.completed ? vaccinationAPI.markIncomplete : vaccinationAPI.markCompleted)(record._id);
      await loadSchedule();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };
  const todayKey = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
  const statusOf = record => {
    if (record.completed) return 'Completed';
    const due = record.next_due_date?.slice(0, 10);
    return !due ? 'Recorded' : due < todayKey ? 'Overdue' : due === todayKey ? 'Due today' : 'Upcoming';
  };
  useEffect(() => {
    if (!isParent) {
      loadSchedule();
      beneficiaryAPI.getAll().then(list => setChildren(list.filter(c => !c.beneficiary_type || c.beneficiary_type === 'child')))
        .catch(err => setError(err.message));
      return;
    }
    const loadChild = async () => {
      setRecordsLoading(true);
      setError('');
      try {
        const children = await beneficiaryAPI.getByParent(user?.id || user?.user_id || user?._id);
        const child = children[0] || null;
        setLinkedChild(child);
        if (child) setRecords(await vaccinationAPI.getByBeneficiary(child.beneficiary_id));
        else setRecords([]);
      } catch (err) { setError(err.message || 'Could not load the linked child profile.'); }
      finally { setRecordsLoading(false); }
    };
    loadChild();
  }, [isParent, user]);

  const sortedRecords = [...records].sort((a, b) => new Date(b.date) - new Date(a.date));

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      await vaccinationAPI.create({ ...formData, beneficiary_id: formData.beneficiary_id.trim().toUpperCase() });
      await loadSchedule();
      setMessage('Vaccination record saved successfully!');
      setFormData({
        beneficiary_id: formData.beneficiary_id,
        vaccine: '',
        date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }),
        next_due_date: ''
      });
    } catch (err) {
      setError(err.message || 'Failed to save vaccination record');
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
          <h2>Vaccination Records</h2>
          {isParent ? <div className="form-container records-wide">
            <h3>Vaccination Records Added by Your Anganwadi Worker</h3>
            <p>These records are view-only. Contact your Anganwadi worker to add or correct a vaccination record.</p>
            {error && <div className="error-message">{error}</div>}
            {recordsLoading ? <p>Loading vaccination records...</p> : !linkedChild ? <p>No child profile is linked to this parent account.</p> : <>
              <p><strong>Child:</strong> {linkedChild.name} ({linkedChild.beneficiary_id})</p>
              <div className="records-table-wrapper"><table className="records-table"><thead><tr><th>Vaccine</th><th>Vaccination date</th><th>Next due date</th><th>Status</th></tr></thead><tbody>
                {sortedRecords.length ? sortedRecords.map((record) => {
                  const dueDate = record.next_due_date ? new Date(record.next_due_date) : null;
                  const status = statusOf(record);
                  return <tr key={record._id}><td>{record.vaccine}</td><td>{record.date ? new Date(record.date).toLocaleDateString() : '—'}</td><td>{dueDate ? dueDate.toLocaleDateString() : '—'}</td><td>{status}</td></tr>;
                }) : <tr><td colSpan="4">No vaccination records have been added for this child.</td></tr>}
              </tbody></table></div>
            </>}
          </div> : <div className="form-container">
            <h3>Add Vaccination Record</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label htmlFor="schedule-child">Child</label>
                <select id="schedule-child" name="beneficiary_id" value={formData.beneficiary_id} onChange={handleChange} required>
                  <option value="">Choose a child to see age-based dates</option>
                  {children.map(c => <option key={c._id} value={c.beneficiary_id}>{c.name} ({c.beneficiary_id})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Vaccine</label>
                <select name="vaccine" value={formData.vaccine} onChange={handleChange} required>
                  <option value="">Select Vaccine</option>
                  <optgroup label="Routine doses">{doses.map(name => <option key={name}>{name}</option>)}</optgroup>
                  <option value="polio">Polio</option>
                  <option value="dpt">DPT</option>
                  <option value="mmr">MMR</option>
                  <option value="hepatitis">Hepatitis B</option>
                  <option value="measles">Measles</option>
                </select>
              </div>
              <div className="form-group">
                <label>Vaccination Date</label>
                <input
                  type="date"
                  name="date"
                  value={formData.date}
                  onChange={handleChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Confirmed follow-up date (optional)</label>
                <input
                  type="date"
                  name="next_due_date"
                  value={formData.next_due_date}
                  onChange={handleChange}
                />
              </div>
              <button type="submit" className="submit-btn" disabled={loading}>
                {loading ? 'Saving...' : 'Save Vaccination Record'}
              </button>
              {message && <div className="success-message">{message}</div>}
              {error && <div className="error-message">{error}</div>}
            </form>
          </div>}
          <ChildSchedule child={isParent ? linkedChild : children.find(c => c.beneficiary_id === formData.beneficiary_id)}
            records={records} today={todayKey} />
          {!isParent && <section className="form-container records-container">
            <h3>Recorded vaccinations and follow-ups</h3>
            <p>{['Overdue', 'Due today', 'Upcoming'].map(label => label + ' ' + records.filter(r => statusOf(r) === label).length).join(' | ')}</p>
            <div className="records-table-wrapper"><table className="records-table">
              <thead><tr><th>Beneficiary</th><th>Vaccine</th><th>Given</th><th>Next due</th><th>Status</th><th>Follow-up</th></tr></thead>
              <tbody>{[...records].sort((a,b) => (a.next_due_date || 'z').localeCompare(b.next_due_date || 'z')).map(r =>
                <tr key={r._id}><td>{r.beneficiary_id}</td><td>{r.vaccine}</td><td>{r.date.slice(0,10)}</td>
                  <td>{r.next_due_date?.slice(0,10) || '-'}</td><td>{statusOf(r)}</td>
                  <td>{r.next_due_date && <button type="button" className="edit-btn" disabled={loading} onClick={() => toggle(r)}>{r.completed ? 'Reopen' : 'Mark complete'}</button>}</td></tr>)}
              </tbody>
            </table></div>
          </section>}
        </main>
      </div>
    </div>
  );
};

export default Vaccination;
