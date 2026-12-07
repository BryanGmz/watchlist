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
import type { EntryPatch, EntryRepository, MediaRepository } from "../repositories/ports";
import type { FranchiseService } from "./franchise.service";
import { canAutoMerge, displayTitles, mergeUserFields, type MatchContext } from "./matching";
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
    queries: t.searchQueries.length ? t.searchQueries : [t.label],
    formatHint: t.formatHint,
    yearHint: t.yearHint,
  };
}

/** Use cases on a user's list. Ownership is checked here, not in controllers. */
export class TitleService {
  constructor(
    private readonly entries: EntryRepository,
    private readonly media: MediaRepository,
    private readonly metadata: MetadataService,
    private readonly franchises: FranchiseService,
  ) {}

  list(ownerId: string, filters: TitleFilters): Promise<Paginated<TitleCard>> {
    return this.entries.list(ownerId, filters);
  }

  /** Loads an entry; `ownerId` restricts it to that user's list. */
  async get(id: string, ownerId?: string): Promise<Title> {
    const t = await this.entries.get(id);
    if (!t || (ownerId && t.userId !== ownerId)) throw new NotFoundError("Ese título no existe");
    return t;
  }

  async detail(t: Title): Promise<TitleDetail> {
    const franchise = t.franchiseKey ? await this.entries.findByFranchise(t.userId, t.franchiseKey) : [];
    return { title: t, franchise };
  }

  async create(userId: string, input: CreateTitleInput): Promise<ApplyResult> {
    const finishedAt = input.status === "watched" ? new Date().toISOString() : null;
    if ("query" in input) {
      const draft = await this.entries.create({
        userId,
        label: input.query,
        searchQueries: [input.query],
        rawInput: input.query,
        status: input.status,
        notes: input.notes ?? null,
        finishedAt,
      });
      const res = await this.metadata.resolveMany([{ id: draft.id, ctx: contextFor(draft) }]);
      const applied = await this.applyResolution(draft, res.get(draft.id) as Resolution);
      await this.franchises.recompute();
      return applied;
    }

    const knownId = await this.media.findIdByExternal(input.source, input.externalId);
    if (knownId) {
      const existing = await this.entries.findByMedia(userId, knownId);
      if (existing) throw new ConflictError(`Ya está en tu lista como «${existing.titleDisplay}»`, { id: existing.id });
    }
    const meta = await this.metadata.fetch(input);
    const mediaId = await this.saveMedia(meta);
    const created = await this.entries.create({
      userId,
      label: displayTitles(meta).display,
      mediaId,
      status: input.status,
      notes: input.notes ?? null,
      matchStatus: "manual",
      matchConfidence: 1,
      finishedAt,
    });
    await this.franchises.recompute();
    return { title: (await this.entries.get(created.id)) ?? created, mergedInto: null };
  }

  async update(userId: string, id: string, input: UpdateTitleInput): Promise<Title> {
    const current = await this.get(id, userId);
    const patch: EntryPatch = {};
    if (input.status !== undefined) patch.status = input.status;
    if (input.personalRating !== undefined) patch.personalRating = input.personalRating;
    if (input.favorite !== undefined) patch.favorite = input.favorite;
    if (input.notes !== undefined) patch.notes = input.notes;
    if (input.progress !== undefined) patch.progress = input.progress;
    if (input.titleDisplay !== undefined) patch.titleOverride = input.titleDisplay;
    if (input.status && input.status !== current.status) {
      if (input.status === "watched" && !current.finishedAt) patch.finishedAt = new Date().toISOString();
      if (input.status !== "watched") patch.finishedAt = null;
    }
    return this.entries.update(id, patch);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.get(id, userId);
    await this.entries.delete(id);
  }

  async setMatch(userId: string, id: string, ref: SourceRef): Promise<ApplyResult> {
    const current = await this.get(id, userId);
    const meta = await this.metadata.fetch(ref);
    const result = await this.applyMetadata(current, meta, "manual", 1, current.matchCandidates);
    await this.franchises.recompute();
    return result;
  }

  async candidatesFor(userId: string, id: string, q?: string): Promise<MatchCandidate[]> {
    const current = await this.get(id, userId);
    if (q) return this.metadata.search(q, "all");
    return current.matchCandidates;
  }

  async applyResolution(entry: Title, r: Resolution): Promise<ApplyResult> {
    if (r.best && (r.status === "matched" || r.status === "needs_review")) {
      return this.applyMetadata(entry, r.best, r.status, r.confidence, r.candidates);
    }
    const updated = await this.entries.update(entry.id, {
      matchStatus: r.status === "unprocessed" ? "not_found" : r.status,
      matchConfidence: r.confidence,
      matchCandidates: r.candidates,
    });
    return { title: updated, mergedInto: null };
  }

  private saveMedia(meta: MediaMetadata) {
    const { display, secondary } = displayTitles(meta);
    return this.media.upsert(meta, { title: display, secondary });
  }

  /**
   * Links an entry to a catalog title (creating/refreshing it in the shared
   * catalog). If the user already has that title, a sure match merges both
   * entries; otherwise it is left for review as a possible duplicate.
   */
  async applyMetadata(
    entry: Title,
    meta: MediaMetadata,
    matchStatus: MatchStatus,
    confidence: number | null,
    candidates: MatchCandidate[],
  ): Promise<ApplyResult> {
    const mediaId = await this.saveMedia(meta);
    const duplicate = await this.entries.findByMedia(entry.userId, mediaId);
    if (duplicate && duplicate.id !== entry.id) {
      const sure = matchStatus === "matched" || matchStatus === "manual";
      if (sure && canAutoMerge(duplicate, entry, confidence, matchStatus === "manual")) {
        const merged = await this.entries.update(duplicate.id, mergeUserFields(duplicate, entry));
        await this.entries.delete(entry.id);
        return { title: merged, mergedInto: duplicate.id };
      }
      const note = `Posible duplicado de «${duplicate.titleDisplay}»`;
      const updated = await this.entries.update(entry.id, {
        matchStatus: "needs_review",
        matchConfidence: confidence,
        matchCandidates: candidates,
        notes: entry.notes?.includes(note) ? entry.notes : [entry.notes, note].filter(Boolean).join(" · "),
      });
      return { title: updated, mergedInto: null };
    }
    const updated = await this.entries.update(entry.id, {
      mediaId,
      matchStatus,
      matchConfidence: confidence,
      matchCandidates: candidates,
    });
    return { title: updated, mergedInto: null };
  }
}
