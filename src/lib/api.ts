import { getSupabaseClient } from "@/lib/supabase";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api";

let cachedAccessToken: string | null | undefined = undefined;
let authListenerBound = false;
let refreshInFlight: Promise<string | null> | null = null;

export function setApiAccessToken(token: string | null) {
  cachedAccessToken = token;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function bindSupabaseTokenListener() {
  if (authListenerBound || typeof window === "undefined") return;
  try {
    authListenerBound = true;
    const supabase = getSupabaseClient();
    supabase.auth.onAuthStateChange((_event, session) => {
      cachedAccessToken = session?.access_token ?? null;
    });
  } catch {
    authListenerBound = false;
  }
}

async function getAuthHeaders(): Promise<{
  headers: Record<string, string>;
  token: string | null;
}> {
  if (typeof window === "undefined") return { headers: {}, token: null };
  bindSupabaseTokenListener();
  if (cachedAccessToken !== undefined) {
    return cachedAccessToken
      ? {
          headers: { Authorization: `Bearer ${cachedAccessToken}` },
          token: cachedAccessToken,
        }
      : { headers: {}, token: null };
  }
  try {
    const supabase = getSupabaseClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    cachedAccessToken = session?.access_token ?? null;
    if (cachedAccessToken) {
      return {
        headers: { Authorization: `Bearer ${cachedAccessToken}` },
        token: cachedAccessToken,
      };
    }
  } catch {
    // Ignore when Supabase client env is absent
  }
  return { headers: {}, token: null };
}

async function refreshAccessTokenSingleFlight(
  staleToken: string | null
): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const supabase = getSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token && session.access_token !== staleToken) {
        cachedAccessToken = session.access_token;
        return session.access_token;
      }

      if (session) {
        const { data: refreshed, error } = await supabase.auth.refreshSession();
        if (!error && refreshed.session?.access_token) {
          cachedAccessToken = refreshed.session.access_token;
          return refreshed.session.access_token;
        }
      }

      cachedAccessToken = null;
      return null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function parseApiError(
  res: Response,
  fallbackMessage: string,
  defaultCode: string
): Promise<ApiError> {
  const raw = await res.text().catch(() => "");
  let message = res.statusText || fallbackMessage;
  let code = defaultCode;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        code?: string;
        issues?: Array<{ path?: string; message?: string }>;
      };
      if (parsed.issues?.length) {
        const details = parsed.issues
          .map((issue) =>
            issue.path ? `${issue.path}: ${issue.message}` : issue.message
          )
          .filter(Boolean)
          .join("; ");
        message = details || parsed.error || message;
      } else if (parsed.error) {
        message = parsed.error;
      }
      if (parsed.code) code = parsed.code;
    } catch {
      message = raw;
    }
  }
  return new ApiError(res.status, message, code);
}

async function executeFetchWithAuthRetry(
  makeFetch: (authHeaders: Record<string, string>) => Promise<Response>,
  fallbackMessage: string,
  defaultCode: string
): Promise<Response> {
  const { headers: authHeaders, token: sentToken } = await getAuthHeaders();
  let res = await makeFetch(authHeaders);

  // Only recover once on 401 for requests that actually carried an auth token.
  // Never retry 403 authorization failures or loop infinitely.
  if (res.status === 401 && sentToken) {
    const freshToken = await refreshAccessTokenSingleFlight(sentToken);
    if (freshToken && freshToken !== sentToken) {
      res = await makeFetch({ Authorization: `Bearer ${freshToken}` });
    }
  }

  if (!res.ok) {
    throw await parseApiError(res, fallbackMessage, defaultCode);
  }
  return res;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await executeFetchWithAuthRetry(
    (authHeaders) =>
      fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
          ...(init?.headers ?? {}),
        },
      }),
    "Request failed",
    "API_ERROR"
  );
  return res.json() as Promise<T>;
}

export interface UploadedImageResult {
  url: string;
  publicId: string;
  width: number;
  height: number;
}

export async function uploadImageToCloudinary(
  file: File,
  folder:
    | "giftlk/products"
    | "giftlk/stories"
    | "giftlk/avatars" = "giftlk/products"
): Promise<UploadedImageResult> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);

  const res = await executeFetchWithAuthRetry(
    (authHeaders) =>
      fetch(`${API_BASE}/upload/image`, {
        method: "POST",
        headers: authHeaders,
        body: formData,
      }),
    "Upload failed",
    "UPLOAD_ERROR"
  );

  return res.json() as Promise<UploadedImageResult>;
}

export const api = {
  get: <T>(path: string, options?: { signal?: AbortSignal }) =>
    request<T>(path, { method: "GET", signal: options?.signal }),
  post: <T>(path: string, data: unknown, options?: { signal?: AbortSignal }) =>
    request<T>(path, {
      method: "POST",
      body: JSON.stringify(data),
      signal: options?.signal,
    }),
  patch: <T>(path: string, data: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(data) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
