import { useState, useEffect } from 'react';
import { getPatients, getAllAppointments, getPatient, getScreenings, updateAppointment, updateScreening } from '../services/api';
import type { Appointment, Patient, Screening, ScreeningType, ProviderVerificationStatus } from '../services/api';
import { DashboardOverflow, DashboardSectionManager, HideDashboardSectionButton, useDashboardPanels } from './DashboardSections';
import { clinicDateKey, clinicDateTimeInputToIso, formatClinicDateTime } from '../utils/clinicTime';

const providerDashboardPanels = [
  { id: 'requests', label: 'appointment requests' },
  { id: 'today', label: 'today’s appointments' },
  { id: 'upcoming', label: 'upcoming appointments' },
  { id: 'recent', label: 'recent appointments' },
  { id: 'followups', label: 'clinic follow-ups' },
];

const screeningTypeLabels: Record<ScreeningType, string> = {
  diabetes: 'Diabetes screening',
  hypertension: 'Hypertension screening',
  cardiovascular: 'Cardiovascular screening',
  other: 'Other screening',
};

export function ProviderDashboard({ providerId, onViewPatient, verificationStatus = 'approved' }: { providerId: number; onViewPatient: (patientId: number) => void; verificationStatus?: ProviderVerificationStatus }) {
  const { hiddenPanelIds, setPanelVisible, resetPanels } = useDashboardPanels(`ncd.dashboard.provider.${providerId}`, providerDashboardPanels);
  const isPanelVisible = (id: string) => !hiddenPanelIds.includes(id);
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
  const [proposedTimes, setProposedTimes] = useState<Record<number, string>>({});
  const [followUpUpdatingId, setFollowUpUpdatingId] = useState<number | null>(null);
  const [followUpActionError, setFollowUpActionError] = useState<string | null>(null);
  const [appointmentActionError, setAppointmentActionError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const today = clinicDateKey(new Date());

      const [allAppointments, patientsRes] = await Promise.all([
        getAllAppointments(),
        getPatients({ page_size: 100 }),
      ]);
      
      const requests = allAppointments.filter(a => a.status === 'requested')
        .sort((a, b) => new Date(a.appointment_date).getTime() - new Date(b.appointment_date).getTime());
      const todayApps = allAppointments.filter(a => {
        return clinicDateKey(a.appointment_date) === today && a.status === 'confirmed';
      });
      
      const upcomingApps = allAppointments.filter(a => {
        return clinicDateKey(a.appointment_date) > today && a.status === 'confirmed';
      }).sort((a, b) => new Date(a.appointment_date).getTime() - new Date(b.appointment_date).getTime());
      
      const recentApps = allAppointments.filter(a => {
        return a.status !== 'requested' && (clinicDateKey(a.appointment_date) < today || ['completed', 'cancelled'].includes(a.status));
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
    setFollowUpUpdatingId(screeningId);
    setFollowUpActionError(null);
    try {
      await updateScreening(patientId, screeningId, { follow_up_completed: true });
      await loadData();
    } catch (err) {
      setFollowUpActionError(err instanceof Error ? err.message : 'Could not update this follow-up. Please try again.');
    } finally {
      setFollowUpUpdatingId(null);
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

  const handleProposeTime = async (appointmentId: number) => {
    const localTime = proposedTimes[appointmentId];
    if (!localTime) return;
    setAppointmentUpdatingId(appointmentId);
    setAppointmentActionError(null);
    try {
      await updateAppointment(appointmentId, { proposed_appointment_date: clinicDateTimeInputToIso(localTime) });
      await loadData();
    } catch (err) {
      setAppointmentActionError(err instanceof Error ? err.message : 'Could not suggest this time. Please try again.');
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
  const formatDateTime = (dateStr: string) => formatClinicDateTime(dateStr);
  const formatPatientDate = (dateStr: string) => new Date(`${dateStr}T00:00:00`).toLocaleDateString();

  const renderProviderFollowUp = (screening: Screening) => {
    const followUpStatus = getFollowUpStatus(screening);
    const statusLabel = followUpStatus === 'due-today' ? 'Due Today' : followUpStatus === 'overdue' ? 'Overdue' : 'Upcoming';
    return (
      <article key={screening.id} className="follow-up-item dashboard-followup-item">
        <div className="follow-up-item-info">
          <div className="follow-up-item-type">{screening.patient_name} — {screening.follow_up_note || 'Screening follow-up'}</div>
          <div className="follow-up-item-date">Due: {screening.follow_up_date ? formatDate(screening.follow_up_date) : 'TBD'}</div>
        </div>
        <div className="follow-up-item-actions">
          <span className={`status-badge ${followUpStatus}`}>{statusLabel}</span>
          <button type="button" className="primary-button" onClick={() => void handleFollowUpComplete(screening.id, screening.patient)} disabled={followUpUpdatingId === screening.id} aria-busy={followUpUpdatingId === screening.id}>
            {followUpUpdatingId === screening.id ? 'Saving…' : 'Mark complete'}
          </button>
        </div>
      </article>
    );
  };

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

  const scrollToDashboardSection = (sectionId: string) => {
    const section = document.getElementById(sectionId);
    if (!section) return;
    section.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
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

  if (loading) return <div className="state-loading dashboard-loading" role="status" aria-live="polite">Loading provider dashboard…</div>;
  if (error) return <div className="state-message state-error" role="alert"><p>We couldn’t load the provider dashboard. {error}</p><button className="secondary-button" type="button" onClick={loadData}>Try again</button></div>;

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

  const renderAppointmentList = (appointments: Appointment[], emptyMessage: string, previewLimit = 5, itemLabel = 'appointment') => {
    if (appointments.length === 0) {
      return <div className="state-empty" style={{ padding: '2rem' }}><p>{emptyMessage}</p></div>;
    }
    const renderCards = (items: Appointment[]) => (
      <div>
        {items.map(a => (
          <article key={a.id} className={`appointment-list-item provider-appointment-card${a.status === 'requested' ? ' is-request' : ''}`}>
            <div className="appointment-list-item-info">
              <div className="appointment-list-item-patient">{a.patient_name}</div>
              <div className="appointment-list-item-meta">
                <span><strong>{a.proposed_appointment_date ? 'Requested time:' : 'Date:'}</strong> {formatDateTime(a.appointment_date)}</span>
                <span><strong>Status:</strong> <span className={`status-badge ${a.status}`}>{a.status}</span></span>
                <span><strong>Purpose:</strong> {a.purpose || 'Not specified'}</span>
                {a.provider_specialty && <span className="specialty-badge">{a.provider_specialty}</span>}
                {a.proposed_appointment_date && <span><strong>Suggested time:</strong> {formatDateTime(a.proposed_appointment_date)} · Awaiting patient response</span>}
              </div>
              {a.status === 'requested' && (
                <div className="appointment-request-details">
                  <button type="button" className="text-button" aria-expanded={expandedPatientId === a.patient} aria-controls={`patient-details-${a.patient}`} onClick={() => togglePatientDetails(a.patient)}>
                    {expandedPatientId === a.patient ? 'Hide patient details' : 'View patient details'}
                  </button>
                  {expandedPatientId === a.patient && (
                    <div id={`patient-details-${a.patient}`} className="appointment-patient-summary" aria-live="polite">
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
                  <span className="sr-only">Request status: requested</span>
                  <div className="row-actions">
                    <button type="button" className="primary-button" onClick={() => handleAppointmentDecision(a.id, 'confirmed')} disabled={appointmentUpdatingId === a.id} aria-busy={appointmentUpdatingId === a.id}>
                      {appointmentUpdatingId === a.id ? 'Saving…' : 'Accept request'}
                    </button>
                    <button type="button" className="danger-button" onClick={() => handleAppointmentDecision(a.id, 'cancelled')} disabled={appointmentUpdatingId === a.id} aria-busy={appointmentUpdatingId === a.id}>
                      {appointmentUpdatingId === a.id ? 'Saving…' : 'Decline'}
                    </button>
                  </div>
                  <form className="appointment-proposal-form" onSubmit={(event) => { event.preventDefault(); void handleProposeTime(a.id); }}>
                    <label className="form-label" htmlFor={`proposed-time-${a.id}`}>Suggest another time</label>
                    <div className="row-actions">
                      <input className="form-input" id={`proposed-time-${a.id}`} type="datetime-local" value={proposedTimes[a.id] || ''} onChange={(event) => setProposedTimes(current => ({ ...current, [a.id]: event.target.value }))} disabled={appointmentUpdatingId === a.id} />
                      <button type="submit" className="secondary-button" disabled={!proposedTimes[a.id] || appointmentUpdatingId === a.id}>{appointmentUpdatingId === a.id ? 'Saving…' : 'Send suggested time'}</button>
                    </div>
                  </form>
                </div>
              ) : <span className={`status-badge ${a.status}`}>{a.status}</span>}
            </div>
          </article>
        ))}
      </div>
    );
    return (
      <div>
        {renderCards(appointments.slice(0, previewLimit))}
        <DashboardOverflow count={appointments.length - previewLimit} itemLabel={itemLabel}>
          {renderCards(appointments.slice(previewLimit))}
        </DashboardOverflow>
      </div>
    );
  };

  return (
    <main className="dashboard-shell provider-dashboard">
      <header className="dashboard-hero provider-dashboard-hero">
        <div><p className="dashboard-eyebrow">Clinic workspace</p><h1>Provider dashboard</h1><p className="dashboard-hero-copy">Review requests and keep today’s clinic work moving.</p><span className={`provider-verification-badge is-${verificationStatus}`} role="status">{verificationStatus === 'approved' ? 'Verification approved' : verificationStatus === 'rejected' ? 'Verification needs review' : 'Verification pending'}</span></div>
        <nav className="dashboard-jump-nav" aria-label="Dashboard sections">
          {isPanelVisible('requests') && <button type="button" aria-controls="appointment-requests" onClick={() => scrollToDashboardSection('appointment-requests')}>Requests</button>}
          {isPanelVisible('today') && <button type="button" aria-controls="today-appointments" onClick={() => scrollToDashboardSection('today-appointments')}>Today</button>}
          {isPanelVisible('upcoming') && <button type="button" aria-controls="upcoming-appointments" onClick={() => scrollToDashboardSection('upcoming-appointments')}>Upcoming</button>}
          {isPanelVisible('followups') && <button type="button" aria-controls="clinic-followups" onClick={() => scrollToDashboardSection('clinic-followups')}>Follow-ups</button>}
        </nav>
      </header>

      <DashboardSectionManager panels={providerDashboardPanels} hiddenPanelIds={hiddenPanelIds} onSetVisible={setPanelVisible} onReset={resetPanels} />

      <section className="provider-metrics" aria-label="Your clinic overview">
        <article className="provider-metric-card"><span className="provider-metric-label">Requests to review</span><strong>{appointmentRequests.length}</strong><span>Pending appointment requests</span></article>
        <article className="provider-metric-card"><span className="provider-metric-label">Today</span><strong>{todayAppointments.length}</strong><span>Scheduled appointments</span></article>
        <article className="provider-metric-card"><span className="provider-metric-label">Upcoming</span><strong>{upcomingAppointments.length}</strong><span>Confirmed appointments</span></article>
        <article className="provider-metric-card"><span className="provider-metric-label">Follow-ups</span><strong>{followUps.length}</strong><span>Open clinic items</span></article>
      </section>

      {appointmentActionError && <div className="state-message state-error dashboard-inline-error" role="alert">{appointmentActionError}</div>}
      {followUpActionError && <div className="state-message state-error dashboard-inline-error" role="alert">{followUpActionError}</div>}

      {isPanelVisible('requests') && <section id="appointment-requests" className="dashboard-section dashboard-card dashboard-section-card" aria-labelledby="appointment-requests-title">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Needs review</p><h2 id="appointment-requests-title" className="dashboard-section-title">Appointment requests</h2></div>
          <span className="dashboard-section-count">{appointmentRequests.length} pending</span>
        </div>
        {renderAppointmentList(appointmentRequests, 'No appointment requests need review.', 3, 'request')}
        <HideDashboardSectionButton label="appointment requests" onClick={() => setPanelVisible('requests', false)} />
      </section>}

      {isPanelVisible('today') && <section id="today-appointments" className="dashboard-section dashboard-card dashboard-section-card">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Daily schedule</p><h2 className="dashboard-section-title">Today’s appointments</h2></div>
          <span className="dashboard-section-count">{todayAppointments.length} appointment{todayAppointments.length !== 1 ? 's' : ''}</span>
        </div>
        {renderAppointmentList(todayAppointments, 'No appointments scheduled for today.')}
        <HideDashboardSectionButton label="today’s appointments" onClick={() => setPanelVisible('today', false)} />
      </section>}

      {isPanelVisible('upcoming') && <section id="upcoming-appointments" className="dashboard-section dashboard-card dashboard-section-card">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Coming next</p><h2 className="dashboard-section-title">Upcoming appointments</h2></div>
          <span className="dashboard-section-count">{upcomingAppointments.length} appointment{upcomingAppointments.length !== 1 ? 's' : ''}</span>
        </div>
        {renderAppointmentList(upcomingAppointments, 'No upcoming appointments.')}
        <HideDashboardSectionButton label="upcoming appointments" onClick={() => setPanelVisible('upcoming', false)} />
      </section>}

      {isPanelVisible('recent') && <section className="dashboard-section dashboard-card dashboard-section-card">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Appointment history</p><h2 className="dashboard-section-title">Recent appointments</h2></div>
          <span className="dashboard-section-count">{recentAppointmentSearch ? `${matchingRecentAppointments.length} matches` : `${recentAppointments.length} appointments`}</span>
        </div>
        <label className="dashboard-search-label" htmlFor="recent-appointments-search">Search recent appointments</label>
        <input id="recent-appointments-search" className="search-input dashboard-search" type="search" placeholder="Patient, purpose, status, or record ID…" value={recentAppointmentSearch} onChange={(event) => setRecentAppointmentSearch(event.target.value)} />
        {renderAppointmentList(matchingRecentAppointments, recentAppointmentSearch ? 'No recent appointments match that search.' : 'No recent appointments.')}
        <HideDashboardSectionButton label="recent appointments" onClick={() => setPanelVisible('recent', false)} />
      </section>}

      {isPanelVisible('followups') && <section id="clinic-followups" className="dashboard-section dashboard-card dashboard-section-card">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Stored follow-up dates</p><h2 className="dashboard-section-title">Clinic follow-up worklist</h2></div>
          <span className="dashboard-section-count">{followUpSearch ? `${matchingFollowUps.length} matches` : `${followUps.length} items`}</span>
        </div>
        <label className="dashboard-search-label" htmlFor="follow-up-search">Search clinic follow-ups</label>
        <input id="follow-up-search" className="search-input dashboard-search" type="search" placeholder="Patient, note, screening, or date…" value={followUpSearch} onChange={(event) => setFollowUpSearch(event.target.value)} />
        {followUpActionError && <div className="state-message state-error" role="alert">{followUpActionError}</div>}
        
        {matchingFollowUps.length === 0 ? (
          <div className="state-empty" style={{ padding: '2rem' }}>
            <p>{followUpSearch ? 'No follow-up items match that search.' : 'No pending follow-up items across the clinic.'}</p>
          </div>
        ) : (
          <>
            {visibleFollowUpGroups.overdue.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label overdue">Overdue ({visibleFollowUpGroups.overdue.length})</div>
                {visibleFollowUpGroups.overdue.slice(0, 5).map(renderProviderFollowUp)}
                <DashboardOverflow count={visibleFollowUpGroups.overdue.length - 5} itemLabel="follow-up">{visibleFollowUpGroups.overdue.slice(5).map(renderProviderFollowUp)}</DashboardOverflow>
              </div>
            )}
            
            {visibleFollowUpGroups['due-today'].length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label due-today">Due Today ({visibleFollowUpGroups['due-today'].length})</div>
                {visibleFollowUpGroups['due-today'].slice(0, 5).map(renderProviderFollowUp)}
                <DashboardOverflow count={visibleFollowUpGroups['due-today'].length - 5} itemLabel="follow-up">{visibleFollowUpGroups['due-today'].slice(5).map(renderProviderFollowUp)}</DashboardOverflow>
              </div>
            )}
            
            {visibleFollowUpGroups.upcoming.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label upcoming">Upcoming ({visibleFollowUpGroups.upcoming.length})</div>
                {visibleFollowUpGroups.upcoming.slice(0, 5).map(renderProviderFollowUp)}
                <DashboardOverflow count={visibleFollowUpGroups.upcoming.length - 5} itemLabel="follow-up">{visibleFollowUpGroups.upcoming.slice(5).map(renderProviderFollowUp)}</DashboardOverflow>
              </div>
            )}
          </>
        )}
        <HideDashboardSectionButton label="clinic follow-ups" onClick={() => setPanelVisible('followups', false)} />
      </section>}
    </main>
  );
}
