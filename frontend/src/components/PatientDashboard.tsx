import { useEffect, useState } from 'react';
import { getPatient, getScreenings, getAllAppointments, respondToAppointmentProposal } from '../services/api';
import type { Patient, Screening, Appointment } from '../services/api';
import { formatClinicDateTime } from '../utils/clinicTime';
import { DashboardOverflow, DashboardSectionManager, HideDashboardSectionButton, useDashboardPanels } from './DashboardSections';

const patientDashboardPanels = [
  { id: 'upcoming', label: 'upcoming appointments' },
  { id: 'recent', label: 'recent appointment' },
  { id: 'followups', label: 'follow-ups' },
  { id: 'screenings', label: 'screening history' },
];

export function PatientDashboard({ patientId, onRequestAppointment }: { patientId: number; onRequestAppointment: () => void }) {
  const { hiddenPanelIds, setPanelVisible, resetPanels } = useDashboardPanels(`ncd.dashboard.patient.${patientId}`, patientDashboardPanels);
  const isPanelVisible = (id: string) => !hiddenPanelIds.includes(id);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [screenings, setScreenings] = useState<Screening[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [proposalResponseError, setProposalResponseError] = useState<string | null>(null);
  const [proposalResponseId, setProposalResponseId] = useState<number | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [patientData, screeningsData, appointmentsData] = await Promise.all([
        getPatient(patientId),
        getScreenings(patientId),
        getAllAppointments({ patient: patientId }),
      ]);
      setPatient(patientData);
      setScreenings(screeningsData);
      setAppointments(appointmentsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [patientId]);

  const respondToProposal = async (appointmentId: number, accept: boolean) => {
    setProposalResponseId(appointmentId);
    setProposalResponseError(null);
    try {
      const updatedAppointment = await respondToAppointmentProposal(appointmentId, accept);
      setAppointments(current => current.map(appointment => appointment.id === appointmentId ? updatedAppointment : appointment));
    } catch (err) {
      setProposalResponseError(err instanceof Error ? err.message : 'Could not respond to the proposed time. Please try again.');
    } finally {
      setProposalResponseId(null);
    }
  };

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString();
  const formatDateTime = (dateStr: string) => formatClinicDateTime(dateStr);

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

  if (loading) return <div className="state-loading dashboard-loading" role="status" aria-live="polite">Loading your dashboard…</div>;
  if (error && !patient) return <div className="state-message state-error" role="alert"><p>We couldn’t load your dashboard. {error}</p><button className="secondary-button" type="button" onClick={loadData}>Try again</button></div>;
  if (!patient) return <div className="state-message state-empty">Patient record not found</div>;

  const appointmentDisplayTime = (appointment: Appointment) => (
    appointment.status === 'requested' && appointment.proposed_appointment_date
      ? appointment.proposed_appointment_date
      : appointment.appointment_date
  );
  const upcomingAppointments = appointments
    .filter(a => ['requested', 'confirmed'].includes(a.status) && new Date(appointmentDisplayTime(a)) >= new Date())
    .sort((a, b) => Number(Boolean(b.proposed_appointment_date)) - Number(Boolean(a.proposed_appointment_date))
      || new Date(appointmentDisplayTime(a)).getTime() - new Date(appointmentDisplayTime(b)).getTime());
  
  const recentAppt = appointments
    .filter(a => ['completed', 'cancelled'].includes(a.status) || new Date(appointmentDisplayTime(a)) < new Date())
    .sort((a, b) => new Date(b.appointment_date).getTime() - new Date(a.appointment_date).getTime())[0];

  const pendingFollowUps = screenings.filter(s => s.follow_up_required && !s.follow_up_completed);
  const followUpGroups = groupFollowUps(pendingFollowUps);
  const followUpTotal = screenings.filter(s => s.follow_up_required).length;
  const completedFollowUps = screenings.filter(s => s.follow_up_required && s.follow_up_completed).length;
  const followUpProgress = followUpTotal ? Math.round((completedFollowUps / followUpTotal) * 100) : 0;

  const renderUpcomingAppointment = (appointment: Appointment) => (
    <article className="patient-upcoming-item" key={appointment.id}>
      <div className="patient-upcoming-heading">
        <div className="patient-upcoming-time">
          {appointment.proposed_appointment_date && appointment.status === 'requested' && <span>Requested time</span>}
          <time className="patient-appointment-date" dateTime={appointment.appointment_date}>{formatDateTime(appointment.appointment_date)}</time>
        </div>
        <span className={`status-badge ${appointment.status}`}>{appointment.status}</span>
      </div>
      <div className="provider-preview">
        <span className="provider-avatar" aria-hidden="true">{(appointment.provider_name || 'P').trim().charAt(0).toUpperCase()}</span>
        <div className="provider-preview-copy">
          <strong>{appointment.provider_name || 'Provider to be assigned'}</strong>
          {appointment.provider_specialty && <span className="specialty-badge">{appointment.provider_specialty}</span>}
        </div>
      </div>
      <dl className="dashboard-detail-list">
        <div><dt>Purpose</dt><dd>{appointment.purpose || 'Not specified'}</dd></div>
      </dl>
      {appointment.proposed_appointment_date && appointment.status === 'requested' && (
        <div className="patient-proposal-response">
          <p><strong>Alternative time suggested:</strong> {formatDateTime(appointment.proposed_appointment_date)}</p>
          <p>Accept this time to confirm the appointment, or decline it to keep the original request pending.</p>
          <div className="row-actions">
            <button type="button" className="primary-button" onClick={() => void respondToProposal(appointment.id, true)} disabled={proposalResponseId === appointment.id} aria-busy={proposalResponseId === appointment.id}>
              {proposalResponseId === appointment.id ? 'Saving…' : 'Accept suggested time'}
            </button>
            <button type="button" className="secondary-button" onClick={() => void respondToProposal(appointment.id, false)} disabled={proposalResponseId === appointment.id} aria-busy={proposalResponseId === appointment.id}>
              Decline suggestion
            </button>
          </div>
        </div>
      )}
    </article>
  );

  const renderPatientFollowUp = (screening: Screening) => (
    <article key={screening.id} className="follow-up-item dashboard-followup-item">
      <div className="follow-up-item-info">
        <div className="follow-up-item-type">{screeningTypeLabels[screening.screening_type] || screening.screening_type}</div>
        <div className="follow-up-item-date">Due: {screening.follow_up_date ? formatDate(screening.follow_up_date) : 'TBD'}</div>
        <div className="follow-up-item-note">{screening.follow_up_note}</div>
      </div>
      <div className="follow-up-item-actions"><span className={`status-badge ${getFollowUpStatus(screening)}`}>{getFollowUpStatusLabel(getFollowUpStatus(screening))}</span></div>
    </article>
  );

  const renderScreeningCard = (screening: Screening) => {
    const fuStatus = getFollowUpStatus(screening);
    return (
      <article key={screening.id} className="screening-history-card">
        <div className="screening-history-heading">
          <div><h3>{screeningTypeLabels[screening.screening_type] || screening.screening_type}</h3><time dateTime={screening.screening_date}>{formatDate(screening.screening_date)}</time></div>
          <span className={getFollowUpStatusClass(fuStatus)}>{getFollowUpStatusLabel(fuStatus)}</span>
        </div>
        {screening.follow_up_required && screening.follow_up_date && <p className="screening-followup-date">Follow-up date: {formatDate(screening.follow_up_date)}</p>}
        <details className="screening-values-disclosure">
          <summary>View recorded values</summary>
          <pre>{JSON.stringify(screening.values, null, 2)}</pre>
        </details>
      </article>
    );
  };

  return (
    <main className="dashboard-shell patient-dashboard">
      <header className="dashboard-hero patient-dashboard-hero">
        <div>
          <p className="dashboard-eyebrow">Patient overview</p>
          <h1>Welcome, {patient.name}</h1>
          <p className="dashboard-hero-copy">Your appointments, follow-ups, and screening history in one place.</p>
          <div className="patient-profile-meta" aria-label="Patient profile details">
            <span><strong>Date of birth</strong>{formatDate(patient.date_of_birth)}</span>
            <span><strong>Sex</strong>{patient.sex}</span>
            {patient.contact && <span><strong>Contact</strong>{patient.contact}</span>}
          </div>
        </div>
        <button className="primary-button dashboard-main-action" type="button" onClick={onRequestAppointment}>Request an appointment</button>
      </header>

      <DashboardSectionManager panels={patientDashboardPanels} hiddenPanelIds={hiddenPanelIds} onSetVisible={setPanelVisible} onReset={resetPanels} />

      {error && <div className="state-message state-error dashboard-inline-error" role="alert">Some dashboard information could not be refreshed: {error}</div>}
      {proposalResponseError && <div className="state-message state-error dashboard-inline-error" role="alert">{proposalResponseError}</div>}

      {isPanelVisible('upcoming') && <section id="patient-upcoming-appointments" className="dashboard-section dashboard-card dashboard-section-card patient-upcoming-section" aria-labelledby="patient-upcoming-title">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Coming up</p><h2 id="patient-upcoming-title" className="dashboard-section-title">Upcoming appointments</h2></div>
          <span className="dashboard-section-count">{upcomingAppointments.length} appointment{upcomingAppointments.length !== 1 ? 's' : ''}</span>
        </div>
        {upcomingAppointments.length ? (
          <div className="patient-upcoming-list">
            {upcomingAppointments.slice(0, 3).map(renderUpcomingAppointment)}
          </div>
        ) : (
          <div className="dashboard-empty-inline"><p>No upcoming appointments yet.</p><span>When you request one, its details will appear here.</span></div>
        )}
        <DashboardOverflow count={upcomingAppointments.length - 3} itemLabel="appointment">
          <div className="patient-upcoming-list">{upcomingAppointments.slice(3).map(renderUpcomingAppointment)}</div>
        </DashboardOverflow>
        {!upcomingAppointments.length && <button className="secondary-button" type="button" onClick={onRequestAppointment}>Request an appointment</button>}
        <HideDashboardSectionButton label="upcoming appointments" onClick={() => setPanelVisible('upcoming', false)} />
      </section>}

      {isPanelVisible('recent') && <section id="patient-recent-appointment" className="dashboard-section dashboard-card dashboard-section-card" aria-labelledby="patient-recent-title">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Most recent</p><h2 id="patient-recent-title" className="dashboard-section-title">Recent appointment</h2></div>
          {recentAppt && <span className={`status-badge ${recentAppt.status}`}>{recentAppt.status}</span>}
        </div>
          {recentAppt ? (
            <>
              <p className="patient-appointment-date">{formatDateTime(recentAppt.appointment_date)}</p>
              <div className="provider-preview">
                <span className="provider-avatar provider-avatar-muted" aria-hidden="true">{(recentAppt.provider_name || 'P').trim().charAt(0).toUpperCase()}</span>
                <div className="provider-preview-copy">
                  <strong>{recentAppt.provider_name || 'Provider not listed'}</strong>
                  {recentAppt.provider_specialty && <span className="specialty-badge">{recentAppt.provider_specialty}</span>}
                </div>
              </div>
              <dl className="dashboard-detail-list"><div><dt>Purpose</dt><dd>{recentAppt.purpose || 'Not specified'}</dd></div></dl>
            </>
          ) : <div className="dashboard-empty-inline"><p>No recent appointments.</p><span>Past appointment details will appear here.</span></div>}
        <HideDashboardSectionButton label="recent appointment" onClick={() => setPanelVisible('recent', false)} />
      </section>}

      {isPanelVisible('followups') && <section className="dashboard-section dashboard-card dashboard-section-card" aria-labelledby="patient-followups-title">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Care plan tracking</p><h2 id="patient-followups-title" className="dashboard-section-title">Your follow-ups</h2></div>
          <span className="dashboard-section-count">{pendingFollowUps.length} item{pendingFollowUps.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="followup-progress-wrap">
          <div className="followup-progress-label"><span>Completed follow-ups</span><strong>{completedFollowUps} of {followUpTotal}</strong></div>
          <div className="followup-progress-track" role="progressbar" aria-label="Completed follow-ups" aria-valuemin={0} aria-valuemax={followUpTotal || 1} aria-valuenow={completedFollowUps}>
            <span style={{ width: `${followUpProgress}%` }} />
          </div>
        </div>
        
        {pendingFollowUps.length === 0 ? (
          <div className="dashboard-empty-inline"><p>You have no pending follow-up items.</p><span>New follow-ups recorded for you will appear here.</span></div>
        ) : (
          <>
            {followUpGroups.overdue.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label overdue">Overdue ({followUpGroups.overdue.length})</div>
                {followUpGroups.overdue.slice(0, 3).map(renderPatientFollowUp)}
                <DashboardOverflow count={followUpGroups.overdue.length - 3} itemLabel="follow-up">{followUpGroups.overdue.slice(3).map(renderPatientFollowUp)}</DashboardOverflow>
              </div>
            )}
            
            {followUpGroups['due-today'].length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label due-today">Due Today ({followUpGroups['due-today'].length})</div>
                {followUpGroups['due-today'].slice(0, 3).map(renderPatientFollowUp)}
                <DashboardOverflow count={followUpGroups['due-today'].length - 3} itemLabel="follow-up">{followUpGroups['due-today'].slice(3).map(renderPatientFollowUp)}</DashboardOverflow>
              </div>
            )}
            
            {followUpGroups.upcoming.length > 0 && (
              <div className="follow-up-group">
                <div className="follow-up-group-label upcoming">Upcoming ({followUpGroups.upcoming.length})</div>
                {followUpGroups.upcoming.slice(0, 3).map(renderPatientFollowUp)}
                <DashboardOverflow count={followUpGroups.upcoming.length - 3} itemLabel="follow-up">{followUpGroups.upcoming.slice(3).map(renderPatientFollowUp)}</DashboardOverflow>
              </div>
            )}
          </>
        )}
        <HideDashboardSectionButton label="follow-ups" onClick={() => setPanelVisible('followups', false)} />
      </section>}

      {isPanelVisible('screenings') && <section className="dashboard-card dashboard-section-card" aria-labelledby="screening-history-title">
        <div className="dashboard-section-header">
          <div><p className="dashboard-eyebrow">Recorded observations</p><h2 id="screening-history-title" className="dashboard-section-title">Screening history</h2></div>
          <span className="dashboard-section-count">{screenings.length} record{screenings.length !== 1 ? 's' : ''}</span>
        </div>

        {screenings.length === 0 ? (
          <div className="dashboard-empty-inline"><p>No screening records yet.</p><span>Records will appear here after they are added to your account.</span></div>
        ) : (
          <div className="screening-history-grid">
            {screenings.slice(0, 4).map(renderScreeningCard)}
          </div>
        )}
        <DashboardOverflow count={screenings.length - 4} itemLabel="screening record">
          <div className="screening-history-grid">{screenings.slice(4).map(renderScreeningCard)}</div>
        </DashboardOverflow>
        <HideDashboardSectionButton label="screening history" onClick={() => setPanelVisible('screenings', false)} />
      </section>}
    </main>
  );
}
