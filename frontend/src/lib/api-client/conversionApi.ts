import type {
  ConversionAccepted,
  ConversionStatusResponse,
  ConversionWarningsResponse,
  CreateConversionFormFields,
  ErrorResponse,
  PreviewResponse,
} from '../../../../shared/types/conversion';

const DEFAULT_BASE_URL = 'http://localhost:3000';
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface ConversionApiClientOptions {
  baseUrl?: string;
  fetchImpl?: FetchLike;
  sessionId?: string;
}

export class ConversionApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly apiMessage: string;
  readonly body: unknown;

  constructor(
    message: string,
    init: { status: number; code: string; apiMessage: string; body: unknown }
  ) {
    super(message);
    this.name = 'ConversionApiClientError';
    this.status = init.status;
    this.code = init.code;
    this.apiMessage = init.apiMessage;
    this.body = init.body;
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isErrorResponse(value: unknown): value is ErrorResponse {
  if (!isRecord(value)) return false;
  const err = value.error;
  if (!isRecord(err)) return false;
  return typeof err.code === 'string' && typeof err.message === 'string';
}

export async function normalizeApiError(response: Response): Promise<ConversionApiClientError> {
  const status = response.status;
  let code = `http_${status}`;
  let apiMessage = response.statusText || 'Request failed';
  let body: unknown = undefined;

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      const parsed: unknown = await response.json();
      body = parsed;
      if (isErrorResponse(parsed)) {
        code = parsed.error.code;
        apiMessage = parsed.error.message;
      }
    } catch {
      body = undefined;
    }
  } else {
    try {
      body = await response.text();
    } catch {
      body = undefined;
    }
  }

  const message = `${code}: ${apiMessage}`;
  return new ConversionApiClientError(message, { status, code, apiMessage, body });
}

export class ConversionApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private sessionId: string | null;

  constructor(options: ConversionApiClientOptions = {}) {
    this.baseUrl = trimTrailingSlash(options.baseUrl ?? DEFAULT_BASE_URL);
    const providedFetch = options.fetchImpl;
    const nativeFetch = globalThis.fetch;
    if (providedFetch && providedFetch !== nativeFetch) {
      this.fetchImpl = (input, init) => providedFetch(input, init);
    } else if (nativeFetch) {
      // Preserve Window/Worker receiver to avoid "Illegal invocation" in browsers.
      this.fetchImpl = (input, init) => nativeFetch.call(globalThis, input, init);
    } else if (providedFetch) {
      this.fetchImpl = (input, init) => providedFetch(input, init);
    } else {
      throw new Error('Fetch API is not available in this runtime');
    }
    this.sessionId = options.sessionId ?? null;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  setSessionId(sessionId: string | null): void {
    this.sessionId = sessionId;
  }

  private url(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  private captureSessionId(response: Response): void {
    const sessionId = response.headers.get('x-session-id');
    if (sessionId && sessionId.length > 0) {
      this.sessionId = sessionId;
    }
  }

  private withSessionHeaders(init: RequestInit = {}): RequestInit {
    const headers = new Headers(init.headers);
    if (this.sessionId) {
      headers.set('X-Session-Id', this.sessionId);
    }
    return { ...init, headers };
  }

  private async parseJson<T>(response: Response): Promise<T> {
    this.captureSessionId(response);
    if (!response.ok) {
      throw await normalizeApiError(response);
    }
    return (await response.json()) as T;
  }

  async createConversion(fields: CreateConversionFormFields): Promise<ConversionAccepted> {
    const form = new FormData();
    form.append('file', fields.file);
    if (fields.strictFidelity !== undefined) {
      form.append('strictFidelity', String(fields.strictFidelity));
    }
    if (fields.generatePreview !== undefined) {
      form.append('generatePreview', String(fields.generatePreview));
    }
    if (fields.diagramTheme !== undefined) {
      form.append('diagramTheme', fields.diagramTheme);
    }

    const response = await this.fetchImpl(
      this.url('/api/v1/conversions'),
      this.withSessionHeaders({
        method: 'POST',
        body: form,
      })
    );

    return this.parseJson<ConversionAccepted>(response);
  }

  async getConversion(conversionId: string): Promise<ConversionStatusResponse> {
    const response = await this.fetchImpl(
      this.url(`/api/v1/conversions/${encodeURIComponent(conversionId)}`),
      this.withSessionHeaders({ method: 'GET' })
    );
    return this.parseJson<ConversionStatusResponse>(response);
  }

  async cancelConversion(conversionId: string): Promise<ConversionStatusResponse> {
    const response = await this.fetchImpl(
      this.url(`/api/v1/conversions/${encodeURIComponent(conversionId)}`),
      this.withSessionHeaders({ method: 'DELETE' })
    );
    return this.parseJson<ConversionStatusResponse>(response);
  }

  async retryConversion(conversionId: string): Promise<ConversionAccepted> {
    const response = await this.fetchImpl(
      this.url(`/api/v1/conversions/${encodeURIComponent(conversionId)}/retry`),
      this.withSessionHeaders({ method: 'POST' })
    );
    return this.parseJson<ConversionAccepted>(response);
  }

  async getPreview(conversionId: string): Promise<PreviewResponse> {
    const response = await this.fetchImpl(
      this.url(`/api/v1/conversions/${encodeURIComponent(conversionId)}/preview`),
      this.withSessionHeaders({ method: 'GET' })
    );
    return this.parseJson<PreviewResponse>(response);
  }

  async listWarnings(conversionId: string): Promise<ConversionWarningsResponse> {
    const response = await this.fetchImpl(
      this.url(`/api/v1/conversions/${encodeURIComponent(conversionId)}/warnings`),
      this.withSessionHeaders({ method: 'GET' })
    );
    return this.parseJson<ConversionWarningsResponse>(response);
  }

  async downloadDocx(conversionId: string): Promise<Blob> {
    const response = await this.fetchImpl(
      this.url(`/api/v1/conversions/${encodeURIComponent(conversionId)}/download`),
      this.withSessionHeaders({ method: 'GET' })
    );

    this.captureSessionId(response);
    if (!response.ok) {
      throw await normalizeApiError(response);
    }

    return response.blob();
  }
}
