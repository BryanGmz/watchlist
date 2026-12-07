import { describe, expect, it } from "vitest";
import seed from "../data/legacy-seed.json";
import { MemoryDb, MemoryEntryRepository, MemoryImportRepository, MemoryMediaRepository, MemoryProfileRepository } from "../src/server/repositories/memory";
import type { LegacyRepository } from "../src/server/repositories/ports";
import { MockAnimeProvider, MockGeneralProvider } from "../src/server/providers/mock.provider";
import { FranchiseService } from "../src/server/services/franchise.service";
import { ImportService } from "../src/server/services/import.service";
import { LegacyService, type LegacySeedEntry } from "../src/server/services/legacy.service";
import { MetadataService } from "../src/server/services/metadata.service";
import { ProfileService } from "../src/server/services/profile.service";
import { TitleService } from "../src/server/services/title.service";

function setup(legacyRows: Record<string, unknown>[] = []) {
  const db = new MemoryDb();
  const entries = new MemoryEntryRepository(db);
  const media = new MemoryMediaRepository(db);
  const imports = new MemoryImportRepository(db);
  const profiles = new ProfileService(new MemoryProfileRepository(db));
  const metadata = new MetadataService(new MockAnimeProvider(), new MockGeneralProvider());
  const franchises = new FranchiseService(media);
  const titles = new TitleService(entries, media, metadata, franchises);
  const importer = new ImportService(entries, imports, titles, metadata, franchises);
  const legacyRepo: LegacyRepository = { hasData: async () => legacyRows.length > 0, all: async () => legacyRows };
  const legacy = new LegacyService(legacyRepo, entries, media, imports, franchises, "owner@test.com", async () =>
    (seed as unknown as LegacySeedEntry[]).slice(0, 5),
  );
  return { db, entries, importer, profiles, legacy, titles };
}

describe("per-user lists", () => {
  it("keeps lists separate and shares the catalog", async () => {
    const { db, importer, entries } = setup();
    await importer.createFromText("u1", "Frieren\nDungeon Meshi", "pending");
    await importer.createFromText("u2", "Frieren", "watched");
    await importer.runBatch("u1", 10);
    await importer.runBatch("u2", 10);
    expect(await entries.count("u1")).toBe(2);
    expect(await entries.count("u2")).toBe(1);
    expect(db.t.media.length).toBe(2); // Frieren stored once
  });

  it("re-importing the same lines adds nothing", async () => {
    const { importer } = setup();
    const a = await importer.createFromText("u1", "Frieren\nHyouka", "pending");
    const b = await importer.createFromText("u1", "Frieren\nHyouka", "pending");
    expect(a.newEntries).toBe(2);
    expect(b.newEntries).toBe(0);
  });

  it("verifies and restores lines", async () => {
    const { importer, entries } = setup();
    await importer.createFromText("u1", "Frieren\nHyouka", "watched");
    const list = await entries.list("u1", { sort: "title", page: 1, limit: 10 });
    await entries.delete(list.items[0].id);
    const report = await importer.verify("u1");
    expect(report.counts.missing).toBe(1);
    await importer.restore("u1", report.items.map((i) => i.importKey));
    expect((await importer.verify("u1")).counts.missing).toBe(0);
  });

  it("other users cannot edit your entries", async () => {
    const { importer, titles, entries } = setup();
    await importer.createFromText("u1", "Frieren", "pending");
    const [item] = (await entries.list("u1", { sort: "title", page: 1, limit: 1 })).items;
    await expect(titles.update("u2", item.id, { favorite: true })).rejects.toThrow();
  });

  it("private profiles are hidden from others", async () => {
    const { profiles } = setup();
    const p = await profiles.ensure({ id: "u1", email: "bryan@test.com" });
    await profiles.update(p.id, { isPublic: false });
    await expect(profiles.view("bryan", null)).rejects.toThrow();
    await expect(profiles.view("bryan", { id: "u1", email: null })).resolves.toMatchObject({ isOwner: true });
  });
});

describe("legacy claim", () => {
  const row = {
    id: "x1",
    status: "watched",
    title_display: "Frieren",
    title_secondary: null,
    source: "anilist",
    external_id: "154587",
    kind: "anime",
    format: "TV",
    genres: ["Aventura"],
    score: 91,
    score_source: "anilist",
    seed_key: (seed as unknown as LegacySeedEntry[])[0].seedKey,
    raw_input: "x",
    match_status: "matched",
    merged_inputs: [{ rawInput: "y", seedKey: (seed as unknown as LegacySeedEntry[])[1].seedKey, status: "pending" }],
    favorite: true,
  };

  it("only the owner, only once", async () => {
    const { legacy } = setup([row]);
    expect(await legacy.available({ id: "u9", email: "other@test.com" })).toBe(false);
    expect(await legacy.available({ id: "u1", email: "OWNER@test.com" })).toBe(true);
    const res = await legacy.claim({ id: "u1", email: "owner@test.com" });
    expect(res.entries).toBe(1);
    expect(await legacy.available({ id: "u1", email: "owner@test.com" })).toBe(false);
  });

  it("keeps data and lets verification see merged and missing lines", async () => {
    const { legacy, entries, importer } = setup([row]);
    await legacy.claim({ id: "u1", email: "owner@test.com" });
    const [item] = (await entries.list("u1", { sort: "title", page: 1, limit: 5 })).items;
    expect(item.favorite).toBe(true);
    expect(item.score).toBe(91);
    const report = await importer.verify("u1");
    expect(report.lines).toBe(5);
    expect(report.counts.merged).toBe(1);
    expect(report.counts.missing).toBe(3);
  });
});
