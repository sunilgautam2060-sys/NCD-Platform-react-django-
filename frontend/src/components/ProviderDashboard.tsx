import { useState, useEffect } from 'react';
import { getPatients, getAppointments, getPatient, getScreenings, updateAppointment, updateScreening } from '../services/api';
import type { Appointment, Patient, Screening, ScreeningType } from '../services/api';

const screeningTypeLabels: Record<ScreeningType, string> = {
  diabetes: 'Diabetes screening',
  hypertension: 'Hypertension screening',
  cardiovascular: 'Cardiovascular screening',
  other: 'Other screening',
};

export function ProviderDashboard({ onViewPatient }: { onViewPatient: (patientId: number) => void }) {
  const [appointmentRequests, setAppointmentRequests] = useState<Appointment[]>([]);
  const [todayAppointments, setTodayAppointments] = useState<Appointment[]>([]);
  const [upcomingAppointments, setUpcomingAppointments] = useState<Appointment[]>([]);
  const [recentAppointments, setRecentAppointments] = useState<Appointment[]>([]);
  const [followUps, setFollowUps] = useState<Screening[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followUpSearch, setFollowUpSearch] = useState('');
  const [recentAppointmentSearch, setRecentAppointmentSearch] = useState('');
  const [patientDetails, setPatientDetails] = useState<Record<number, Patient>>({});
  const [expandedPatientId, setExpandedPatientId] = useState<number | null>(null);
  const [patientDetailsLoadingId, setPatientDetailsLoadingId] = useState<number | null>(null);
  const [appointmentUpdatingId, setAppointmentUpdatingId] = useState<number | null>(null);
  const [appointmentActionError, setAppointmentActionError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const [apptRes, patientsRes] = await Promise.all([
        getAppointments({ page_size: 100 }),
        getPatients({ page_size: 100 }),
      ]);
      
      const allAppointments = apptRes.results;
      
      const requests = allAppointments.filter(a => a.status === 'requested')
        .sort((a, b) => new Date(a.appointment_date).getTime() - new Date(b.appointment_date).getTime());
      const todayApps = allAppointments.filter(a => {
        const apptDate = new Date(a.appointment_date);
        apptDate.setHours(0, 0, 0, 0);
        return apptDate.getTime() === today.getTime() && a.status !== 'requested';
      });
      
      const upcomingApps = allAppointments.filter(a => {
        const apptDate = new Date(a.appointment_date);
        apptDate.setHours(0, 0, 0, 0);
        return apptDate > today && a.status === 'confirmed';
      }).sort((a, b) => new Date(a.appointment_date).getTime() - new Date(b.appointment_date).getTime());
      
      const recentApps = allAppointments.filter(a => {
        const apptDate = new Date(a.appointment_date);
        apptDate.setHours(0, 0, 0, 0);
        return a.status !== 'requested' && (apptDate < today || ['completed', 'cancelled'].includes(a.status));
      }).sort((a, b) => new Date(b.appointment_date).getTime() - new Date(a.appointment_date).getTime());

      setAppointmentRequests(requests);
      setTodayAppointments(todayApps);
      setUpcomingAppointments(upcomingApps);
      setRecentAppointments(recentApps.slice(0, 100));
      
      const screeningPromises = patientsRes.results.map(p => getScreenings(p.id));
      const screeningsResults = await Promise.all(screeningPromises);
      const allFollowUps = screeningsResults.flat().filter(s => s.follow_up_required && !s.follow_up_completed);
      setFollowUps(allFollowUps);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleFollowUpComplete = async (screeningId: number, patientId: number) => {
    try {
      await updateScreening(patientId, screeningId, { follow_up_completed: true });
      loadData();
    } catch (err) {
      alert('Failed to update follow-up');
    }
  };

  const handleAppointmentDecision = async (appointmentId: number, status: 'confirmed' | 'cancelled') => {
    setAppointmentUpdatingId(appointmentId);
    setAppointmentActionError(null);
    try {
      await updateAppointment(appointmentId, { status });
      await loadData();
    } catch (err) {
      setAppointmentActionError(err instanceof Error ? err.message : 'Could not update the appointment request. Please try again.');
    } finally {
      setAppointmentUpdatingId(null);
    }
  };

  const togglePatientDetails = async (patientId: number) => {
    if (expandedPatientId === patientId) {
      setExpandedPatientId(null);
      return;
    }
    setExpandedPatientId(patientId);
    if (patientDetails[patientId]) return;
    setPatientDetailsLoadingId(patientId);
    try {
      const patient = await getPatient(patientId);
      setPatientDetails(current => ({ ...current, [patientId]: patient }));
    } catch (err) {
      setAppointmentActionError(err instanceof Error ? err.message : 'Could not load patient details. Please try again.');
    } finally {
      setPatientDetailsLoadingId(null);
    }
  };

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString();
  const formatDateTime = (dateStr: string) => new Date(dateStr).toLocaleString();
  const formatPatientDate = (dateStr: string) => new Date(`${dateStr}T00:00:00`).toLocaleDateString();

  const getFollowUpStatus = (screening: Screening): 'overdue' | 'due-today' | 'upcoming' => {
    if (!screening.follow_up_date) return 'upcoming';
    
    const followUpDate = new Date(screening.follow_up_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    followUpDate.setHours(0, 0, 0, 0);
    
    if (followUpDate < today) return 'overdue';
    if (followUpDate.getTime() === today.getTime()) return 'due-today';
    return 'upcoming';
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
  if (error) return <div className="state-message state-error" role="alert">Error: {error}</div>;

  const normalizedFollowUpSearch = followUpSearch.trim().toLocaleLowerCase();
  const matchingFollowUps = followUps.filter((screening) => [
    screening.patient_name,
    screening.follow_up_note,
    screening.screening_type,
    screening.follow_up_date || '',
  ].some((value) => String(value ?? '').toLocaleLowerCase().includes(normalizedFollowUpSearch)));
  const visibleFollowUpGroups = groupFollowUps(matchingFollowUps);
  const normalizedAppointmentSearch = recentAppointmentSearch.trim().toLocaleLowerCase();
  const matchingRecentAppointments = recentAppointments.filter((appointment) => [
    appointment.patient_name,
    appointment.purpose,
    appointment.status,
    appointment.provider_name || '',
    String(appointment.id),
  ].some((value) => value.toLocaleLowerCase().includes(normalizedAppointmentSearch)));

  const renderAppointmentList = (appointments: Appointment[], emptyMessage: string) => {
    if (appointments.length === 0) {
      return <div className="state-empty" style={{ padding: '2rem' }}><p>{emptyMessage}</p></div>;
    }
    return (
      <div>
        {appointments.map(a => (
          <div key={a.id} className="appointment-list-item">
            <div className="appointment-list-item-info">
              <div className="appointment-list-item-patient">{a.patient_name}</div>
              <div className="appointment-list-item-meta">
                <span><strong>Date:</strong> {formatDateTime(a.appointment_date)}</span>
                <span><strong>Status:</strong> <span className={`status-badge ${a.status}`}>{a.status}</span></span>
                <span><strong>Purpose:</strong> {a.purpose || 'Not specified'}</span>
              </div>
              {a.status === 'requested' && (
                <div className="appointment-request-details">
                  <button type="button" className="text-button" aria-expanded={expandedPatientId === a.patient} onClick={() => togglePatientDetails(a.patient)}>
                    {expandedPatientId === a.patient ? 'Hide patient details' : 'View patient details'}
                  </button>
                  {expandedPatientId === a.patient && (
                    <div className="appointment-patient-summary" aria-live="polite">
                      {patientDetailsLoadingId === a.patient ? <span>Loading patient details…</span> : patientDetails[a.patient] ? (
                        <>
                          <span><strong>Record:</strong> #{patientDetails[a.patient].id}</span>
                          <span><strong>Date of birth:</strong> {formatPatientDate(patientDetails[a.patient].date_of_birth)}</span>
                          <span><strong>Sex:</strong> {patientDetails[a.patient].sex}</span>
                          <span><strong>Contact:</strong> {patientDetails[a.patient].contact || 'Not provided'}</span>
                          <div className="appointment-screening-history">
                            <strong>Existing screening history</strong>
                            {a.patient_screening_history.length ? (
                              <ul>{a.patient_screening_history.map((item, index) => (
                                <li key={`${item.screening_date}-${item.screening_type}-${index}`}>
                                  {screeningTypeLabels[item.screening_type]} · {formatPatientDate(item.screening_date)}
                                </li>
                              ))}</ul>
                            ) : <span>No previous screening records on file.</span>}
                          </div>
                          <button type="button" className="text-button" onClick={() => onViewPatient(a.patient)}>Open full patient record</button>
                        </>
                      ) : <span>Patient details are unavailable.</span>}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="appointment-list-item-actions">
              {a.status === 'requested' ? (
                <div className="appointment-request-actions">
                  <span className="status-badge requested">Requested</span>
                  <div className="row-actions">
                    <button type="button" className="primary-button" onClick={() => handleAppointmentDecision(a.id, 'confirmed')} disabled={appointmentUpdatingId === a.id}>
                      {appointmentUpdatingId === a.id ? 'Saving…' : 'Accept'}
                    </button>
                    <button type="button" className="danger-button" onClick={() => handleAppointmentDecision(a.id, 'cancelled')} disabled={appointmentUpdatingId === a.id}>
                      {appointmentUpdatingId === a.id ? 'Saving…' : 'Decline'}
                    </button>
                  </div>
                </div>
              ) : <span className={`status-badge ${a.status}`}>{a.status}</span>}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <h1 style={{ fontSize: 'var(--font-size-3xl)', fontWeight: 'var(--font-weight-bold)', marginBottom: '2rem' }}>Provider Dashboard</h1>

      <section className="dashboard-section" aria-labelledby="appointment-requests-title">
        <div className="dashboard-section-header">
          <h2 id="appointment-requests-title" className="dashboard-section-title">Appointment Requests</h2>
          <span className="dashboard-section-count">{appointmentRequests.length} pending</span>
        </div>
        {appointmentActionError && <div className="state-message state-error" role="alert">{appointmentActionError}</div>}
        {renderAppointmentList(appointmentRequests, 'No appointment requests need review.')}
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-header">
          <h2 className="dashboard-section-title">Today's Appointments</h2>
          <span className="dashboard-section-count">{todayAppointments.length} appointment{todayAppointments.length !== 1 ? 's' : ''}</span>
        </div>
        {renderAppointmentList(todayAppointments, 'No appointments scheduled for today.')}
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-header">
          <h2 className="dashboard-section-title">Upcoming Appointments</h2>
          <span className="dashboard-section-count">{upcomingAppointments.length} appointment{upcomingAppointments.length !== 1 ? 's' : ''}</span>
        </div>
        {renderAppointmentList(upcomingAppointments, 'No upcoming appointments.')}
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-header">
          <h2 className="dashboard-section-title">Recent Appointments</h2>
          <span className="dashboard-section-count">{recentAppointmentSearch ? `${matchingRecentAppointments.length} matches` : `${recentAppointments.length} appointments`}</span>
        </div>
        <label className="dashboard-search-label" htmlFor="recent-appointments-search">Search recent appointments</label>
        <input id="recent-appointments-search" className="search-input dashboard-search" type="search" placeholder="Patient, purpose, status, or record ID…" value={recentAppointmentSearch} onChange={(event) => setRecentAppointmentSearch(event.target.value)} />
        {renderAppointmentList(matchingRecentAppointments, recentAppointmentSearch ? 'No recent appointments match that search.' : 'No recent appointments.')}
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-header">
          <h2 className="dashboard-section-title">Clinic Follow-up Worklist</h2>
          <span className="dashboard-section-count">{followUpSearch ? `${matchingFollowUps.length} matches` : `${followUps.length} items`}</span>
        </div>
        <label className="dashboard-search-label" htmlFor="follow-up-search">Search clinic follow-ups</label>
        <input id="follow-up-search" className="search-input dashboard-search" type="search" placeholder="Patient, note, screening, or date…" value={followUpSearch} onChange={(event) => setFollowUpSearch(event.target.value)} />
        
        {matchingFollowUps.length === 0 ? (
          <div className="state-empty" style={{ padding: '2rem' }}>
            <p>{followUpSearch ? 'No follow-up items match that search.' : 'No pending follow-up items across the clinic.'}</p>
          </div>
        ) : (
          <>
            {visibleFollowUpGroups.overdue.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label overdue">Overdue ({visibleFollowUpGroups.overdue.length})</div>
                {visibleFollowUpGroups.overdue.map(s => (
                  <div key={s.id} className="follow-up-item">
                    <div className="follow-up-item-info">
                      <div className="follow-up-item-type">{s.patient_name} — {s.follow_up_note || 'Screening follow-up'}</div>
                      <div className="follow-up-item-date">Due: {s.follow_up_date ? formatDate(s.follow_up_date) : 'TBD'}</div>
                    </div>
                    <div className="follow-up-item-actions">
                      <span className="status-badge overdue">Overdue</span>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => handleFollowUpComplete(s.id, s.patient)}
                        style={{ minHeight: '36px', padding: '0 var(--space-3)', fontSize: 'var(--font-size-sm)' }}
                      >
                        Mark Complete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {visibleFollowUpGroups['due-today'].length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label due-today">Due Today ({visibleFollowUpGroups['due-today'].length})</div>
                {visibleFollowUpGroups['due-today'].map(s => (
                  <div key={s.id} className="follow-up-item">
                    <div className="follow-up-item-info">
                      <div className="follow-up-item-type">{s.patient_name} — {s.follow_up_note || 'Screening follow-up'}</div>
                      <div className="follow-up-item-date">Due: {s.follow_up_date ? formatDate(s.follow_up_date) : 'TBD'}</div>
                    </div>
                    <div className="follow-up-item-actions">
                      <span className="status-badge due-today">Due Today</span>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => handleFollowUpComplete(s.id, s.patient)}
                        style={{ minHeight: '36px', padding: '0 var(--space-3)', fontSize: 'var(--font-size-sm)' }}
                      >
                        Mark Complete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {visibleFollowUpGroups.upcoming.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label upcoming">Upcoming ({visibleFollowUpGroups.upcoming.length})</div>
                {visibleFollowUpGroups.upcoming.map(s => (
                  <div key={s.id} className="follow-up-item">
                    <div className="follow-up-item-info">
                      <div className="follow-up-item-type">{s.patient_name} — {s.follow_up_note || 'Screening follow-up'}</div>
                      <div className="follow-up-item-date">Due: {s.follow_up_date ? formatDate(s.follow_up_date) : 'TBD'}</div>
                    </div>
                    <div className="follow-up-item-actions">
                      <span className="status-badge upcoming">Upcoming</span>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => handleFollowUpComplete(s.id, s.patient)}
                        style={{ minHeight: '36px', padding: '0 var(--space-3)', fontSize: 'var(--font-size-sm)' }}
                      >
                        Mark Complete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
