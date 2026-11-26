import { useState } from 'react';
import type { FormEvent } from 'react';
import { createPatient } from '../services/api';
import type { PatientCreate } from '../services/api';

export function PatientForm({ onSuccess }: { onSuccess?: () => void }) {
  const [formData, setFormData] = useState<PatientCreate>({
    name: '',
    date_of_birth: '',
    sex: '',
    contact: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof PatientCreate, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof PatientCreate, string>> = {};
    if (!formData.name.trim()) newErrors.name = 'Name is required';
    if (!formData.date_of_birth) newErrors.date_of_birth = 'Date of birth is required';
    else {
      const dob = new Date(formData.date_of_birth);
      if (dob > new Date()) newErrors.date_of_birth = 'Date of birth cannot be in the future';
    }
    if (!formData.sex.trim()) newErrors.sex = 'Sex is required';
    else if (!['M', 'F', 'Male', 'Female', 'Other'].includes(formData.sex.trim())) {
      newErrors.sex = 'Sex must be one of: M, F, Male, Female, Other';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      await createPatient(formData);
      setSuccess(true);
      setFormData({ name: '', date_of_birth: '', sex: '', contact: '' });
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create patient');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name as keyof PatientCreate]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  return (
    <div className="form-card" style={{ maxWidth: '640px', margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 1.5rem', fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)' }}>Register Patient</h1>

      {success && (
        <div className="state-message" style={{ background: 'var(--color-success-soft)', color: 'var(--color-success)', borderColor: 'var(--color-success)' }}>
          Patient registered successfully!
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
            disabled={loading}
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
            disabled={loading}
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
            disabled={loading}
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
            disabled={loading}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="primary-button"
          style={{ width: '100%', marginTop: '0.5rem' }}
        >
          {loading ? 'Registering...' : 'Register Patient'}
        </button>
      </form>
    </div>
  );
}