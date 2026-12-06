import { describe, expect, it } from "vitest";
import { parseLine } from "../src/server/import/parse-line";

describe("parseLine", () => {
  it("extracts legacy rating and votes", () => {
    const p = parseLine("Bokutachi wa Benkyou ga Dekinai 2\t\t4.7 - 2231", "watched")!;
    expect(p.queries[0]).toBe("Bokutachi wa Benkyou ga Dekinai 2");
    expect(p.legacyRating).toBe(4.7);
    expect(p.legacyVotes).toBe(2231);
  });

  it("handles rating inside parentheses and the word Emision", () => {
    const p = parseLine("Tantei wa Mou, Shindeiru\tEmision (4.6 - 862)", "watched")!;
    expect(p.queries[0]).toBe("Tantei wa Mou, Shindeiru");
    expect(p.legacyRating).toBe(4.6);
  });

  it("normalizes Spanish season words", () => {
    expect(parseLine("Nisekoi 2 Temporada", "watched")!.queries[0]).toBe("Nisekoi 2nd Season");
    expect(parseLine("Gotoubun no Hanayome 2nda", "watched")!.queries[0]).toBe("Gotoubun no Hanayome 2nd Season");
  });

  it("reads year and format hints", () => {
    const p = parseLine("Dungeon ni Deai wo Motomeru no wa Machigatteiru Darou ka {2016} ova", "watched")!;
    expect(p.yearHint).toBe(2016);
    expect(p.formatHint).toBe("OVA");
  });

  it("keeps commentary as notes and flags favorites", () => {
    const p = parseLine("Inu to Hasami wa Tsukaiyou - de mis favoritos no es romance pero te cagas de risa", "pending")!;
    expect(p.queries).toEqual(["Inu to Hasami wa Tsukaiyou"]);
    expect(p.favorite).toBe(true);
    expect(p.notes).toMatch(/favoritos/);
  });

  it("turns animeflv episode URLs into a watching entry", () => {
    const p = parseLine("https://www3.animeflv.net/ver/ikebukuro-west-gate-park-2", "pending")!;
    expect(p.queries[0]).toBe("Ikebukuro West Gate Park");
    expect(p.progress).toBe(2);
    expect(p.status).toBe("watching");
  });

  it("tracks progress written by hand", () => {
    const p = parseLine("outbreak company cap 4 quede", "pending")!;
    expect(p.queries[0]).toBe("outbreak company");
    expect(p.progress).toBe(4);
  });

  it("splits alternative titles", () => {
    const p = parseLine("Espíritus del Mar / Kaijuu no Kodomo / Children of the sea", "watched")!;
    expect(p.queries).toEqual(["Espíritus del Mar", "Kaijuu no Kodomo", "Children of the sea"]);
  });

  it("moves '+ extras' to notes", () => {
    const p = parseLine("Amagi Brilliant Park + Specials + OVA", "watched")!;
    expect(p.queries).toEqual(["Amagi Brilliant Park"]);
    expect(p.notes).toContain("Specials");
  });

  it("ignores blank lines", () => {
    expect(parseLine("   ", "watched")).toBeNull();
  });
});
