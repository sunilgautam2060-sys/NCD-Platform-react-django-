import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createAppointment, getProviders } from '../services/api';
import type { AppointmentCreate, ProviderOption } from '../services/api';
import { clinicDateTimeInputToIso, toClinicDateTimeInput } from '../utils/clinicTime';

export function AppointmentRequest({ onSuccess, initialProviderId = null }: { onSuccess?: () => void; initialProviderId?: number | null }) {
  const [formData, setFormData] = useState<AppointmentCreate>({
    appointment_date: '',
    purpose: '',
    provider: null,
  });
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof AppointmentCreate, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    getProviders().then(setProviders).catch((err) => {
      setProvidersError(err instanceof Error ? err.message : 'Unable to load clinic providers.');
    });
  }, []);

  useEffect(() => {
    if (initialProviderId === null || !providers.some((provider) => provider.id === initialProviderId)) return;
    setFormData((current) => ({ ...current, provider: initialProviderId }));
  }, [initialProviderId, providers]);

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof AppointmentCreate, string>> = {};
    if (!formData.appointment_date) {
      newErrors.appointment_date = 'Appointment date and time is required';
    } else {
      const apptDate = new Date(clinicDateTimeInputToIso(formData.appointment_date));
      if (apptDate < new Date()) {
        newErrors.appointment_date = 'Appointment cannot be in the past';
      }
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
      await createAppointment({
        ...formData,
        appointment_date: clinicDateTimeInputToIso(formData.appointment_date),
      });
      setSuccess(true);
      setFormData({ appointment_date: '', purpose: '', provider: null });
      setTimeout(() => onSuccess?.(), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request appointment');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: name === 'provider' ? (value ? Number(value) : null) : value }));
    if (errors[name as keyof AppointmentCreate]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  const minDateTime = toClinicDateTimeInput();

  return (
    <div className="form-card" style={{ maxWidth: '640px', margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 1.5rem', fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)' }}>Request Appointment</h1>

      {success && (
        <div className="state-message" style={{ background: 'var(--color-success-soft)', color: 'var(--color-success)', borderColor: 'var(--color-success)' }}>
          Appointment requested successfully! The selected provider will review it. You can submit another request for a different specialist.
        </div>
      )}

      {error && (
        <div className="state-message state-error" role="alert">
          <strong>Error:</strong> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div>
          <label htmlFor="appointment_date" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Appointment Date & Time <span aria-hidden="true">*</span>
          </label>
          <input
            type="datetime-local"
            id="appointment_date"
            name="appointment_date"
            value={formData.appointment_date}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={loading}
            min={minDateTime}
            aria-invalid={!!errors.appointment_date}
            aria-describedby={errors.appointment_date ? 'appt-date-error' : undefined}
          />
          {errors.appointment_date && <span id="appt-date-error" style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: '0.375rem', display: 'block' }}>{errors.appointment_date}</span>}
        </div>

        <div>
          <label htmlFor="provider" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Choose a provider
          </label>
          <select
            id="provider"
            name="provider"
            value={formData.provider ?? ''}
            onChange={handleChange}
            className="search-input"
            style={{ width: '100%', height: '44px', padding: '0 14px' }}
            disabled={loading || !!providersError}
          >
            <option value="">No preference — clinic assigns a provider</option>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}{provider.specialty ? ` · ${provider.specialty}` : ' · Specialty not listed'}
              </option>
            ))}
          </select>
          <span className="form-hint">Each request goes to the selected provider. You may request appointments with multiple specialists.</span>
          {initialProviderId !== null && providers.some((provider) => provider.id === initialProviderId) && (
            <span className="form-hint" role="status">Selected specialist: {providers.find((provider) => provider.id === initialProviderId)?.specialty || 'Specialty not listed'}. Confirm or change the provider before submitting.</span>
          )}
          {providersError ? (
            <span className="form-hint" role="status">{providersError} You can still request without a preference.</span>
          ) : providers.length === 0 ? (
            <span className="form-hint">No providers are listed yet. You can still request without a preference.</span>
          ) : null}
        </div>

        <div>
          <label htmlFor="purpose" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)' }}>
            Purpose / Notes (optional)
          </label>
          <textarea
            id="purpose"
            name="purpose"
            value={formData.purpose}
            onChange={handleChange}
            rows={3}
            placeholder="Brief reason for visit (e.g., follow-up, screening review, medication question)..."
            className="search-input"
            style={{ width: '100%', padding: '0.75rem 1rem', fontFamily: 'inherit', resize: 'vertical', minHeight: '90px' }}
            disabled={loading}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="primary-button"
          style={{ width: '100%', marginTop: '0.5rem' }}
        >
          {loading ? 'Requesting...' : 'Request Appointment'}
        </button>
      </form>
    </div>
  );
}
