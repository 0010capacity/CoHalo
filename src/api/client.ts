import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/lib/utils";

// Re-export for backward compatibility
export { isTauri };

const BASE = "/api";

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

async function fetchRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers ?? undefined);
  const body = init?.body;
  if (!(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${BASE}${path}`, {
    headers,
    credentials: "include",
    ...init,
  });
  if (!res.ok) {
    const errorBody = await res.json().catch(() => null);
    throw new ApiError(
      (errorBody as { error?: string } | null)?.error ?? `Request failed: ${res.status}`,
      res.status,
      errorBody,
    );
  }
  return res.json();
}

async function tauriRequest<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    const message =
      typeof error === "string"
        ? error
        : error instanceof Error
          ? error.message
          : (error as { message?: string })?.message ?? String(error);
    throw new ApiError(message, 500, error);
  }
}

// Unified API that uses Tauri invoke when available, otherwise falls back to fetch
async function request<T>(
  path: string,
  init?: RequestInit,
  tauriCommand?: string,
  tauriArgs?: Record<string, unknown>,
): Promise<T> {
  if (isTauri() && tauriCommand) {
    return tauriRequest<T>(tauriCommand, tauriArgs);
  }
  return fetchRequest<T>(path, init);
}

export const api = {
  get: <T>(path: string, tauriCommand?: string, tauriArgs?: Record<string, unknown>) =>
    request<T>(path, undefined, tauriCommand, tauriArgs),
  post: <T>(path: string, body: unknown, tauriCommand?: string, tauriArgs?: Record<string, unknown>) =>
    request<T>(
      path,
      { method: "POST", body: JSON.stringify(body) },
      tauriCommand,
      tauriArgs ?? { input: body },
    ),
  postForm: <T>(path: string, body: FormData) =>
    request<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body: unknown, tauriCommand?: string, tauriArgs?: Record<string, unknown>) =>
    request<T>(
      path,
      { method: "PATCH", body: JSON.stringify(body) },
      tauriCommand,
      tauriArgs ?? { input: body },
    ),
  delete: <T>(path: string, tauriCommand?: string, tauriArgs?: Record<string, unknown>) =>
    request<T>(path, { method: "DELETE" }, tauriCommand, tauriArgs),
};
