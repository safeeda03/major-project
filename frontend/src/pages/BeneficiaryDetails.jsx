import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { aiAPI, attendanceAPI, beneficiaryAPI, healthAPI, maternalAPI, nutritionAPI, vaccinationAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const formatZ = (value) => (value === null || value === undefined ? '—' : value > 0 ? `+${value}` : String(value));

const BeneficiaryDetails = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const isSupervisor = user?.role === 'supervisor';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [updatingVaccinationId, setUpdatingVaccinationId] = useState(null);

  useEffect(() => {
    const loadDetails = async () => {
      try {
        const beneficiary = await beneficiaryAPI.getById(id);
        const [healthRecords, attendance, vaccinations, nutritionRecords, aiAssessment, maternalRecords] = await Promise.all([
          healthAPI.getByBeneficiary(beneficiary.beneficiary_id),
          attendanceAPI.getByBeneficiary(beneficiary.beneficiary_id),
          vaccinationAPI.getByBeneficiary(beneficiary.beneficiary_id),
          nutritionAPI.getByBeneficiary(beneficiary.beneficiary_id),
          aiAPI.getRisk(beneficiary.beneficiary_id).catch(() => null),
          ['pregnant_woman', 'lactating_mother'].includes(beneficiary.beneficiary_type)
            ? maternalAPI.getByBeneficiary(beneficiary.beneficiary_id).catch(() => [])
            : Promise.resolve([]),
        ]);
        setData({ beneficiary, healthRecords, attendance, vaccinations, nutritionRecords, aiAssessment, maternalRecords });
      } catch (err) {
        setError(err.message || 'Could not load beneficiary details.');
      }
    };

    loadDetails();
  }, [id]);

  const handleMarkCompleted = async (record) => {
    try {
      setError('');
      setMessage('');
      setUpdatingVaccinationId(record._id);
      const response = await vaccinationAPI.markCompleted(record._id);
      setData((current) => ({
        ...current,
        vaccinations: current.vaccinations.map((item) => (
          item._id === record._id ? response.vaccination : item
        ))
      }));
      setMessage(`${record.vaccine} marked as completed.`);
    } catch (err) {
      setError(err.message || 'Could not mark vaccination as completed.');
    } finally {
      setUpdatingVaccinationId(null);
    }
  };

  const handleMarkIncomplete = async (record) => {
    try {
      setError('');
      setMessage('');
      setUpdatingVaccinationId(record._id);
      const response = await vaccinationAPI.markIncomplete(record._id);
      setData((current) => ({
        ...current,
        vaccinations: current.vaccinations.map((item) => (
          item._id === record._id ? response.vaccination : item
        ))
      }));
      setMessage(`${record.vaccine} marked as due again.`);
    } catch (err) {
      setError(err.message || 'Could not undo the vaccination status.');
    } finally {
      setUpdatingVaccinationId(null);
    }
  };

  const handleDeleteVaccination = async (record) => {
    if (!window.confirm(`Delete the ${record.vaccine} vaccination record?`)) return;

    try {
      setError('');
      setMessage('');
      setUpdatingVaccinationId(record._id);
      await vaccinationAPI.delete(record._id);
      setData((current) => ({
        ...current,
        vaccinations: current.vaccinations.filter((item) => item._id !== record._id)
      }));
      setMessage(`${record.vaccine} vaccination record deleted.`);
    } catch (err) {
      setError(err.message || 'Could not delete vaccination record.');
    } finally {
      setUpdatingVaccinationId(null);
    }
  };

  return (
    <div className="page">
      <Navbar />
      <div className="page-content">
        <Sidebar role={isSupervisor ? 'supervisor' : 'worker'} />
        <main className="main-content">
          <Link className="back-link" to="/beneficiaries">← Back to Beneficiaries</Link>
          {error && <div className="error-message">{error}</div>}
          {message && <div className="success-message">{message}</div>}
          {!data && !error && <p>Loading beneficiary details...</p>}
          {data && <>
            <h2>{data.beneficiary.name}</h2>
            <div className="profile-summary">
              <div><span>Beneficiary ID</span><strong>{data.beneficiary.beneficiary_id}</strong></div>
              <div><span>Date of Birth</span><strong>{formatDate(data.beneficiary.dob)}</strong></div>
              <div><span>Gender</span><strong>{data.beneficiary.gender}</strong></div>
              <div><span>Beneficiary type</span><strong>{{ child: 'Child', pregnant_woman: 'Pregnant woman', lactating_mother: 'Lactating mother', elderly_person: 'Elderly person' }[data.beneficiary.beneficiary_type] || 'Child'}</strong></div>
              <div><span>Centre ID</span><strong>{data.beneficiary.anganwadi_id}</strong></div>
              {data.beneficiary.contact_phone && <div><span>Contact phone</span><strong>{data.beneficiary.contact_phone}</strong></div>}
            </div>
            {data.aiAssessment && (
              <div className="form-container records-container" style={{ borderLeft: `4px solid ${['critical', 'high'].includes(data.aiAssessment.riskLevel) ? '#c0392b' : data.aiAssessment.riskLevel === 'moderate' ? '#d68910' : '#165C55'}` }}>
                <h3>Rule-based Malnutrition &amp; Health-Risk Assessment</h3>
                <p>
                  <strong>Risk Level:</strong>{' '}
                  <span className={`severity-badge alert-${data.aiAssessment.riskLevel === 'critical' ? 'high' : data.aiAssessment.riskLevel}`}>
                    {data.aiAssessment.riskLevel.toUpperCase()}
                  </span>{' '}
                  (Rule points: <strong>{data.aiAssessment.riskScore}/100</strong> | Data completeness: {Math.round(data.aiAssessment.dataCompleteness * 100)}% | Next check-up: {data.aiAssessment.nextAssessment || 'Not scheduled'})
                </p>
                {data.aiAssessment.growth && (
                  <p>
                    <strong>WHO Classification:</strong> {data.aiAssessment.growth.who_classification} &nbsp;|&nbsp;
                    <strong>WAZ:</strong> {formatZ(data.aiAssessment.growth.z_scores?.waz)} &nbsp;|&nbsp;
                    <strong>HAZ:</strong> {formatZ(data.aiAssessment.growth.z_scores?.haz)} &nbsp;|&nbsp;
                    <strong>BAZ:</strong> {formatZ(data.aiAssessment.growth.z_scores?.baz)}
                    {data.aiAssessment.growth.trend && (
                      <> &nbsp;|&nbsp; <strong>Weight Trend:</strong> {data.aiAssessment.growth.trend.weightDeltaKg >= 0 ? '+' : ''}{data.aiAssessment.growth.trend.weightDeltaKg} kg</>
                    )}
                  </p>
                )}
                {data.aiAssessment.factors?.length > 0 && (
                  <>
                    <p><strong>Contributing Risk Factors:</strong></p>
                    <ul className="recommendation-list">{data.aiAssessment.factors.map((f, i) => <li key={i}>{f}</li>)}</ul>
                  </>
                )}
                <p><strong>Recommended Actions:</strong></p>
                <ul className="recommendation-list">{(data.aiAssessment.recommendations || []).map((r, i) => <li key={i}>{r}</li>)}</ul>
                <p className="form-hint">{data.aiAssessment.disclaimer}</p>
              </div>
            )}
            {data.beneficiary.notes && <div className="form-container records-container"><h3>Notes / observations</h3><p>{data.beneficiary.notes}</p></div>}

            <RecordTable
              title="Health & WHO Growth Records"
              headers={['Date', 'Height', 'Weight', 'BMI', 'WAZ', 'HAZ', 'BAZ', 'WHO Classification', 'Status']}
              rows={data.healthRecords.map((record) => [
                formatDate(record.date),
                `${record.height} cm`,
                `${record.weight} kg`,
                record.bmi,
                formatZ(record.z_scores?.waz),
                formatZ(record.z_scores?.haz),
                formatZ(record.z_scores?.baz),
                record.who_classification || '—',
                record.health_status,
              ])}
            />
            {['pregnant_woman', 'lactating_mother'].includes(data.beneficiary.beneficiary_type) && (
              <RecordTable
                title="Maternal Health (ANC/PNC) Records"
                headers={['Date', 'Stage', 'Hb (g/dL)', 'BP', 'Weight', 'Risk', 'Risk Factors', 'Next Visit']}
                rows={(data.maternalRecords || []).map((record) => [
                  formatDate(record.date),
                  record.stage,
                  record.hemoglobin ?? '—',
                  record.blood_pressure_systolic || record.blood_pressure_diastolic ? `${record.blood_pressure_systolic ?? '?'}/${record.blood_pressure_diastolic ?? '?'}` : '—',
                  record.weight ? `${record.weight} kg` : '—',
                  record.risk_level,
                  (record.risk_factors || []).join('; ') || 'None',
                  formatDate(record.next_anc_date),
                ])}
              />
            )}
            <RecordTable title="Nutrition Records" headers={['Date', 'Status', 'Meals', 'Recommendations']} rows={data.nutritionRecords.map((record) => [formatDate(record.date), record.nutrition_status, record.meals || '—', record.recommendations || '—'])} />
            <RecordTable title="Attendance Records" headers={['Date', 'Status']} rows={data.attendance.map((record) => [formatDate(record.date), record.status])} />
            <div className="form-container records-container">
              <h3>Vaccination Records</h3>
              {data.vaccinations.length ? <div className="records-table-wrapper"><table className="records-table"><thead><tr><th>Vaccine</th><th>Given on</th><th>Next due</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.vaccinations.map((record) => (
                <tr key={record._id}>
                  <td>{record.vaccine}</td>
                  <td>{formatDate(record.date)}</td>
                  <td>{formatDate(record.next_due_date)}</td>
                  <td>{record.completed ? <span className="vaccination-complete" aria-label="Completed">✓ Done</span> : <span className="vaccination-pending">Due</span>}</td>
                  <td className="vaccination-actions">
                    {!record.completed && <button type="button" className="complete-btn" onClick={() => handleMarkCompleted(record)} disabled={updatingVaccinationId === record._id}>✓ Mark done</button>}
                    {record.completed && <button type="button" className="undo-btn" onClick={() => handleMarkIncomplete(record)} disabled={updatingVaccinationId === record._id}>Undo done</button>}
                    <button type="button" className="delete-btn" onClick={() => handleDeleteVaccination(record)} disabled={updatingVaccinationId === record._id}>Delete</button>
                  </td>
                </tr>
              ))}</tbody></table></div> : <p>No records found.</p>}
            </div>
          </>}
        </main>
      </div>
    </div>
  );
};

const RecordTable = ({ title, headers, rows }) => (
  <div className="form-container records-container">
    <h3>{title}</h3>
    {rows.length ? <div className="records-table-wrapper"><table className="records-table"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div> : <p>No records found.</p>}
  </div>
);

export default BeneficiaryDetails;
