import React from 'react';
import useDashboard from './useDashboard';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { API } from '../services/api';

const WorkerDashboard = ({ navigation }) => {
  const { stats, refreshing, error, onRefresh } = useDashboard();
  if (!stats) return <Text style={{ padding: 24 }} onPress={onRefresh}>{error || 'Loading dashboard...'}</Text>;

  const StatCard = ({ title, value, subtitle, color }) => (
    <TouchableOpacity
      style={[styles.statCard, { borderLeftColor: color }]}
      onPress={() => {
        // Navigate based on card type
        if (title.includes('Beneficiaries')) {
          navigation.navigate('Beneficiaries');
        } else if (title.includes('Attendance')) {
          navigation.navigate('Attendance');
        } else if (title.includes('Vaccination')) {
          navigation.navigate('Vaccination');
        } else {
          navigation.navigate('Beneficiaries');
        }
      }}
    >
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statSubtitle}>{subtitle}</Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Worker Dashboard</Text>
        <Text style={styles.headerSubtitle}>Welcome back!</Text>
        <TouchableOpacity accessibilityRole="button" style={{ backgroundColor: '#165C55', padding: 13, borderRadius: 10, marginTop: 12 }}
          onPress={() => navigation.navigate('Other Beneficiaries')}>
          <Text style={{ color: 'white', fontWeight: '600' }}>Other Beneficiaries · Review applications</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsContainer}>
        <StatCard
          title="Total Beneficiaries"
          value={stats.totalBeneficiaries}
          subtitle="All registered profiles"
          color="#3498db"
        />
        <StatCard
          title="Today's Attendance"
          value={stats.todayAttendance}
          subtitle="Present today"
          color="#2ecc71"
        />
        <StatCard
          title="Vaccination Due"
          value={stats.vaccinationDue}
          subtitle="Due today or overdue"
          color="#f39c12"
        />
        <StatCard
          title="Health Alerts"
          value={stats.healthAlerts}
          subtitle="High or critical (rule-based)"
          color="#e74c3c"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Vaccination follow-up</Text>
        {!stats.schedule.length && <Text>No scheduled follow-ups.</Text>}
        {stats.schedule.map(d => <Text key={d.id} style={{ paddingVertical: 8 }}>
          {d.name} / {d.vaccine} / {d.due} / {d.due < stats.today ? 'Overdue' : d.due === stats.today ? 'Due today' : 'Upcoming'}
        </Text>)}
      </View>
    </ScrollView>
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
  headerSubtitle: {
    fontSize: 14,
    color: '#bdc3c7',
    marginTop: 5,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 15,
    justifyContent: 'space-between',
  },
  statCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    marginBottom: 15,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statTitle: {
    fontSize: 12,
    color: '#7f8c8d',
    marginBottom: 5,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  statSubtitle: {
    fontSize: 11,
    color: '#95a5a6',
    marginTop: 5,
  },
  section: {
    backgroundColor: '#fff',
    margin: 15,
    borderRadius: 10,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 15,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3498db',
    marginRight: 10,
  },
  activityText: {
    fontSize: 14,
    color: '#34495e',
  },
  taskItem: {
    marginBottom: 10,
  },
  taskText: {
    fontSize: 14,
    color: '#34495e',
  },
});

export default WorkerDashboard;
