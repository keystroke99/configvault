import type {
  Application,
  ComparisonResult,
  ConfigurationSnapshot,
  Health,
  Stats,
} from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the CONFIGVAULT API. Check that the backend is running.');
  }

  if (!response.ok) {
    let body: { message?: string; details?: Array<{ message: string }> } | undefined;
    try {
      body = (await response.json()) as typeof body;
    } catch {
      // Response was not JSON; fall back to the status text.
    }
    const detail = body?.details?.map((issue) => issue.message).join('; ');
    throw new ApiError(response.status, detail || body?.message || `Request failed (${response.status})`);
  }

  return (await response.json()) as T;
}

const jsonBody = (value: unknown): string => JSON.stringify(value);

export const api = {
  health: () => request<Health>('/health'),
  stats: () => request<Stats>('/api/stats'),
  applications: () => request<Application[]>('/api/applications'),
  createApplication: (input: { name: string; description?: string }) =>
    request<Application>('/api/applications', { method: 'POST', body: jsonBody(input) }),
  snapshots: () => request<ConfigurationSnapshot[]>('/api/configurations'),
  snapshot: (id: string) => request<ConfigurationSnapshot>(`/api/configurations/${encodeURIComponent(id)}`),
  createSnapshot: (input: {
    applicationId: string;
    environment: string;
    config: Record<string, unknown>;
  }) => request<ConfigurationSnapshot>('/api/configurations', { method: 'POST', body: jsonBody(input) }),
  compare: (fromId: string, toId: string) =>
    request<ComparisonResult>('/api/configurations/compare', {
      method: 'POST',
      body: jsonBody({ fromId, toId }),
    }),
};
