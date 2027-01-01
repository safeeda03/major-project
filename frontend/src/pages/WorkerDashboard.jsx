import { overall } from '../components/GrowthResult';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { Applications } from './OtherBeneficiary';
import Sidebar from '../components/Sidebar';
import Cards, { StatCard } from '../components/Cards';
import { LineChart, BarChart } from '../components/Charts';
import { aiAPI, attendanceAPI, beneficiaryAPI, healthAPI, nutritionAPI, vaccinationAPI } from '../services/api';

const WorkerDashboard = () => {
  const [data, setData] = useState({ beneficiaries: [], attendance: [], dueVaccinations: [], healthRecords: [], nutritionRecords: [], aiSummary: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [beneficiaries, attendance, dueVaccinations, healthRecords, nutritionRecords, aiSummary] = await Promise.all([
          beneficiaryAPI.getAll(),
          attendanceAPI.getAll(),
          vaccinationAPI.getPending(),
          healthAPI.getAll(),
          nutritionAPI.getAll(),
          aiAPI.getSummary().catch(() => null),
        ]);
        setData({ beneficiaries, attendance, dueVaccinations, healthRecords, nutritionRecords, aiSummary });
      } catch (err) {
        setError(err.message || 'Could not load dashboard data.');
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  const today = new Date().toDateString();
  const beneficiariesById = Object.fromEntries(data.beneficiaries.map((child) => [child.beneficiary_id, child]));
  const todayAttendance = data.attendance.filter((record) => new Date(record.date).toDateString() === today);
  const presentCount = todayAttendance.filter((record) => record.status === 'present').length;
  const latestHealthByChild = data.healthRecords.reduce((latest, record) => {
    const existing = latest[record.beneficiary_id];
    if (!existing || new Date(record.date) > new Date(existing.date)) latest[record.beneficiary_id] = record;
    return latest;
  }, {});
  const healthAlerts = Object.values(latestHealthByChild).filter((record) => record.health_status !== 'normal');
  const latestNutritionByChild = data.nutritionRecords.reduce((latest, record) => {
    const existing = latest[record.beneficiary_id];
    if (!existing || new Date(record.date) > new Date(existing.date)) latest[record.beneficiary_id] = record;
    return latest;
  }, {});
  const nutritionStatuses = ['normal', 'underweight', 'overweight', 'stunted', 'wasted'];
  const nutritionCounts = nutritionStatuses.map((status) => Object.values(latestNutritionByChild).filter((record) => record.nutrition_status === status).length);
  const monthlyAttendance = Array.from({ length: 7 }, (_, index) => {
    const month = new Date();
    month.setDate(1);
    month.setHours(0, 0, 0, 0);
    month.setMonth(month.getMonth() - (6 - index));
    const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
    const records = data.attendance.filter((record) => {
      const recordDate = new Date(record.date);
      return !Number.isNaN(recordDate.getTime())
        && `${recordDate.getFullYear()}-${String(recordDate.getMonth() + 1).padStart(2, '0')}` === monthKey;
    });
    const attendanceUnits = records.reduce((total, record) => (
      total + (record.status === 'present' ? 1 : 0)
    ), 0);

    return {
      label: month.toLocaleString(undefined, { month: 'short' }),
      // A month without attendance entries is left blank rather than displayed as 0%.
      percentage: records.length ? Math.round((attendanceUnits / records.length) * 100) : null
    };
  });
  const ChildLink = ({ id }) => {
    const child = beneficiariesById[id];
    return child ? <Link className="child-link" to={`/beneficiaries/${child._id}`}>{child.name} ({id})</Link> : id;
  };
  const stats = [
    { title: 'Total Beneficiaries', value: data.beneficiaries.length, subtitle: 'Children registered', to: '/beneficiaries' },
    { title: 'Today\'s Attendance', value: presentCount, subtitle: `${todayAttendance.length} records today`, to: '/attendance' },
    { title: 'Vaccination Due', value: data.dueVaccinations.filter(dose => dose.next_due_date.slice(0, 10) <= new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })).length, subtitle: 'Due today or overdue', anchor: 'pending-vaccinations' },
    { title: 'Health Alerts', value: healthAlerts.length, subtitle: 'Latest non-normal records', anchor: 'health-alerts' }
  ];

  return (
    <div className="dashboard-page">
      <Navbar />
      <div className="dashboard-content">
        <Sidebar role="worker" />
        <main className="main-content">
          <h2>Worker Dashboard</h2>
          <Applications />
          {loading && <p>Loading current database values...</p>}
          {error && <div className="error-message">{error}</div>}
          <div className="stats-grid">
            {stats.map((stat, index) => (
              <StatCard key={index} {...stat} />
            ))}
          </div>
          <div className="dashboard-sections">
            <div className="section">
              <h3>Today&apos;s Attendance</h3>
              <ul className="activity-list">
                {todayAttendance.length ? todayAttendance.map((record) => (
                  <li key={record._id}><ChildLink id={record.beneficiary_id} /> — {record.status}</li>
                )) : <li>No attendance recorded for today.</li>}
              </ul>
            </div>
            <div className="section" id="pending-vaccinations" tabIndex="-1">
              <h3>Pending Vaccinations</h3>
              <ul className="task-list">
                {data.dueVaccinations.length ? data.dueVaccinations.map((record) => (
                  <li key={record._id}><ChildLink id={record.beneficiary_id} /> — {record.vaccine} (due {new Date(record.next_due_date).toLocaleDateString()})</li>
                )) : <li>No vaccinations are pending.</li>}
              </ul>
            </div>
          </div>

          <div className="dashboard-sections">
            <div className="section" id="health-alerts" tabIndex="-1">
              <h3>Health Alerts (WHO Growth)</h3>
              <ul className="task-list">
                {healthAlerts.length ? healthAlerts.map((record) => (
                  <li key={record._id}><ChildLink id={record.beneficiary_id} /> — {overall(record)}</li>
                )) : <li>No health alerts in current records.</li>}
              </ul>
            </div>
            <div className="section">
              <h3>Who needs follow-up?</h3>
              {data.aiSummary ? (
                <>
                  <p>
                    <strong>Critical:</strong> {data.aiSummary.riskCounts.critical} &nbsp;|&nbsp;
                    <strong>High:</strong> {data.aiSummary.riskCounts.high} &nbsp;|&nbsp;
                    <strong>Moderate:</strong> {data.aiSummary.riskCounts.moderate} &nbsp;|&nbsp;
                    <strong>Maternal High-Risk:</strong> {data.aiSummary.maternalHighRisk}
                  </p>
                  <ul className="task-list">
                    {data.aiSummary.flaggedBeneficiaries.length ? data.aiSummary.flaggedBeneficiaries.slice(0, 6).map((item) => (
                      <li key={item.beneficiary_id}>
                        <ChildLink id={item.beneficiary_id} /> — <strong>{item.riskLevel.toUpperCase()}</strong> {item.factors?.[0]}
                      </li>
                    )) : <li>No high, critical or moderate results recorded.</li>}
                  </ul>
                  {!!data.aiSummary.pendingGrowth?.length && <details>
                    <summary>Children who need a growth check ({data.aiSummary.pendingGrowth.length})</summary>
                    <ul className="task-list">{data.aiSummary.pendingGrowth.map(item =>
                      <li key={item.beneficiary_id}><ChildLink id={item.beneficiary_id} /> {item.reason}</li>
                    )}</ul>
                  </details>}
                </>
              ) : <p>Health summary unavailable. Try again later.</p>}
            </div>
          </div>
          
          <div className="dashboard-sections">
            <div className="section">
              <h3>Monthly Attendance Trend</h3>
              <LineChart 
                data={monthlyAttendance.map((month) => month.percentage)}
                labels={monthlyAttendance.map((month) => month.label)}
                title="Attendance Percentage"
                maxValue={100}
              />
            </div>
            <div className="section">
              <h3>Nutrition Status Distribution</h3>
              <BarChart 
                data={nutritionCounts} 
                labels={['Normal', 'Underweight', 'Overweight', 'Stunted', 'Wasted']}
                title="Children by Nutrition Status"
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default WorkerDashboard;
