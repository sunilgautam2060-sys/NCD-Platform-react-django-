import { useEffect, useMemo, useState } from 'react';
import { getProviders } from '../services/api';
import type { ProviderOption } from '../services/api';

// These explicit search aliases help patients find a specialty; they are not clinical guidance.
const conditionSpecialties: Record<string, string> = {
  diabetes: 'Endocrinology',
  hypertension: 'Cardiology',
  'heart disease': 'Cardiology',
};

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'P';
}

export function FindSpecialist({ onBookProvider }: { onBookProvider: (providerId: number) => void }) {
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProviders = async () => {
    setLoading(true);
    setError(null);
    try {
      setProviders(await getProviders());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load clinic specialists.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadProviders(); }, []);

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const mappedSpecialty = conditionSpecialties[normalizedQuery]?.toLocaleLowerCase();
  const matchingProviders = useMemo(() => providers.filter((provider) => {
    if (!normalizedQuery) return true;
    const specialty = provider.specialty.trim().toLocaleLowerCase();
    return provider.name.toLocaleLowerCase().includes(normalizedQuery)
      || specialty.includes(normalizedQuery)
      || Boolean(mappedSpecialty && specialty.includes(mappedSpecialty));
  }), [providers, normalizedQuery, mappedSpecialty]);

  return (
    <section className="specialist-page" aria-labelledby="specialist-title">
      <header className="specialist-header">
        <p className="page-eyebrow">Patient services</p>
        <h1 id="specialist-title" className="page-title">Find a Specialist</h1>
        <p className="page-description">Search clinic providers by name, specialty, or a supported condition term. You can request a date and time after choosing a provider.</p>
      </header>

      <div className="specialist-search-panel">
        <label htmlFor="specialist-search">Name, specialty, or condition</label>
        <input
          id="specialist-search"
          type="search"
          className="search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Try cardiology or diabetes"
          autoComplete="off"
        />
        <p className="form-hint">Supported condition terms: diabetes, hypertension, and heart disease.</p>
        {mappedSpecialty && <p className="specialist-mapping" role="status">Showing providers with specialty: <strong>{conditionSpecialties[normalizedQuery]}</strong></p>}
      </div>

      {loading && <p className="state-loading" role="status" aria-live="polite">Loading verified clinic providers…</p>}
      {error && <div className="state-message state-error" role="alert"><p>{error}</p><button type="button" className="secondary-button" onClick={() => void loadProviders()}>Try again</button></div>}
      {!loading && !error && providers.length === 0 && <div className="state-empty"><p>No verified providers are listed yet.</p></div>}
      {!loading && !error && providers.length > 0 && matchingProviders.length === 0 && <div className="state-empty"><p>No providers match that search. Try a name or specialty shown by the clinic.</p></div>}

      {!loading && !error && matchingProviders.length > 0 && (
        <div className="specialist-results" aria-label="Clinic providers">
          {matchingProviders.map((provider) => (
            <article key={provider.id} className="specialist-card">
              <div className="specialist-card-identity">
                <span className="specialist-avatar" aria-hidden="true">{initials(provider.name)}</span>
                <div className="specialist-card-copy">
                  <h2>{provider.name}</h2>
                  <span className="specialty-badge">{provider.specialty || 'Specialty not listed'}</span>
                </div>
              </div>
              <p className="specialist-schedule-note">Schedule details are not listed here. Choose a requested date and time when booking.</p>
              <button type="button" className="primary-button" onClick={() => onBookProvider(provider.id)}>Book appointment</button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
