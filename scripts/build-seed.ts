/**
 * Builds data/legacy-seed.json from the raw lists in data/raw/.
 * Usage: npm run seed:build
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { parseLine } from "../src/server/import/parse-line";

const root = path.resolve(__dirname, "..");

function build(file: string, list: "watched" | "pending") {
  const lines = readFileSync(path.join(root, "data/raw", file), "utf8").split(/\r?\n/);
  return lines
    .map((line, i) => {
      const parsed = parseLine(line, list);
      if (!parsed) return null;
      const seedKey = createHash("sha1").update(`${list}:${parsed.rawInput.toLowerCase()}`).digest("hex").slice(0, 16);
      return { ...parsed, seedKey, sortOrder: i };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

const watched = build("vistas.txt", "watched");
const pending = build("pendientes.txt", "pending");

// Drop exact duplicates inside the same list (same seedKey)
const seen = new Set<string>();
const all = [...watched, ...pending].filter((e) => {
  if (seen.has(e.seedKey)) return false;
  seen.add(e.seedKey);
  return true;
});

writeFileSync(path.join(root, "data/legacy-seed.json"), JSON.stringify(all, null, 1));
console.log(`watched=${watched.length} pending=${pending.length} total=${all.length}`);
