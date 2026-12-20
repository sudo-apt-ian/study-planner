import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  type ApiErrorResponse,
} from '@study-planner/shared';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

function readCookie(name: string): string | undefined {
  const entry = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!entry) return undefined;
  return decodeURIComponent(entry.slice(name.length + 1));
}

async function getCsrfToken(): Promise<string> {
  const existing = readCookie(CSRF_COOKIE_NAME);
  if (existing) return existing;

  const response = await fetch(`${API_BASE}/auth/csrf`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new ApiClientError(
      response.status,
      'CSRF_FETCH_FAILED',
      'Could not initialize a CSRF token',
    );
  }

  const payload = (await response.json()) as { csrfToken?: string };
  if (!payload.csrfToken) {
    throw new ApiClientError(
      response.status,
      'CSRF_FETCH_FAILED',
      'CSRF token was missing from the response',
    );
  }
  return payload.csrfToken;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const headers = new Headers(init?.headers);

  if (!SAFE_METHODS.has(method)) {
    headers.set('Content-Type', 'application/json');
    headers.set(CSRF_HEADER_NAME, await getCsrfToken());
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (!response.ok) {
    let payload: ApiErrorResponse | undefined;
    try {
      payload = (await response.json()) as ApiErrorResponse;
    } catch {
      // Non-JSON error body
    }

    throw new ApiClientError(
      response.status,
      payload?.error.code ?? 'HTTP_ERROR',
      payload?.error.message ?? response.statusText,
      payload?.error.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
