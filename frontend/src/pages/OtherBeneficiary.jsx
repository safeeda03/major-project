import { CareDashboard, Composer, WorkerHealth } from './BeneficiaryCare';
import { profileFields } from '../services/care';
import React, { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import { authAPI } from '../services/api';
import './OtherBeneficiary.css';

export function Category({ value, onChange }) {
  return <div className="form-group"><label htmlFor="category">Category</label>
    <select required id="category" name="category" value={value || ''} onChange={onChange}>
      <option value="">Choose a category</option>
      {['Pregnant woman', 'Lactating mother', 'Elderly person', 'Teenager', 'Other'].map(label =>
        <option key={label}>{label}</option>)}
    </select>
  </div>;
}

export function Applications() {
  const [group, setGroup] = useState('');
  const [recipient, setRecipient] = useState('');
  const [visit, setVisit] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  async function refresh(id) {
    setBusy(true);
    setError('');
    try {
      if (id) await authAPI.approve(id);
      setRows(await authAPI.applications());
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  useEffect(() => { refresh(); }, []);
  return <details className="centre-applications">
    <summary>Other Beneficiaries · {busy ? 'Loading…' : error ? 'Check applications' : rows.filter(r => r.approvalStatus === 'pending').length + ' pending'} · {rows.filter(r => r.followUp?.topic && !r.followUp.reviewedAt).length} support requests</summary>
    <button disabled={busy} onClick={() => refresh()}>Refresh list</button>
    <div className="care-actions">
      {[...new Set(rows.filter(row => row.approvalStatus === 'approved').map(row => row.category))].map(category =>
        <button key={category} onClick={() => setGroup(category)}>Message category · {category}</button>)}
    </div>
    {group && <Composer key={group} target={{ category: group }} label={'all in ' + group} close={() => setGroup('')} />}
    {error && <p role="alert">{error}</p>}
    {!busy && !error && !rows.length && <p>No applications at this centre yet.</p>}
    {rows.map(row => <article key={row.user_id}>
      <div><strong>{row.name}</strong> · {row.category}
        {row.followUp?.topic && <div className="care-panel">{row.followUp.topic} requested · {new Date(row.followUp.requestedAt).toLocaleDateString('en-IN')}
          {row.followUp.reviewedAt ? ' · Reviewed' : <button disabled={busy} onClick={async () => {
            setBusy(true);
            try { await authAPI.review(row); await refresh(); }
            catch (err) { setError(err.message); setBusy(false); }
          }}>Mark reviewed</button>}
        </div>}
        <div>{row.phone} · {row.email}</div>
        {row.approvalStatus === 'approved' && <details><summary>Profile details</summary>
          {profileFields.map(([key, label]) => row[key] && <div key={key}><strong>{label}</strong> <span>{row[key]}</span></div>)}
          {!row.profileComplete && <p>Profile incomplete</p>}
        </details>}
      </div>
      {row.approvalStatus === 'pending' ? <button disabled={busy} onClick={() => {
        if (window.confirm('Approve ' + row.name + ' for access to their personal portal?')) refresh(row.user_id);
      }}>Approve</button> : <><strong>Approved</strong>
        <div className="care-actions">
          <button onClick={() => setRecipient(row.user_id)}>Message person</button>
          <button onClick={() => setVisit(visit === row.user_id ? '' : row.user_id)}>{visit === row.user_id ? 'Close health' : 'Track health'}</button>
        </div>
        {recipient === row.user_id && <Composer target={{ recipient }} label={row.name} close={() => setRecipient('')} />}
        {visit === row.user_id && <WorkerHealth person={row} />}
      </>}
    </article>)}
  </details>;
}

export default function OtherBeneficiary() {
  const [editing, setEditing] = useState(false);
  const [original, setOriginal] = useState(null);
  const [profile, setProfile] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { authAPI.profile().then(data => {
    setProfile(data);
    setOriginal(data);
    setEditing(!data.profileComplete);
  }).catch(err => setMessage(err.message)); }, []);
  function change(e) {
    setMessage('');
    setProfile({ ...profile, [e.target.name]: e.target.value });
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const { name, phone, category } = profile;
    try {
      const details = Object.fromEntries(profileFields.map(([key]) => [key, profile[key] || '']));
      const saved = await authAPI.saveProfile({ name, phone, category, ...details });
      setProfile(saved);
      setOriginal(saved);
      setEditing(false);
      window.scrollTo(0, 0);
      setMessage('Profile saved.');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  return <div className="dashboard-page"><Navbar />
    <main className={profile && !editing ? 'beneficiary-home' : 'personal-profile'}>
      {profile && !editing ? <CareDashboard profile={profile} edit={() => { setEditing(true); setMessage(''); }} /> : profile ? <form onSubmit={save}>
        <h2>My Anganwadi profile</h2>
        <p>Approved · Centre {profile.centreId} · {profile.email}</p>
        <p>Your Anganwadi worker can see these details. Choose a category and fill in fields marked *. Health details are optional.</p>
        <fieldset disabled={busy}>
          <Category value={profile.category} onChange={change} />
          {[['name', 'Full name'], ['phone', 'Phone number', 'tel'], ...profileFields]
            .filter(([, , , category]) => !category || profile.category === category).map(([key, label, type]) => {
              const required = ['name','phone','dateOfBirth','address'].includes(key);
              return <div className="form-group" key={key}><label htmlFor={key}>{label}{required && ' *'}</label>
                <input id={key} type={type || 'text'} name={key} value={profile[key] || ''} maxLength={({name:100,phone:20,address:300})[key] || 500} required={required} onChange={change} />
              </div>;
            })}
          <button className="login-btn">{busy ? 'Saving…' : 'Save profile'}</button>
          {original?.profileComplete && <button type="button" className="auth-mode-toggle" onClick={() => { setProfile(original); setEditing(false); setMessage(''); }}>Cancel</button>}
        </fieldset>
      </form> : !message && <p>Loading profile…</p>}
      <p role="status">{message}</p>
    </main>
  </div>;
}
