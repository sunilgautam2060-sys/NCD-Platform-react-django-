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

function clinicDateAfter(days: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  return new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + days)).toISOString().slice(0, 10);
}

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

async function mockClinicApi(page: import('@playwright/test').Page, account = demoPatient, withDashboardRecords = false, includeProposal = false, paginateAppointments = false, extraRequests = 0) {
  const makeAppointment = (id: number, appointmentDate: Date, status: 'requested' | 'confirmed' | 'completed' | 'cancelled') => ({
    id,
    patient: 42,
    patient_name: demoPatient.name,
    patient_screening_history: [],
    appointment_date: appointmentDate.toISOString(),
    proposed_appointment_date: null as string | null,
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
    makeAppointment(905, today, 'cancelled'),
    makeAppointment(906, new Date(Date.now() + 4 * 24 * 60 * 60 * 1000), 'confirmed'),
  ] : [];
  for (let index = 0; index < extraRequests; index += 1) {
    appointments.push(makeAppointment(910 + index, new Date(Date.now() + (5 + index) * 24 * 60 * 60 * 1000), 'requested'));
  }
  if (includeProposal && appointments.length) {
    const appointmentDay = clinicDateAfter(-1);
    appointments[0].appointment_date = `${appointmentDay}T04:45:00.000Z`;
    const proposedDay = clinicDateAfter(2);
    appointments[0].proposed_appointment_date = `${proposedDay}T05:45:00.000Z`;
  }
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
    } else if (/^\/api\/appointments\/\d+\/respond-to-proposal\/$/.test(pathname) && route.request().method() === 'POST') {
      const id = Number(pathname.split('/')[3]);
      const appointment = appointments.find(item => item.id === id);
      if (appointment) {
        const accept = route.request().postDataJSON().accept === true;
        if (accept && appointment.proposed_appointment_date) {
          appointment.appointment_date = appointment.proposed_appointment_date;
          appointment.status = 'confirmed';
        }
        appointment.proposed_appointment_date = null;
      }
      body = appointment || {};
    } else if (/^\/api\/appointments\/\d+\/$/.test(pathname) && route.request().method() === 'PATCH') {
      const id = Number(pathname.split('/')[3]);
      const appointment = appointments.find(item => item.id === id);
      if (appointment) Object.assign(appointment, route.request().postDataJSON());
      body = appointment || {};
    } else if (pathname === '/api/appointments/' && route.request().method() === 'POST') {
      body = {};
    } else if (pathname === '/api/appointments/') {
      const currentPage = Number(new URL(route.request().url()).searchParams.get('page') || '1');
      const results = paginateAppointments
        ? currentPage === 1 ? appointments.slice(0, 2) : appointments.slice(2)
        : appointments;
      body = {
        count: appointments.length,
        next: paginateAppointments && currentPage === 1 ? '?page=2' : null,
        previous: currentPage > 1 ? '?page=1' : null,
        results,
      };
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

  await expect(page.getByRole('heading', { name: 'Upcoming appointments' })).toBeVisible();
  await expect(page.getByText('4 appointments', { exact: true })).toBeVisible();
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

test('provider can propose an alternate time from the request card on desktop and mobile', async ({ page }) => {
  await mockClinicApi(page, demoProviderAccount, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  const proposalInput = page.getByLabel('Suggest another time').first();
  await expect(proposalInput).toBeVisible();
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.locator('.provider-dashboard').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }

  const suggestedLocal = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const localValue = `${suggestedLocal.getFullYear()}-${String(suggestedLocal.getMonth() + 1).padStart(2, '0')}-${String(suggestedLocal.getDate()).padStart(2, '0')}T10:30`;
  await proposalInput.fill(localValue);
  const proposalRequest = page.waitForRequest(request => request.url().includes('/api/appointments/901/') && request.method() === 'PATCH');
  await page.getByRole('button', { name: 'Send suggested time' }).first().click();
  const request = await proposalRequest;
  expect(new Date(request.postDataJSON().proposed_appointment_date).getTime()).toBeGreaterThan(Date.now());
  await expect(page.getByText('Awaiting patient response')).toBeVisible();
});

test('provider dashboard keeps a long request queue compact until expanded', async ({ page }) => {
  await mockClinicApi(page, demoProviderAccount, true, false, false, 3);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  const requestSection = page.locator('#appointment-requests');
  await expect(requestSection.locator('.provider-appointment-card:visible')).toHaveCount(3);
  await expect(requestSection.getByText('4 pending', { exact: true })).toBeVisible();
  await requestSection.getByText('Show 1 more request', { exact: true }).click();
  await expect(requestSection.locator('.provider-appointment-card:visible')).toHaveCount(4);
  await requestSection.getByText('Show fewer', { exact: true }).click();
  await expect(requestSection.locator('.provider-appointment-card:visible')).toHaveCount(3);
});

test('patient can accept a provider-proposed time and see the appointment confirmed', async ({ page }) => {
  await mockClinicApi(page, demoPatient, true, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Appointments' }).click();

  const row = page.getByRole('row').filter({ hasText: 'Fictional demo requested visit' });
  await expect(row.getByText('Provider suggested:')).toBeVisible();
  const response = page.waitForRequest(request => request.url().includes('/respond-to-proposal/') && request.method() === 'POST');
  await row.getByRole('button', { name: 'Accept time' }).click();
  expect((await response).postDataJSON()).toEqual({ accept: true });
  await expect(row.getByText('Confirmed', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accept time' })).toHaveCount(0);
});

test('patient can decline a proposed time while keeping the original request pending', async ({ page }) => {
  await mockClinicApi(page, demoPatient, true, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Appointments' }).click();

  const row = page.getByRole('row').filter({ hasText: 'Fictional demo requested visit' });
  const response = page.waitForRequest(request => request.url().includes('/respond-to-proposal/') && request.method() === 'POST');
  await row.getByRole('button', { name: 'Decline suggestion' }).click();
  expect((await response).postDataJSON()).toEqual({ accept: false });
  await expect(row.getByText('Requested', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Decline suggestion' })).toHaveCount(0);
});

test('patient dashboard lists every upcoming appointment and accepts an alternate time in place', async ({ page }) => {
  await mockClinicApi(page, demoPatient, true, true, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await expect(page.locator('.patient-upcoming-item:visible')).toHaveCount(3);
  const proposalCard = page.locator('.patient-upcoming-item').filter({ hasText: 'Fictional demo requested visit' });
  await expect(proposalCard).toContainText('Fictional Demo Provider');
  await expect(proposalCard).toContainText('Endocrinology');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#patient-upcoming-appointments').screenshot({ path: 'test-results/patient-upcoming-mobile.png' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#patient-upcoming-appointments').screenshot({ path: 'test-results/patient-upcoming-desktop.png' });
  const upcomingBounds = await page.locator('#patient-upcoming-appointments').boundingBox();
  const recentBounds = await page.locator('#patient-recent-appointment').boundingBox();
  expect(upcomingBounds).not.toBeNull();
  expect(recentBounds).not.toBeNull();
  expect(recentBounds!.x).toBeCloseTo(upcomingBounds!.x, 0);
  expect(recentBounds!.width).toBeCloseTo(upcomingBounds!.width, 0);
  expect(recentBounds!.y).toBeGreaterThan(upcomingBounds!.y + upcomingBounds!.height);
  await page.getByText('Show 1 more appointment', { exact: true }).click();
  await expect(page.locator('.patient-upcoming-item:visible')).toHaveCount(4);
  await page.getByText('Show fewer', { exact: true }).click();
  await expect(page.locator('.patient-upcoming-item:visible')).toHaveCount(3);
  const response = page.waitForRequest(request => request.url().includes('/respond-to-proposal/') && request.method() === 'POST');
  await proposalCard.getByRole('button', { name: 'Accept suggested time' }).click();
  expect((await response).postDataJSON()).toEqual({ accept: true });
  await expect(proposalCard.getByText('confirmed', { exact: true })).toBeVisible();
  await expect(proposalCard.getByText('Alternative time suggested')).toHaveCount(0);
  await expect(page.locator('.patient-upcoming-item:visible')).toHaveCount(3);
});

test('patient booking treats the selected time as clinic time even in a UTC browser', async ({ browser }) => {
  const page = await browser.newPage({ timezoneId: 'UTC' });
  await mockClinicApi(page);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Appointments' }).click();
  await page.getByRole('button', { name: /Request Appointment/ }).click();
  const appointmentDay = clinicDateAfter(2);
  await page.getByLabel('Appointment Date & Time').fill(`${appointmentDay}T10:30`);

  const bookingRequest = page.waitForRequest(request => request.url().endsWith('/api/appointments/') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Request Appointment', exact: true }).click();
  const payload = (await bookingRequest).postDataJSON();
  expect(payload.appointment_date).toBe(`${appointmentDay}T04:45:00.000Z`);
  await page.close();
});

test('provider dashboard displays stored appointment times in clinic timezone', async ({ browser }) => {
  const page = await browser.newPage({ timezoneId: 'UTC' });
  await mockClinicApi(page, demoProviderAccount, true, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await expect(page.getByText(/Requested time:.*10:30:00 AM/).first()).toBeVisible();
  await expect(page.getByText(/Suggested time:.*11:30:00 AM/).first()).toBeVisible();
  await page.close();
});

test('provider dashboard keeps account actions separated and sections reversible', async ({ page }) => {
  await mockClinicApi(page, demoProviderAccount, true);
  await page.addInitScript(() => localStorage.setItem('ncd_auth_token', 'fictional-playwright-token'));
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Provider dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Appointment requests' })).toBeVisible();
  await expect(page.getByText('Fictional Demo Patient').first()).toBeVisible();
  await expect(page.getByText('Fictional follow-up note')).toBeVisible();
  const todaySection = page.locator('#today-appointments');
  await expect(todaySection.locator('.provider-appointment-card')).toHaveCount(1);
  await expect(todaySection.getByText('cancelled', { exact: true })).toHaveCount(0);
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
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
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
