import { useState, type FormEvent } from 'react';
import { signIn } from '../services/api';
import type { AccountRole } from '../services/api';

interface SignInProps {
  onSuccess: (account: { role: 'patient' | 'provider'; patient_id: number | null }) => void;
  onNavigate: (view: 'patient-register' | 'provider-register') => void;
  expectedRole?: AccountRole;
}

export function SignIn({ onSuccess, onNavigate, expectedRole }: SignInProps) {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof formData, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof typeof formData, string>> = {};
    if (!formData.email.trim()) newErrors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = 'Invalid email format';
    if (!formData.password) newErrors.password = 'Password is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setError(null);

    try {
      const response = await signIn({ ...formData, expected_role: expectedRole });
      setFormData({ email: '', password: '' });
      onSuccess({ role: response.account.role, patient_id: response.account.patient_id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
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
      <h1 style={{ margin: '0 0 0.5rem', fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)' }}>{expectedRole === 'provider' ? 'Provider Sign In' : expectedRole === 'patient' ? 'Patient Sign In' : 'Sign In'}</h1>
      <p style={{ margin: '0 0 1.5rem', color: 'var(--color-ink-muted)' }}>{expectedRole ? `Enter credentials for your ${expectedRole} account` : 'Enter your clinic email and password. If you use both patient and provider accounts with this email, your password selects the matching dashboard.'}</p>

      {error && (
        <div className="state-message state-error" style={{ marginBottom: '1rem' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div>
          <label htmlFor="email" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Email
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
            Password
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
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
          />
          {errors.password && <span id="password-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.password}</span>}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="primary-button"
          style={{ width: '100%', marginTop: '0.5rem' }}
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <div className="auth-links">
        <span>New to the platform?</span>
        <button type="button" className="link-button" onClick={() => onNavigate('patient-register')}>Create a patient account</button>
        <button type="button" className="link-button" onClick={() => onNavigate('provider-register')}>Provider enrollment</button>
      </div>
    </div>
  );
}
