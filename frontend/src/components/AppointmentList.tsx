import { useEffect, useState } from 'react';
import { getAppointments, updateAppointment, respondToAppointmentProposal } from '../services/api';
import type { Appointment, AppointmentStatus, AppointmentQueryParams } from '../services/api';
import { formatClinicDateTime } from '../utils/clinicTime';

interface AppointmentListProps {
  role: 'patient' | 'provider';
  patientId?: number;
  onRequestAppointment?: () => void;
}

const statusLabels: Record<AppointmentStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
};

const getStatusBadgeClass = (status: AppointmentStatus) => {
  switch (status) {
    case 'requested': return 'status-badge requested';
    case 'confirmed': return 'status-badge confirmed';
    case 'cancelled': return 'status-badge cancelled';
    case 'completed': return 'status-badge completed';
    default: return 'status-badge';
  }
};

export function AppointmentList({ role, patientId, onRequestAppointment }: AppointmentListProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadAppointments = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: AppointmentQueryParams = { page, search, status: statusFilter === 'all' ? undefined : statusFilter };
      if (patientId) {
        params.patient = patientId;
      }
      const response = await getAppointments(params);
      setAppointments(response.results);
      setTotalCount(response.count);
      setTotalPages(Math.ceil(response.count / 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load appointments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { setPage(1); loadAppointments(); }, [statusFilter, patientId, search]);
  useEffect(() => { loadAppointments(); }, [page]);

  const handleStatusChange = async (id: number, newStatus: AppointmentStatus) => {
    setUpdatingId(id);
    try {
      await updateAppointment(id, { status: newStatus });
      setAppointments(prev => prev.map(a => a.id === id ? { ...a, status: newStatus } : a));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update appointment');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleProposalResponse = async (id: number, accept: boolean) => {
    setUpdatingId(id);
    setError(null);
    try {
      await respondToAppointmentProposal(id, accept);
      await loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not respond to the proposed time');
    } finally {
      setUpdatingId(null);
    }
  };

  const formatDateTime = (dateStr: string) => formatClinicDateTime(dateStr);

  const isProviderRole = role === 'provider';
  const isPatientRole = role === 'patient';

  return (
    <section aria-labelledby="appointments-title">
      <div className="page-heading">
        <div>
          <p className="page-eyebrow">{isProviderRole ? 'Care workspace / Appointments' : 'My Appointments'}</p>
          <h1 className="page-title" id="appointments-title">{isProviderRole ? 'All Appointments' : 'Your Appointments'}</h1>
          <p className="page-description">
            {isProviderRole
              ? 'View and manage clinic appointments. Filter by status to review requests.'
              : 'View your appointment history and request new appointments.'}
          </p>
        </div>
        {isPatientRole && (
          <button type="button" className="primary-button" onClick={onRequestAppointment}>
            + Request Appointment
          </button>
        )}
      </div>

      <div className="patient-panel">
        <div className="patient-toolbar">
          <div>
            <h2 className="toolbar-title">Appointments</h2>
              <p className="toolbar-hint">{totalCount} appointment{totalCount !== 1 ? 's' : ''} · Search by {isProviderRole ? 'patient, purpose, provider, or record ID' : 'purpose, provider, or record ID'}</p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="search-input"
              type="search"
              aria-label="Search appointments"
              placeholder={isProviderRole ? 'Patient, purpose, provider, or ID…' : 'Purpose, provider, or ID…'}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {(['all', 'requested', 'confirmed', 'cancelled', 'completed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                className={`secondary-button${statusFilter === status ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(status)}
                style={{ padding: '0.375rem 0.875rem' }}
              >
                {status === 'all' ? 'All' : statusLabels[status as AppointmentStatus]}
              </button>
            ))}
          </div>
        </div>

        {error && <div className="state-message state-error" role="alert"><strong>Couldn't load appointments:</strong> {error}</div>}
        {loading ? (
          <p className="state-loading" role="status">Loading appointments…</p>
        ) : appointments.length === 0 ? (
          <div className="state-empty"><span className="empty-icon" aria-hidden="true">📅</span><strong>{search ? 'No matching appointments' : statusFilter === 'all' ? 'No appointments yet' : `No ${statusLabels[statusFilter as AppointmentStatus].toLowerCase()} appointments`}</strong><p>{search ? 'Try another search or clear the search field.' : isPatientRole ? 'Request your first appointment to get started.' : 'No appointments match the current filter.'}</p></div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="patient-table">
                <thead>
                  <tr>
                    {isProviderRole && <th scope="col">Patient</th>}
                    {isPatientRole && <th scope="col">Provider</th>}
                    <th scope="col">Date & Time</th>
                    <th scope="col">Purpose</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((appt) => (
                    <tr key={appt.id}>
                      {isProviderRole && <td className="patient-name">{appt.patient_name}</td>}
                      {isPatientRole && (
                        <td>
                          <strong>{appt.provider_name || 'Provider to be assigned'}</strong>
                          {appt.provider_specialty && <span className="appointment-provider-specialty">{appt.provider_specialty}</span>}
                        </td>
                      )}
                      <td>{formatDateTime(appt.appointment_date)}{isPatientRole && appt.proposed_appointment_date && <div className="appointment-proposal-notice"><strong>Provider suggested:</strong> {formatDateTime(appt.proposed_appointment_date)}</div>}</td>
                      <td style={{ maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{appt.purpose || '—'}</td>
                      <td>
                        <span className={getStatusBadgeClass(appt.status)}>
                          {statusLabels[appt.status]}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          {isProviderRole && (
                            <>
                              {appt.status === 'requested' && (
                                <button
                                  type="button"
                                  className="secondary-button"
                                  onClick={() => handleStatusChange(appt.id, 'confirmed')}
                                  disabled={updatingId === appt.id}
                                  style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--font-size-xs)' }}
                                >
                                  {updatingId === appt.id ? '...' : 'Confirm'}
                                </button>
                              )}
                              {appt.status === 'confirmed' && (
                                <>
                                  <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => handleStatusChange(appt.id, 'completed')}
                                    disabled={updatingId === appt.id}
                                    style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--font-size-xs)' }}
                                  >
                                    {updatingId === appt.id ? '...' : 'Complete'}
                                  </button>
                                  <button
                                    type="button"
                                    className="danger-button"
                                    onClick={() => handleStatusChange(appt.id, 'cancelled')}
                                    disabled={updatingId === appt.id}
                                    style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--font-size-xs)' }}
                                  >
                                    {updatingId === appt.id ? '...' : 'Cancel'}
                                  </button>
                                </>
                              )}
                              {appt.status === 'requested' && (
                                <button
                                  type="button"
                                  className="danger-button"
                                  onClick={() => handleStatusChange(appt.id, 'cancelled')}
                                  disabled={updatingId === appt.id}
                                  style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--font-size-xs)' }}
                                >
                                  {updatingId === appt.id ? '...' : 'Cancel'}
                                </button>
                              )}
                            </>
                          )}
                          {isPatientRole &&
                            appt.proposed_appointment_date && appt.status === 'requested' && (
                            <>
                              <button type="button" className="primary-button" onClick={() => void handleProposalResponse(appt.id, true)} disabled={updatingId === appt.id}>{updatingId === appt.id ? 'Saving…' : 'Accept time'}</button>
                              <button type="button" className="secondary-button" onClick={() => void handleProposalResponse(appt.id, false)} disabled={updatingId === appt.id}>Decline suggestion</button>
                            </>
                          )}
                          {isPatientRole &&
                            ['requested', 'confirmed'].includes(appt.status) &&
                            new Date(appt.appointment_date) > new Date() && (
                            <button
                              type="button"
                              className="danger-button"
                              onClick={() => handleStatusChange(appt.id, 'cancelled')}
                              disabled={updatingId === appt.id}
                              style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--font-size-xs)' }}
                            >
                              {updatingId === appt.id ? '...' : 'Cancel Appointment'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="list-footer">
              <span>Showing {appointments.length} appointment{appointments.length === 1 ? '' : 's'} of {totalCount}</span>
              <div className="pagination" aria-label="Appointment pages">
                <button className="pagination-button" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                <span className="pagination-label" aria-live="polite">Page {page} of {totalPages}</span>
                <button className="pagination-button" type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
