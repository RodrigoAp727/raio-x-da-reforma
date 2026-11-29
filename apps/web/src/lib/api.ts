/**
 * Cliente HTTP. O access token fica só em memória; o refresh token fica num
 * cookie httpOnly que o JavaScript não lê. Ao receber 401, renova uma vez.
 */
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSessionLost: () => void = () => {};

export const setAccessToken = (t: string | null): void => {
  accessToken = t;
};
export const setSessionLostHandler = (fn: () => void): void => {
  onSessionLost = fn;
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: { field: string; message: string }[]) {
    super(message);
  }
}

let lastSession: unknown = null;

/**
 * Renova a sessão uma única vez, mesmo com várias chamadas simultâneas: o servidor
 * troca o refresh token a cada uso e trata um token reaproveitado como roubado.
 */
async function refresh(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(async (r) => {
      if (!r.ok) return false;
      lastSession = await r.json();
      accessToken = (lastSession as { accessToken: string }).accessToken;
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Recupera a sessão pelo cookie (deduplicado); devolve os dados do usuário ou null. */
export async function restoreSession<T>(): Promise<T | null> {
  return (await refresh()) ? (lastSession as T) : null;
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const res = await fetch(`/api${path}`, { ...init, headers, credentials: 'include' });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refresh()) return api<T>(path, init, false);
    onSessionLost();
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'Erro inesperado', body.details);
  return body as T;
}

export const get = <T>(path: string) => api<T>(path);
export const send = <T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) =>
  api<T>(path, { method, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });

export { refresh as tryRefresh };
