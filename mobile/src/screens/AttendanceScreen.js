import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';
import useRecords from './useRecords';
import { API } from '../services/api';

const AttendanceScreen = ({ navigation, route }) => {
  const selectedId = route.params?.beneficiaryId;
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const [bulk, setBulk] = useState(false);
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState({});
  const { records, reload, error } = useRecords('attendance', selectedId, date);
  const count = Object.keys(draft).length;

  function loadDate() {
    const value = formData.date.trim();
    const parsed = new Date(value);
    if (!/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(+parsed) ||
        parsed.toISOString().slice(0, 10) !== value || value > today) {
      return Alert.alert('Enter a valid date up to today', 'Use YYYY-MM-DD.');
    }
    setDate(value);
    setBulk(true);
  }

  async function saveRoster() {
    const rows = records.filter(row => draft[row.beneficiary_id]).map(row => ({
      beneficiary_id: row.beneficiary_id,
      status: draft[row.beneficiary_id],
      absence_reason: draft[row.beneficiary_id] === 'absent' ? row.attendance?.absence_reason || '' : '',
    }));
    if (!rows.length || rows.length !== count) return Alert.alert('Check the roster and retry.');
    setLoading(true);
    try {
      await API.attendance.saveDaily(date, rows);
      setDraft({});
      reload();
      Alert.alert('Attendance saved', date + ' / ' + rows.length + ' marked');
    } catch (err) {
      Alert.alert('Could not save attendance', err.response?.data?.message || 'Try again.');
    } finally {
      setLoading(false);
    }
  }
  async function quickMark(beneficiaryId, status) {
    setLoading(true);
    try {
      await API.attendance.create({ beneficiaryId, status, date: today });
      reload();
    } catch (err) { Alert.alert('Attendance failed', err.response?.data?.message || 'Try again.'); }
    finally { setLoading(false); }
  }
  const [formData, setFormData] = useState({
    beneficiaryId: selectedId || '',
    date: new Date(Date.now() + 19800000).toISOString().slice(0, 10),
    status: 'present',
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!formData.beneficiaryId || !formData.date) {
      Alert.alert('Error', 'Please fill in required fields');
      return;
    }

    setLoading(true);
    try {
      await API.attendance.create(formData);
      Alert.alert('Success', 'Attendance marked successfully');
      if (selectedId) return navigation.goBack();
      reload();
      setFormData({
        ...formData,
        beneficiaryId: '',
        status: 'present',
      });
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Failed to mark attendance');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Attendance Records</Text>
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.formContainer}>
          <Text style={styles.formTitle}>{bulk ? 'Bulk attendance' : 'Mark Attendance'}</Text>
          
          {!bulk && <View style={styles.inputContainer}>
            <Text style={styles.label}>Beneficiary ID</Text>
            <TextInput
              style={styles.input}
              editable={!selectedId}
              value={formData.beneficiaryId}
              onChangeText={(text) => setFormData({ ...formData, beneficiaryId: text })}
              placeholder="Enter beneficiary ID"
            />
          </View>}

          <View style={styles.inputContainer}>
            <Text style={styles.label}>Date</Text>
            <TextInput
              style={styles.input}
              value={formData.date}
              editable={!bulk && !loading}
              onChangeText={(text) => setFormData({ ...formData, date: text })}
              placeholder="YYYY-MM-DD"
            />
          </View>

          {!selectedId && <TouchableOpacity disabled={loading} style={styles.statusButton} onPress={bulk ? () => {
            setBulk(false);
            setDate(today);
            setDraft({});
          } : loadDate}>
            <Text style={styles.label}>{bulk ? 'Exit bulk mode and discard changes' : 'Open bulk roster for this date'}</Text>
          </TouchableOpacity>}
          {!bulk && <><View style={styles.inputContainer}>
            <Text style={styles.label}>Status</Text>
            <View style={styles.statusContainer}>
              {['present', 'absent'].map((status) => (
                <TouchableOpacity
                  key={status}
                  style={[
                    styles.statusButton,
                    formData.status === status && styles.statusButtonActive,
                  ]}
                  onPress={() => setFormData({ ...formData, status })}
                >
                  <Text
                    style={[
                      styles.statusText,
                      formData.status === status && styles.statusTextActive,
                    ]}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Text style={styles.submitButtonText}>
              {loading ? 'Marking...' : 'Mark Attendance'}
            </Text>
          </TouchableOpacity></>}
        </View>

        <View style={{ padding: 16 }}>
          <Text style={styles.formTitle}>{bulk ? 'Roster / ' + date : 'Quick mark today'}</Text>
          {bulk && <Text>Tap a status to select it. Tap again to undo. Only selected rows will be saved.</Text>}
          {error ? <Text onPress={reload}>{error}</Text> : !records.length && <Text>No records found.</Text>}
          {records.map(item => (
            <View key={item.beneficiary_id} style={{ paddingVertical: 12 }}>
              <Text>{item.name} / {item.beneficiary_id} / {item.attendance?.status || 'Unmarked'}</Text>
              <View style={{ flexDirection: 'row' }}>
                {['present', 'absent'].map(status => (
                  <TouchableOpacity key={status} disabled={loading} accessibilityLabel={item.beneficiary_id + ' ' + status}
                    style={[styles.statusButton, draft[item.beneficiary_id] === status && styles.statusButtonActive]}
                    onPress={() => bulk ? setDraft(prev => {
                      const next = { ...prev };
                      if (next[item.beneficiary_id] === status) delete next[item.beneficiary_id];
                      else next[item.beneficiary_id] = status;
                      return next;
                    }) : quickMark(item.beneficiary_id, status)}>
                    <Text style={draft[item.beneficiary_id] === status ? styles.statusTextActive : styles.label}>{status}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
          {bulk && <TouchableOpacity style={[styles.submitButton, !count && styles.submitButtonDisabled]}
            disabled={loading || !count || !!error || !records.length} onPress={saveRoster}>
            <Text style={styles.submitButtonText}>{loading ? 'Saving...' : 'Save selected (' + count + ')'}</Text>
          </TouchableOpacity>}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    padding: 20,
    backgroundColor: '#2c3e50',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
    padding: 15,
  },
  formContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 20,
  },
  inputContainer: {
    marginBottom: 15,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#34495e',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  statusContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  statusButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    alignItems: 'center',
  },
  statusButtonActive: {
    backgroundColor: '#2c3e50',
    borderColor: '#2c3e50',
  },
  statusText: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  statusTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#3498db',
    borderRadius: 8,
    padding: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  submitButtonDisabled: {
    backgroundColor: '#95a5a6',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  quickMarkContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  quickMarkTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 15,
  },
  quickMarkCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
  },
  quickMarkInfo: {
    flex: 1,
  },
  childName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  childId: {
    fontSize: 14,
    color: '#7f8c8d',
    marginTop: 3,
  },
  quickMarkButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  quickButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presentButton: {
    backgroundColor: '#2ecc71',
  },
  absentButton: {
    backgroundColor: '#e74c3c',
  },
  quickButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default AttendanceScreen;
