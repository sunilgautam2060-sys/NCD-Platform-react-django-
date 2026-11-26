import { useState, type FormEvent } from 'react';
import { providerRegister } from '../services/api';

interface ProviderRegistrationProps {
  onNavigate: (view: 'signin') => void;
}

export function ProviderRegistration({ onNavigate }: ProviderRegistrationProps) {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    first_name: '',
    last_name: '',
    specialty: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof formData, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof typeof formData, string>> = {};
    if (!formData.email.trim()) newErrors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = 'Invalid email format';
    if (!formData.password) newErrors.password = 'Password is required';
    else if (formData.password.length < 8) newErrors.password = 'Password must be at least 8 characters';
    if (!formData.first_name.trim()) newErrors.first_name = 'First name is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await providerRegister(formData);
      setFormData({ email: '', password: '', first_name: '', last_name: '', specialty: '' });
      setSuccess(response.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name as keyof typeof formData]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  return (
    <div className="form-card" style={{ maxWidth: '480px', margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 0.5rem', fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)' }}>Create Provider Account</h1>
      <p style={{ margin: '0 0 1.5rem', color: 'var(--color-ink-muted)' }}>Submit a provider account request. A clinic administrator must approve it before you can sign in and use the provider workspace.</p>

      {success && <div className="state-message state-success" role="status" style={{ marginBottom: '1rem' }}>{success} Ask your administrator to review the request in Django admin.</div>}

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
          <label htmlFor="first_name" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            First Name <span aria-hidden="true">*</span>
          </label>
          <input
            type="text"
            id="first_name"
            name="first_name"
            value={formData.first_name}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={loading}
            aria-invalid={!!errors.first_name}
            aria-describedby={errors.first_name ? 'fname-error' : undefined}
          />
          {errors.first_name && <span id="fname-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.first_name}</span>}
        </div>

        <div>
          <label htmlFor="last_name" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Last Name (optional)
          </label>
          <input
            type="text"
            id="last_name"
            name="last_name"
            value={formData.last_name}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={loading}
          />
        </div>

        <div>
          <label htmlFor="specialty" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Clinic Specialty (optional)
          </label>
          <input
            type="text"
            id="specialty"
            name="specialty"
            value={formData.specialty}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={loading}
            maxLength={120}
          />
          <span className="form-hint">Use your clinic-listed specialty. Leave blank if none is configured.</span>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="primary-button"
          style={{ width: '100%', marginTop: '0.5rem' }}
        >
          {loading ? 'Creating account...' : 'Create Provider Account'}
        </button>
      </form>

      <p className="auth-links">Already have an account? <button type="button" className="link-button" onClick={() => onNavigate('signin')}>Sign in</button></p>
    </div>
  );
}
