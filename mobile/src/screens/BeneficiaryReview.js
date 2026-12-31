import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { API } from '../services/api';
import { useAuth } from '../context/AuthContext';

const fields = [
  ['weight', 'Weight (kg)'],
  ['hemoglobin', 'Haemoglobin (g/dL)'],
  ['blood_pressure_systolic', 'Systolic pressure (mmHg)'],
  ['blood_pressure_diastolic', 'Diastolic pressure (mmHg)'],
];

function Action({ title, onPress, disabled }) {
  return (
    <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} style={styles.button}>
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );
}

export default function BeneficiaryReview({ route, navigation }) {
  const { beneficiaryId: id, name, type } = route.params;
  const { user } = useAuth();
  const worker = user?.role === 'worker';
  const maternal = ['pregnant_woman', 'lactating_mother'].includes(type);
  const [risk, setRisk] = useState(null);
  const [visits, setVisits] = useState([]);
  const [doses, setDoses] = useState([]);
  const [form, setForm] = useState({});
  const [editing, setEditing] = useState(null);
  const canManage = worker || user?.role === 'supervisor';
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    setError('');
    setRisk(null);
    setVisits([]);
    setDoses([]);
    Promise.all([
      API.ai.getRisk(id),
      maternal ? API.maternal.getByBeneficiary(id) : [],
      type === 'child' ? API.vaccination.getByBeneficiary(id) : [],
    ]).then(([assessment, history, vaccines]) => {
      if (active) {
        setRisk(assessment);
        setVisits(history);
        setDoses(vaccines);
      }
    }).catch(() => {
      if (active) setError('Could not load the latest assessment.');
    });
    return () => { active = false; };
  }, [id, maternal, revision, type]));

  function resetForm() {
    setEditing(null);
    setForm({});
  }

  function confirmDelete(visit) {
    Alert.alert('Delete checkup?', name + ' / ' + visit.date.slice(0, 10) + '\nThis cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setSaving(true);
        try {
          await API.maternal.delete(visit._id);
          setRevision(value => value + 1);
        } catch (err) {
          Alert.alert('Could not delete', err.response?.data?.message || 'Try again.');
        } finally {
          setSaving(false);
        }
      } },
    ]);
  }

  async function save() {
    if (fields.some(([key]) => !(editing && !form[key]) &&
      (!Number.isFinite(Number(form[key])) || Number(form[key]) <= 0))) {
      return Alert.alert('Check measurements', 'Use positive numbers for measurements.');
    }
    setSaving(true);
    try {
      if (editing) await API.maternal.update(editing._id, form);
      else await API.maternal.create({ ...form, beneficiary_id: id });
      resetForm();
      setRevision(value => value + 1);
      Alert.alert('Checkup saved');
    } catch (err) {
      Alert.alert('Could not save', err.response?.data?.message || 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  const scores = risk?.growth?.z_scores;
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{name}</Text>
      <Text>{id} / {type.replace(/_/g, ' ')}</Text>
      <View style={styles.card}>
        <Text style={styles.heading}>Rule-based screening</Text>
        {error ? <>
          <Text>{error}</Text>
          <Action title="Retry" onPress={() => setRevision(value => value + 1)} />
        </> : !risk ? <Text>Loading...</Text> : <>
          {(maternal ? visits.length > 0 : !!risk.growth) ? <>
            <Text>Estimated risk: {risk.riskLevel}</Text>
            {risk.factors.map((factor, index) => <Text key={index}>{factor}</Text>)}
          </> : <Text>No measurements recorded yet.</Text>}
          {type === 'child' && <>
            {scores?.waz != null && <Text>WHO Z-scores: WAZ {scores.waz} / HAZ {scores.haz} / BAZ {scores.baz}</Text>}
            <Text>Nutrition: {risk.latestNutritionStatus || 'No record'}</Text>
            <Text>Attendance: {risk.attendanceRate == null ? 'No record' : risk.attendanceRate + '%'}</Text>
            <Text>Overdue vaccinations: {risk.overdueVaccinationCount}</Text>
          </>}
          <Text style={styles.note}>Prototype estimates for review only. Not a clinical diagnosis.</Text>
        </>}
      </View>
      {worker && type === 'child' && ['Measurements', 'Nutrition', 'Vaccination', 'Attendance'].map(screen =>
        <Action key={screen} title={screen} onPress={() => navigation.push(screen, { beneficiaryId: id })} />
      )}
      {doses.length > 0 && <View style={styles.card}>
        <Text style={styles.heading}>Vaccination history</Text>
        {doses.map(dose => <Text key={dose._id}>
          {dose.vaccine} / {dose.date.slice(0, 10)}
          {dose.completed ? ' / Completed' : dose.next_due_date ? ' / Next due ' + dose.next_due_date.slice(0, 10) : ''}
        </Text>)}
      </View>}
      {maternal && (worker || editing) && <View style={styles.card}>
        <Text style={styles.heading}>{editing ? 'Edit checkup / ' + editing.date.slice(0, 10) : "Today's checkup"}</Text>
        {[...fields, ['complications', 'Complications (optional)']].map(([key, label]) =>
          <View key={key}>
            <Text>{label}</Text>
            <TextInput style={styles.input} accessibilityLabel={label} editable={!saving}
              keyboardType={key === 'complications' ? 'default' : 'decimal-pad'}
              value={form[key] || ''} onChangeText={value => setForm(prev => ({ ...prev, [key]: value }))} />
          </View>
        )}
        <Text>Next visit (optional)</Text>
        <TextInput style={styles.input} accessibilityLabel="Next visit" placeholder="YYYY-MM-DD"
          editable={!saving} value={form.next_anc_date || ''}
          onChangeText={value => setForm(prev => ({ ...prev, next_anc_date: value }))} />
        <Action disabled={saving} title={saving ? 'Saving...' : editing ? 'Update checkup' : 'Save checkup'} onPress={save} />
        {editing && <Action disabled={saving} title="Cancel edit" onPress={resetForm} />}
      </View>}
      {visits.map(visit => (
        <View key={visit._id} style={styles.card}>
          <Text style={styles.heading}>{visit.date.slice(0, 10)} / {visit.risk_level} risk</Text>
          <Text>Weight: {visit.weight ?? '-'} kg / Hb: {visit.hemoglobin ?? '-'} g/dL</Text>
          <Text>BP: {visit.blood_pressure_systolic ?? '-'}/{visit.blood_pressure_diastolic ?? '-'} mmHg</Text>
          {visit.risk_factors?.map((item, index) => <Text key={index}>{item}</Text>)}
          {!!visit.next_anc_date && <Text>Next visit: {visit.next_anc_date.slice(0, 10)}</Text>}
          {canManage && !editing && <>
            <Action title="Edit checkup" disabled={saving} onPress={() => {
              setEditing(visit);
              const values = { complications: visit.complications || '', next_anc_date: visit.next_anc_date?.slice(0, 10) || '' };
              fields.forEach(([key]) => { values[key] = String(visit[key] ?? ''); });
              setForm(values);
            }} />
            <Action title="Delete checkup" disabled={saving} onPress={() => confirmDelete(visit)} />
          </>}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 18, backgroundColor: '#F6F8F7', flexGrow: 1 },
  title: { fontSize: 24, fontWeight: '700', color: '#172B2A' },
  heading: { fontSize: 18, fontWeight: '600', color: '#165C55', marginBottom: 10 },
  card: { backgroundColor: 'white', borderRadius: 14, marginTop: 14, padding: 16 },
  note: { color: '#556765', marginTop: 12 },
  button: { backgroundColor: '#165C55', padding: 15, borderRadius: 10, marginTop: 10 },
  buttonText: { color: 'white', fontWeight: '600', textAlign: 'center' },
  input: { borderWidth: 1, borderColor: '#B4C6C3', borderRadius: 8, padding: 10, marginVertical: 8 },
});
