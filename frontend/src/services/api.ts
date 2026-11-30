export const API_BASE_URL = '/api';

export interface Patient {
  id: number;
  name: string;
  date_of_birth: string;
  sex: string;
  contact: string;
  providers: { id: number; name: string; specialty: string }[];
  created_at: string;
  updated_at: string;
}

export interface PatientCreate {
  name: string;
  date_of_birth: string;
  sex: string;
  contact?: string;
}

export interface PatientUpdate {
  name?: string;
  date_of_birth?: string;
  sex?: string;
  contact?: string;
}

export type ScreeningType = 'diabetes' | 'hypertension' | 'cardiovascular' | 'other';

export interface Screening {
  id: number;
  patient: number;
  patient_name?: string;
  screening_date: string;
  screening_type: ScreeningType;
  values: Record<string, unknown>;
  follow_up_required: boolean;
  follow_up_note: string;
  follow_up_date: string | null;
  follow_up_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface ScreeningCreate {
  screening_date: string;
  screening_type: ScreeningType;
  values?: Record<string, unknown>;
  follow_up_required?: boolean;
  follow_up_note?: string;
  follow_up_date?: string | null;
  follow_up_completed?: boolean;
}

export interface ScreeningUpdate {
  screening_date?: string;
  screening_type?: ScreeningType;
  values?: Record<string, unknown>;
  follow_up_required?: boolean;
  follow_up_note?: string;
  follow_up_date?: string | null;
  follow_up_completed?: boolean;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type AccountRole = 'patient' | 'provider';
export type ProviderVerificationStatus = 'pending' | 'approved' | 'rejected';

export interface ProviderDocument {
  id: number;
  document_type: 'license' | 'certification' | 'diploma' | 'specialty_proof';
  specialty: string;
  original_filename: string;
  status: ProviderVerificationStatus;
  review_notes: string;
  uploaded_at: string;
  attested_at: string | null;
  reviewed_at: string | null;
}

export interface AccountInfo {
  id: number;
  email: string;
  name: string;
  role: AccountRole;
  is_admin: boolean;
  patient_id: number | null;
  specialty?: string | null;
  verification_status?: ProviderVerificationStatus | null;
}

export interface AuthResponse {
  token: string;
  account: AccountInfo;
}

export interface PatientRegistrationData {
  email: string;
  password: string;
  name: string;
  date_of_birth: string;
  sex: string;
  contact?: string;
}

export interface ProviderRegistrationData {
  email: string;
  password: string;
  first_name: string;
  last_name?: string;
  specialty?: string;
}

export interface ProviderRegistrationResponse {
  detail: string;
}

export interface SignInData {
  email: string;
  password: string;
  expected_role?: AccountRole;
}

export interface ProviderOption {
  id: number;
  name: string;
  specialty: string;
}

export type AppointmentStatus = 'requested' | 'confirmed' | 'cancelled' | 'completed';

export interface Appointment {
  id: number;
  patient: number;
  patient_name: string;
  patient_screening_history: { screening_date: string; screening_type: ScreeningType }[];
  appointment_date: string;
  proposed_appointment_date: string | null;
  purpose: string;
  status: AppointmentStatus;
  provider: number | null;
  provider_name: string | null;
  provider_specialty: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppointmentCreate {
  patient?: number;
  appointment_date: string;
  purpose?: string;
  provider?: number | null;
  status?: AppointmentStatus;
}

export interface AppointmentUpdate {
  appointment_date?: string;
  purpose?: string;
  status?: AppointmentStatus;
  provider?: number | null;
  proposed_appointment_date?: string | null;
}

export interface AppointmentQueryParams {
  search?: string;
  status?: AppointmentStatus;
  patient?: number;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

export type NotificationType = 'appointment_request' | 'appointment_status' | 'follow_up' | 'provider_enrollment';

export interface Notification {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  is_read: boolean;
  appointment_id: number | null;
  screening_id: number | null;
  created_at: string;
}

export interface PaginatedNotifications {
  count: number;
  next: string | null;
  previous: string | null;
  results: Notification[];
}

export interface ChangePasswordData {
  current_password: string;
  new_password: string;
}

export interface ProfileUpdateData {
  email?: string;
  first_name?: string;
  last_name?: string;
  specialty?: string;
}

const TOKEN_KEY = 'ncd_auth_token';
const ACCOUNT_KEY = 'ncd_account';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ACCOUNT_KEY);
}

export function getAccount(): AccountInfo | null {
  const data = localStorage.getItem(ACCOUNT_KEY);
  return data ? JSON.parse(data) : null;
}

export function setAccount(account: AccountInfo): void {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
}

export function clearAccount(): void {
  localStorage.removeItem(ACCOUNT_KEY);
}

function persistAuthResponse(response: AuthResponse): AuthResponse {
  if (!response.token || !response.account) {
    throw new Error('The server returned an incomplete sign-in response. Please try again.');
  }
  setToken(response.token);
  setAccount(response.account);
  return response;
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { 'Authorization': `Token ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

function collectErrorMessages(value: unknown, field?: string): string[] {
  if (typeof value === 'string') {
    return [field ? `${field}: ${value}` : value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(item => collectErrorMessages(item, field));
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if ('detail' in record) {
      return collectErrorMessages(record.detail);
    }
    return Object.entries(record).flatMap(([key, message]) =>
      collectErrorMessages(message, key === 'non_field_errors' ? undefined : key.replace(/_/g, ' ')),
    );
  }
  return [];
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const message = collectErrorMessages(payload).join(' ');
    throw new Error(message || `Request failed (HTTP ${response.status})`);
  }
  return response.json();
}

export async function apiGet<T>(endpoint: string, params?: Record<string, string | number>): Promise<T> {
  const url = new URL(`${API_BASE_URL}${endpoint}`, window.location.origin);
  if (params) {
    Object.keys(params).forEach(key => url.searchParams.append(key, String(params[key])));
  }

  const response = await fetch(url.toString(), {
    headers: authHeaders(),
  });

  return handleResponse<T>(response);
}

export async function apiPost<T>(endpoint: string, data: unknown, withAuth = true): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: withAuth ? authHeaders() : { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  return handleResponse<T>(response);
}

export async function apiPut<T>(endpoint: string, data: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(data),
  });

  return handleResponse<T>(response);
}

export async function apiPatch<T>(endpoint: string, data: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(data),
  });

  return handleResponse<T>(response);
}

export async function apiDelete(endpoint: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(error.detail || `HTTP error ${response.status}`);
  }
}

export async function healthCheck() {
  return apiGet<{ status: string }>('/health/');
}

export async function getPatients(params?: { search?: string; id?: number; page?: number; page_size?: number }): Promise<PaginatedResponse<Patient>> {
  return apiGet<PaginatedResponse<Patient>>('/patients/', params as Record<string, string | number>);
}

export async function getPatient(id: number): Promise<Patient> {
  return apiGet<Patient>(`/patients/${id}/`);
}

export async function createPatient(data: PatientCreate): Promise<Patient> {
  return apiPost<Patient>('/patients/', data);
}

export async function updatePatient(id: number, data: PatientUpdate): Promise<Patient> {
  return apiPatch<Patient>(`/patients/${id}/`, data);
}

export async function deletePatient(id: number): Promise<void> {
  return apiDelete(`/patients/${id}/`);
}

export async function getScreenings(patientId: number): Promise<Screening[]> {
  return apiGet<Screening[]>(`/patients/${patientId}/screenings/`);
}

export async function getScreening(patientId: number, screeningId: number): Promise<Screening> {
  return apiGet<Screening>(`/patients/${patientId}/screenings/${screeningId}/`);
}

export async function createScreening(patientId: number, data: ScreeningCreate): Promise<Screening> {
  return apiPost<Screening>(`/patients/${patientId}/screenings/`, data);
}

export async function updateScreening(patientId: number, screeningId: number, data: ScreeningUpdate): Promise<Screening> {
  return apiPatch<Screening>(`/patients/${patientId}/screenings/${screeningId}/`, data);
}

export async function deleteScreening(patientId: number, screeningId: number): Promise<void> {
  return apiDelete(`/patients/${patientId}/screenings/${screeningId}/`);
}

export async function patientRegister(data: PatientRegistrationData): Promise<AuthResponse> {
  return persistAuthResponse(await apiPost<AuthResponse>('/auth/register/patient/', data, false));
}

export async function providerRegister(data: ProviderRegistrationData): Promise<ProviderRegistrationResponse> {
  return apiPost<ProviderRegistrationResponse>('/auth/register/provider/', data, false);
}

export async function signIn(data: SignInData): Promise<AuthResponse> {
  return persistAuthResponse(await apiPost<AuthResponse>('/auth/sign-in/', data, false));
}

export async function getCurrentAccount(): Promise<AccountInfo> {
  return apiGet<AccountInfo>('/auth/me/');
}

export async function signOut(): Promise<void> {
  const token = getToken();
  if (token) {
    await fetch(`${API_BASE_URL}/auth/sign-out/`, {
      method: 'POST',
      headers: { 'Authorization': `Token ${token}` },
    });
  }
  clearToken();
  clearAccount();
}

export async function getAppointments(params?: AppointmentQueryParams): Promise<PaginatedResponse<Appointment>> {
  return apiGet<PaginatedResponse<Appointment>>('/appointments/', params as Record<string, string | number>);
}

export async function getAllAppointments(params?: Omit<AppointmentQueryParams, 'page'>): Promise<Appointment[]> {
  const appointments: Appointment[] = [];
  let page = 1;
  while (true) {
    const response = await getAppointments({ ...params, page, page_size: 100 });
    appointments.push(...response.results);
    if (!response.next) return appointments;
    page += 1;
  }
}

export async function getAppointment(id: number): Promise<Appointment> {
  return apiGet<Appointment>(`/appointments/${id}/`);
}

export async function createAppointment(data: AppointmentCreate): Promise<Appointment> {
  return apiPost<Appointment>('/appointments/', data);
}

export async function updateAppointment(id: number, data: AppointmentUpdate): Promise<Appointment> {
  return apiPatch<Appointment>(`/appointments/${id}/`, data);
}

export async function respondToAppointmentProposal(id: number, accept: boolean): Promise<Appointment> {
  return apiPost<Appointment>(`/appointments/${id}/respond-to-proposal/`, { accept });
}

export async function deleteAppointment(id: number): Promise<void> {
  return apiDelete(`/appointments/${id}/`);
}

export async function getNotifications(params?: { page?: number; page_size?: number }): Promise<PaginatedNotifications> {
  return apiGet<PaginatedNotifications>('/notifications/', params as Record<string, string | number>);
}

export async function markNotificationRead(id: number): Promise<void> {
  await apiPatch<Notification>(`/notifications/${id}/read/`, {});
}

export async function changePassword(data: ChangePasswordData): Promise<{ detail: string }> {
  return apiPost<{ detail: string }>('/auth/password/', data);
}

export async function updateProfile(data: ProfileUpdateData): Promise<{ id: number; email: string; first_name: string; last_name: string; specialty?: string; verification_status?: ProviderVerificationStatus }> {
  return apiPatch<{ id: number; email: string; first_name: string; last_name: string; specialty?: string; verification_status?: ProviderVerificationStatus }>('/auth/profile/', data);
}

export async function getProfile(): Promise<{ id: number; email: string; first_name: string; last_name: string; specialty?: string; verification_status?: ProviderVerificationStatus }> {
  return apiGet<{ id: number; email: string; first_name: string; last_name: string; specialty?: string; verification_status?: ProviderVerificationStatus }>('/auth/profile/');
}

export async function getProviderDocuments(): Promise<ProviderDocument[]> {
  return apiGet<ProviderDocument[]>('/provider-documents/');
}

export async function uploadProviderDocument(data: FormData): Promise<ProviderDocument> {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}/provider-documents/`, {
    method: 'POST',
    headers: token ? { Authorization: `Token ${token}` } : {},
    body: data,
  });
  return handleResponse<ProviderDocument>(response);
}

export async function downloadProviderDocument(documentId: number): Promise<Blob> {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}/provider-documents/${documentId}/file/`, {
    headers: token ? { Authorization: `Token ${token}` } : {},
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const message = collectErrorMessages(payload).join(' ');
    throw new Error(message || `Request failed (HTTP ${response.status})`);
  }
  return response.blob();
}

export async function getProviders(): Promise<ProviderOption[]> {
  return apiGet<ProviderOption[]>('/providers/');
}
