import React, { useState, useEffect } from 'react';
import { Alert, ScrollView, View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { API } from '../services/api';
import { profileFields } from '../services/care';
import { Dashboard, Composer, WorkerHealth } from './BeneficiaryCare';

function Button({ title, onPress, disabled, selected = true }) {
  return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[s.button, !selected && s.plain, disabled && { opacity: 0.6 }]}>
    <Text style={{ fontWeight: '600', color: selected ? 'white' : '#165C55' }}>{title}</Text>
  </TouchableOpacity>;
}

function ProfileForm({ initial, onSubmit, register = false, cancel }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const fields = [['name', 'Full name'], ['phone', 'Phone number', 'phone-pad'],
    ...(register ? [['email', 'Email', 'email-address'], ['centreId', 'Centre ID'],
      ['password', 'Password (at least 8 characters)'], ['confirmPassword', 'Confirm password']]
      : profileFields.filter(([, , , category]) => !category || category === form.category)
        .map(([key, label, type]) => [key, label + (type === 'date' ? ' (YYYY-MM-DD)' : ''), type === 'tel' ? 'phone-pad' : 'default']))];
  async function submit() {
    setBusy(true);
    try {
      const data = { category: form.category };
      fields.forEach(([key]) => { data[key] = form[key] || ''; });
      await onSubmit(data);
    } catch (err) {
      Alert.alert('Could not save', err.response?.data?.message || 'Check your connection and retry.');
    } finally { setBusy(false); }
  }
  return <View style={s.card}>
    <Text>{register ? 'Ask your Anganwadi worker for the Centre ID. You can sign in after they approve your application.'
      : 'Approved · Centre ' + initial.centreId + ' · ' + initial.email + '\nYour worker can see these details. Enter name, phone, birth date, home address and category. Other fields are optional.'}</Text>
    {fields.map(([key, label, keyboard]) => <View key={key}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} editable={!busy} style={s.input} value={form[key] || ''}
        autoCapitalize={key === 'name' ? 'words' : 'none'} autoCorrect={false} keyboardType={keyboard || 'default'}
        secureTextEntry={key === 'password' || key === 'confirmPassword'}
        onChangeText={value => setForm(prev => ({ ...prev, [key]: value }))} />
    </View>)}
    <Text style={s.label}>Category</Text>
    {['Pregnant woman', 'Lactating mother', 'Elderly person', 'Teenager', 'Other'].map(category =>
      <Button key={category} title={category} disabled={busy} selected={form.category === category}
        onPress={() => setForm({ ...form, category })} />)}
    <Button disabled={busy} title={busy ? 'Saving…' : register ? 'Submit application' : 'Save profile'} onPress={submit} />
    {initial.profileComplete && <Button disabled={busy} title="Cancel" onPress={cancel} />}
  </View>;
}

export function Apply({ navigation }) {
  return <ScrollView keyboardShouldPersistTaps="handled"><ProfileForm initial={{}} register onSubmit={async data => {
    const result = await API.auth.apply(data);
    navigation.goBack();
    Alert.alert('Awaiting approval', result.message);
  }} /></ScrollView>;
}

export function PersonalProfile() {
  const [editing, setEditing] = useState(false);
  const scroll = React.useRef(null);
  const { signOut } = useAuth();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    API.auth.profile().then(data => { setEditing(!data.profileComplete); setProfile(data); })
      .catch(err => setError(err.response?.data?.message || 'Could not load profile.'));
  }, []);
  return <ScrollView ref={scroll} keyboardShouldPersistTaps="handled">
    {profile && !editing ? <Dashboard profile={profile} edit={() => setEditing(true)} /> :
    profile ? <ProfileForm initial={profile} cancel={() => setEditing(false)} onSubmit={async data => {
      setProfile(await API.auth.saveProfile(data));
      setEditing(false);
      scroll.current?.scrollTo({ y: 0 });
      Alert.alert('Profile saved');
    }} /> : <Text style={s.card}>{error || 'Loading…'}</Text>}
    <View style={s.card}><Button title="Sign out" onPress={signOut} /></View>
  </ScrollView>;
}

export function Applications() {
  const [group, setGroup] = useState('');
  const [recipient, setRecipient] = useState('');
  const [visit, setVisit] = useState('');
  const [details, setDetails] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  async function load(id) {
    setBusy(true);
    setError('');
    try {
      if (id) await API.auth.approve(id);
      setRows(await API.auth.applications());
    } catch (err) { setError(err.response?.data?.message || 'Could not load applications. Refresh to retry.'); }
    finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);
  return <ScrollView>
    <View style={s.card}>
      <Text>{error || (busy ? 'Loading…' : rows.filter(row => row.approvalStatus === 'pending').length + ' pending applications')}</Text>
      <Button title="Refresh list" disabled={busy} onPress={() => load()} />
      <Text style={s.label}>{rows.filter(r => r.followUp?.topic && !r.followUp.reviewedAt).length} support requests</Text>
      {[...new Set(rows.filter(row => row.approvalStatus === 'approved').map(row => row.category))].map(category =>
        <Button key={category} title={'Message category · ' + category} onPress={() => setGroup(category)} />)}
      {!!group && <Composer key={group} target={{ category: group }} label={'all in ' + group} close={() => setGroup('')} />}
    </View>
    {rows.map(row => <View key={row.user_id} style={s.card}>
      <Text style={s.label}>{row.name} · {row.category}</Text>
      <Text>{row.email} · {row.phone}</Text>
      {!!row.followUp?.topic && <>
        <Text style={s.label}>{row.followUp.topic} requested · {new Date(row.followUp.requestedAt).toLocaleDateString()}</Text>
        {row.followUp.reviewedAt ? <Text>Reviewed</Text> : <Button title="Mark reviewed" disabled={busy} onPress={async () => {
          setBusy(true);
          try { await API.auth.review(row); await load(); }
          catch (err) { setError(err.response?.data?.message || 'Please retry.'); setBusy(false); }
        }} />}
      </>}
      {row.approvalStatus === 'approved' && <>
        <Button title="Profile details" onPress={() => setDetails(details === row.user_id ? '' : row.user_id)} />
        {details === row.user_id && <>
          {!row.profileComplete && <Text>Profile incomplete</Text>}
          {profileFields.map(([key, label]) => row[key] ? <Text key={key}>{label} · {row[key]}</Text> : null)}
        </>}
        <Button title="Message person" onPress={() => setRecipient(row.user_id)} />
        {recipient === row.user_id && <Composer target={{ recipient }} label={row.name} close={() => setRecipient('')} />}
        <Button title={visit === row.user_id ? 'Close health' : 'Track health'} onPress={() => setVisit(visit === row.user_id ? '' : row.user_id)} />
        {visit === row.user_id && <WorkerHealth person={row} />}
      </>}
      {row.approvalStatus === 'pending' ? <Button disabled={busy} title="Approve" onPress={() =>
        Alert.alert('Approve application?', row.name + ' will have access to their personal portal.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Approve', onPress: () => load(row.user_id) },
        ])} /> : <Text style={s.label}>Approved</Text>}
    </View>)}
  </ScrollView>;
}

const s = StyleSheet.create({
  card: { backgroundColor: 'white', margin: 14, padding: 16, borderRadius: 14 },
  label: { color: '#165C55', marginTop: 14, marginBottom: 6, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#bdcfd0', borderRadius: 8, padding: 12, color: '#172b2a' },
  button: { backgroundColor: '#165C55', borderRadius: 9, padding: 14, alignItems: 'center', marginTop: 10 },
  plain: { backgroundColor: '#eef5f4' },
});
