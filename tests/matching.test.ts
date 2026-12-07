import { describe, expect, it } from "vitest";
import type { MediaMetadata } from "../src/shared/domain";
import { titleSimilarity } from "../src/server/lib/text";
import { canAutoMerge, confidenceFor, decide, displayTitles, mergeUserFields, rank } from "../src/server/services/matching";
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

describe("subtitle-aware matching", () => {
  it("does not confuse an OVA arc with the main series", () => {
    const ctx = {
      queries: ["Re:Zero kara Hajimeru Isekai Seikatsu Memory Snow", "Re:Zero kara Hajimeru Isekai Seikatsu", "Memory Snow"],
      formatHint: null,
      yearHint: null,
    };
    const ranked = rank(ctx, [
      meta({ externalId: "21355", titleRomaji: "Re:Zero kara Hajimeru Isekai Seikatsu", popularity: 900000 }),
      meta({ externalId: "21355-ms", titleRomaji: "Re:Zero kara Hajimeru Isekai Seikatsu: Memory Snow", format: "MOVIE" }),
    ]);
    expect(ranked[0].meta.externalId).toBe("21355-ms");
    expect(confidenceFor(ctx, ranked[1].meta)).toBeLessThan(0.85);
  });

  it("keeps aliases separated by a dash", () => {
    const ctx = { queries: ["Kanojo Okarimashu Rent a Girlfriend", "Kanojo Okarimashu", "Rent a Girlfriend"], formatHint: null, yearHint: null };
    const c = confidenceFor(ctx, meta({ titleRomaji: "Kanojo, Okarishimasu", titleEnglish: "Rent-a-Girlfriend" }));
    expect(c).toBeGreaterThanOrEqual(0.85);
  });

  it("treats Ω as a season marker", () => {
    expect(titleSimilarity("Isekai Maou to Shoukan Shoujo no Dorei Majutsu Ω", "Isekai Maou to Shoukan Shoujo no Dorei Majutsu")).toBeLessThan(0.85);
  });

  it("penalizes the main series when specials were asked", () => {
    const ctx = { queries: ["Lord of Mysteries"], formatHint: "SPECIAL" as const, yearHint: null };
    expect(confidenceFor(ctx, meta({ titleEnglish: "Lord of Mysteries", format: "TV" }))).toBeLessThan(
      confidenceFor(ctx, meta({ titleEnglish: "Lord of Mysteries", format: "SPECIAL" })),
    );
  });
});

describe("canAutoMerge", () => {
  const existing = { matchStatus: "matched", matchConfidence: 0.97, status: "watched", rawInput: "Devils Line", titleDisplay: "Devils' Line" } as const;
  it("merges a pending line into an already-watched title", () => {
    expect(canAutoMerge(existing, { status: "pending", rawInput: "Devils' Line", titleDisplay: "x" }, 0.95, false)).toBe(true);
  });
  it("does not merge two different watched lines", () => {
    expect(
      canAutoMerge(existing, { status: "watched", rawInput: "Devils Line OVA especial", titleDisplay: "x" }, 0.95, false),
    ).toBe(false);
  });
  it("does not merge unsure matches", () => {
    expect(canAutoMerge(existing, { status: "pending", rawInput: "Devils Line", titleDisplay: "x" }, 0.86, false)).toBe(false);
  });
});
