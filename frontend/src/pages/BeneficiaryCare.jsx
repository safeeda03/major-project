import React, { useEffect, useState } from 'react';
import { authAPI } from '../services/api';
import { overview, topics, shortDate, today, describe, visitFields, measurements } from '../services/care';

function History({ rows }) {
  return <section className="care-panel">
    <h3>Health history</h3>
    {!rows.length && <p>No checkups recorded yet.</p>}
    {rows[0]?.nextVisit && <p><strong>{rows[0].nextVisit < today() ? 'Follow-up overdue' : 'Next visit'} · {rows[0].nextVisit}</strong></p>}
    {rows.map(row => <div className="care-entry" key={row._id}>
      <strong>{row.date} · {row.worker}</strong>
      <p>{describe(row)}</p><p>{row.notes}</p>
      {row.nextVisit && <small>Follow-up scheduled for {row.nextVisit}</small>}
    </div>)}
  </section>;
}

export function CareDashboard({ profile, edit }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () => authAPI.care().then(result => {
      if (active) { setData(result); setError(''); }
    }).catch(err => { if (active) setError(err.message); });
    load();
    const timer = setInterval(load, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [refresh]);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [allVisits, setAllVisits] = useState(false);
  const [sending, setSending] = useState(false);
  const reload = () => setRefresh(n => n + 1);
  if (!data) return <section>{error || 'Loading dashboard…'} {error && <button onClick={reload}>Retry</button>}</section>;
  const { history, messages, centre, followUp } = data;
  const info = overview(profile, data);
  const pending = followUp?.topic && !followUp.reviewedAt;
  const filtered = messages.filter(m => (!onlyUnread || !m.read) &&
    (m.worker + ' ' + m.message).toLowerCase().includes(query.trim().toLowerCase()));
  async function submit(e) {
    e.preventDefault();
    const topic = new FormData(e.currentTarget).get('topic');
    setSending(true);
    try { await authAPI.followUp(topic); reload(); }
    catch (err) { setError(err.message); }
    finally { setSending(false); }
  }
  return <>
    <header className="bh-head">
      <div><h2>My Anganwadi dashboard</h2><h1>Welcome, {profile.name}</h1>
        <p>{profile.category} · Centre {profile.centreId}</p></div>
      <div className="care-actions"><button onClick={edit}>Edit profile</button><button onClick={reload}>Refresh</button></div>
    </header>
    {error && <p role="alert">{error}</p>}
    <div className="bh-layout">
      <div className="bh-stack">
        <section className="bh-visit">
          <svg aria-hidden="true" viewBox="0 0 260 160">
            <circle cx="164" cy="67" r="48" fill="#ffdb99"/>
            <path d="M0 150Q75 45 150 117T270 92V165H0" fill="#58ac99"/>
            <path d="M40 160Q165 70 260 90V165" fill="#a3d9b1"/>
            <path d="M121 141V94L161 62L201 94V141" fill="#fff8e3"/>
            <path d="M111 99L161 56L211 99" fill="none" stroke="#ef906e" strokeWidth="11" strokeLinejoin="round"/>
            <path d="M154 141V112H170V141" fill="#275d5b"/>
            <path d="M161 83V102M151 92H171" stroke="#e67b5d" strokeWidth="6"/>
            <path d="M0 160Q100 126 168 144T260 121V160" fill="#307f76"/>
          </svg>
          <small>{info.overdue ? 'Follow-up overdue' : 'Next checkup'}</small>
          <h2>{shortDate(info.next) || info.timing}</h2>
          <p>{info.next ? info.timing : 'Ask your worker for a checkup.'}</p>
          <a href="#support">Request support ↓</a>
        </section>
        <section>
          <h3>Latest measurements</h3>
          {info.stats.length ? <div className="bh-stats">{info.stats.map(stat =>
            <div key={stat.key}><small>{stat.label}</small><strong>{stat.value}</strong>
              <span>{stat.date}</span><small>{stat.change}</small></div>)}</div>
            : <p>Your measurements will appear after your worker records them.</p>}
        </section>
        <section>
          <h3>Checkups &amp; advice <span>{history.length}</span></h3>
          {!history.length && <p>No checkups recorded yet.</p>}
          {history.slice(0, allVisits ? undefined : 2).map(row => <article key={row._id}>
            <strong>{shortDate(row.date)} · {row.worker}</strong>
            {row.notes && <p>{row.notes}</p>}<small>{describe(row)}</small>
            {row.nextVisit && <p>Follow-up · {shortDate(row.nextVisit)}</p>}
          </article>)}
          {history.length > 2 && <button onClick={() => setAllVisits(!allVisits)}>{allVisits ? 'Show recent' : 'All checkups'}</button>}
        </section>
      </div>
      <div className="bh-stack">
        <section id="support">
          <h3>{info.title}</h3><p>{info.detail}</p>
          {profile.supportNeeds && <p>Requested support · {profile.supportNeeds}</p>}
          {followUp?.topic && <p className="bh-status" role="status">{followUp.topic} · {pending ? 'Awaiting worker review' : 'Reviewed by worker'} · {shortDate(followUp.requestedAt)}</p>}
          {!pending && <form onSubmit={submit}>
            <label>Ask your worker for help<select name="topic" defaultValue={info.topic}>
              {topics.map(t => <option key={t}>{t}</option>)}
            </select></label>
            <button className="bh-primary" disabled={sending}>{sending ? 'Sending…' : 'Send request'}</button>
          </form>}
          {centre && <article><strong>{centre.name}</strong><p>{centre.address}</p>
            {centre.worker_phone && <a href={'tel:' + centre.worker_phone.replace(/[^+0-9]/g, '')}>Call {centre.worker_name} · {centre.worker_phone}</a>}</article>}
        </section>
        <section>
          <h3 aria-live="polite">Notifications · {info.unread} unread</h3>
          {messages.length > 0 && <>
            <input type="search" aria-label="Search notifications" placeholder="Search messages or sender" value={query} onChange={e => setQuery(e.target.value)} />
            <button aria-pressed={onlyUnread} onClick={() => setOnlyUnread(!onlyUnread)}>{onlyUnread ? 'Show all messages' : 'Unread only'}</button>
          </>}
          {!filtered.length && <p>{messages.length ? 'No matching messages.' : 'Your worker’s messages will appear here.'}</p>}
          {filtered.slice(0, expanded ? undefined : 3).map(m => <article key={m._id} className={m.read ? '' : 'bh-new'}>
            <strong>{m.worker}</strong> · <small>{new Date(m.createdAt).toLocaleString('en-IN')}</small>
            <p>{m.message}</p>
            {!m.read && <button onClick={async () => {
              try { await authAPI.markRead(m._id); reload(); }
              catch (err) { setError(err.message); }
            }}>Mark as read</button>}
          </article>)}
          {filtered.length > 3 && <button onClick={() => setExpanded(!expanded)}>{expanded ? 'Show recent' : 'All notifications'}</button>}
        </section>
      </div>
    </div>
  </>;
}

export function Composer({ target, label, close }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  async function send(e) {
    e.preventDefault();
    if (!window.confirm('Send this notification to ' + label + '?')) return;
    setBusy(true);
    try {
      const result = await authAPI.notify({ ...target, message });
      setStatus('Notification sent to ' + result.count + '.');
      setMessage('');
    } catch (err) { setStatus(err.message); }
    finally { setBusy(false); }
  }
  return <form className="care-panel" onSubmit={send}>
    <label>Send to {label}
      <textarea required maxLength={1000} placeholder="Write a notification" disabled={busy} value={message}
        onChange={e => { setMessage(e.target.value); setStatus(''); }} />
    </label>
    {target.category && <p>Everyone approved in this category at your centre will receive this. Keep personal details out of group messages.</p>}
    <button disabled={busy || !message.trim()}>Send notification</button>{' '}
    <button type="button" disabled={busy} onClick={close}>Close</button>
    <p role="status">{status}</p>
  </form>;
}

export function WorkerHealth({ person }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ date: today() });
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState('');
  useEffect(() => {
    authAPI.visits(person.user_id).then(setRows).catch(err => setStatus(err.message)).finally(() => setBusy(false));
  }, [person.user_id]);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setRows(await authAPI.visits(person.user_id, form));
      setForm({ date: today() });
      setStatus('Checkup saved.');
    } catch (err) { setStatus(err.message); }
    finally { setBusy(false); }
  }
  return <div className="care-full">
    <form className="care-panel" onSubmit={save}>
      <h3>Record checkup · {person.name}</h3>
      <p>Measurements and notes are visible to this person.</p>
      <div className="care-grid">{visitFields.map(([key, label, type]) =>
        <label key={key}>{label}
          <input type={type || (measurements.some(([k]) => k === key) ? 'number' : 'text')} step="any"
            name={key} required={key === 'date'} value={form[key] || ''} disabled={busy}
            onChange={e => setForm({ ...form, [key]: e.target.value })} />
        </label>)}</div>
      <button disabled={busy}>Save checkup</button>
      <p role="status">{status}</p>
    </form>
    <History rows={rows} />
  </div>;
}
