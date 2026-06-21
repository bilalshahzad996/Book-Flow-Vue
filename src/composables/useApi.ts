// HTTP client composable — wraps fetch with auth headers and error handling.
// No backend is connected in the current configuration; this composable is
// kept for when a backend is wired up.

async function request<T>(
  method: string,
  path:   string,
  body?:  unknown,
): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers:     { 'Content-Type': 'application/json' },
    body:        body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return undefined as T;

  const json = await res.json().catch(() => ({ message: res.statusText })) as {
    message?: string; errors?: string[];
  };

  if (!res.ok) {
    throw new ApiError(json.message ?? 'Request failed', res.status, json.errors);
  }

  return json as T;
}

export class ApiError extends Error {
  constructor(
    message:            string,
    public statusCode:  number,
    public errors:      string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function useApi() {
  return {
    get:    <T>(path: string)                => request<T>('GET',    path),
    post:   <T>(path: string, body: unknown) => request<T>('POST',   path, body),
    put:    <T>(path: string, body: unknown) => request<T>('PUT',    path, body),
    delete: <T>(path: string)               => request<T>('DELETE', path),
    patch:  <T>(path: string, body: unknown) => request<T>('PATCH',  path, body),
  };
}
