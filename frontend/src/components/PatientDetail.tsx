import { useEffect, useState } from 'react';
import { getAccount, getPatient, getScreenings, deleteScreening } from '../services/api';
import type { Patient, Screening } from '../services/api';
import { ScreeningForm } from './ScreeningForm';
import { PatientEditForm } from './PatientEditForm';

type AccountRole = 'patient' | 'provider';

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

export function PatientDetail({ patientId, onBack, role }: { patientId: number; onBack: () => void; role: AccountRole }) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [screenings, setScreenings] = useState<Screening[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [patientData, screeningsData] = await Promise.all([
        getPatient(patientId),
        getScreenings(patientId),
      ]);
      setPatient(patientData);
      setScreenings(screeningsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load patient data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [patientId]);

  const handleDeleteScreening = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this screening record?')) return;
    setDeletingId(id);
    try {
      await deleteScreening(patientId, id);
      setScreenings(prev => prev.filter(s => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete screening');
    } finally {
      setDeletingId(null);
    }
  };

  const handleScreeningAdded = () => {
    loadData();
  };

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString();
  const formatDateTime = (dateStr: string) => new Date(dateStr).toLocaleString();

  if (loading) return <div className="state-loading" role="status">Loading patient...</div>;
  if (error && !patient) return <div className="state-message state-error" role="alert">Error: {error}</div>;
  if (!patient) return <div className="state-message state-empty" style={{ padding: '3rem', textAlign: 'center' }}>Patient not found</div>;

  const account = getAccount();
  const canManagePatient = role === 'provider' && Boolean(account?.is_admin || patient.providers.some(provider => provider.id === account?.id));

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto' }}>
      <button
        onClick={onBack}
        className="secondary-button"
        style={{ marginBottom: '1.5rem' }}
      >
        ← Back to Patients
      </button>

      <div className="detail-card" style={{ marginBottom: '2rem' }}>
        <h1 style={{ margin: '0 0 0.75rem', fontSize: 'var(--font-size-3xl)', fontWeight: 'var(--font-weight-bold)' }}>{patient.name}</h1>
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', color: 'var(--color-ink-muted)', fontSize: 'var(--font-size-base)' }}>
          <span>DOB: {formatDate(patient.date_of_birth)}</span>
          <span>Sex: {patient.sex}</span>
          {patient.contact && <span>Contact: {patient.contact}</span>}
          <span>Registered: {formatDateTime(patient.created_at)}</span>
        </div>
      </div>

      {error && (
        <div className="state-message state-error" style={{ marginBottom: '1.5rem' }} role="alert">
          <strong>Error:</strong> {error}
        </div>
      )}

      <div className="patient-panel" style={{ marginBottom: '2rem' }}>
        <div className="patient-toolbar">
          <div>
            <h2 className="toolbar-title">Screening History</h2>
            <p className="toolbar-hint">{screenings.length} record{screenings.length !== 1 ? 's' : ''}</p>
          </div>
          {canManagePatient && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setEditing(true)}
              style={{ minHeight: '36px' }}
            >
              Edit Patient
            </button>
          )}
        </div>

        {screenings.length === 0 ? (
          <div className="state-empty" style={{ margin: '0', padding: '3rem 2rem' }}>
            <div className="empty-icon" aria-hidden="true">📋</div>
            <strong>No screening records yet</strong>
            <p>{canManagePatient ? 'Add the first screening using the form below.' : 'No screening records are available for this patient yet.'}</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="patient-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  {canManagePatient && <><th>Values</th><th>Follow-up</th><th style={{ width: '120px' }}>Actions</th></>}
                </tr>
              </thead>
              <tbody>
                {screenings.map((screening) => {
                  const fuStatus = getFollowUpStatus(screening);
                  return (
                    <tr key={screening.id} className="screening-table-row">
                      <td>{formatDate(screening.screening_date)}</td>
                      <td>
                        <span className="status-badge" style={{ background: 'var(--color-brand-soft)', color: 'var(--color-brand)' }}>
                          {screeningTypeLabels[screening.screening_type] || screening.screening_type}
                        </span>
                      </td>
                      {canManagePatient && <><td className="screening-values-cell">
                        {Object.keys(screening.values || {}).length === 0 ? (
                          <span className="screening-values-empty">No values recorded</span>
                        ) : (
                          <details className="screening-values-disclosure">
                            <summary aria-label={`Show full values for ${screeningTypeLabels[screening.screening_type] || screening.screening_type} screening on ${formatDate(screening.screening_date)}`}>
                              View full values
                            </summary>
                            <pre>{JSON.stringify(screening.values, null, 2)}</pre>
                          </details>
                        )}
                      </td><td>
                        <div className="follow-up-cell">
                          <span className={getFollowUpStatusClass(fuStatus)}>
                            {getFollowUpStatusLabel(fuStatus)}
                          </span>
                          {screening.follow_up_required && !screening.follow_up_completed && screening.follow_up_date && (
                            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-ink-muted)' }}>
                              ({formatDate(screening.follow_up_date)})
                            </span>
                          )}
                          {screening.follow_up_note && (
                            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-ink-muted)' }}>
                              {screening.follow_up_note}
                            </span>
                          )}
                        </div>
                      </td><td>
                        <div className="row-actions">
                          <button
                            onClick={() => handleDeleteScreening(screening.id)}
                            disabled={deletingId === screening.id}
                            className="danger-button"
                            style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--font-size-xs)' }}
                          >
                            {deletingId === screening.id ? '...' : 'Delete'}
                          </button>
                        </div>
                      </td></>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing ? (
        <PatientEditForm
          patientId={patientId}
          onSuccess={() => {
            setEditing(false);
            loadData();
          }}
          onCancel={() => setEditing(false)}
        />
      ) : canManagePatient ? (
        <>
          <ScreeningForm patientId={patientId} onSuccess={handleScreeningAdded} />
        </>
      ) : null}
    </div>
  );
}
