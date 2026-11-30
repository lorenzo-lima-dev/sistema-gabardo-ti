const API_BASE_URL = (() => {
  const configured = import.meta.env.VITE_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const protocol = window.location.protocol === "https:" ? "https:" : "http:";
  return `${protocol}//192.168.0.208:8095/api`;
})();

const AUTH_STORAGE_KEY = "sistema_ti_session";

export type ApiSession = {
  access_token: string;
  token_type: string;
  expires_at: string;
  user?: {
    id: string;
    email: string;
    nome: string;
    cargo: string | null;
    online: boolean;
  };
};

export function getStoredSession(): ApiSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as ApiSession;
    if (!session.access_token || Date.parse(session.expires_at) <= Date.now()) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export function storeSession(session: ApiSession | null) {
  if (session) localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  else localStorage.removeItem(AUTH_STORAGE_KEY);
}

type ApiRequestOptions = RequestInit & {
  auth?: boolean;
  timeoutMs?: number;
};

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { auth = true, timeoutMs = 15000, headers: inputHeaders, body, signal, ...requestOptions } = options;
  const headers = new Headers(inputHeaders);
  if (body !== undefined && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (auth) {
    const session = getStoredSession();
    if (session) headers.set("Authorization", `Bearer ${session.access_token}`);
  }

  const controller = new AbortController();
  const cancelarExterno = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", cancelarExterno, { once: true });
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      ...requestOptions,
      headers,
      body,
      signal: controller.signal,
    });

    if (response.status === 204) return undefined as T;
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof result?.detail === "string" ? result.detail : `Falha na API (${response.status}).`;
      throw new Error(detail);
    }
    return result as T;
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", cancelarExterno);
  }
}

export function apiBaseUrl() {
  return API_BASE_URL;
}
