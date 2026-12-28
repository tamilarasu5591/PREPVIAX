import { auth } from './firebaseClient';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken(forceRefresh);
  return { Authorization: `Bearer ${token}` };
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST';
    body?: unknown;
    formData?: FormData;
    signal?: AbortSignal;
    requireToken?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, formData, signal, requireToken = true } = options;
  const headers: Record<string, string> = {};

  if (requireToken) {
    const authHeaders = await getAuthHeaders();
    if (!authHeaders.Authorization) {
      throw new ApiError('Please sign in to access this protected feature.', 401);
    }
    Object.assign(headers, authHeaders);
  }

  let fetchBody: BodyInit | undefined;
  if (formData) {
    fetchBody = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(body);
  }

  const res = await fetch(url, {
    method,
    headers,
    body: fetchBody,
    signal,
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status}).`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

function isNetworkFetchError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError') return false;
  return (
    err instanceof TypeError ||
    /failed to fetch|network\s?error|load failed|body stream|terminated/i.test(err.message)
  );
}

async function fallbackNovaChat(
  payload: {
    message: string;
    history?: ChatHistoryTurn[];
    mode?: 'fast' | 'deep';
    context?: Record<string, unknown>;
  },
  authHeaders: Record<string, string>,
  onDelta: (chunk: string) => void,
  signal: AbortSignal
): Promise<void> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(payload),
    signal,
  });

  let data: { reply?: string; error?: string } | null = null;
  try {
    data = (await res.json()) as { reply?: string; error?: string };
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (res.status === 404) {
      throw new ApiError(
        'PrepViax AI backend endpoint (/api/ai/chat) is not available on this host (404). Deploy the full-stack server (for example via AI Studio Publish, Render, Railway, or Cloud Run) instead of a static-only host.',
        404
      );
    }
    throw new ApiError(data?.error || `Request failed (${res.status}).`, res.status);
  }
  const reply = (data?.reply || '').trim();
  if (!reply) {
    throw new Error('PrepViax AI returned an empty response. Please try again.');
  }
  onDelta(reply);
}

export async function streamNovaChat(
  payload: {
    message: string;
    history?: ChatHistoryTurn[];
    mode?: 'fast' | 'deep';
    context?: Record<string, unknown>;
  },
  onDelta: (chunk: string) => void,
  signal: AbortSignal
): Promise<void> {
  let authHeaders = await getAuthHeaders(false);
  if (!authHeaders.Authorization) {
    throw new ApiError('Sign in to chat with PrepViax AI.', 401);
  }

  let receivedAnyDelta = false;
  const wrappedDelta = (chunk: string) => {
    if (chunk) {
      receivedAnyDelta = true;
      onDelta(chunk);
    }
  };

  const runStream = async (headers: Record<string, string>): Promise<Response> =>
    fetch('/api/ai/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...headers,
      },
      body: JSON.stringify(payload),
      signal,
    });

  let res: Response;
  try {
    res = await runStream(authHeaders);
    if (res.status === 401 && auth.currentUser) {
      authHeaders = await getAuthHeaders(true);
      res = await runStream(authHeaders);
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    if (isNetworkFetchError(err)) {
      try {
        await fallbackNovaChat(payload, authHeaders, wrappedDelta, signal);
        return;
      } catch (fbErr) {
        if (fbErr instanceof Error && fbErr.name === 'AbortError') throw fbErr;
        if (isNetworkFetchError(fbErr)) {
          throw new Error('Could not reach PrepViax AI right now. Please check your connection and try again.');
        }
        throw fbErr;
      }
    }
    throw err;
  }

  if (res.status === 404 || res.status === 405 || res.status === 501) {
    await fallbackNovaChat(payload, authHeaders, wrappedDelta, signal);
    return;
  }

  if (!res.ok || !res.body) {
    let msg = `Stream failed (${res.status}).`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) msg = errData.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;
      let parsed: { delta?: string; done?: boolean; error?: string };
      try {
        parsed = JSON.parse(raw) as { delta?: string; done?: boolean; error?: string };
      } catch {
        continue;
      }
      if (parsed.error) throw new Error(parsed.error);
      if (parsed.delta) wrappedDelta(parsed.delta);
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || '';
      for (const part of parts) {
        processBlock(part);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      processBlock(buffer);
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    if (!receivedAnyDelta && isNetworkFetchError(err)) {
      await fallbackNovaChat(payload, authHeaders, wrappedDelta, signal);
      return;
    }
    throw err;
  }

  if (!receivedAnyDelta && !signal.aborted) {
    try {
      await fallbackNovaChat(payload, authHeaders, wrappedDelta, signal);
    } catch (fbErr) {
      if (fbErr instanceof Error && fbErr.name === 'AbortError') throw fbErr;
      if (isNetworkFetchError(fbErr)) {
        throw new Error('Could not reach PrepViax AI right now. Please check your connection and try again.');
      }
      throw fbErr;
    }
  }
}
