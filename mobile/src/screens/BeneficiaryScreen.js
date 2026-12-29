import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Modal,
} from 'react-native';
import { API } from '../services/api';

import { useAuth } from '../context/AuthContext';

const emptyForm = { name: '', dob: '', gender: '', type: 'child', parentId: '' };
const categories = { child: 'Child', pregnant_woman: 'Pregnant woman', lactating_mother: 'Lactating mother' };

const InputField = ({ label, value, onChangeText, placeholder, keyboardType }) => (
  <View style={styles.inputContainer}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      keyboardType={keyboardType}
    />
  </View>
);

const BeneficiaryScreen = ({ navigation }) => {
  const { user } = useAuth();
  const worker = user?.role === 'worker';
  const [editing, setEditing] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [query, setQuery] = useState('');

  const loadBeneficiaries = useCallback(async () => {
    try {
      const result = user?.role === 'parent' ? await API.linkedChildren() : await API.beneficiaries.getAll();
      setBeneficiaries(Array.isArray(result) ? result : []);
    } catch (_) {
      Alert.alert('Unable to load beneficiaries', 'Check the connection and try again.');
    }
  }, [user?.role]);

  useEffect(() => { loadBeneficiaries(); }, [loadBeneficiaries]);

  const handleSubmit = async () => {
    const birth = new Date(formData.dob);
    if (!formData.name.trim() || !formData.gender || !Number.isFinite(birth.getTime()) ||
        birth > new Date() || birth.toISOString().slice(0, 10) !== formData.dob) {
      Alert.alert('Check details', 'Enter a name, gender and valid birth date in YYYY-MM-DD format.');
      return;
    }
    setLoading(true);
    try {
      const data = {
        name: formData.name.trim(), dob: formData.dob, gender: formData.gender.toLowerCase(),
        beneficiary_type: formData.type,
        ...(editing ? {} : { parent_id: formData.parentId.trim() || 'PENDING' }),
      };
      if (editing) await API.beneficiaries.update(editing, data);
      else await API.beneficiaries.create(data);
      setShowModal(false);
      loadBeneficiaries();
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not save beneficiary');
    } finally {
      setLoading(false);
    }
  };

  const ageText = (dob) => {
    const birthDate = new Date(dob);
    if (Number.isNaN(birthDate.getTime())) return 'Age unavailable';
    const years = Math.max(0, new Date().getFullYear() - birthDate.getFullYear());
    return `${years} year${years === 1 ? '' : 's'}`;
  };

  const visibleBeneficiaries = beneficiaries.filter((beneficiary) =>
    [beneficiary.name, beneficiary.beneficiary_id, beneficiary.beneficiary_type].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())),
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Beneficiaries</Text>
        {worker && <TouchableOpacity
          style={styles.addButton}
          onPress={() => { setEditing(null); setFormData(emptyForm); setShowModal(true); }}
        >
          <Text style={styles.addButtonText}>+ Add New</Text>
        </TouchableOpacity>}
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search beneficiaries..."
            placeholderTextColor="#7f8c8d"
            value={query}
            onChangeText={setQuery}
          />
        </View>

        <View style={styles.listContainer}>
          {visibleBeneficiaries.map((beneficiary) => (
            <TouchableOpacity
              key={beneficiary._id || beneficiary.beneficiary_id}
              style={styles.card}
              onPress={() => navigation.navigate('Beneficiary review', {
                beneficiaryId: beneficiary.beneficiary_id, name: beneficiary.name, type: beneficiary.beneficiary_type || 'child',
              })}
            >
              <View style={styles.cardHeader}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{beneficiary.name?.slice(0, 1)?.toUpperCase() || 'C'}</Text>
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName}>{beneficiary.name}</Text>
                  <Text style={styles.cardDetail}>Age: {ageText(beneficiary.dob)}</Text>
                  <Text style={styles.cardDetail}>{beneficiary.beneficiary_id} / {categories[beneficiary.beneficiary_type] || beneficiary.beneficiary_type}</Text>
                </View>
                {worker && <TouchableOpacity style={styles.genderButtonActive} onPress={() => {
                  setEditing(beneficiary._id);
                  setFormData({
                    name: beneficiary.name, dob: beneficiary.dob.slice(0, 10),
                    gender: beneficiary.gender === 'female' ? 'Female' : 'Male',
                    type: beneficiary.beneficiary_type || 'child',
                  });
                  setShowModal(true);
                }}>
                  <Text style={{ color: 'white', padding: 10 }}>Edit</Text>
                </TouchableOpacity>}
                {worker && <TouchableOpacity accessibilityRole="button" onPress={() =>
                  Alert.alert('Delete ' + beneficiary.name + '?', 'All related records will be removed.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: async () => {
                      try {
                        await API.beneficiaries.delete(beneficiary._id);
                        await loadBeneficiaries();
                      } catch (err) { Alert.alert('Delete failed', err.response?.data?.message || 'Try again.'); }
                    } },
                  ])}>
                  <Text style={{ color: '#ab2828', padding: 8 }}>Delete</Text>
                </TouchableOpacity>}
              </View>
            </TouchableOpacity>
          ))}
          {!visibleBeneficiaries.length && <Text style={styles.emptyText}>No matching beneficiaries.</Text>}
        </View>
      </ScrollView>

      <Modal
        visible={showModal}
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editing ? 'Edit Beneficiary' : 'Add Beneficiary'}</Text>
            <TouchableOpacity onPress={() => setShowModal(false)}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent}>
            {!editing && Object.entries(categories).map(([type, title]) => (
              <TouchableOpacity key={type} style={[styles.genderButton, formData.type === type && styles.genderButtonActive]}
                onPress={() => setFormData({ ...formData, type, parentId: '', gender: type === 'child' ? '' : 'Female' })}>
                <Text style={[styles.genderText, formData.type === type && styles.genderTextActive]}>{title}</Text>
              </TouchableOpacity>
            ))}
            <InputField
              label="Full name"
              value={formData.name}
              onChangeText={(text) => setFormData({ ...formData, name: text })}
              placeholder="Enter full name"
            />
            <InputField
              label="Date of Birth"
              value={formData.dob}
              onChangeText={(text) => setFormData({ ...formData, dob: text })}
              placeholder="YYYY-MM-DD"
            />
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Gender</Text>
              <View style={styles.genderContainer}>
                {(formData.type === 'child' || formData.type === 'elderly_person' ? ['Male', 'Female'] : ['Female']).map((gender) => (
                  <TouchableOpacity
                    key={gender}
                    style={[
                      styles.genderButton,
                      formData.gender === gender && styles.genderButtonActive,
                    ]}
                    onPress={() => setFormData({ ...formData, gender })}
                  >
                    <Text
                      style={[
                        styles.genderText,
                        formData.gender === gender && styles.genderTextActive,
                      ]}
                    >
                      {gender}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {!editing && formData.type === 'child' && <InputField
              label="Parent ID (optional)"
              value={formData.parentId}
              onChangeText={parentId => setFormData({ ...formData, parentId })}
              placeholder="Enter linked parent ID"
            />}

            <TouchableOpacity
              style={[styles.submitButton, loading && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
            >
              <Text style={styles.submitButtonText}>
                {loading ? 'Saving...' : 'Save beneficiary'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#2c3e50',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  addButton: {
    backgroundColor: '#3498db',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  searchContainer: {
    padding: 15,
  },
  searchInput: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    fontSize: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  listContainer: {
    padding: 15,
  },
  emptyText: {
    color: '#7f8c8d',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 30,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#3498db',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  cardInfo: {
    flex: 1,
  },
  cardName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 3,
  },
  cardDetail: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  status: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeStatus: {
    backgroundColor: '#2ecc71',
    color: '#fff',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#2c3e50',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  closeButton: {
    fontSize: 24,
    color: '#fff',
    fontWeight: 'bold',
  },
  modalContent: {
    padding: 20,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#34495e',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  genderContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  genderButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    alignItems: 'center',
  },
  genderButtonActive: {
    backgroundColor: '#2c3e50',
    borderColor: '#2c3e50',
  },
  genderText: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  genderTextActive: {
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
});

export default BeneficiaryScreen;
