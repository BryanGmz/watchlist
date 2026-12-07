/**
 * Browser-side API client. The frontend only talks to /api — never to the DB
 * or third-party catalogs directly.
 */
import type {
  LibraryStats,
  MatchCandidate,
  Paginated,
  Title,
  TitleCard,
  TitleStatus,
} from "@/shared/domain";
import type { SourceRef, UpdateTitleInput } from "@/shared/schemas";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details: unknown,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    credentials: "same-origin",
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body?.error;
    throw new ApiError(err?.message ?? `Error ${res.status}`, res.status, err?.code ?? "unknown", err?.details);
  }
  return body as T;
}

export interface ListParams {
  status?: TitleStatus;
  q?: string;
  genres?: string[];
  kind?: string;
  format?: string;
  favorite?: boolean;
  needsReview?: boolean;
  sort: string;
  page?: number;
  limit?: number;
}

function toQuery(p: ListParams): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    if (Array.isArray(v)) {
      if (v.length) sp.set(k, v.join(","));
    } else sp.set(k, String(v));
  }
  return sp.toString();
}

export interface TitleDetail {
  title: Title;
  franchise: TitleCard[];
}

export interface BatchResult {
  processed: number;
  remaining: number;
  retryAfterMs: number | null;
  done: boolean;
  items: { id: string; input: string; status: string; title: string; confidence: number | null }[];
}

export type VerifyState = "ok" | "review" | "not_found" | "unprocessed" | "merged" | "missing";

export interface VerifyReport {
  lines: number;
  counts: Record<VerifyState, number>;
  items: {
    seedKey: string;
    rawInput: string;
    list: "watched" | "pending";
    state: VerifyState;
    titleId: string | null;
    titleDisplay: string | null;
  }[];
}

export const api = {
  list: (p: ListParams) => request<Paginated<TitleCard>>(`/api/titles?${toQuery(p)}`),
  detail: (id: string) => request<TitleDetail>(`/api/titles/${id}`),
  update: (id: string, patch: UpdateTitleInput) =>
    request<Title>(`/api/titles/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  remove: (id: string) => request<void>(`/api/titles/${id}`, { method: "DELETE" }),
  createFromRef: (ref: SourceRef & { status: TitleStatus }) =>
    request<Title>(`/api/titles`, { method: "POST", body: JSON.stringify(ref) }),
  createFromQuery: (query: string, status: TitleStatus) =>
    request<Title>(`/api/titles`, { method: "POST", body: JSON.stringify({ query, status }) }),
  search: (q: string, scope: "all" | "anime" | "other") =>
    request<MatchCandidate[]>(`/api/search?${new URLSearchParams({ q, scope })}`),
  candidates: (id: string, q?: string) =>
    request<MatchCandidate[]>(`/api/titles/${id}/match${q ? `?${new URLSearchParams({ q })}` : ""}`),
  setMatch: (id: string, ref: SourceRef) =>
    request<{ title: Title; mergedInto: string | null }>(`/api/titles/${id}/match`, {
      method: "POST",
      body: JSON.stringify(ref),
    }),
  stats: () => request<LibraryStats>(`/api/stats`),
  session: () => request<{ isAdmin: boolean; authConfigured: boolean }>(`/api/auth/session`),
  login: (password: string) => request<{ isAdmin: boolean }>(`/api/auth/login`, { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => request<{ isAdmin: boolean }>(`/api/auth/logout`, { method: "POST" }),
  importSeed: () => request<{ inserted: number; total: number }>(`/api/import/seed`, { method: "POST" }),
  importRun: (batchSize: number) =>
    request<BatchResult>(`/api/import/run`, { method: "POST", body: JSON.stringify({ batchSize }) }),
  importVerify: () => request<VerifyReport>(`/api/import/verify`),
  importRestore: (seedKeys: string[]) =>
    request<{ restored: number }>(`/api/import/restore`, { method: "POST", body: JSON.stringify({ seedKeys }) }),
  importRequeue: (statuses: ("not_found" | "needs_review" | "matched")[]) =>
    request<{ requeued: number }>(`/api/import/requeue`, { method: "POST", body: JSON.stringify({ statuses }) }),
};
