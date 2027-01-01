import React, { useState, useEffect } from 'react';
import { Linking, TouchableOpacity, View, Text, TextInput, StyleSheet, Alert, Button } from 'react-native';
import { API } from '../services/api';
import { overview, topics, shortDate, visitFields, describe, today } from '../services/care';

const s = StyleSheet.create({
  box: { padding: 14, backgroundColor: '#eef6f5', borderRadius: 12, marginVertical: 10 },
  title: { fontWeight: '700', fontSize: 17, color: '#165c55', marginVertical: 8 },
  entry: { backgroundColor: 'white', borderRadius: 8, padding: 10, marginVertical: 6 },
  input: { backgroundColor: 'white', color: '#172b2a', borderColor: '#b6cdda', borderWidth: 1, padding: 10, borderRadius: 8, marginVertical: 6 },
});
const fail = err => Alert.alert('Request failed', err.response?.data?.message || 'Check your connection and try again.');

function History({ rows }) {
  return <View style={s.box}>
    <Text style={s.title}>Health history</Text>
    {!rows.length && <Text>No checkups recorded yet.</Text>}
    {!!rows[0]?.nextVisit && <Text>{rows[0].nextVisit < today() ? 'Follow-up overdue' : 'Next visit'} · {rows[0].nextVisit}</Text>}
    {rows.map(row => <View style={s.entry} key={row._id}>
      <Text style={s.title}>{row.date} · {row.worker}</Text>
      <Text>{describe(row)}</Text>
      {!!row.notes && <Text>{row.notes}</Text>}
      {!!row.nextVisit && <Text>Follow-up scheduled for {row.nextVisit}</Text>}
    </View>)}
  </View>;
}

export function Dashboard({ profile, edit }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(n => n + 1);
  useEffect(() => {
    let active = true;
    const load = () => API.auth.care().then(result => {
      if (active) { setData(result); setError(''); }
    }).catch(() => { if (active) setError('Could not refresh. Try again.'); });
    load();
    const timer = setInterval(load, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [revision]);
  const [topic, setTopic] = useState('');
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [more, setMore] = useState(false);
  const [allVisits, setAllVisits] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!data) return <View style={d.card}><Text>{error || 'Loading dashboard…'}</Text>
    {!!error && <Action label="Retry" run={refresh} />}</View>;
  const { history, messages, centre, followUp } = data;
  const info = overview(profile, data);
  const filtered = messages.filter(m => (!unreadOnly || !m.read) &&
    (m.worker + ' ' + m.message).toLowerCase().includes(query.trim().toLowerCase()));
  const selected = topic || info.topic;
  async function request() {
    setBusy(true);
    try { await API.auth.followUp(selected); refresh(); }
    catch (err) { fail(err); }
    finally { setBusy(false); }
  }
  return <View style={d.page}>
    <Text style={d.eyebrow}>MY ANGANWADI DASHBOARD</Text>
    <Text style={d.heading}>Welcome, {profile.name}</Text>
    <Text style={d.body}>{profile.category} · Centre {profile.centreId}</Text>
    <View style={d.wrap}><Action label="Edit profile" run={edit} /><Action label="Refresh" run={refresh} /></View>
    {!!error && <Text style={d.body}>{error}</Text>}
    <View style={[d.card, d.hero]}>
      <Text style={d.light}>{info.overdue ? 'Follow-up overdue' : 'Next checkup'}</Text>
      <Text style={[d.heading, d.light]}>{shortDate(info.next) || info.timing}</Text>
      <Text style={d.light}>{info.next ? info.timing : 'Ask your worker for a checkup.'}</Text>
      <Text style={d.light}>{info.unread} unread notifications · {history.length} checkups</Text>
    </View>
    <View style={d.card}>
      <Text style={s.title}>{info.title}</Text>
      <Text style={d.body}>{info.detail}</Text>
      {!!profile.supportNeeds && <Text style={d.body}>Requested support · {profile.supportNeeds}</Text>}
      {!!followUp?.topic && <Text style={d.status}>{followUp.topic} · {followUp.reviewedAt ? 'Reviewed by worker' : 'Awaiting worker review'} · {shortDate(followUp.requestedAt)}</Text>}
      {(!followUp?.topic || !!followUp.reviewedAt) && <>
        <Text style={d.label}>Ask your worker for help</Text>
        <View style={d.wrap}>{topics.map(t => <Action key={t} label={t} active={selected === t} run={() => setTopic(t)} />)}</View>
        <Action active label={busy ? 'Sending…' : 'Send request'} disabled={busy} run={request} />
      </>}
      {centre && <>
        <Text style={d.label}>{centre.name}</Text>
        {!!centre.address && <Text style={d.body}>{centre.address}</Text>}
        {!!centre.worker_phone && <Action label={'Call ' + centre.worker_name + ' · ' + centre.worker_phone}
          run={() => Linking.openURL('tel:' + centre.worker_phone.replace(/[^+0-9]/g, '')).catch(() => Alert.alert('Worker phone', centre.worker_phone))} />}
      </>}
    </View>
    <View style={d.card}>
      <Text style={s.title}>Notifications · {info.unread} unread</Text>
      {messages.length > 0 && <>
        <TextInput style={s.input} value={query} onChangeText={setQuery} accessibilityLabel="Search notifications" placeholder="Search messages or sender" />
        <Action label={unreadOnly ? 'Show all messages' : 'Unread only'} run={() => setUnreadOnly(!unreadOnly)} />
      </>}
      {!filtered.length && <Text style={d.body}>{messages.length ? 'No matching messages.' : 'Your worker’s messages will appear here.'}</Text>}
      {filtered.slice(0, more ? undefined : 3).map(m => <View key={m._id} style={[d.entry, !m.read && d.unread]}>
        <Text style={d.label}>{m.worker}</Text><Text>{new Date(m.createdAt).toLocaleString()}</Text>
        <Text style={d.body}>{m.message}</Text>
        {!m.read && <Action label="Mark as read" run={() => API.auth.markRead(m._id).then(refresh).catch(fail)} />}
      </View>)}
      {filtered.length > 3 && <Action label={more ? 'Show recent' : 'All notifications'} run={() => setMore(!more)} />}
    </View>
    <View style={d.card}>
      <Text style={s.title}>Latest measurements</Text>
      {!info.stats.length && <Text style={d.body}>Your measurements will appear after your worker records them.</Text>}
      <View style={d.wrap}>{info.stats.map(stat => <View key={stat.key} style={d.stat}>
        <Text style={d.label}>{stat.label}</Text><Text style={d.heading}>{stat.value}</Text>
        <Text style={d.body}>{stat.date}</Text><Text style={d.body}>{stat.change}</Text>
      </View>)}</View>
    </View>
    <History rows={history.slice(0, allVisits ? undefined : 2)} />
    {history.length > 2 && <Action label={allVisits ? 'Show recent' : 'All checkups'} run={() => setAllVisits(!allVisits)} />}
  </View>;
}

function Action({ label, run, active, disabled }) {
  return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={run}
    style={[d.action, active && d.hero]}>
    <Text style={[d.actionText, active && d.light]}>{label}</Text>
  </TouchableOpacity>;
}

const d = StyleSheet.create({
  page: { padding: 16, backgroundColor: '#f1f6f5' },
  heading: { fontSize: 25, fontWeight: '700', color: '#173b42', marginVertical: 5 },
  eyebrow: { fontSize: 12, letterSpacing: 1.4, color: '#19695f', fontWeight: '700' },
  card: { backgroundColor: 'white', padding: 16, marginTop: 14, borderRadius: 18 },
  hero: { backgroundColor: '#105b55' },
  light: { color: 'white', lineHeight: 30 },
  body: { fontSize: 16, color: '#314d52', lineHeight: 23, marginVertical: 4 },
  label: { fontSize: 15, fontWeight: '600', color: '#173b42', marginTop: 10 },
  status: { color: '#704b10', padding: 12, backgroundColor: '#fff2d5', borderRadius: 10, marginTop: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 46, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: '#dcefe9', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  actionText: { color: '#10584e', fontWeight: '600', fontSize: 15 },
  stat: { backgroundColor: '#eff7f6', borderRadius: 12, flexBasis: 134, flexGrow: 1, padding: 10 },
  entry: { padding: 12, borderRadius: 10, marginTop: 10, backgroundColor: '#f7f9fa' },
  unread: { borderLeftWidth: 4, borderLeftColor: '#16756c' },
});

export function Composer({ target, label, close }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      const result = await API.auth.notify({ ...target, message });
      Alert.alert('Notification sent', 'Recipients: ' + result.count);
      close();
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  }
  return <View style={s.box}>
    <Text style={s.title}>Send to {label}</Text>
    {!!target.category && <Text>All approved members of this category at your centre will receive it. Avoid personal details.</Text>}
    <TextInput multiline maxLength={1000} style={s.input} editable={!busy} placeholder="Write a notification" value={message} onChangeText={setMessage} />
    <Button disabled={busy || !message.trim()} title="Send notification" onPress={() =>
      Alert.alert('Send to ' + label + '?', message, [{ text: 'Cancel' }, { text: 'Send', onPress: send }])} />
    <Button title="Close" disabled={busy} onPress={close} />
  </View>;
}

export function WorkerHealth({ person }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ date: today() });
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    API.auth.visits(person.user_id).then(setRows).catch(fail).finally(() => setBusy(false));
  }, [person.user_id]);
  async function save() {
    setBusy(true);
    try {
      setRows(await API.auth.visits(person.user_id, form));
      setForm({ date: today() });
      Alert.alert('Checkup saved');
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  }
  return <View style={s.box}>
    <Text style={s.title}>Record checkup · {person.name}</Text>
    <Text>Measurements and notes are visible to this person.</Text>
    {visitFields.map(([key, label, type]) => <View key={key}>
      <Text>{label}</Text>
      <TextInput style={s.input} accessibilityLabel={label} editable={!busy} value={form[key] || ''}
        placeholder={type === 'date' ? 'YYYY-MM-DD' : 'Optional'}
        keyboardType={type || key === 'notes' ? 'default' : 'decimal-pad'}
        onChangeText={value => setForm(prev => ({ ...prev, [key]: value }))} />
    </View>)}
    <Button title="Save checkup" disabled={busy} onPress={save} />
    <History rows={rows} />
  </View>;
}
