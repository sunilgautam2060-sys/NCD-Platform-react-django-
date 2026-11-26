import { useEffect, useState } from 'react';
import { getPatients, deletePatient } from '../services/api';
import type { Patient } from '../services/api';

interface PatientListProps {
  onViewPatient: (id: number) => void;
  onRegister: () => void;
  isAdmin: boolean;
}

export function PatientList({ onViewPatient, onRegister, isAdmin }: PatientListProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadPatients = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getPatients({ search, page });
      setPatients(response.results);
      setTotalPages(Math.ceil(response.count / 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load patients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { setPage(1); loadPatients(); }, [search]);
  useEffect(() => { loadPatients(); }, [page]);

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this patient?')) return;
    try {
      await deletePatient(id);
      loadPatients();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete patient');
    }
  };

  return (
    <section aria-labelledby="patients-title">
      <div className="page-heading">
        <div>
          <p className="page-eyebrow">Care workspace / Records</p>
          <h1 className="page-title" id="patients-title">Patients</h1>
          <p className="page-description">Find a patient record, review screening history, or register someone new.</p>
        </div>
        <button type="button" className="primary-button" onClick={onRegister}>+ Register patient</button>
      </div>

      <div className="patient-panel">
        <div className="patient-toolbar">
          <div><h2 className="toolbar-title">Patient directory</h2><p className="toolbar-hint">Search by name, contact details, or record ID</p></div>
          <div className="search-wrap"><span className="search-icon" aria-hidden="true">⌕</span><input className="search-input" type="search" aria-label="Search patients by name, contact details, or record ID" placeholder="Search patients…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        </div>

        {error && <div className="state-message state-error" role="alert"><strong>Couldn’t load patients:</strong> {error}</div>}
        {loading ? (
          <p className="state-loading" role="status">Loading patient records…</p>
        ) : patients.length === 0 ? (
          <div className="state-empty"><span className="empty-icon" aria-hidden="true">＋</span><strong>{search ? 'No matching patients' : 'No patient records yet'}</strong><p>{search ? 'Try another name or contact detail.' : 'Register a patient to begin the clinic workflow.'}</p>{!search && <button className="secondary-button" type="button" onClick={onRegister}>Register first patient</button>}</div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="patient-table">
                <thead><tr><th scope="col">Record ID</th><th scope="col">Patient name</th><th scope="col">Date of birth</th><th scope="col">Sex</th><th scope="col">Contact</th>{isAdmin && <th scope="col">Providers</th>}<th scope="col">Registered</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{patients.map((patient) => <tr key={patient.id}>
                  <td><span className="patient-id">#{patient.id}</span></td><td className="patient-name">{patient.name}</td><td>{patient.date_of_birth}</td><td>{patient.sex}</td><td>{patient.contact || '—'}</td>{isAdmin && <td>{patient.providers.length ? patient.providers.map(provider => provider.name).join(', ') : 'Unassigned'}</td>}<td>{new Date(patient.created_at).toLocaleDateString()}</td>
                  <td><div className="row-actions"><button className="secondary-button" type="button" onClick={() => onViewPatient(patient.id)} aria-label={`View ${patient.name}`}>View</button><button className="danger-button" type="button" onClick={() => handleDelete(patient.id)} aria-label={`Delete ${patient.name}`}>Delete</button></div></td>
                </tr>)}</tbody>
              </table>
            </div>
            <div className="list-footer"><span>Showing {patients.length} record{patients.length === 1 ? '' : 's'} on this page</span><div className="pagination" aria-label="Patient pages"><button className="pagination-button" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span className="pagination-label" aria-live="polite">Page {page} of {totalPages}</span><button className="pagination-button" type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)}>Next</button></div></div>
          </>
        )}
      </div>
    </section>
  );
}
