/**
 * Browser-side API client. The frontend only talks to /api — never to the DB
 * or third-party catalogs directly.
 */
import type {
  LibraryStats,
  MatchCandidate,
  Paginated,
  Profile,
  SessionInfo,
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
  /** Public username; empty = your own list. */
  user?: string;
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
  isOwner: boolean;
}

export type ImportList = "watched" | "pending" | "watching";

export interface ImportPreview {
  lines: number;
  sample: { raw: string; title: string; status: TitleStatus; notes: string | null }[];
}

export interface ImportSummary {
  id: string;
  label: string;
  lineCount: number;
  createdAt: string;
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
    importKey: string;
    rawInput: string;
    list: TitleStatus;
    state: VerifyState;
    titleId: string | null;
    titleDisplay: string | null;
  }[];
}

const userQs = (user?: string) => (user ? `?${new URLSearchParams({ user })}` : "");

export const api = {
  // library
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
  stats: (user?: string) => request<LibraryStats>(`/api/stats${userQs(user)}`),

  // accounts
  session: () => request<SessionInfo>(`/api/auth/session`),
  signIn: (email: string, password: string) =>
    request<{ profile: Profile }>(`/api/auth/signin`, { method: "POST", body: JSON.stringify({ email, password }) }),
  signUp: (email: string, password: string, username: string) =>
    request<{ needsConfirmation: boolean }>(`/api/auth/signup`, {
      method: "POST",
      body: JSON.stringify({ email, password, username }),
    }),
  google: () => request<{ url: string }>(`/api/auth/google`, { method: "POST" }),
  logout: () => request<{ ok: boolean }>(`/api/auth/logout`, { method: "POST" }),
  updateMe: (patch: { username?: string; displayName?: string | null; isPublic?: boolean }) =>
    request<Profile>(`/api/me`, { method: "PATCH", body: JSON.stringify(patch) }),
  profile: (username: string) =>
    request<{ profile: Profile; isOwner: boolean }>(`/api/profiles/${encodeURIComponent(username)}`),

  // imports (always your own)
  importPreview: (text: string, list: ImportList) =>
    request<ImportPreview>(`/api/import`, { method: "POST", body: JSON.stringify({ text, list, dryRun: true }) }),
  importCreate: (text: string, list: ImportList, label?: string) =>
    request<{ lines: number; newEntries: number; alreadyImported: number }>(`/api/import`, {
      method: "POST",
      body: JSON.stringify({ text, list, label }),
    }),
  importHistory: () => request<ImportSummary[]>(`/api/import`),
  importRun: (batchSize: number) =>
    request<BatchResult>(`/api/import/run`, { method: "POST", body: JSON.stringify({ batchSize }) }),
  importVerify: () => request<VerifyReport>(`/api/import/verify`),
  importRestore: (importKeys: string[]) =>
    request<{ restored: number }>(`/api/import/restore`, { method: "POST", body: JSON.stringify({ importKeys }) }),
  importRequeue: (statuses: ("not_found" | "needs_review" | "matched")[]) =>
    request<{ requeued: number }>(`/api/import/requeue`, { method: "POST", body: JSON.stringify({ statuses }) }),
  claimLegacy: () => request<{ entries: number; lines: number }>(`/api/import/legacy`, { method: "POST" }),
};
