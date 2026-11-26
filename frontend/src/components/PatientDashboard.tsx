import { useEffect, useState } from 'react';
import { getPatient, getScreenings, getAppointments } from '../services/api';
import type { Patient, Screening, Appointment } from '../services/api';

export function PatientDashboard({ patientId, onRequestAppointment }: { patientId: number; onRequestAppointment: () => void }) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [screenings, setScreenings] = useState<Screening[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [patientData, screeningsData, appointmentsData] = await Promise.all([
        getPatient(patientId),
        getScreenings(patientId),
        getAppointments({ patient: patientId }),
      ]);
      setPatient(patientData);
      setScreenings(screeningsData);
      setAppointments(appointmentsData.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [patientId]);

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString();
  const formatDateTime = (dateStr: string) => new Date(dateStr).toLocaleString();

  const screeningTypeLabels: Record<string, string> = {
    diabetes: 'Diabetes',
    hypertension: 'Hypertension',
    cardiovascular: 'Cardiovascular Risk',
    other: 'Other',
  };

  const getFollowUpStatus = (screening: Screening): 'overdue' | 'due-today' | 'upcoming' | 'completed' | 'not-required' => {
    if (!screening.follow_up_required) return 'not-required';
    if (screening.follow_up_completed) return 'completed';
    if (!screening.follow_up_date) return 'upcoming';
    
    const followUpDate = new Date(screening.follow_up_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    followUpDate.setHours(0, 0, 0, 0);
    
    if (followUpDate < today) return 'overdue';
    if (followUpDate.getTime() === today.getTime()) return 'due-today';
    return 'upcoming';
  };

  const getFollowUpStatusLabel = (status: string) => {
    switch (status) {
      case 'overdue': return 'Overdue';
      case 'due-today': return 'Due Today';
      case 'upcoming': return 'Upcoming';
      case 'completed': return 'Completed';
      case 'not-required': return 'Not Required';
      default: return status;
    }
  };

  const getFollowUpStatusClass = (status: string) => {
    switch (status) {
      case 'overdue': return 'status-badge overdue';
      case 'due-today': return 'status-badge due-today';
      case 'upcoming': return 'status-badge upcoming';
      case 'completed': return 'status-badge completed-fu';
      case 'not-required': return 'status-badge not-required';
      default: return 'status-badge';
    }
  };

  const groupFollowUps = (followUps: Screening[]) => {
    const groups = {
      overdue: [] as Screening[],
      'due-today': [] as Screening[],
      upcoming: [] as Screening[],
    };
    
    followUps.forEach(s => {
      const status = getFollowUpStatus(s);
      if (status === 'overdue') groups.overdue.push(s);
      else if (status === 'due-today') groups['due-today'].push(s);
      else if (status === 'upcoming') groups.upcoming.push(s);
    });
    
    return groups;
  };

  if (loading) return <div className="state-loading" role="status">Loading dashboard...</div>;
  if (error && !patient) return <div className="state-message state-error" role="alert">Error: {error}</div>;
  if (!patient) return <div className="state-message state-empty" style={{ padding: '3rem', textAlign: 'center' }}>Patient record not found</div>;

  const upcomingAppt = appointments
    .filter(a => ['requested', 'confirmed'].includes(a.status) && new Date(a.appointment_date) >= new Date())
    .sort((a, b) => new Date(a.appointment_date).getTime() - new Date(b.appointment_date).getTime())[0];
  
  const recentAppt = appointments
    .filter(a => ['completed', 'cancelled'].includes(a.status) || new Date(a.appointment_date) < new Date())
    .sort((a, b) => new Date(b.appointment_date).getTime() - new Date(a.appointment_date).getTime())[0];

  const pendingFollowUps = screenings.filter(s => s.follow_up_required && !s.follow_up_completed);
  const followUpGroups = groupFollowUps(pendingFollowUps);

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
      <div className="detail-card" style={{ marginBottom: '2rem' }}>
        <h1 style={{ margin: '0 0 0.75rem', fontSize: 'var(--font-size-3xl)', fontWeight: 'var(--font-weight-bold)' }}>Welcome, {patient.name}</h1>
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', color: 'var(--color-ink-muted)', fontSize: 'var(--font-size-base)' }}>
          <span>DOB: {formatDate(patient.date_of_birth)}</span>
          <span>Sex: {patient.sex}</span>
          {patient.contact && <span>Contact: {patient.contact}</span>}
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="patient-panel" style={{ padding: '1.5rem' }}>
          <h2 className="toolbar-title" style={{ marginBottom: '1rem' }}>Next Appointment</h2>
          {upcomingAppt ? (
            <div className="appointment-card">
              <div className="appointment-card-header">
                <h3 className="appointment-card-title">{upcomingAppt.purpose || 'Appointment'}</h3>
                <span className={`status-badge ${upcomingAppt.status}`}>{upcomingAppt.status}</span>
              </div>
              <div className="appointment-card-meta">
                <div><strong>Date & Time:</strong> {formatDateTime(upcomingAppt.appointment_date)}</div>
                <div><strong>Provider:</strong> {upcomingAppt.provider_name || 'To be assigned'}{upcomingAppt.provider_specialty ? ` · ${upcomingAppt.provider_specialty}` : ''}</div>
                <div><strong>Status:</strong> <span style={{ textTransform: 'capitalize' }}>{upcomingAppt.status}</span></div>
                <div><strong>Purpose:</strong> {upcomingAppt.purpose || 'Not specified'}</div>
              </div>
            </div>
          ) : (
            <div className="state-empty" style={{ padding: '1rem' }}>
              <p>No upcoming appointments.</p>
              <button className="primary-button" type="button" onClick={onRequestAppointment}>Request one now</button>
            </div>
          )}
        </div>

        <div className="patient-panel" style={{ padding: '1.5rem' }}>
          <h2 className="toolbar-title" style={{ marginBottom: '1rem' }}>Recent Appointment</h2>
          {recentAppt ? (
            <div className="appointment-card">
              <div className="appointment-card-header">
                <h3 className="appointment-card-title">{recentAppt.purpose || 'Appointment'}</h3>
                <span className={`status-badge ${recentAppt.status}`}>{recentAppt.status}</span>
              </div>
              <div className="appointment-card-meta">
                <div><strong>Date & Time:</strong> {formatDateTime(recentAppt.appointment_date)}</div>
                <div><strong>Provider:</strong> {recentAppt.provider_name || 'Not listed'}{recentAppt.provider_specialty ? ` · ${recentAppt.provider_specialty}` : ''}</div>
                <div><strong>Status:</strong> <span style={{ textTransform: 'capitalize' }}>{recentAppt.status}</span></div>
                <div><strong>Purpose:</strong> {recentAppt.purpose || 'Not specified'}</div>
              </div>
            </div>
          ) : (
            <div className="state-empty" style={{ padding: '1rem' }}>
              <p>No recent appointments.</p>
            </div>
          )}
        </div>
      </div>

      <section className="dashboard-section">
        <div className="dashboard-section-header">
          <h2 className="dashboard-section-title">Pending Follow-ups</h2>
          <span className="dashboard-section-count">{pendingFollowUps.length} item{pendingFollowUps.length !== 1 ? 's' : ''}</span>
        </div>
        
        {pendingFollowUps.length === 0 ? (
          <div className="state-empty" style={{ padding: '2rem' }}>
            <p>You have no pending follow-up items.</p>
          </div>
        ) : (
          <>
            {followUpGroups.overdue.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label overdue">Overdue ({followUpGroups.overdue.length})</div>
                {followUpGroups.overdue.map(s => (
                  <div key={s.id} className="follow-up-item">
                    <div className="follow-up-item-info">
                      <div className="follow-up-item-type">{screeningTypeLabels[s.screening_type] || s.screening_type}</div>
                      <div className="follow-up-item-date">Due: {s.follow_up_date ? formatDate(s.follow_up_date) : 'TBD'}</div>
                      <div className="follow-up-item-note">{s.follow_up_note}</div>
                    </div>
                    <div className="follow-up-item-actions">
                      <span className="status-badge overdue">Overdue</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {followUpGroups['due-today'].length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label due-today">Due Today ({followUpGroups['due-today'].length})</div>
                {followUpGroups['due-today'].map(s => (
                  <div key={s.id} className="follow-up-item">
                    <div className="follow-up-item-info">
                      <div className="follow-up-item-type">{screeningTypeLabels[s.screening_type] || s.screening_type}</div>
                      <div className="follow-up-item-date">Due: {s.follow_up_date ? formatDate(s.follow_up_date) : 'TBD'}</div>
                      <div className="follow-up-item-note">{s.follow_up_note}</div>
                    </div>
                    <div className="follow-up-item-actions">
                      <span className="status-badge due-today">Due Today</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {followUpGroups.upcoming.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label upcoming">Upcoming ({followUpGroups.upcoming.length})</div>
                {followUpGroups.upcoming.map(s => (
                  <div key={s.id} className="follow-up-item">
                    <div className="follow-up-item-info">
                      <div className="follow-up-item-type">{screeningTypeLabels[s.screening_type] || s.screening_type}</div>
                      <div className="follow-up-item-date">Due: {s.follow_up_date ? formatDate(s.follow_up_date) : 'TBD'}</div>
                      <div className="follow-up-item-note">{s.follow_up_note}</div>
                    </div>
                    <div className="follow-up-item-actions">
                      <span className="status-badge upcoming">Upcoming</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <div className="patient-panel">
        <div className="patient-toolbar">
          <div>
            <h2 className="toolbar-title">Your Screening History</h2>
            <p className="toolbar-hint">{screenings.length} record{screenings.length !== 1 ? 's' : ''}</p>
          </div>
        </div>

        {screenings.length === 0 ? (
          <div className="state-empty" style={{ margin: '0', padding: '3rem 2rem' }}>
            <strong>No screening records yet</strong>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="patient-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Follow-up</th>
                </tr>
              </thead>
              <tbody>
                {screenings.map((screening) => {
                  const fuStatus = getFollowUpStatus(screening);
                  return (
                    <tr key={screening.id} className="screening-table-row">
                      <td>{formatDate(screening.screening_date)}</td>
                      <td>{screeningTypeLabels[screening.screening_type] || screening.screening_type}</td>
                      <td>
                        <div className="follow-up-cell">
                          <span className={getFollowUpStatusClass(fuStatus)}>
                            {getFollowUpStatusLabel(fuStatus)}
                          </span>
                          {screening.follow_up_required && !screening.follow_up_completed && screening.follow_up_date && (
                            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-ink-muted)' }}>
                              ({formatDate(screening.follow_up_date)})
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
