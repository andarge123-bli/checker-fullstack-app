export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' || method === 'HEAD' ? 3 : 1;

  let res: Response | null = null;
  let lastNetworkError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      res = await fetch(path, {
        ...options,
        headers,
      });
      lastNetworkError = null;
      break;
    } catch (err: any) {
      lastNetworkError = err;
      if (err?.name === 'AbortError' || attempt === maxAttempts) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 400));
    }
  }

  if (!res) {
    const message =
      lastNetworkError instanceof Error && lastNetworkError.message && lastNetworkError.message !== 'Failed to fetch'
        ? lastNetworkError.message
        : 'Unable to reach server. Please try again.';
    throw new ApiError(message, 0, 'NETWORK_ERROR');
  }

  if (!res.ok) {
    let payload: any = {};
    try {
      payload = await res.json();
    } catch {
      payload = {};
    }
    throw new ApiError(payload.error || `Request failed (${res.status})`, res.status, payload.code);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv')) {
    return (await res.text()) as unknown as T;
  }
  return (await res.json()) as T;
}
