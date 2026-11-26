import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import { getPatient, updatePatient } from '../services/api';
import type { PatientUpdate } from '../services/api';

interface PatientEditFormProps {
  patientId: number;
  onSuccess: () => void;
  onCancel: () => void;
}

export function PatientEditForm({ patientId, onSuccess, onCancel }: PatientEditFormProps) {
  const [formData, setFormData] = useState<PatientUpdate>({
    name: '',
    date_of_birth: '',
    sex: '',
    contact: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof PatientUpdate, string>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const loadPatient = async () => {
      setLoading(true);
      try {
        const patient = await getPatient(patientId);
        setFormData({
          name: patient.name,
          date_of_birth: patient.date_of_birth,
          sex: patient.sex,
          contact: patient.contact,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load patient');
      } finally {
        setLoading(false);
      }
    };
    loadPatient();
  }, [patientId]);

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof PatientUpdate, string>> = {};
    if (formData.name !== undefined && !formData.name.trim()) newErrors.name = 'Name is required';
    if (formData.date_of_birth !== undefined) {
      const dob = new Date(formData.date_of_birth);
      if (dob > new Date()) newErrors.date_of_birth = 'Date of birth cannot be in the future';
    }
    if (formData.sex !== undefined && !formData.sex.trim()) newErrors.sex = 'Sex is required';
    else if (formData.sex !== undefined && !['M', 'F', 'Male', 'Female', 'Other'].includes(formData.sex.trim())) {
      newErrors.sex = 'Sex must be one of: M, F, Male, Female, Other';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      await updatePatient(patientId, formData);
      setSuccess(true);
      setTimeout(() => onSuccess(), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update patient');
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name as keyof PatientUpdate]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  if (loading) return <div className="state-loading" role="status">Loading patient...</div>;
  if (error && !formData.name) return <div className="state-message state-error" role="alert">Error: {error}</div>;

  return (
    <div className="form-card" style={{ maxWidth: '640px', margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 1.5rem', fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)' }}>Edit Patient</h1>

      {success && (
        <div className="state-message" style={{ background: 'var(--color-success-soft)', color: 'var(--color-success)', borderColor: 'var(--color-success)' }}>
          Patient updated successfully!
        </div>
      )}

      {error && (
        <div className="state-message state-error" role="alert">
          <strong>Error:</strong> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div>
          <label htmlFor="name" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Name <span aria-hidden="true">*</span>
          </label>
          <input
            type="text"
            id="name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={saving}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'name-error' : undefined}
          />
          {errors.name && <span id="name-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.name}</span>}
        </div>

        <div>
          <label htmlFor="date_of_birth" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Date of Birth <span aria-hidden="true">*</span>
          </label>
          <input
            type="date"
            id="date_of_birth"
            name="date_of_birth"
            value={formData.date_of_birth}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={saving}
            aria-invalid={!!errors.date_of_birth}
            aria-describedby={errors.date_of_birth ? 'dob-error' : undefined}
          />
          {errors.date_of_birth && <span id="dob-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.date_of_birth}</span>}
        </div>

        <div>
          <label htmlFor="sex" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Sex <span aria-hidden="true">*</span>
          </label>
          <select
            id="sex"
            name="sex"
            value={formData.sex}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={saving}
            aria-invalid={!!errors.sex}
            aria-describedby={errors.sex ? 'sex-error' : undefined}
          >
            <option value="">Select...</option>
            <option value="M">Male (M)</option>
            <option value="F">Female (F)</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
          {errors.sex && <span id="sex-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.sex}</span>}
        </div>

        <div>
          <label htmlFor="contact" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Contact (optional)
          </label>
          <input
            type="text"
            id="contact"
            name="contact"
            value={formData.contact}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={saving}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
          <button
            type="submit"
            disabled={saving}
            className="primary-button"
            style={{ flex: 1 }}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="secondary-button"
            style={{ flex: 1 }}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}