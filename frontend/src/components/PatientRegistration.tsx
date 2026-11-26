import { useState, type FormEvent } from 'react';
import { patientRegister } from '../services/api';

interface PatientRegistrationProps {
  onSuccess: (account: { role: 'patient' | 'provider'; patient_id: number | null }) => void;
  onNavigate: (view: 'signin') => void;
}

export function PatientRegistration({ onSuccess, onNavigate }: PatientRegistrationProps) {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: '',
    date_of_birth: '',
    sex: '',
    contact: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof formData, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof typeof formData, string>> = {};
    if (!formData.email.trim()) newErrors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = 'Invalid email format';
    if (!formData.password) newErrors.password = 'Password is required';
    else if (formData.password.length < 8) newErrors.password = 'Password must be at least 8 characters';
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

    try {
      const response = await patientRegister(formData);
      setFormData({ email: '', password: '', name: '', date_of_birth: '', sex: '', contact: '' });
      onSuccess({ role: response.account.role, patient_id: response.account.patient_id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name as keyof typeof formData]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  return (
    <div className="form-card" style={{ maxWidth: '640px', margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 0.5rem', fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)' }}>Create Patient Account</h1>
      <p style={{ margin: '0 0 1.5rem', color: 'var(--color-ink-muted)' }}>Register as a patient to access your screening history and follow-up information</p>

      {error && (
        <div className="state-message state-error" style={{ marginBottom: '1rem' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div>
          <label htmlFor="email" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Email <span aria-hidden="true">*</span>
          </label>
          <input
            type="email"
            id="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={loading}
            autoComplete="email"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
          {errors.email && <span id="email-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.email}</span>}
        </div>

        <div>
          <label htmlFor="password" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Password <span aria-hidden="true">*</span>
          </label>
          <input
            type="password"
            id="password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={loading}
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
          />
          {errors.password && <span id="password-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.password}</span>}
        </div>

        <div>
          <label htmlFor="name" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Full Name <span aria-hidden="true">*</span>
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
          {loading ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="auth-links">Already have an account? <button type="button" className="link-button" onClick={() => onNavigate('signin')}>Sign in</button></p>
    </div>
  );
}
