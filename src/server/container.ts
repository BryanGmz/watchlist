import "server-only";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { AuthService } from "./auth/auth.service";
import { env } from "./config/env";
import { ConfigError } from "./lib/errors";
import { AniListProvider } from "./providers/anilist.provider";
import { MockAnimeProvider, MockGeneralProvider } from "./providers/mock.provider";
import { TmdbProvider } from "./providers/tmdb.provider";
import type { AnimeProvider, GeneralProvider } from "./providers/types";
import { MemoryTitleRepository } from "./repositories/memory-title.repository";
import { SupabaseTitleRepository } from "./repositories/supabase-title.repository";
import type { TitleRepository } from "./repositories/title.repository";
import { FranchiseService } from "./services/franchise.service";
import { ImportService, type SeedEntry } from "./services/import.service";
import { MetadataService } from "./services/metadata.service";
import { TitleService } from "./services/title.service";

/**
 * Composition root: the only place that knows concrete implementations.
 * Route handlers ask for services; services only know interfaces.
 */
export interface Container {
  titles: TitleService;
  imports: ImportService;
  metadata: MetadataService;
  franchises: FranchiseService;
  auth: AuthService;
}

let container: Container | null = null;

function buildRepository(): TitleRepository {
  const e = env();
  const driver = e.DATA_DRIVER ?? (e.SUPABASE_URL ? "supabase" : "memory");
  if (driver === "memory") {
    return new MemoryTitleRepository(path.join(process.cwd(), ".data", "memory-db.json"));
  }
  if (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ConfigError("Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY");
  }
  const client = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return new SupabaseTitleRepository(client);
}

function buildProviders(): { anime: AnimeProvider; general: GeneralProvider } {
  const e = env();
  if (e.METADATA_DRIVER === "mock") return { anime: new MockAnimeProvider(), general: new MockGeneralProvider() };
  return { anime: new AniListProvider(), general: new TmdbProvider(e.TMDB_API_KEY) };
}

async function loadSeed(): Promise<SeedEntry[]> {
  const mod = await import("../../data/seed.json");
  return (mod.default ?? mod) as unknown as SeedEntry[];
}

export function getContainer(): Container {
  if (container) return container;
  const e = env();
  const repo = buildRepository();
  const { anime, general } = buildProviders();
  const metadata = new MetadataService(anime, general);
  const franchises = new FranchiseService(repo);
  const titles = new TitleService(repo, metadata, franchises);
  const imports = new ImportService(repo, titles, metadata, franchises, loadSeed);
  const auth = new AuthService(e.ADMIN_PASSWORD, e.SESSION_SECRET);
  container = { titles, imports, metadata, franchises, auth };
  return container;
}
