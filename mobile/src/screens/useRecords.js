import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { API } from '../services/api';

export default function useRecords(section, selectedId, date) {
  const [records, setRecords] = useState([]);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    let active = true;
    setError('');
    setRecords([]);
    const request = section === 'attendance'
      ? API.attendance.daily(date || new Date(Date.now() + 19800000).toISOString().slice(0, 10))
      : API[section].getAll();
    request.then(rows => {
      if (active) setRecords(rows.filter(row => !selectedId || row.beneficiary_id === selectedId));
    }).catch(() => {
      if (active) { setRecords([]); setError('Could not load records. Tap to retry.'); }
    });
    return () => { active = false; };
  }, [section, selectedId, revision, date]));
  return { records, error, reload: () => setRevision(n => n + 1) };
}
