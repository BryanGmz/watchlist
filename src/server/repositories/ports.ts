/**
 * Persistence ports. Services depend only on these interfaces.
 * Implementations: ./supabase/* (production) and ./memory/* (dev & tests).
 */
import type {
  LibraryStats,
  MatchCandidate,
  MatchStatus,
  MediaFormat,
  MediaMetadata,
  MergedInput,
  MetadataSource,
  Paginated,
  Profile,
  Title,
  TitleCard,
  TitleFilters,
  TitleStatus,
} from "../../shared/domain";

// ---- entries (a user's list) -------------------------------------------------

export interface EntryFields {
  mediaId: string | null;
  status: TitleStatus;
  label: string;
  titleOverride: string | null;
  rawInput: string | null;
  importKey: string | null;
  searchQueries: string[];
  formatHint: MediaFormat | null;
  yearHint: number | null;
  matchStatus: MatchStatus;
  matchConfidence: number | null;
  matchCandidates: MatchCandidate[];
  mergedInputs: MergedInput[];
  legacyRating: number | null;
  legacyVotes: number | null;
  personalRating: number | null;
  favorite: boolean;
  notes: string | null;
  progress: number | null;
  finishedAt: string | null;
  sortOrder: number | null;
}

export type EntryInsert = Partial<EntryFields> & { userId: string; label: string };
export type EntryPatch = Partial<EntryFields>;

export interface ImportRef {
  id: string;
  importKey: string | null;
  mergedKeys: string[];
  titleDisplay: string;
  status: TitleStatus;
  matchStatus: MatchStatus;
}

export interface EntryRepository {
  list(userId: string, filters: TitleFilters): Promise<Paginated<TitleCard>>;
  get(id: string): Promise<Title | null>;
  findByMedia(userId: string, mediaId: string): Promise<Title | null>;
  findByFranchise(userId: string, franchiseKey: string): Promise<TitleCard[]>;
  create(input: EntryInsert): Promise<Title>;
  update(id: string, patch: EntryPatch): Promise<Title>;
  delete(id: string): Promise<void>;
  /** Inserts entries whose importKey the user doesn't have yet. */
  insertMany(inputs: EntryInsert[]): Promise<number>;
  nextUnprocessed(userId: string, limit: number): Promise<Title[]>;
  requeue(userId: string, from: MatchStatus[]): Promise<number>;
  count(userId: string): Promise<number>;
  stats(userId: string): Promise<LibraryStats>;
  importRefs(userId: string): Promise<ImportRef[]>;
}

// ---- media (shared catalog) --------------------------------------------------

export interface FranchiseNode {
  id: string;
  externalId: string;
  relatedExternalIds: string[];
  franchiseKey: string | null;
}

export interface MediaRepository {
  /** Insert or refresh a catalog row by (source, externalId). Returns its id. */
  upsert(meta: MediaMetadata, display: { title: string; secondary: string | null }): Promise<string>;
  /** Bulk version; returns ids keyed by `${source}:${externalId}`. */
  upsertMany(items: { meta: MediaMetadata; display: { title: string; secondary: string | null } }[]): Promise<Map<string, string>>;
  findIdByExternal(source: MetadataSource, externalId: string): Promise<string | null>;
  franchiseNodes(): Promise<FranchiseNode[]>;
  setFranchiseKeys(updates: { id: string; franchiseKey: string | null }[]): Promise<void>;
}

// ---- profiles ------------------------------------------------------------------

export interface ProfileRepository {
  get(id: string): Promise<Profile | null>;
  getByUsername(username: string): Promise<Profile | null>;
  create(profile: Profile): Promise<Profile>;
  update(id: string, patch: Partial<Omit<Profile, "id">>): Promise<Profile>;
}

// ---- imports -------------------------------------------------------------------

export interface ImportLine {
  importKey: string;
  list: TitleStatus;
  rawInput: string;
  /** The parsed line, enough to recreate its entry ("Restaurar"). */
  payload: Record<string, unknown>;
  sortOrder: number | null;
}

export interface ImportSummary {
  id: string;
  label: string;
  lineCount: number;
  createdAt: string;
}

export interface ImportRepository {
  create(userId: string, label: string, lines: ImportLine[]): Promise<{ id: string; inserted: number }>;
  lines(userId: string): Promise<ImportLine[]>;
  list(userId: string): Promise<ImportSummary[]>;
}

// ---- legacy single-user table --------------------------------------------------

export interface LegacyRepository {
  hasData(): Promise<boolean>;
  all(): Promise<Record<string, unknown>[]>;
}
