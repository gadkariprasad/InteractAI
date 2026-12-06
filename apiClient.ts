const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '/api').replace(
  /\/$/,
  '',
);

const DEMO_TOKEN_STORAGE_KEY = 'interactai_demo_token';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let activeAccessTokenProvider: () => Promise<string | null> = async () =>
  localStorage.getItem(DEMO_TOKEN_STORAGE_KEY);

export function setAccessTokenProvider(fn: () => Promise<string | null>): void {
  activeAccessTokenProvider = fn;
}

export function getStoredDemoToken(): string | null {
  return localStorage.getItem(DEMO_TOKEN_STORAGE_KEY);
}

export function setStoredDemoToken(token: string | null): void {
  if (token) {
    localStorage.setItem(DEMO_TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(DEMO_TOKEN_STORAGE_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  if (requireAuth) {
    const token = await activeAccessTokenProvider();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = { error: text };
    }
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof json.error === 'string' ? json.error : `Request failed (${response.status})`,
      typeof json.code === 'string' ? json.code : undefined,
    );
  }

  return json as T;
}
