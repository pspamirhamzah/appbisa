// =====================================================
// APP BISA V2
// API CLIENT
// Frontend React <-> Cloudflare Worker
// =====================================================

const API_BASE_URL = 'https://appbisa-v2-api.pspamirhamzah.workers.dev';

// =====================================================
// 1. TYPE DEFINITIONS
// =====================================================

export type DataTabPermission =
  | 'Penjualan'
  | 'Stok'
  | 'Korporasi'
  | 'Distribusi'
  | 'Lini 1'
  | 'Harga Global'
  | 'Re-Rayon'
  | 'Dashboard'
  | 'Catatan'
  | 'Diskusi'
  | 'Feedback';

export const ALL_DATA_TABS: DataTabPermission[] = [
  'Penjualan',
  'Stok',
  'Korporasi',
  'Distribusi',
  'Lini 1',
  'Harga Global',
  'Re-Rayon',
  'Diskusi',
  'Feedback',
];

export const USER_VIEW_TABS: DataTabPermission[] = [
  'Dashboard',
  'Penjualan',
  'Stok',
  'Distribusi',
  'Lini 1',
  'Harga Global',
  'Catatan',
  'Diskusi',
  'Feedback',
];

export interface AuthUser {
  id: string;
  username: string;
  display_name: string;
  role: 'ADMIN' | 'USER';
  tier?: 'EXECUTIVE' | null;
  is_super_admin?: boolean;
  allowed_tabs?: DataTabPermission[];
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  user?: AuthUser;
  session?: {
    token?: string;
    expires_at: string;
    expires_in_hours?: number;
  };
}

export interface CurrentUserResponse {
  success: boolean;
  authenticated: boolean;
  user: AuthUser;
  session?: {
    expires_at: string;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  [key: string]: unknown;
}

export interface DataRecord {
  [key: string]: string | number | null | undefined;
}

export interface DataResponse {
  success: boolean;
  api_version?: string;
  access_mode?: string;
  sheet?: string;
  total_data?: number;
  filters?: Record<string, string>;
  data?: DataRecord[];
  [key: string]: unknown;
}

export interface MasterDataResponse {
  success: boolean;
  api_version?: string;
  total_master?: number;
  data?: Record<string, DataRecord[]>;
  [key: string]: unknown;
}

export interface DataFilters {
  periode?: string;
  sektor_id?: string;
  produk_id?: string;
  wilayah_id?: string;
  pasar?: string;
  produk?: string;
  wilayah_pasar?: string;
}

// =====================================================
// 2. API ERROR HANDLER
// =====================================================

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status = 0, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

// =====================================================
// 3. CSRF TOKEN
// =====================================================

let cachedCsrfToken: string | null = null;
let cachedCsrfExpiresAt = 0;
const CSRF_CACHE_TTL_MS = 9 * 60 * 1000; // 9 menit (token berlaku 10 menit di worker)

function clearCsrfCache(): void {
  cachedCsrfToken = null;
  cachedCsrfExpiresAt = 0;
}

async function getCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedCsrfToken && Date.now() < cachedCsrfExpiresAt) {
    return cachedCsrfToken;
  }
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
  } catch (error) {
    throw new ApiError(
      'Tidak dapat terhubung ke server untuk mendapatkan CSRF Token.',
      0,
      error
    );
  }

  let result: any;

  try {
    result = await response.json();
  } catch {
    throw new ApiError('Respons CSRF dari server tidak valid.', response.status);
  }

  if (!response.ok || !result.success || !result.csrf_token) {
    throw new ApiError(
      result.message || 'Gagal mendapatkan CSRF Token.',
      response.status,
      result
    );
  }

  cachedCsrfToken = result.csrf_token;
  cachedCsrfExpiresAt = Date.now() + CSRF_CACHE_TTL_MS;
  return result.csrf_token;
}

// =====================================================
// 4. REQUEST HANDLER & SAFARI SESSION FALLBACK
// =====================================================

const SESSION_TOKEN_KEY = 'appbisa_session_token';
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function getStoredSessionToken(): string {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY) || window.localStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function setStoredSessionToken(token: string) {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  let response: Response;
  const storedToken = getStoredSessionToken();
  const mergedHeaders = new Headers(options.headers || {});
  if (storedToken && !mergedHeaders.has('Authorization')) {
    mergedHeaders.set('Authorization', `Bearer ${storedToken}`);
  }

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: mergedHeaders,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch (error) {
    throw new ApiError(
      'Koneksi ke server APP Bisa V2 gagal. Periksa jaringan atau konfigurasi server.',
      0,
      error
    );
  }

  let result: any;

  try {
    result = await response.json();
  } catch {
    throw new ApiError(
      'Server memberikan respons yang tidak dapat dibaca.',
      response.status
    );
  }

  if (response.status === 401) {
    setStoredSessionToken('');
    if (endpoint !== '/api/auth/login') {
      unauthorizedHandler?.();
    }
  }

  if (!response.ok || result.success === false) {
    throw new ApiError(
      result.message || `Permintaan gagal dengan HTTP ${response.status}.`,
      response.status,
      result
    );
  }

  return result as T;
}

// =====================================================
// 5. AUTHENTICATION
// =====================================================

export async function login(
  username: string,
  password: string
): Promise<AuthResponse> {
  const csrfToken = await getCsrfToken();

  const res = await request<AuthResponse>('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ username, password }),
  });
  if (res.success && res.session?.token) {
    setStoredSessionToken(res.session.token);
  }
  return res;
}

export async function getCurrentUser(): Promise<CurrentUserResponse> {
  return request<CurrentUserResponse>('/api/auth/me', {
    method: 'GET',
  });
}

export async function logout(): Promise<ApiResponse> {
  try {
    const csrfToken = await getCsrfToken();
    return await request<ApiResponse>('/api/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AppBisa-CSRF': csrfToken,
      },
      body: JSON.stringify({}),
    });
  } finally {
    setStoredSessionToken('');
  }
}

// =====================================================
// 6. MASTER DATA
// =====================================================

export async function getMasters(): Promise<MasterDataResponse> {
  return request<MasterDataResponse>('/api/data/masters');
}

// =====================================================
// 7. FUNGSI UMUM MEMBACA DATA
// =====================================================

async function getData(
  endpoint: string,
  filters: DataFilters = {}
): Promise<DataResponse> {
  const params = new URLSearchParams();

  if (filters.periode) params.set('periode', filters.periode);
  if (filters.sektor_id) params.set('sektor_id', filters.sektor_id);
  if (filters.produk_id) params.set('produk_id', filters.produk_id);
  if (filters.wilayah_id) params.set('wilayah_id', filters.wilayah_id);
  if (filters.pasar) params.set('pasar', filters.pasar);
  if (filters.produk) params.set('produk', filters.produk);
  if (filters.wilayah_pasar) params.set('wilayah_pasar', filters.wilayah_pasar);

  const query = params.toString();
  const url = query ? `${endpoint}?${query}` : endpoint;

  return request<DataResponse>(url);
}

// =====================================================
// 8. READ ENDPOINTS
// =====================================================

export async function getPenjualan(filters: DataFilters = {}): Promise<DataResponse> {
  return getData('/api/data/penjualan', filters);
}

export async function getStok(filters: DataFilters = {}): Promise<DataResponse> {
  return getData('/api/data/stok', filters);
}

export async function getKorporasi(filters: DataFilters = {}): Promise<DataResponse> {
  return getData('/api/data/korporasi', filters);
}

export async function getDistribusi(filters: DataFilters = {}): Promise<DataResponse> {
  return getData('/api/data/distribusi', filters);
}

export async function getLini1(filters: DataFilters = {}): Promise<DataResponse> {
  return getData('/api/data/lini-1', filters);
}

export async function getHargaGlobal(filters: DataFilters = {}): Promise<DataResponse> {
  return getData('/api/data/harga-global', filters);
}

export async function getInfoAI(filters: DataFilters = {}): Promise<DataResponse> {
  return getData('/api/data/info-ai', filters);
}

export async function getDataHealth(): Promise<ApiResponse> {
  return request<ApiResponse>('/api/data/health');
}

// =====================================================
// 9. ADMIN CRUD PENJUALAN
// =====================================================

export interface PenjualanInput {
  PERIODE: string;
  SEKTOR_ID: string;
  PRODUK_ID: string;
  WILAYAH_ID: string;
  JENIS_DATA: 'ALOKASI' | 'REALISASI';
  TONASE: number;
}

export async function createPenjualan(data: PenjualanInput): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/penjualan/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function updatePenjualan(
  recordId: string,
  data: PenjualanInput
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/penjualan/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId, ...data }),
  });
}

export async function deletePenjualan(recordId: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/penjualan/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId }),
  });
}

// =====================================================
// 10. ADMIN CRUD STOK
// =====================================================

export interface StokInput {
  PERIODE: string;
  SEKTOR_ID: string;
  PRODUK_ID: string;
  WILAYAH_ID: string;
  JENIS_STOK: 'AKTUAL' | 'SAFETY';
  TONASE: number;
}

export async function createStok(data: StokInput): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/stok/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function updateStok(
  recordId: string,
  data: StokInput
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/stok/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId, ...data }),
  });
}

export async function deleteStok(recordId: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/stok/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId }),
  });
}

// =====================================================
// 11. ADMIN CRUD KORPORASI
// =====================================================

export interface KorporasiInput {
  PERIODE: string;
  SEKTOR_ID: string;
  PASAR: 'DALAM NEGERI' | 'EKSPOR' | string;
  PRODUK_ID: string;
  JENIS_DATA: 'ALOKASI' | 'REALISASI' | string;
  TONASE: number;
}

export async function createKorporasi(data: KorporasiInput): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/korporasi/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function updateKorporasi(
  recordId: string,
  data: KorporasiInput
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/korporasi/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId, ...data }),
  });
}

export async function deleteKorporasi(recordId: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/korporasi/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId }),
  });
}

// =====================================================
// 12. ADMIN CRUD DISTRIBUSI
// =====================================================

export interface DistribusiInput {
  PERIODE: string;
  WILAYAH_ID: string;
  SEKTOR_ID: string;
  PRODUK_ID: string;
  KEMASAN: string;
  TRANSPORTASI: string;
  TONASE: number;
}

export async function createDistribusi(data: DistribusiInput): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/distribusi/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function updateDistribusi(
  recordId: string,
  data: DistribusiInput
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/distribusi/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId, ...data }),
  });
}

export async function deleteDistribusi(recordId: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/distribusi/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId }),
  });
}

// =====================================================
// 13. ADMIN CRUD LINI 1
// =====================================================

export interface Lini1Input {
  PERIODE: string;
  PRODUK_ID: string;
  PRODUKSI: number;
  CURAH: number;
  SUBSIDI: number;
  NON_SUBSIDI: number;
}

export async function createLini1(data: Lini1Input): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/lini-1/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function updateLini1(
  recordId: string,
  data: Lini1Input
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/lini-1/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId, ...data }),
  });
}

export async function deleteLini1(recordId: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/lini-1/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId }),
  });
}

// =====================================================
// 14. ADMIN CRUD HARGA GLOBAL
// =====================================================

export interface HargaGlobalInput {
  PERIODE: string;
  PRODUK: string;
  WILAYAH_PASAR: string;
  HARGA: number;
}

export async function createHargaGlobal(data: HargaGlobalInput): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/harga-global/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function updateHargaGlobal(
  recordId: string,
  data: HargaGlobalInput
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/harga-global/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId, ...data }),
  });
}

export async function deleteHargaGlobal(recordId: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/harga-global/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ RECORD_ID: recordId }),
  });
}

// =====================================================
// 15. ADMIN: MANAJEMEN USER & LOG AKTIVITAS
// =====================================================

export interface ManagedUser {
  id: string;
  username: string;
  display_name: string;
  role: 'ADMIN' | 'USER';
  tier?: 'EXECUTIVE' | null;
  is_super_admin?: boolean;
  allowed_tabs?: DataTabPermission[];
  is_active: number;
  last_login_at?: string | null;
  updated_at?: string | null;
}

export interface CreateUserInput {
  username: string;
  display_name: string;
  password: string;
  role: 'ADMIN' | 'USER';
  tier?: 'EXECUTIVE' | null;
  allowed_tabs?: DataTabPermission[];
}

export interface AuditLogItem {
  id: string;
  user_id: string;
  username?: string;
  display_name?: string;
  role?: string;
  action: string;
  entity: string;
  entity_id?: string | null;
  ip_address?: string;
  user_agent?: string | null;
  created_at?: string;
}

export async function getUsers(): Promise<ApiResponse<ManagedUser[]>> {
  return request<ApiResponse<ManagedUser[]>>('/api/admin/users');
}

export async function createUserAccount(data: CreateUserInput): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/users/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function toggleUserStatus(id: string, is_active: 0 | 1): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/users/toggle', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id, is_active }),
  });
}

export async function updateUserPermissions(
  id: string,
  role: 'ADMIN' | 'USER',
  allowed_tabs: DataTabPermission[],
  tier?: 'EXECUTIVE' | null
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/users/update-access', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id, role, tier: tier ?? null, allowed_tabs }),
  });
}

export async function resetUserPassword(id: string, password: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/users/reset-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id, password }),
  });
}

export async function updateUsername(
  id: string,
  username: string,
  display_name?: string
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/users/update-username', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id, username, ...(display_name ? { display_name } : {}) }),
  });
}

export async function deleteUserAccount(id: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/users/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id }),
  });
}

export async function getAuditLogs(): Promise<ApiResponse<AuditLogItem[]>> {
  return request<ApiResponse<AuditLogItem[]>>('/api/admin/audit-logs');
}

export async function clearAuditLogs(): Promise<ApiResponse> {
  return request<ApiResponse>('/api/admin/audit-logs', {
    method: 'DELETE',
  });
}
// =====================================================
// 11. CLOSING BULANAN (BATCH UPSERT & MASTER WILAYAH)
// =====================================================

export interface InfoAiInput {
  PERIODE: string;
  KATEGORI: string;
  SEKTOR_ID?: string;
  PRODUK_ID?: string;
  WILAYAH_ID?: string;
  INFORMASI: string;
}

export async function createInfoAI(data: InfoAiInput): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/info-ai/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function deleteInfoAI(infoId: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/info-ai/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ INFO_ID: infoId }),
  });
}

export async function createMasterWilayah(namaWilayah: string): Promise<ApiResponse<DataRecord>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<DataRecord>>('/api/admin/master/wilayah/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ NAMA_WILAYAH: namaWilayah }),
  });
}

export async function batchSaveClosing(
  sheet: 'PENJUALAN' | 'STOK' | 'KORPORASI' | 'DISTRIBUSI' | 'LINI_1' | 'HARGA_GLOBAL',
  items: DataRecord[]
): Promise<ApiResponse & { created_count?: number; updated_count?: number }> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse & { created_count?: number; updated_count?: number }>('/api/admin/closing/batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ sheet, items }),
  });
}

// =====================================================
// 12. PENGATURAN RE-RAYON WILAYAH
// =====================================================

export interface RegionTransitionRule {
  id: string;
  effective_month: string;
  transition_end_month?: string | null;
  outgoing_regions: string[];
  incoming_regions: string[];
  sectors?: string[];
  products?: string[];
  note?: string;
  created_by?: string;
  created_at?: string;
}

export interface CreateRegionTransitionInput {
  effective_month: string;
  transition_end_month?: string;
  outgoing_regions: string[];
  incoming_regions: string[];
  sectors?: string[];
  products?: string[];
  note?: string;
}

export async function getRegionTransitions(): Promise<ApiResponse<RegionTransitionRule[]>> {
  return request<ApiResponse<RegionTransitionRule[]>>('/api/data/region-transitions');
}

export async function createRegionTransition(
  data: CreateRegionTransitionInput
): Promise<ApiResponse<RegionTransitionRule>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<RegionTransitionRule>>('/api/admin/region-transitions/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(data),
  });
}

export async function updateRegionTransition(
  id: string,
  data: CreateRegionTransitionInput
): Promise<ApiResponse<RegionTransitionRule>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<RegionTransitionRule>>('/api/admin/region-transitions/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id, ...data }),
  });
}

export async function deleteRegionTransition(id: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/admin/region-transitions/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id }),
  });
}

// =====================================================
// 13. MIGRASI DATABASE KE CLOUDFLARE D1
// =====================================================

export interface D1SheetStatus {
  sheet: string;
  migrated: boolean;
  row_count: number;
  migrated_at: string | null;
}

export interface D1StatusResponse extends ApiResponse {
  sheets?: D1SheetStatus[];
  total_migrated_sheets?: number;
  total_sheets?: number;
}

export async function getD1MigrationStatus(): Promise<D1StatusResponse> {
  return request<D1StatusResponse>('/api/admin/d1/status');
}

export async function migrateSheetToD1(
  sheet: string
): Promise<ApiResponse & { sheet?: string; row_count?: number; migrated_at?: string }> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse & { sheet?: string; row_count?: number; migrated_at?: string }>('/api/admin/d1/migrate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ sheet }),
  });
}

// =====================================================
// 14. LOG PERCAKAPAN APP BISA INTELLIGENCE (D1)
// =====================================================

export interface AiChatLogRow {
  id: string;
  created_at: string;
  username: string;
  user_role?: string | null;
  page: string;
  active_year?: string | null;
  question: string;
  reply_json: string;
}

export async function saveAiChatLog(payload: {
  page: string;
  active_year?: string;
  question: string;
  reply: unknown;
}): Promise<ApiResponse> {
  return request<ApiResponse>('/api/ai-logs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function getAiChatLogs(): Promise<ApiResponse<AiChatLogRow[]>> {
  return request<ApiResponse<AiChatLogRow[]>>('/api/admin/ai-logs');
}

export async function clearAiChatLogs(): Promise<ApiResponse> {
  return request<ApiResponse>('/api/admin/ai-logs', {
    method: 'DELETE',
  });
}

// =====================================================
// 13. DISKUSI ADMIN (HALAMAN INFORMASI)
// =====================================================

export interface AdminDiscussionItem {
  id: number;
  parent_id: number | null;
  channel?: 'DISKUSI' | 'FEEDBACK';
  author_username: string;
  author_name: string;
  author_role: string;
  tag: string;
  status: 'OPEN' | 'RESOLVED' | string;
  message: string;
  created_at: string;
}

export async function fetchAdminDiscussions(): Promise<ApiResponse<AdminDiscussionItem[]>> {
  return request<ApiResponse<AdminDiscussionItem[]>>('/api/informasi/diskusi');
}

export async function createAdminDiscussion(payload: {
  parent_id?: number | null;
  channel?: 'DISKUSI' | 'FEEDBACK';
  sender_name?: string;
  tag?: string;
  message: string;
}): Promise<ApiResponse<AdminDiscussionItem>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<AdminDiscussionItem>>('/api/informasi/diskusi', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(payload),
  });
}

export async function updateAdminDiscussionStatus(
  id: number,
  status: 'OPEN' | 'RESOLVED'
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/informasi/diskusi/status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id, status }),
  });
}

export async function deleteAdminDiscussion(id: number): Promise<ApiResponse> {
  return request<ApiResponse>(`/api/informasi/diskusi/${id}`, {
    method: 'DELETE',
  });
}

export async function updateOwnProfile(
  display_name: string
): Promise<ApiResponse & { display_name?: string }> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse & { display_name?: string }>('/api/auth/profile', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ display_name }),
  });
}

export async function changeOwnPassword(
  current_password: string,
  new_password: string
): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>('/api/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ current_password, new_password }),
  });
}


// =====================================================
// 16. ARSIP BERKAS DOKUMEN V3 (APP BISA PROXY + D1)
// =====================================================

export interface DocumentCategory {
  id: string;
  name: string;
  created_by?: string | null;
  created_at?: string | null;
}

export interface DocumentItem {
  id: string;
  title: string;
  category: string;
  doc_number?: string;
  periode?: string;
  produk_id?: string;
  wilayah_id?: string;
  keywords?: string;
  summary_text?: string;
  extracted_text?: string;
  extract_status?: string;
  ocr_doc_ok?: number | boolean;
  extracted_chars?: number;
  extracted_at?: string;
  extract_error?: string;
  has_file?: number | boolean;
  file_name: string;
  mime_type?: string;
  size_bytes?: number;
  uploaded_by?: string;
  uploaded_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DocumentsListResponse extends ApiResponse<DocumentItem[]> {
  categories: DocumentCategory[];
}

export async function getDocuments(params?: {
  category?: string;
  q?: string;
}): Promise<DocumentsListResponse> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params?.q) qs.set('q', params.q);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<DocumentsListResponse>(`/api/documents${suffix}`);
}

export async function syncDocumentsFromDrive(): Promise<
  ApiResponse & { added?: number; scanned?: number }
> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse & { added?: number; scanned?: number }>('/api/documents/sync', {
    method: 'POST',
    headers: {
      'X-AppBisa-CSRF': csrfToken,
    },
  });
}

export async function createDocumentCategory(
  name: string
): Promise<ApiResponse<DocumentCategory>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<DocumentCategory>>('/api/documents/categories', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ name }),
  });
}

export async function uploadDocument(formData: FormData): Promise<ApiResponse<DocumentItem>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<DocumentItem>>('/api/documents/upload', {
    method: 'POST',
    headers: {
      'X-AppBisa-CSRF': csrfToken,
    },
    body: formData,
  });
}

export async function updateDocumentCategory(
  id: string,
  name: string
): Promise<ApiResponse<DocumentCategory>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<DocumentCategory>>(`/api/documents/categories/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ name }),
  });
}

export async function deleteDocumentCategory(id: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>(`/api/documents/categories/${id}`, {
    method: 'DELETE',
    headers: {
      'X-AppBisa-CSRF': csrfToken,
    },
  });
}

export async function updateDocument(payload: {
  id: string;
  title: string;
  file_name?: string;
  category: string;
  doc_number?: string;
  periode?: string;
  keywords?: string;
  summary_text?: string;
}): Promise<ApiResponse<DocumentItem>> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse<DocumentItem>>('/api/documents/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(payload),
  });
}



// DEPRECATED - jangan dipakai, pakai saveExtractChunk
export async function ocrDocumentPage(payload: {
  base64: string;
  mimeType?: string;
  pageNumber: number;
  fileName?: string;
}): Promise<{
  success: boolean;
  pageNumber: number;
  text: string;
  chars: number;
  status: string;
  error?: string;
}> {
  const csrfToken = await getCsrfToken();
  return request('/api/documents/ocr-page', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(payload),
  });
}


export interface ExtractedPagePayload {
  no_halaman: number;
  teks_bersih: string;
  metode: 'digital' | 'ocr';
  tabel: Array<Record<string, string>>;
}

export async function saveExtractChunk(payload: {
  doc_id: string;
  nama_file: string;
  tipe_dokumen: string;
  total_halaman: number;
  halaman: ExtractedPagePayload[];
  is_final: boolean;
  reset_existing?: boolean;
}): Promise<{
  success: boolean;
  message?: string;
  data?: {
    doc_id: string;
    saved_pages: number;
    pages_with_text?: number;
    total_halaman?: number;
    extracted_chars?: number;
    extract_status?: string;
    ocr_doc_ok?: boolean;
    extracted_at?: string;
  };
}> {
  const pageRange = payload.halaman.length
    ? `halaman ${payload.halaman[0].no_halaman}-${payload.halaman[payload.halaman.length - 1].no_halaman}`
    : 'chunk kosong';
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
      const csrfToken = await getCsrfToken(attempt > 0);
      const res = await fetch(`${API_BASE_URL}/api/documents/save-extract-chunk`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-AppBisa-CSRF': csrfToken,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (res.status === 403) {
        clearCsrfCache();
      }
      if ((res.status === 429 || res.status >= 500) && attempt === 0) {
        lastError = new ApiError(`HTTP ${res.status} saat menyimpan ${pageRange}`, res.status);
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new ApiError(
          data.message || `Gagal menyimpan ${pageRange} (HTTP ${res.status}).`,
          res.status,
          data,
        );
      }
      return data;
    } catch (err) {
      lastError = err;
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      const isRetryable = isTimeout || !(err instanceof ApiError) || err.status === 0 || err.status === 429 || err.status >= 500;
      if (attempt === 0 && isRetryable) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      const msg = isTimeout
        ? `Timeout 30 detik saat menyimpan ${pageRange}.`
        : err instanceof Error
          ? `Gagal menyimpan ${pageRange}: ${err.message}`
          : `Gagal menyimpan ${pageRange}.`;
      throw new ApiError(msg, err instanceof ApiError ? err.status : 0, err);
    } finally {
      clearTimeout(timeoutId);
    }
  }
  throw new ApiError(
    lastError instanceof Error ? lastError.message : `Gagal menyimpan ${pageRange}.`,
    0,
    lastError,
  );
}

// DEPRECATED - jangan dipakai, pakai saveExtractChunk
export async function saveDocumentOcrText(payload: {
  id: string;
  extracted_text: string;
  extract_status?: string;
}): Promise<{
  success: boolean;
  message?: string;
  data?: {
    id: string;
    extracted_chars: number;
    extract_status: string;
    ocr_doc_ok: boolean;
    extracted_at: string;
    extract_error?: string;
  };
}> {
  const csrfToken = await getCsrfToken();
  return request('/api/documents/save-ocr-text', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(payload),
  });
}



export interface GeminiOcrTable {
  rows: Array<Record<string, unknown> | unknown[]>;
}

export async function geminiOcrPage(payload: {
  imageBase64: string;
  mimeType?: string;
  prompt?: string;
  pageNumber?: number;
  docId?: string;
  background?: boolean;
  isKepmentan?: boolean;
  onStatus?: (msg: string) => void;
}): Promise<{
  success: boolean;
  queued?: boolean;
  model_used?: string;
  page_number: number;
  text: string;
  tables: GeminiOcrTable[];
}> {
  const pageNum = payload.pageNumber || 1;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);
    try {
      const csrfToken = await getCsrfToken(attempt > 0);
      const res = await fetch(`${API_BASE_URL}/api/gemini-ocr`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-AppBisa-CSRF': csrfToken,
        },
        body: JSON.stringify({
          imageBase64: payload.imageBase64,
          mimeType: payload.mimeType || 'image/jpeg',
          prompt: payload.prompt,
          pageNumber: pageNum,
          docId: payload.docId,
          background: payload.background,
          isKepmentan: payload.isKepmentan,
        }),
        signal: controller.signal,
      });

      if (res.status === 403) {
        clearCsrfCache();
      }

      const data = await res.json().catch(() => ({}));
      if (res.status === 429 && attempt === 0) {
        const waitSec = Number(data.retry_after_sec || 60) || 60;
        payload.onStatus?.(`Limit free tier (429) pada halaman ${pageNum}. Menunggu ${waitSec} detik lalu coba lagi...`);
        await new Promise((r) => setTimeout(r, waitSec * 1000));
        continue;
      }

      if (!res.ok || data.success === false) {
        throw new ApiError(
          data.message || `Gemini OCR gagal pada halaman ${pageNum} (HTTP ${res.status}).`,
          res.status,
          data,
        );
      }

      return data;
    } catch (err) {
      lastError = err;
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      if (isTimeout && attempt === 0) {
        payload.onStatus?.(`Timeout pada halaman ${pageNum}. Mencoba ulang...`);
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      throw new ApiError(
        err instanceof Error ? err.message : `Gemini OCR gagal pada halaman ${pageNum}.`,
        err instanceof ApiError ? err.status : 0,
        err,
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new ApiError(
    lastError instanceof Error ? lastError.message : `Gemini OCR gagal pada halaman ${pageNum}.`,
    0,
    lastError,
  );
}

export async function getDocumentExtract(id: string): Promise<{
  success: boolean;
  data?: {
    doc_id: string;
    nama_file: string;
    tipe_dokumen: string;
    total_halaman: number;
    halaman: ExtractedPagePayload[];
  };
}> {
  return request(`/api/documents/${id}/extract`);
}

export async function reprocessDocument(id: string): Promise<{
  success: boolean;
  message?: string;
  data?: {
    id: string;
    extracted_chars: number;
    extract_status: string;
    ocr_doc_ok: boolean;
    extracted_at: string;
    extract_error?: string;
  };
}> {
  const csrfToken = await getCsrfToken();
  return request('/api/documents/reprocess', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify({ id }),
  });
}

export async function deleteDocument(id: string): Promise<ApiResponse> {
  const csrfToken = await getCsrfToken();
  return request<ApiResponse>(`/api/documents/${id}`, {
    method: 'DELETE',
    headers: {
      'X-AppBisa-CSRF': csrfToken,
    },
  });
}

export function getDocumentDownloadUrl(id: string, inline = false): string {
  return `${API_BASE_URL}/api/documents/${id}/download${inline ? '?mode=inline' : ''}`;
}

export async function getBrandingSettings(): Promise<{
  success: boolean;
  owner_label: string;
  user_labels?: Record<string, string>;
}> {
  return request('/api/settings/branding', { method: 'GET' });
}

export async function updateBrandingSettings(
  owner_label?: string,
  user_labels?: Record<string, string>,
): Promise<{
  success: boolean;
  owner_label?: string;
  user_labels?: Record<string, string>;
  message?: string;
}> {
  const csrfToken = await getCsrfToken();
  const payload: Record<string, unknown> = {};
  if (owner_label !== undefined) payload.owner_label = owner_label;
  if (user_labels !== undefined) payload.user_labels = user_labels;
  return request('/api/settings/branding', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-AppBisa-CSRF': csrfToken,
    },
    body: JSON.stringify(payload),
  });
}
