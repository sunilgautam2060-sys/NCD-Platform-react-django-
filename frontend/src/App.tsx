import { useState, useEffect } from 'react';
import { PatientList } from './components/PatientList';
import { PatientForm } from './components/PatientForm';
import { PatientDetail } from './components/PatientDetail';
import { SignIn } from './components/SignIn';
import { PatientRegistration } from './components/PatientRegistration';
import { ProviderRegistration } from './components/ProviderRegistration';
import { PatientDashboard } from './components/PatientDashboard';
import { ProviderDashboard } from './components/ProviderDashboard';
import { AppointmentRequest } from './components/AppointmentRequest';
import { AppointmentList } from './components/AppointmentList';
import { ThemeToggle } from './components/ThemeToggle';
import { NotificationCenter } from './components/NotificationCenter';
import { Settings } from './components/Settings';
import { healthCheck, getCurrentAccount, signOut, isAuthenticated, getAccount } from './services/api';
import type { AccountRole } from './services/api';

type View = 'landing' | 'health' | 'patients' | 'register' | 'patient-detail' | 'signin' | 'patient-signin' | 'provider-signin' | 'patient-register' | 'provider-register' | 'patient-dashboard' | 'appointments' | 'appointment-request' | 'provider-dashboard' | 'settings';
const APP_VIEWS: View[] = ['landing', 'health', 'patients', 'register', 'patient-detail', 'signin', 'patient-signin', 'provider-signin', 'patient-register', 'provider-register', 'patient-dashboard', 'appointments', 'appointment-request', 'provider-dashboard', 'settings'];

function viewFromLocation(): View {
  const view = window.location.hash.slice(1) as View;
  return APP_VIEWS.includes(view) ? view : 'landing';
}

function App() {
  const [activeView, setActiveViewState] = useState<View>(viewFromLocation);
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(() => {
    const selectedId = window.history.state?.selectedPatientId;
    return Number.isInteger(selectedId) ? selectedId : null;
  });
  const [health, setHealth] = useState<{ status: string } | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [account, setAccount] = useState<{ role: 'patient' | 'provider'; is_admin: boolean; patient_id: number | null; name: string; email: string } | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  const setActiveView = (view: View, patientId: number | null = null) => {
    const nextPatientId = view === 'patient-detail' ? patientId ?? selectedPatientId : null;
    if (view === activeView && nextPatientId === selectedPatientId) return;
    const nextUrl = new URL(window.location.href);
    nextUrl.hash = view === 'landing' ? '' : view;
    window.history.pushState({ view, selectedPatientId: nextPatientId }, '', nextUrl);
    setActiveViewState(view);
    setSelectedPatientId(nextPatientId);
  };

  useEffect(() => {
    const initialView = viewFromLocation();
    window.history.replaceState({ view: initialView, selectedPatientId }, '', window.location.href);

    const handlePopState = (event: PopStateEvent) => {
      const stateView = event.state?.view as View | undefined;
      const requestedView = stateView && APP_VIEWS.includes(stateView) ? stateView : viewFromLocation();
      const requestedPatientId = Number.isInteger(event.state?.selectedPatientId) ? event.state.selectedPatientId as number : null;
      const providerOnly = ['patients', 'register', 'patient-detail', 'provider-dashboard'].includes(requestedView);
      const patientOnly = ['patient-dashboard', 'appointment-request'].includes(requestedView);
      const protectedView = providerOnly || patientOnly || requestedView === 'appointments' || requestedView === 'settings';

      let nextView = requestedView;
      if (protectedView && !account) nextView = 'landing';
      else if (providerOnly && account?.role !== 'provider') nextView = 'patient-dashboard';
      else if (patientOnly && account?.role !== 'patient') nextView = 'provider-dashboard';
      else if (requestedView === 'patient-detail' && !requestedPatientId) nextView = account?.role === 'provider' ? 'patients' : 'patient-dashboard';

      const nextPatientId = nextView === 'patient-detail' ? requestedPatientId : null;
      setActiveViewState(nextView);
      setSelectedPatientId(nextPatientId);
      if (nextView !== requestedView) {
        const safeUrl = new URL(window.location.href);
        safeUrl.hash = nextView === 'landing' ? '' : nextView;
        window.history.replaceState({ view: nextView, selectedPatientId: nextPatientId }, '', safeUrl);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [account, selectedPatientId]);

  useEffect(() => {
    healthCheck().then(setHealth).catch((err) => setHealthError(err.message)).finally(() => setHealthLoading(false));
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      if (isAuthenticated()) {
        try {
          const currentAccount = await getCurrentAccount();
          setAccount({ role: currentAccount.role, is_admin: currentAccount.is_admin, patient_id: currentAccount.patient_id, name: currentAccount.name, email: currentAccount.email });
          if (currentAccount.role === 'patient' && currentAccount.patient_id) {
            setActiveView('patient-dashboard');
          } else if (currentAccount.role === 'provider') {
            setActiveView('provider-dashboard');
          }
        } catch {
          setAccount(null);
        }
      }
      setBootstrapping(false);
    };
    bootstrap();
  }, []);

  const handleAuthSuccess = (_acc: { role: 'patient' | 'provider'; patient_id: number | null }) => {
    const currentAccount = getAccount();
    if (currentAccount) {
      setAccount({ role: currentAccount.role, is_admin: currentAccount.is_admin, patient_id: currentAccount.patient_id, name: currentAccount.name, email: currentAccount.email });
      if (currentAccount.role === 'patient' && currentAccount.patient_id) {
        setActiveView('patient-dashboard');
      } else if (currentAccount.role === 'provider') {
        setActiveView('provider-dashboard');
      }
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setAccount(null);
    setActiveView('landing');
  };

  const handlePatientRegistered = () => setActiveView('patients');
  const handleViewPatient = (id: number) => setActiveView('patient-detail', id);
  const handleBackToPatients = () => setActiveView('patients');

  const navItems: { id: View; label: string; roles: ('patient' | 'provider')[] }[] = [
    { id: 'patient-dashboard', label: 'Dashboard', roles: ['patient'] },
    { id: 'provider-dashboard', label: 'Dashboard', roles: ['provider'] },
    { id: 'patients', label: 'Patients', roles: ['provider'] },
    { id: 'register', label: 'Register patient', roles: ['provider'] },
    { id: 'appointments', label: 'Appointments', roles: ['patient', 'provider'] },
    { id: 'health', label: 'System status', roles: ['patient', 'provider'] },
    { id: 'settings', label: 'Settings', roles: ['patient', 'provider'] },
  ];

  const isProvider = account?.role === 'provider';
  const isPatient = account?.role === 'patient';

  if (bootstrapping) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-inner">
            <a className="brand" href="#landing" aria-label="Digital NCD Platform home">
              <span className="brand-mark" aria-hidden="true">NCD</span>
              <span><span className="brand-name">Digital NCD Platform</span><span className="brand-caption">Clinic workspace</span></span>
            </a>
          </div>
        </header>
        <main className="page-content">
          <div className="state-loading" style={{ padding: '4rem', textAlign: 'center' }}>Loading...</div>
        </main>
      </div>
    );
  }

  const renderLandingPage = () => (
    <>
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-content">
          <div className="landing-hero-text">
            <span className="landing-hero-eyebrow">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              Patient and provider clinic workspace
            </span>
            <h1 id="landing-title" className="landing-hero-title">Digital NCD Clinic Platform</h1>
            <p className="landing-hero-description">
              Coordinate non-communicable disease screening, follow-up, and appointments
              in one clinic workspace for patients and providers.
            </p>
            <div className="landing-hero-actions">
              <button type="button" className="primary-button" onClick={() => setActiveView('patient-register')} style={{ minWidth: '200px' }}>
                Create Patient Account
              </button>
              <button type="button" className="secondary-button" onClick={() => setActiveView('patient-signin')} style={{ minWidth: '160px' }}>
                Patient Sign In
              </button>
            </div>
          </div>
          <div className="landing-hero-visual">
            <div className="landing-hero-illustration" aria-hidden="true">
              <div className="illustration-icon">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <div className="illustration-text">
                <strong>Neutral screening capture</strong>
                <span>Screening records and follow-up in one place</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-features" aria-labelledby="features-title">
        <div className="landing-features-header">
          <p className="page-eyebrow">Platform capabilities</p>
          <h2 id="features-title" className="page-title">Designed for clinical workflows</h2>
          <p className="page-description">
            Support clinic workflows from patient registration through screening,
            follow-up, and appointment management.
          </p>
        </div>
        <div className="landing-features-grid">
          <article className="feature-card">
            <div className="feature-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <h3 className="feature-title">Patient accounts</h3>
            <p className="feature-description">
              Secure registration and sign-in for patients to access their personal
              screening history, follow-up items, and appointment records.
            </p>
          </article>
          <article className="feature-card">
            <div className="feature-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <path d="M8 21h8" />
                <path d="M12 17v4" />
              </svg>
            </div>
            <h3 className="feature-title">Neutral screenings</h3>
            <p className="feature-description">
              Record diabetes, hypertension, cardiovascular risk, and other
              screening observations as neutral data — no diagnosis or treatment advice.
            </p>
          </article>
          <article className="feature-card">
            <div className="feature-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <h3 className="feature-title">Follow-up tracking</h3>
            <p className="feature-description">
              Automatic follow-up date grouping — overdue, due today, and upcoming —
              based on stored dates without implying medical urgency.
            </p>
          </article>
          <article className="feature-card">
            <div className="feature-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <h3 className="feature-title">Provider workspace</h3>
            <p className="feature-description">
              Controlled enrollment for providers to manage patient records,
              review appointment requests, and complete follow-up actions.
            </p>
          </article>
          <article className="feature-card">
            <div className="feature-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <h3 className="feature-title">Appointment workflows</h3>
            <p className="feature-description">
              Patients request appointments; providers confirm, cancel, or complete.
              Status visibility and eligibility rules enforced on the server.
            </p>
          </article>
          <article className="feature-card">
            <div className="feature-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </div>
            <h3 className="feature-title">Light & dark themes</h3>
            <p className="feature-description">
              Complete theming with accessible toggle, saved preference, and
              system fallback — consistent across all screens and components.
            </p>
          </article>
        </div>
      </section>

      <section className="landing-entry" aria-labelledby="entry-title">
        <div className="landing-entry-header">
          <p className="page-eyebrow">Get started</p>
          <h2 id="entry-title" className="page-title">Choose your path</h2>
          <p className="page-description">
            Patients create accounts to access personal records. Providers enroll
            through clinic approval.
          </p>
        </div>
        <div className="landing-entry-grid">
          <article className="entry-card primary">
            <div className="entry-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <div className="entry-content">
              <h3 className="entry-title">Patient access</h3>
              <p className="entry-description">
                Register or sign in to view your screenings, follow-up items,
                and appointments. Request new appointments and cancel eligible ones.
              </p>
              <ul className="entry-benefits" aria-label="Patient account benefits">
                <li>Personal screening history</li>
                <li>Follow-up status and dates</li>
                <li>Appointment requests and history</li>
                <li>Account settings and preferences</li>
              </ul>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button type="button" className="primary-button" onClick={() => setActiveView('patient-register')}>
                  Create Account
                </button>
                <button type="button" className="secondary-button" onClick={() => setActiveView('patient-signin')}>
                  Sign In
                </button>
              </div>
            </div>
          </article>
          <article className="entry-card">
            <div className="entry-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                <path d="M12 2v20" />
                <path d="M2 12h20" />
              </svg>
            </div>
            <div className="entry-content">
              <h3 className="entry-title">Provider enrollment</h3>
              <p className="entry-description">
                Provider registrations are reviewed by a clinic administrator before access is enabled. Once approved, access the full clinic workspace.
              </p>
              <ul className="entry-benefits" aria-label="Provider workspace capabilities">
                <li>Patient search and registration</li>
                <li>Screening capture and follow-up</li>
                <li>Appointment request review</li>
                <li>Clinic follow-up worklist</li>
              </ul>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button type="button" className="primary-button" onClick={() => setActiveView('provider-register')}>
                  Provider Enrollment
                </button>
                <button type="button" className="secondary-button" onClick={() => setActiveView('provider-signin')}>
                  Sign In
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>

    </>
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <a
            className="brand"
            href="#landing"
            onClick={(event) => {
              event.preventDefault();
              setActiveView(account ? (isPatient ? 'patient-dashboard' : 'patients') : 'landing');
            }}
            aria-label="Digital NCD Platform home"
          >
            <span className="brand-mark" aria-hidden="true">NCD</span>
            <span><span className="brand-name">Digital NCD Platform</span><span className="brand-caption">Clinic workspace</span></span>
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            {account ? (
              <>
                {navItems.map((item) =>
                  item.roles.includes(account.role) && (
                    <button
                      key={item.id}
                      type="button"
                      className={`nav-link${activeView === item.id ? ' is-active' : ''}`}
                      aria-current={activeView === item.id ? 'page' : undefined}
                      onClick={() => setActiveView(item.id)}
                    >
                      {item.label}
                    </button>
                  )
                )}
                <div className="auth-user">
                  <div className="user-info">
                    <span className={`user-role ${account.is_admin ? 'admin' : account.role}`}>{account.is_admin ? 'ADMIN' : account.role.toUpperCase()}</span>
                    <span className="user-name">{account.name}</span>
                  </div>
                  <NotificationCenter />
                  <ThemeToggle />
                  <button type="button" className="secondary-button" onClick={handleSignOut}>
                    Sign Out
                  </button>
                </div>
              </>
            ) : (
              <>
                <button type="button" className="nav-link" onClick={() => setActiveView('patient-register')}>
                  Patient sign up
                </button>
                <button type="button" className="nav-link" onClick={() => setActiveView('provider-register')}>
                  Provider sign up
                </button>
                <button type="button" className="primary-button" onClick={() => setActiveView('signin')}>
                  Sign In
                </button>
                <ThemeToggle />
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="page-content" id="main-content">
        {activeView === 'landing' && renderLandingPage()}

        {['signin', 'patient-signin', 'provider-signin'].includes(activeView) && (
          <SignIn
            onSuccess={handleAuthSuccess}
            onNavigate={setActiveView}
            expectedRole={activeView === 'patient-signin' ? 'patient' : activeView === 'provider-signin' ? 'provider' : undefined}
          />
        )}
        {activeView === 'patient-register' && <PatientRegistration onSuccess={handleAuthSuccess} onNavigate={(view) => setActiveView(view === 'signin' ? 'patient-signin' : view)} />}
        {activeView === 'provider-register' && <ProviderRegistration onNavigate={() => setActiveView('provider-signin')} />}
        {activeView === 'patient-dashboard' && account?.role === 'patient' && account.patient_id && <PatientDashboard patientId={account.patient_id} onRequestAppointment={() => setActiveView('appointment-request')} />}
        {activeView === 'provider-dashboard' && isProvider && <ProviderDashboard onViewPatient={handleViewPatient} />}

        {activeView === 'appointments' && account?.role === 'patient' && account.patient_id && <AppointmentList role="patient" patientId={account.patient_id} onRequestAppointment={() => setActiveView('appointment-request')} />}
        {activeView === 'appointment-request' && account?.role === 'patient' && <AppointmentRequest onSuccess={() => setActiveView('appointments')} />}
        {activeView === 'appointments' && isProvider && <AppointmentList role="provider" />}

        {isProvider && (
          <>
            {activeView === 'patients' && <PatientList onViewPatient={handleViewPatient} onRegister={() => setActiveView('register')} isAdmin={Boolean(account?.is_admin)} />}
            {activeView === 'register' && <PatientForm onSuccess={handlePatientRegistered} />}
            {activeView === 'patient-detail' && selectedPatientId && <PatientDetail patientId={selectedPatientId} onBack={handleBackToPatients} role={account?.role as AccountRole} />}
          </>
        )}

        {activeView === 'health' && <section className="health-card" aria-labelledby="health-title">
          <p className="page-eyebrow">Platform</p>
          <h2 id="health-title">Platform status</h2>
          <p>This shared status shows whether clinic services are available. It is the same for all signed-in accounts.</p>
          {healthLoading && <p className="state-loading" role="status">Checking platform availability…</p>}
          {healthError && <div className="state-message state-error" role="alert"><strong>Status unavailable.</strong> We couldn’t check the platform just now. Refresh the page to try again.</div>}
          {health && <div className={`health-result ${health.status === 'healthy' ? 'is-healthy' : 'is-unhealthy'}`} role="status"><strong>{health.status === 'healthy' ? 'Available' : 'Temporarily unavailable'}</strong><p>{health.status === 'healthy' ? 'Core clinic services are responding.' : 'Some clinic services are not responding. Please try again shortly.'}</p></div>}
        </section>}

        {activeView === 'settings' && account && <Settings />}
      </main>
    </div>
  );
}

export default App;
