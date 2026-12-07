import type { FranchiseNode, MediaRepository } from "../repositories/ports";

/** Groups related AniList entries (prequels, sequels, side stories...) with union–find. */
export function computeFranchiseKeys(nodes: FranchiseNode[]): Map<string, string | null> {
  const byExternal = new Map(nodes.map((n) => [n.externalId, n]));
  const parent = new Map<string, string>(nodes.map((n) => [n.externalId, n.externalId]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r) as string;
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c) as string;
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    // Keep the oldest (smallest) AniList id as root for stable keys.
    if (Number(ra) < Number(rb)) parent.set(rb, ra);
    else parent.set(ra, rb);
  };
  for (const n of nodes) for (const rel of n.relatedExternalIds) if (byExternal.has(rel)) union(n.externalId, rel);

  const sizes = new Map<string, number>();
  for (const n of nodes) {
    const r = find(n.externalId);
    sizes.set(r, (sizes.get(r) ?? 0) + 1);
  }
  const out = new Map<string, string | null>();
  for (const n of nodes) {
    const r = find(n.externalId);
    out.set(n.id, (sizes.get(r) ?? 0) > 1 ? `al:${r}` : null);
  }
  return out;
}

/** Franchises live on the shared catalog, so they are computed once for everybody. */
export class FranchiseService {
  constructor(private readonly repo: MediaRepository) {}

  async recompute(): Promise<{ groups: number; changed: number }> {
    const nodes = await this.repo.franchiseNodes();
    const keys = computeFranchiseKeys(nodes);
    const updates = nodes
      .filter((n) => (keys.get(n.id) ?? null) !== n.franchiseKey)
      .map((n) => ({ id: n.id, franchiseKey: keys.get(n.id) ?? null }));
    if (updates.length) await this.repo.setFranchiseKeys(updates);
    return { groups: new Set([...keys.values()].filter(Boolean)).size, changed: updates.length };
  }
}
