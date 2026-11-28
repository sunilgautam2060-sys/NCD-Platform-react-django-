import { useState, useEffect } from 'react';
import { getProfile, updateProfile, changePassword, getAccount } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import { ProviderVerificationPanel } from './ProviderVerificationPanel';

export function Settings({ onVerificationStatusChange }: { onVerificationStatusChange?: (status: 'pending' | 'approved' | 'rejected') => void }) {
  const { theme, setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'appearance'>('profile');
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({ email: '', first_name: '', last_name: '', specialty: '' });
  const isProvider = getAccount()?.role === 'provider';
  const canSubmitVerificationDocuments = isProvider && !getAccount()?.is_admin;
  
  // Security state
  const [passwordForm, setPasswordForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);
  
  // Appearance state
  const [appearanceTheme, setAppearanceTheme] = useState<'light' | 'dark' | 'system'>('system');

  useEffect(() => {
    loadProfile();
  }, []);

  useEffect(() => {
    setAppearanceTheme(theme);
  }, [theme]);

  const loadProfile = async () => {
    try {
      const data = await getProfile();
      setProfileForm({ email: data.email, first_name: data.first_name, last_name: data.last_name, specialty: data.specialty || '' });
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to load profile');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    try {
      await updateProfile(profileForm);
      setProfileSuccess('Profile updated successfully');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to update profile');
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError('New passwords do not match');
      return;
    }
    
    if (passwordForm.new_password.length < 8) {
      setPasswordError('Password must be at least 8 characters');
      return;
    }
    
    setPasswordLoading(true);
    try {
      await changePassword({
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
      setPasswordSuccess('Password updated successfully');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleThemeChange = (newTheme: 'light' | 'dark' | 'system') => {
    setAppearanceTheme(newTheme);
    setTheme(newTheme);
  };

  return (
    <div className="settings-page">
      <div className="settings-header">
        <h1 className="settings-title">Settings</h1>
        <p className="settings-description">Manage your account, security, and appearance preferences.</p>
      </div>

      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        <button
          role="tab"
          aria-selected={activeTab === 'profile'}
          className={`settings-tab${activeTab === 'profile' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          Profile
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'security'}
          className={`settings-tab${activeTab === 'security' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          Security
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'appearance'}
          className={`settings-tab${activeTab === 'appearance' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('appearance')}
        >
          Appearance
        </button>
      </div>

      <div className="settings-panels">
        {/* Profile Tab */}
        <div role="tabpanel" id="profile-panel" aria-labelledby="profile-tab" hidden={activeTab !== 'profile'}>
          <form className="settings-form" onSubmit={handleProfileSubmit}>
            <div className="form-group">
              <label htmlFor="email" className="form-label">Email Address</label>
              <input
                type="email"
                id="email"
                name="email"
                className="form-input"
                value={profileForm.email}
                onChange={(e) => setProfileForm(prev => ({ ...prev, email: e.target.value }))}
                required
                autoComplete="email"
              />
            </div>
            
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="first_name" className="form-label">First Name</label>
                <input
                  type="text"
                  id="first_name"
                  name="first_name"
                  className="form-input"
                  value={profileForm.first_name}
                  onChange={(e) => setProfileForm(prev => ({ ...prev, first_name: e.target.value }))}
                  autoComplete="given-name"
                />
              </div>
              
              <div className="form-group">
                <label htmlFor="last_name" className="form-label">Last Name</label>
                <input
                  type="text"
                  id="last_name"
                  name="last_name"
                  className="form-input"
                  value={profileForm.last_name}
                  onChange={(e) => setProfileForm(prev => ({ ...prev, last_name: e.target.value }))}
                  autoComplete="family-name"
                />
              </div>
            </div>

            {isProvider && (
              <div className="form-group">
                <label htmlFor="specialty" className="form-label">Clinic Specialty (optional)</label>
                <input
                  type="text"
                  id="specialty"
                  name="specialty"
                  className="form-input"
                  value={profileForm.specialty}
                  maxLength={120}
                  onChange={(e) => setProfileForm(prev => ({ ...prev, specialty: e.target.value }))}
                />
                <span className="form-hint">This label is shown to patients when they choose a preferred provider.</span>
              </div>
            )}

            {profileError && <div className="state-message state-error" role="alert">{profileError}</div>}
            {profileSuccess && <div className="state-message state-success" role="status">{profileSuccess}</div>}

            <div className="form-actions">
              <button type="submit" className="primary-button" disabled={profileLoading}>
                Save Changes
              </button>
            </div>
          </form>
          {canSubmitVerificationDocuments && <ProviderVerificationPanel onVerificationStatusChange={onVerificationStatusChange} />}
        </div>

        {/* Security Tab */}
        <div role="tabpanel" id="security-panel" aria-labelledby="security-tab" hidden={activeTab !== 'security'}>
          <form className="settings-form" onSubmit={handlePasswordSubmit}>
            <div className="form-group">
              <label htmlFor="current_password" className="form-label">Current Password</label>
              <input
                type="password"
                id="current_password"
                name="current_password"
                className="form-input"
                value={passwordForm.current_password}
                onChange={(e) => setPasswordForm(prev => ({ ...prev, current_password: e.target.value }))}
                required
                autoComplete="current-password"
              />
            </div>
            
            <div className="form-group">
              <label htmlFor="new_password" className="form-label">New Password</label>
              <input
                type="password"
                id="new_password"
                name="new_password"
                className="form-input"
                value={passwordForm.new_password}
                onChange={(e) => setPasswordForm(prev => ({ ...prev, new_password: e.target.value }))}
                required
                autoComplete="new-password"
                minLength={8}
              />
              <span className="form-hint">Must be at least 8 characters</span>
            </div>
            
            <div className="form-group">
              <label htmlFor="confirm_password" className="form-label">Confirm New Password</label>
              <input
                type="password"
                id="confirm_password"
                name="confirm_password"
                className="form-input"
                value={passwordForm.confirm_password}
                onChange={(e) => setPasswordForm(prev => ({ ...prev, confirm_password: e.target.value }))}
                required
                autoComplete="new-password"
              />
            </div>

            {passwordError && <div className="state-message state-error" role="alert">{passwordError}</div>}
            {passwordSuccess && <div className="state-message state-success" role="status">{passwordSuccess}</div>}

            <div className="form-actions">
              <button type="submit" className="primary-button" disabled={passwordLoading}>
                {passwordLoading ? 'Updating...' : 'Change Password'}
              </button>
            </div>
          </form>
        </div>

        {/* Appearance Tab */}
        <div role="tabpanel" id="appearance-panel" aria-labelledby="appearance-tab" hidden={activeTab !== 'appearance'}>
          <div className="settings-form">
            <div className="form-group">
              <label className="form-label">Theme</label>
              <div className="theme-options" role="radiogroup" aria-label="Select theme">
                <label className={`theme-option${appearanceTheme === 'light' ? ' is-active' : ''}`}>
                  <input
                    type="radio"
                    name="theme"
                    value="light"
                    checked={appearanceTheme === 'light'}
                    onChange={() => handleThemeChange('light')}
                  />
                  <div className="theme-option-content">
                    <div className="theme-option-preview light" aria-hidden="true"></div>
                    <div className="theme-option-info">
                      <strong>Light</strong>
                      <span>Bright, clean interface</span>
                    </div>
                  </div>
                </label>
                
                <label className={`theme-option${appearanceTheme === 'dark' ? ' is-active' : ''}`}>
                  <input
                    type="radio"
                    name="theme"
                    value="dark"
                    checked={appearanceTheme === 'dark'}
                    onChange={() => handleThemeChange('dark')}
                  />
                  <div className="theme-option-content">
                    <div className="theme-option-preview dark" aria-hidden="true"></div>
                    <div className="theme-option-info">
                      <strong>Dark</strong>
                      <span>Reduced brightness, easier on eyes</span>
                    </div>
                  </div>
                </label>
                
                <label className={`theme-option${appearanceTheme === 'system' ? ' is-active' : ''}`}>
                  <input
                    type="radio"
                    name="theme"
                    value="system"
                    checked={appearanceTheme === 'system'}
                    onChange={() => handleThemeChange('system')}
                  />
                  <div className="theme-option-content">
                    <div className="theme-option-preview system" aria-hidden="true"></div>
                    <div className="theme-option-info">
                      <strong>System</strong>
                      <span>Match your operating system setting</span>
                    </div>
                  </div>
                </label>
              </div>
            </div>

            <div className="settings-divider" />

            <div className="form-group">
              <label className="form-label">Quick Theme Toggle</label>
              <p className="form-description">
                You can also switch themes quickly using the theme button in the top navigation bar.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
