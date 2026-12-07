import "server-only";
import type {
  MatchCandidate,
  MatchStatus,
  MediaMetadata,
  Paginated,
  Title,
  TitleCard,
  TitleFilters,
} from "../../shared/domain";
import type { CreateTitleInput, SourceRef, UpdateTitleInput } from "../../shared/schemas";
import { ConflictError, NotFoundError } from "../lib/errors";
import type { TitlePatch, TitleRepository } from "../repositories/title.repository";
import type { FranchiseService } from "./franchise.service";
import { canAutoMerge, mergeUserFields, metadataPatch, type MatchContext } from "./matching";
import type { MetadataService, Resolution } from "./metadata.service";

export interface ApplyResult {
  title: Title;
  mergedInto: string | null;
}

export interface TitleDetail {
  title: Title;
  franchise: TitleCard[];
}

export function contextFor(t: Title): MatchContext {
  return {
    queries: t.searchQueries.length ? t.searchQueries : [t.titleDisplay],
    formatHint: t.formatHint,
    yearHint: t.yearHint,
  };
}

/** Use cases around library titles. */
export class TitleService {
  constructor(
    private readonly repo: TitleRepository,
    private readonly metadata: MetadataService,
    private readonly franchises: FranchiseService,
  ) {}

  list(filters: TitleFilters): Promise<Paginated<TitleCard>> {
    return this.repo.list(filters);
  }

  async detail(id: string): Promise<TitleDetail> {
    const title = await this.repo.getById(id);
    if (!title) throw new NotFoundError("Ese título no existe");
    const franchise = title.franchiseKey ? await this.repo.findByFranchise(title.franchiseKey) : [];
    return { title, franchise };
  }

  async create(input: CreateTitleInput): Promise<Title> {
    const finishedAt = input.status === "watched" ? new Date().toISOString() : null;
    if ("query" in input) {
      const draft = await this.repo.create({
        titleDisplay: input.query,
        searchQueries: [input.query],
        status: input.status,
        notes: input.notes ?? null,
        rawInput: input.query,
        finishedAt,
      });
      const res = await this.metadata.resolveMany([{ id: draft.id, ctx: contextFor(draft) }]);
      const applied = await this.applyResolution(draft, res.get(draft.id) as Resolution);
      await this.franchises.recompute();
      return applied.title;
    }

    const existing = await this.repo.findByExternal(input.source, input.externalId);
    if (existing) {
      throw new ConflictError(`Ya está en tu lista como «${existing.titleDisplay}»`, { id: existing.id });
    }
    const meta = await this.metadata.fetch(input);
    const created = await this.repo.create({
      ...metadataPatch(meta),
      titleDisplay: metadataPatch(meta).titleDisplay as string,
      status: input.status,
      notes: input.notes ?? null,
      matchStatus: "manual",
      matchConfidence: 1,
      finishedAt,
    });
    await this.franchises.recompute();
    return (await this.repo.getById(created.id)) ?? created;
  }

  async update(id: string, input: UpdateTitleInput): Promise<Title> {
    const current = await this.repo.getById(id);
    if (!current) throw new NotFoundError("Ese título no existe");
    const patch: TitlePatch = { ...input };
    if (input.status && input.status !== current.status) {
      if (input.status === "watched" && !current.finishedAt) patch.finishedAt = new Date().toISOString();
      if (input.status !== "watched") patch.finishedAt = null;
    }
    return this.repo.update(id, patch);
  }

  async remove(id: string): Promise<void> {
    const current = await this.repo.getById(id);
    if (!current) throw new NotFoundError("Ese título no existe");
    await this.repo.delete(id);
    if (current.franchiseKey) await this.franchises.recompute();
  }

  /** Manually pick the right catalog entry (review queue / "change match"). */
  async setMatch(id: string, ref: SourceRef): Promise<ApplyResult> {
    const current = await this.repo.getById(id);
    if (!current) throw new NotFoundError("Ese título no existe");
    const meta = await this.metadata.fetch(ref);
    const result = await this.applyMetadata(current, meta, "manual", 1, current.matchCandidates);
    await this.franchises.recompute();
    return result;
  }

  async candidatesFor(id: string, q?: string): Promise<MatchCandidate[]> {
    const current = await this.repo.getById(id);
    if (!current) throw new NotFoundError("Ese título no existe");
    if (q) return this.metadata.search(q, "all");
    return current.matchCandidates;
  }

  async applyResolution(title: Title, r: Resolution): Promise<ApplyResult> {
    if (r.best && (r.status === "matched" || r.status === "needs_review")) {
      return this.applyMetadata(title, r.best, r.status, r.confidence, r.candidates);
    }
    const updated = await this.repo.update(title.id, {
      matchStatus: r.status === "unprocessed" ? "not_found" : r.status,
      matchConfidence: r.confidence,
      matchCandidates: r.candidates,
    });
    return { title: updated, mergedInto: null };
  }

  /**
   * Writes metadata into a title. If another entry already holds the same
   * catalog id, a confident match merges both (keeping the best status).
   */
  async applyMetadata(
    title: Title,
    meta: MediaMetadata,
    matchStatus: MatchStatus,
    confidence: number | null,
    candidates: MatchCandidate[],
  ): Promise<ApplyResult> {
    const duplicate = await this.repo.findByExternal(meta.source, meta.externalId);
    if (duplicate && duplicate.id !== title.id) {
      const sure = matchStatus === "matched" || matchStatus === "manual";
      if (sure && canAutoMerge(duplicate, title, confidence, matchStatus === "manual")) {
        const merged = await this.repo.update(duplicate.id, mergeUserFields(duplicate, title));
        await this.repo.delete(title.id);
        return { title: merged, mergedInto: duplicate.id };
      }
      // Possibly the same title, possibly a wrong match: let the owner decide.
      const note = `Posible duplicado de «${duplicate.titleDisplay}»`;
      const updated = await this.repo.update(title.id, {
        matchStatus: "needs_review",
        matchConfidence: confidence,
        matchCandidates: candidates,
        notes: title.notes?.includes(note) ? title.notes : [title.notes, note].filter(Boolean).join(" · "),
      });
      return { title: updated, mergedInto: null };
    }
    const updated = await this.repo.update(title.id, {
      ...metadataPatch(meta, title),
      matchStatus,
      matchConfidence: confidence,
      matchCandidates: candidates,
    });
    return { title: updated, mergedInto: null };
  }
}
