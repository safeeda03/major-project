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

const ParentDashboard = ({ navigation }) => {
  const { stats, refreshing, error, onRefresh } = useDashboard();
  if (!stats) return <Text style={{ padding: 24 }} onPress={onRefresh}>{error || 'Loading dashboard...'}</Text>;
  const { child: childData, assessment } = stats;
  if (!childData) return <Text style={{ padding: 24 }}>No linked child. Contact your Anganwadi worker to verify the beneficiary ID.</Text>;

  const StatCard = ({ title, value, subtitle, color }) => (
    <TouchableOpacity
      style={[styles.statCard, { borderLeftColor: color }]}
      onPress={() => navigation.navigate('Beneficiary review', {
        beneficiaryId: childData.beneficiary_id, name: childData.name, type: 'child',
      })}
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
        <Text style={styles.headerTitle}>Parent Dashboard</Text>
        <Text style={styles.headerSubtitle}>Your Child's Health</Text>
      </View>

      <View style={styles.childCard}>
        <View style={styles.childAvatar}>
          <Text style={styles.avatarText}>{childData.name.slice(0, 1)}</Text>
        </View>
        <View style={styles.childInfo}>
          <Text style={styles.childName}>{childData.name}</Text>
          <Text style={styles.childDetail}>Born: {childData.dob.slice(0, 10)}</Text>
          <Text style={styles.childDetail}>Gender: {childData.gender}</Text>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{childData.beneficiary_id}</Text>
          </View>
        </View>
      </View>

      <View style={styles.statsContainer}>
        <StatCard
          title="Growth Status"
          value={assessment?.growth?.health_status || 'No record'}
          subtitle="Latest assessment"
          color="#2ecc71"
        />
        <StatCard
          title="Nutrition Status"
          value={assessment?.latestNutritionStatus || 'No record'}
          subtitle="Last recorded"
          color="#3498db"
        />
        <StatCard
          title="Vaccination"
          value={stats.vaccinationDue}
          subtitle="Due today or overdue"
          color="#f39c12"
        />
        <StatCard
          title="Attendance"
          value={assessment?.attendanceRate == null ? 'No record' : assessment.attendanceRate + '%'}
          subtitle="Last 30 days"
          color="#9b59b6"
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
  childCard: {
    flexDirection: 'row',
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
  childAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#3498db',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  childInfo: {
    flex: 1,
  },
  childName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 5,
  },
  childDetail: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 3,
  },
  statusBadge: {
    backgroundColor: '#2ecc71',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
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
    fontSize: 20,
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
  recommendationItem: {
    marginBottom: 12,
  },
  recommendationText: {
    fontSize: 14,
    color: '#34495e',
    lineHeight: 20,
  },
  chartPlaceholder: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartText: {
    fontSize: 14,
    color: '#7f8c8d',
    textAlign: 'center',
  },
  chartSubtext: {
    fontSize: 12,
    color: '#95a5a6',
    marginTop: 5,
  },
});

export default ParentDashboard;