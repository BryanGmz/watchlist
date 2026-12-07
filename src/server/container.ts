import "server-only";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { AuthGateway } from "./auth/gateway";
import { MemoryAuthGateway } from "./auth/memory-gateway";
import { SupabaseAuthGateway } from "./auth/supabase-gateway";
import { env } from "./config/env";
import { ConfigError } from "./lib/errors";
import { AniListProvider } from "./providers/anilist.provider";
import { MockAnimeProvider, MockGeneralProvider } from "./providers/mock.provider";
import { TmdbProvider } from "./providers/tmdb.provider";
import type { AnimeProvider, GeneralProvider } from "./providers/types";
import {
  MemoryDb,
  MemoryEntryRepository,
  MemoryImportRepository,
  MemoryLegacyRepository,
  MemoryMediaRepository,
  MemoryProfileRepository,
} from "./repositories/memory";
import type {
  EntryRepository,
  ImportRepository,
  LegacyRepository,
  MediaRepository,
  ProfileRepository,
} from "./repositories/ports";
import {
  SupabaseEntryRepository,
  SupabaseImportRepository,
  SupabaseLegacyRepository,
  SupabaseMediaRepository,
  SupabaseProfileRepository,
} from "./repositories/supabase";
import { FranchiseService } from "./services/franchise.service";
import { ImportService } from "./services/import.service";
import { LegacyService, type LegacySeedEntry } from "./services/legacy.service";
import { MetadataService } from "./services/metadata.service";
import { ProfileService } from "./services/profile.service";
import { TitleService } from "./services/title.service";

/**
 * Composition root: the only place that knows concrete implementations.
 * Services are singletons; the auth gateway is per request (cookies).
 */
export interface Container {
  titles: TitleService;
  imports: ImportService;
  metadata: MetadataService;
  franchises: FranchiseService;
  profiles: ProfileService;
  legacy: LegacyService;
  /** Google button visible? Auto-detected from Supabase; AUTH_GOOGLE=false hides it. */
  googleEnabled(): Promise<boolean>;
  auth(): Promise<AuthGateway>;
}

interface Repos {
  entries: EntryRepository;
  media: MediaRepository;
  profiles: ProfileRepository;
  imports: ImportRepository;
  legacy: LegacyRepository;
  auth: () => Promise<AuthGateway>;
}

let container: Container | null = null;

function buildRepos(): Repos {
  const e = env();
  const driver = e.DATA_DRIVER ?? (e.SUPABASE_URL ? "supabase" : "memory");
  if (driver === "memory") {
    const db = new MemoryDb(path.join(process.cwd(), ".data", "memory-db.json"));
    const secret = e.SESSION_SECRET ?? "local-dev-only-secret-change-me";
    return {
      entries: new MemoryEntryRepository(db),
      media: new MemoryMediaRepository(db),
      profiles: new MemoryProfileRepository(db),
      imports: new MemoryImportRepository(db),
      legacy: new MemoryLegacyRepository(),
      auth: async () => new MemoryAuthGateway(db, secret),
    };
  }
  if (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ConfigError("Faltan SUPABASE_URL y SUPABASE_SECRET_KEY (o SUPABASE_SERVICE_ROLE_KEY)");
  }
  if (!e.SUPABASE_PUBLISHABLE_KEY) {
    throw new ConfigError("Falta la publishable key de Supabase (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)");
  }
  const db = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const url = e.SUPABASE_URL;
  const publishable = e.SUPABASE_PUBLISHABLE_KEY;
  return {
    entries: new SupabaseEntryRepository(db),
    media: new SupabaseMediaRepository(db),
    profiles: new SupabaseProfileRepository(db),
    imports: new SupabaseImportRepository(db),
    legacy: new SupabaseLegacyRepository(db),
    auth: () => SupabaseAuthGateway.forRequest(url, publishable),
  };
}

function buildProviders(): { anime: AnimeProvider; general: GeneralProvider } {
  const e = env();
  if (e.METADATA_DRIVER === "mock") return { anime: new MockAnimeProvider(), general: new MockGeneralProvider() };
  return { anime: new AniListProvider(), general: new TmdbProvider(e.TMDB_API_KEY) };
}

async function loadLegacySeed(): Promise<LegacySeedEntry[]> {
  const mod = await import("../../data/legacy-seed.json");
  return (mod.default ?? mod) as unknown as LegacySeedEntry[];
}

export function getContainer(): Container {
  if (container) return container;
  const e = env();
  const repos = buildRepos();
  const { anime, general } = buildProviders();
  const metadata = new MetadataService(anime, general);
  const franchises = new FranchiseService(repos.media);
  const titles = new TitleService(repos.entries, repos.media, metadata, franchises);
  const imports = new ImportService(repos.entries, repos.imports, titles, metadata, franchises);
  const profiles = new ProfileService(repos.profiles);
  const legacy = new LegacyService(
    repos.legacy,
    repos.entries,
    repos.media,
    repos.imports,
    franchises,
    e.LEGACY_OWNER_EMAIL,
    loadLegacySeed,
  );
  container = {
    titles,
    imports,
    metadata,
    franchises,
    profiles,
    legacy,
    googleEnabled: async () => {
      if (e.AUTH_GOOGLE === "false") return false;
      return (await repos.auth()).providerEnabled("google");
    },
    auth: repos.auth,
  };
  return container;
}
