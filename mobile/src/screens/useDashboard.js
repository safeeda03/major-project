import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { API } from '../services/api';

export default function useDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [revision, reload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setRefreshing(true);
    setError('');
    API.dashboard().then(data => {
      if (active) setStats(data);
    }).catch(() => {
      if (active) {
        setStats(null);
        setError('Dashboard unavailable. Tap to retry.');
      }
    }).finally(() => { if (active) setRefreshing(false); });
    return () => { active = false; };
  }, [revision]));
  return { stats, refreshing, error, onRefresh: () => reload(n => n + 1) };
}
