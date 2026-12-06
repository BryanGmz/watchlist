import { describe, expect, it } from "vitest";
import type { MediaMetadata } from "../src/shared/domain";
import { titleSimilarity } from "../src/server/lib/text";
import { confidenceFor, decide, displayTitles, mergeUserFields, rank } from "../src/server/services/matching";
import { computeFranchiseKeys } from "../src/server/services/franchise.service";

function meta(p: Partial<MediaMetadata>): MediaMetadata {
  return {
    source: "anilist", externalId: "1", kind: "anime", format: "TV", titleRomaji: null, titleEnglish: null,
    titleNative: null, titleSpanish: null, synonyms: [], synopsis: null, genres: [], year: null, season: null,
    episodes: null, duration: null, studios: [], score: null, popularity: null, coverUrl: null, coverColor: null,
    bannerUrl: null, siteUrl: null, relatedExternalIds: [], ...p,
  };
}

describe("titleSimilarity", () => {
  it("tolerates romanization differences", () => {
    expect(titleSimilarity("Karakai Jōzu no Takagi-san", "Karakai Jouzu no Takagi-san")).toBeGreaterThan(0.95);
    expect(titleSimilarity("Kimi wo Aishita", "Kimi o Aishita")).toBeGreaterThan(0.95);
  });
  it("penalizes different season numbers", () => {
    const s1 = titleSimilarity("Kaguya-sama wa Kokurasetai 2nd Season", "Kaguya-sama wa Kokurasetai");
    const s2 = titleSimilarity("Kaguya-sama wa Kokurasetai 2nd Season", "Kaguya-sama wa Kokurasetai? 2");
    expect(s2).toBeGreaterThan(s1);
    expect(s1).toBeLessThan(0.85);
  });
});

describe("matching decisions", () => {
  const ctx = { queries: ["Shingeki no Kyojin Season 2"], formatHint: null, yearHint: null };
  it("matches the right season", () => {
    const ranked = rank(ctx, [
      meta({ externalId: "16498", titleRomaji: "Shingeki no Kyojin" }),
      meta({ externalId: "20958", titleRomaji: "Shingeki no Kyojin Season 2" }),
    ]);
    expect(decide(ranked).best?.meta.externalId).toBe("20958");
    expect(decide(ranked).status).toBe("matched");
  });
  it("uses format hints", () => {
    const c = { queries: ["Noragami OVA"], formatHint: "OVA" as const, yearHint: null };
    expect(confidenceFor(c, meta({ titleRomaji: "Noragami", format: "OVA" }))).toBeGreaterThan(
      confidenceFor(c, meta({ titleRomaji: "Noragami", format: "TV" })),
    );
  });
  it("sends weak results to review", () => {
    const ranked = rank({ queries: ["Colors"], formatHint: null, yearHint: null }, [meta({ titleRomaji: "Colorful" })]);
    expect(decide(ranked).status).not.toBe("matched");
  });
});

describe("displayTitles", () => {
  it("prefers a much shorter English title for long romaji", () => {
    const d = displayTitles(meta({
      titleRomaji: "Otonari no Tenshi-sama ni Itsunomanika Dame Ningen ni Sareteita Ken",
      titleEnglish: "The Angel Next Door Spoils Me Rotten",
    }));
    expect(d.display).toBe("The Angel Next Door Spoils Me Rotten");
    expect(d.secondary).toMatch(/Otonari/);
  });
  it("keeps short romaji", () => {
    expect(displayTitles(meta({ titleRomaji: "Hyouka", titleEnglish: "Hyouka" })).display).toBe("Hyouka");
  });
});

describe("mergeUserFields", () => {
  it("keeps the most advanced status and favorites", () => {
    const base = { notes: null, personalRating: null, progress: null, legacyRating: null, legacyVotes: null, finishedAt: null } as const;
    const a = { ...base, status: "pending", favorite: true } as never;
    const b = { ...base, status: "watched", favorite: false, notes: "x" } as never;
    const m = mergeUserFields(a, b);
    expect(m.status).toBe("watched");
    expect(m.favorite).toBe(true);
  });
});

describe("computeFranchiseKeys", () => {
  it("groups connected entries and leaves singletons alone", () => {
    const keys = computeFranchiseKeys([
      { id: "a", externalId: "10", relatedExternalIds: ["20"], franchiseKey: null },
      { id: "b", externalId: "20", relatedExternalIds: ["10", "30"], franchiseKey: null },
      { id: "c", externalId: "30", relatedExternalIds: [], franchiseKey: null },
      { id: "d", externalId: "99", relatedExternalIds: ["1234"], franchiseKey: null },
    ]);
    expect(keys.get("a")).toBe("al:10");
    expect(keys.get("c")).toBe("al:10");
    expect(keys.get("d")).toBeNull();
  });
});
