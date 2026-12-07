import type {
  LibraryStats,
  MetadataSource,
  Paginated,
  Title,
  TitleCard,
  TitleFilters,
} from "../../shared/domain";

export type TitleInsert = Partial<Omit<Title, "id" | "createdAt" | "updatedAt">> & { titleDisplay: string };
export type TitlePatch = Partial<Omit<Title, "id" | "createdAt" | "updatedAt">>;

export interface SeedRef {
  id: string;
  seedKey: string | null;
  mergedSeedKeys: string[];
  titleDisplay: string;
  status: Title["status"];
  matchStatus: Title["matchStatus"];
}

export interface FranchiseNode {
  id: string;
  externalId: string;
  relatedExternalIds: string[];
  franchiseKey: string | null;
}

/** Persistence port. Implementations: Supabase (prod) and in-memory (dev/tests). */
export interface TitleRepository {
  list(filters: TitleFilters): Promise<Paginated<TitleCard>>;
  getById(id: string): Promise<Title | null>;
  findByExternal(source: MetadataSource, externalId: string): Promise<Title | null>;
  findByFranchise(franchiseKey: string): Promise<TitleCard[]>;
  create(input: TitleInsert): Promise<Title>;
  update(id: string, patch: TitlePatch): Promise<Title>;
  delete(id: string): Promise<void>;
  /** Inserts entries whose seedKey doesn't exist yet. Returns inserted count. */
  insertSeed(entries: TitleInsert[]): Promise<number>;
  nextUnprocessed(limit: number): Promise<Title[]>;
  /** Moves every title in `from` match statuses back to "unprocessed". */
  requeue(from: Title["matchStatus"][]): Promise<number>;
  anilistFranchiseNodes(): Promise<FranchiseNode[]>;
  setFranchiseKeys(updates: { id: string; franchiseKey: string | null }[]): Promise<void>;
  stats(): Promise<LibraryStats>;
  /** Lightweight index of every row's original-list keys (for verification). */
  seedRefs(): Promise<SeedRef[]>;
}
