import { handleStaticFallback } from './staticFallback';

let activeAuthToken: string | null = null;

export function setApiToken(token: string | null): void {
  activeAuthToken = token;
}

export function getApiToken(): string | null {
  return activeAuthToken;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summaryBuckets?: Array<{
    label: string;
    totalWastewaterM3: number;
    totalSludgeKg: number;
    avgMoisturePct: number;
    calculatedRateKgPerM3: number | null;
  }>;
}

function isStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('github.io') || window.location.protocol === 'file:';
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const headers = new Headers(options.headers || {});
  if (activeAuthToken) {
    headers.set('Authorization', `Bearer ${activeAuthToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (isStaticHost()) {
    return handleStaticFallback<T>(path, options);
  }

  try {
    const res = await fetch(path, { ...options, headers });
    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    // Static file servers (GitHub Pages, Vite preview, SPA 200/404/405 HTML fallbacks) return non-JSON on /api/*
    if (!isJson) {
      if (res.status === 404 || res.status === 405 || res.ok) {
        return handleStaticFallback<T>(path, options);
      }
      throw new Error(`Request failed with status ${res.status}`);
    }

    const json = (await res.json().catch(() => ({}))) as ApiResponse<T>;
    if (!res.ok || json.success === false || !('data' in json)) {
      throw new Error(json.message || `Request failed with status ${res.status}`);
    }
    return json;
  } catch (err) {
    if (err instanceof TypeError) {
      return handleStaticFallback<T>(path, options);
    }
    throw err;
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),

  async downloadFile(url: string, fallbackFilename: string): Promise<void> {
    if (isStaticHost()) {
      throw new Error('File export requires the Node/Express server backend.');
    }
    const headers = new Headers();
    if (activeAuthToken) {
      headers.set('Authorization', `Bearer ${activeAuthToken}`);
    }
    const res = await fetch(url, { headers });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || ct.includes('text/html')) {
      throw new Error('File download is unavailable on static hosting without the backend server.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match ? match[1] : fallbackFilename;

    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  },
};
