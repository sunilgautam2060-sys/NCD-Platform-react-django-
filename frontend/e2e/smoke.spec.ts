import { expect, test } from '@playwright/test';

type DemoAccount = {
  id: number;
  email: string;
  name: string;
  role: 'patient' | 'provider';
  is_admin: boolean;
  patient_id: number | null;
  verification_status: string | null;
};

const demoPatient: DemoAccount = {
  id: 42,
  email: 'fictional.patient@example.test',
  name: 'Fictional Demo Patient',
  role: 'patient',
  is_admin: false,
  patient_id: 42,
  verification_status: null,
};

const demoProvider = {
  id: 73,
  name: 'Fictional Demo Specialist',
  specialty: 'Endocrinology',
};

const demoProviderAccount: DemoAccount = {
  id: 88,
  email: 'fictional.provider@example.test',
  name: 'Fictional Demo Provider',
  role: 'provider',
  is_admin: false,
  patient_id: null,
  verification_status: 'approved',
};

async function expectHeaderLayout(page: import('@playwright/test').Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  const measurements = await page.locator('.topbar').evaluate((header) => {
    const accountRow = header.querySelector('.topbar-main-row')?.getBoundingClientRect();
    const navigation = header.querySelector('.main-nav')?.getBoundingClientRect();
    return {
      headerOverflowsViewport: header.scrollWidth > window.innerWidth,
      accountRowBottom: accountRow?.bottom ?? 0,
      navigationTop: navigation?.top ?? -1,
    };
  });
  expect(measurements.headerOverflowsViewport, `Header overflow at ${width}px`).toBe(false);
  expect(measurements.navigationTop, `Navigation overlaps account row at ${width}px`).toBeGreaterThanOrEqual(measurements.accountRowBottom - 1);
}

async function mockClinicApi(page: import('@playwright/test').Page, account = demoPatient, withDashboardRecords = false) {
  const makeAppointment = (id: number, appointmentDate: Date, status: 'requested' | 'confirmed' | 'completed') => ({
    id,
    patient: 42,
    patient_name: demoPatient.name,
    patient_screening_history: [],
    appointment_date: appointmentDate.toISOString(),
    purpose: `Fictional demo ${status} visit`,
    status,
    provider: demoProviderAccount.id,
    provider_name: demoProviderAccount.name,
    provider_specialty: 'Endocrinology',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  const today = new Date();
  today.setHours(23, 59, 0, 0);
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const inThreeDays = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const appointments = withDashboardRecords ? [
    makeAppointment(901, new Date(Date.now() + 24 * 60 * 60 * 1000), 'requested'),
    makeAppointment(902, today, 'confirmed'),
    makeAppointment(903, inThreeDays, 'confirmed'),
    makeAppointment(904, yesterday, 'completed'),
  ] : [];
  const screening = {
    id: 905,
    patient: 42,
    patient_name: demoPatient.name,
    screening_date: new Date().toISOString().slice(0, 10),
    screening_type: 'diabetes',
    values: {},
    follow_up_required: true,
    follow_up_note: 'Fictional follow-up note',
    follow_up_date: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    follow_up_completed: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    let body: unknown = {};

    if (pathname === '/api/health/') {
      body = { status: 'healthy' };
    } else if (pathname === '/api/auth/me/') {
      body = account;
    } else if (pathname === '/api/auth/profile/') {
      body = { id: account.id, email: account.email, first_name: account.name.split(' ')[0], last_name: account.name.split(' ').slice(1).join(' '), specialty: 'Endocrinology' };
    } else if (pathname === '/api/providers/') {
      body = [demoProvider];
    } else if (pathname === '/api/provider-documents/') {
      body = [];
    } else if (pathname === '/api/patients/42/') {
      body = {
        id: 42,
        name: demoPatient.name,
        date_of_birth: '1990-01-01',
        sex: 'other',
        contact: '',
        providers: [],
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      };
    } else if (pathname === '/api/patients/42/screenings/') {
      body = withDashboardRecords ? [screening] : [];
    } else if (pathname === '/api/patients/') {
      body = { count: withDashboardRecords ? 1 : 0, next: null, previous: null, results: withDashboardRecords ? [{ id: 42, name: demoPatient.name }] : [] };
    } else if (pathname === '/api/notifications/') {
      body = { count: 0, next: null, previous: null, results: [] };
    } else if (pathname === '/api/appointments/' && route.request().method() === 'POST') {
      body = {};
    } else if (pathname === '/api/appointments/') {
      body = { count: appointments.length, next: null, previous: null, results: appointments };
    }

    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

test('public landing layout fits desktop, tablet, and mobile widths', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Digital NCD Clinic Platform' })).toBeVisible();
    const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasHorizontalOverflow, `Unexpected horizontal overflow at ${viewport.width}px`).toBe(false);
  }
});

test('theme toggle changes and remembers the selected theme', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');
});

test('patient can find a specialist and carry the selection into appointment booking', async ({ page }) => {
  await mockClinicApi(page);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await expect(page.getByRole('heading', { name: `Welcome, ${demoPatient.name}` })).toBeVisible();
  await page.getByRole('button', { name: 'Find a Specialist' }).click();
  await page.getByRole('searchbox', { name: 'Name, specialty, or condition' }).fill('diabetes');

  await expect(page.getByText('Showing providers with specialty:')).toBeVisible();
  await expect(page.getByRole('heading', { name: demoProvider.name })).toBeVisible();
  await page.getByRole('button', { name: 'Book appointment' }).click();

  await expect(page.getByRole('heading', { name: 'Request Appointment' })).toBeVisible();
  await expect(page.getByLabel('Choose a provider')).toHaveValue(String(demoProvider.id));
});

test('patient dashboard sections can be hidden and restored without changing data', async ({ page }) => {
  await mockClinicApi(page);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Your follow-ups' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide follow-ups from dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Your follow-ups' })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText('Manage dashboard sections · 1 hidden')).toBeVisible();
  await page.getByText('Manage dashboard sections · 1 hidden').click();
  await page.getByLabel('Show follow-ups').check();
  await expect(page.getByRole('heading', { name: 'Your follow-ups' })).toBeVisible();
});

test('patient dashboard renders fictional appointment and follow-up records', async ({ page }) => {
  await mockClinicApi(page, demoPatient, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Next appointment' })).toBeVisible();
  await expect(page.getByText(demoProviderAccount.name).first()).toBeVisible();
  await expect(page.getByText('Fictional follow-up note')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recent appointment' })).toBeVisible();
  for (const width of [390, 768, 1280]) await expectHeaderLayout(page, width);
});

test('patient appointment list identifies each provider and specialty', async ({ page }) => {
  await mockClinicApi(page, demoPatient, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await page.getByRole('button', { name: 'Appointments' }).click();
  await expect(page.getByRole('heading', { name: 'Your Appointments' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Provider' })).toBeVisible();
  await expect(page.getByText(demoProviderAccount.name).first()).toBeVisible();
  await expect(page.getByText('Endocrinology').first()).toBeVisible();
});

test('provider dashboard keeps account actions separated and sections reversible', async ({ page }) => {
  await mockClinicApi(page, demoProviderAccount, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Provider dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Appointment requests' })).toBeVisible();
  await expect(page.getByText('Fictional Demo Patient').first()).toBeVisible();
  await expect(page.getByText('Fictional follow-up note')).toBeVisible();
  for (const width of [390, 768, 1024, 1440]) {
    await expectHeaderLayout(page, width);
    const signOut = await page.getByRole('button', { name: 'Sign Out' }).boundingBox();
    const themeToggle = await page.getByRole('button', { name: 'Switch to dark mode' }).boundingBox();
    expect(signOut).not.toBeNull();
    expect(themeToggle).not.toBeNull();
    expect(signOut!.x + signOut!.width <= themeToggle!.x || themeToggle!.x + themeToggle!.width <= signOut!.x).toBe(true);
  }

  await page.getByRole('button', { name: 'Hide today’s appointments from dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Today’s appointments' })).toHaveCount(0);
  await page.getByText('Manage dashboard sections · 1 hidden').click();
  await page.getByLabel('Show today’s appointments').check();
  await expect(page.getByRole('heading', { name: 'Today’s appointments' })).toBeVisible();
});

test('administrator header uses the same separated account layout', async ({ page }) => {
  const adminAccount = { ...demoProviderAccount, is_admin: true, name: 'Fictional Demo Admin' };
  await mockClinicApi(page, adminAccount);
  await page.addInitScript((account) => {
    localStorage.setItem('ncd_auth_token', 'fictional-playwright-token');
    localStorage.setItem('ncd_account', JSON.stringify(account));
  }, adminAccount);
  await page.goto('/');

  await expect(page.getByText('ADMIN', { exact: true })).toBeVisible();
  for (const width of [390, 768, 1280]) await expectHeaderLayout(page, width);
});

test('provider document upload requires the declaration before submission', async ({ page }) => {
  await mockClinicApi(page, { ...demoProviderAccount, verification_status: 'pending' });
  await page.addInitScript((account) => {
    localStorage.setItem('ncd_auth_token', 'fictional-playwright-token');
    localStorage.setItem('ncd_account', JSON.stringify(account));
  }, { ...demoProviderAccount, verification_status: 'pending' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Document verification' })).toBeVisible();

  const uploadButton = page.getByRole('button', { name: 'Upload for review' });
  await expect(uploadButton).toBeDisabled();
  await page.getByLabel(/I confirm this file visibly shows/).check();
  await expect(uploadButton).toBeEnabled();
});

test('guest patient sign-in entry opens the patient sign-in form', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Patient Sign In' }).click();
  await expect(page.getByRole('heading', { name: 'Patient Sign In' })).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
});
