import { useState } from 'react';
import type { FormEvent } from 'react';
import { createScreening } from '../services/api';
import type { ScreeningCreate, ScreeningType } from '../services/api';

export function ScreeningForm({ patientId, onSuccess }: { patientId: number; onSuccess?: () => void }) {
  const [formData, setFormData] = useState<ScreeningCreate>({
    screening_date: '',
    screening_type: 'diabetes',
    values: {},
    follow_up_required: false,
    follow_up_note: '',
    follow_up_date: null,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ScreeningCreate, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [screeningNotes, setScreeningNotes] = useState('');

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof ScreeningCreate, string>> = {};
    if (!formData.screening_date) newErrors.screening_date = 'Screening date is required';
    else {
      const date = new Date(formData.screening_date);
      if (date > new Date()) newErrors.screening_date = 'Screening date cannot be in the future';
    }
    if (!formData.screening_type) newErrors.screening_type = 'Screening type is required';
    if (formData.follow_up_required && !formData.follow_up_date) {
      newErrors.follow_up_date = 'Follow-up date is required when follow-up is required';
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
      await createScreening(patientId, {
        ...formData,
        values: screeningNotes.trim() ? { notes: screeningNotes.trim() } : {},
      });
      setSuccess(true);
      setFormData({ screening_date: '', screening_type: 'diabetes', values: {}, follow_up_required: false, follow_up_note: '', follow_up_date: null });
      setScreeningNotes('');
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create screening');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (name === 'follow_up_required') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
      if (!checked) {
        setFormData(prev => ({ ...prev, follow_up_date: null, follow_up_note: '' }));
      }
    } else if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
    if (errors[name as keyof ScreeningCreate]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  const screeningTypes: { value: ScreeningType; label: string }[] = [
    { value: 'diabetes', label: 'Diabetes' },
    { value: 'hypertension', label: 'Hypertension' },
    { value: 'cardiovascular', label: 'Cardiovascular Risk' },
    { value: 'other', label: 'Other' },
  ];

  return (
    <div className="form-card">
      <h2 style={{ margin: '0 0 1.5rem', fontSize: '1.25rem', fontWeight: '700' }}>Add Screening Record</h2>

      {success && (
        <div className="state-message" style={{ background: '#e8f5ee', color: '#1d684a', borderColor: '#c6e8d7', marginBottom: '1rem' }}>
          Screening record added successfully!
        </div>
      )}

      {error && (
        <div className="state-message state-error" style={{ marginBottom: '1rem' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
          <div>
            <label htmlFor="screening_date" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: '600', fontSize: '0.875rem' }}>
              Screening Date <span aria-hidden="true">*</span>
            </label>
            <input
              type="date"
              id="screening_date"
              name="screening_date"
              value={formData.screening_date}
              onChange={handleChange}
              className="search-input"
              style={{ width: '100%', height: '44px', padding: '0 14px' }}
              disabled={loading}
              aria-invalid={!!errors.screening_date}
              aria-describedby={errors.screening_date ? 'screening-date-error' : undefined}
            />
            {errors.screening_date && <span id="screening-date-error" style={{ color: '#a83232', fontSize: '0.8125rem', marginTop: '0.375rem', display: 'block' }}>{errors.screening_date}</span>}
          </div>

          <div>
            <label htmlFor="screening_type" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: '600', fontSize: '0.875rem' }}>
              Screening Type <span aria-hidden="true">*</span>
            </label>
            <select
              id="screening_type"
              name="screening_type"
              value={formData.screening_type}
              onChange={handleChange}
              className="search-input"
              style={{ width: '100%', height: '44px', padding: '0 14px' }}
              disabled={loading}
              aria-invalid={!!errors.screening_type}
              aria-describedby={errors.screening_type ? 'screening-type-error' : undefined}
            >
              {screeningTypes.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            {errors.screening_type && <span id="screening-type-error" style={{ color: '#a83232', fontSize: '0.8125rem', marginTop: '0.375rem', display: 'block' }}>{errors.screening_type}</span>}
          </div>
        </div>

        <div>
          <label htmlFor="screening_notes" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: '600', fontSize: '0.875rem' }}>
            Screening values or observations (optional)
          </label>
          <textarea
            id="screening_notes"
            name="screening_notes"
            value={screeningNotes}
            onChange={(e) => setScreeningNotes(e.target.value)}
            rows={3}
            placeholder="Record observations or measurements from your approved protocol. This app does not interpret or diagnose them."
            className="search-input"
            style={{ width: '100%', padding: '0.75rem 1rem', fontFamily: 'inherit', resize: 'vertical', minHeight: '90px' }}
            disabled={loading}
          />
        </div>

        <div>
          <label htmlFor="follow_up_required" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600', fontSize: '0.875rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              id="follow_up_required"
              name="follow_up_required"
              checked={formData.follow_up_required}
              onChange={handleChange}
              disabled={loading}
              style={{ width: '18px', height: '18px', accentColor: '#147d68' }}
            />
            Follow-up Required
          </label>
        </div>

        {formData.follow_up_required && (
          <>
            <div>
              <label htmlFor="follow_up_date" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: '600', fontSize: '0.875rem' }}>
                Follow-up Date <span aria-hidden="true">*</span>
              </label>
              <input
                type="date"
                id="follow_up_date"
                name="follow_up_date"
                value={formData.follow_up_date || ''}
                onChange={handleChange}
                className="search-input"
                style={{ width: '100%', height: '44px', padding: '0 14px' }}
                disabled={loading}
                aria-invalid={!!errors.follow_up_date}
                aria-describedby={errors.follow_up_date ? 'followup-date-error' : undefined}
              />
              {errors.follow_up_date && <span id="followup-date-error" style={{ color: '#a83232', fontSize: '0.8125rem', marginTop: '0.375rem', display: 'block' }}>{errors.follow_up_date}</span>}
            </div>

            <div>
              <label htmlFor="follow_up_note" style={{ display: 'block', marginBottom: '0.375rem', fontWeight: '600', fontSize: '0.875rem' }}>
                Follow-up Note (optional)
              </label>
              <textarea
                id="follow_up_note"
                name="follow_up_note"
                value={formData.follow_up_note}
                onChange={handleChange}
                rows={3}
                className="search-input"
                style={{ width: '100%', padding: '0.75rem 1rem', fontFamily: 'inherit', resize: 'vertical', minHeight: '80px' }}
                disabled={loading}
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={loading}
          className="primary-button"
          style={{ width: '100%', marginTop: '0.5rem' }}
        >
          {loading ? 'Adding...' : 'Add Screening'}
        </button>
      </form>
    </div>
  );
}