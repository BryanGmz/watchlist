import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  LibraryStats,
  MetadataSource,
  Paginated,
  Title,
  TitleCard,
  TitleFilters,
} from "../../shared/domain";
import { AppError, NotFoundError } from "../lib/errors";
import { basicNormalize } from "../lib/text";
import { CARD_COLUMNS, cardFromRow, fromRow, searchTextFor, toRow } from "./title.mapper";
import type { FranchiseNode, SeedRef, TitleInsert, TitlePatch, TitleRepository } from "./title.repository";
import { emptyStats } from "./stats";

const TABLE = "titles";
const TITLE_FIELDS = ["titleDisplay", "titleSecondary", "titleRomaji", "titleEnglish", "titleNative", "titleSpanish"];

function dbError(e: { message: string; code?: string } | null, context: string): never {
  if (e?.code === "23505") throw new AppError(`${context}: registro duplicado`, 409, "conflict");
  throw new AppError(`${context}: ${e?.message ?? "error de base de datos"}`, 500, "db_error");
}

export class SupabaseTitleRepository implements TitleRepository {
  constructor(private readonly db: SupabaseClient) {}

  async list(f: TitleFilters): Promise<Paginated<TitleCard>> {
    let q = this.db.from(TABLE).select(CARD_COLUMNS, { count: "exact" });
    if (f.status) q = q.eq("status", f.status);
    if (f.kind) q = q.eq("kind", f.kind);
    if (f.format) q = q.eq("format", f.format);
    if (f.genres?.length) q = q.contains("genres", f.genres);
    if (f.yearFrom) q = q.gte("year", f.yearFrom);
    if (f.yearTo) q = q.lte("year", f.yearTo);
    if (f.favorite) q = q.eq("favorite", true);
    if (f.needsReview) q = q.in("match_status", ["needs_review", "not_found"]);
    if (f.q) {
      const term = basicNormalize(f.q).replace(/[%_]/g, "");
      if (term) q = q.ilike("search_text", `%${term}%`);
    }

    const desc = { ascending: false, nullsFirst: false };
    const asc = { ascending: true, nullsFirst: false };
    switch (f.sort) {
      case "score":
        q = q.order("score", desc).order("popularity", desc);
        break;
      case "popularity":
        q = q.order("popularity", desc).order("score", desc);
        break;
      case "year_desc":
        q = q.order("year", desc).order("score", desc);
        break;
      case "year_asc":
        q = q.order("year", asc).order("score", desc);
        break;
      case "title":
        q = q.order("title_display", asc);
        break;
      case "recent":
        q = q.order("updated_at", desc);
        break;
      case "rating":
        q = q.order("personal_rating", desc).order("score", desc);
        break;
    }
    q = q.order("id", asc);

    const from = (f.page - 1) * f.limit;
    const { data, error, count } = await q.range(from, from + f.limit - 1);
    if (error) dbError(error, "Listado");
    const total = count ?? 0;
    return {
      items: (data ?? []).map((r) => cardFromRow(r as unknown as Record<string, unknown>)),
      total,
      page: f.page,
      limit: f.limit,
      hasMore: from + f.limit < total,
    };
  }

  async getById(id: string): Promise<Title | null> {
    const { data, error } = await this.db.from(TABLE).select("*").eq("id", id).maybeSingle();
    if (error) {
      if (error.code === "22P02") return null; // invalid uuid
      dbError(error, "Título");
    }
    return data ? fromRow(data) : null;
  }

  async findByExternal(source: MetadataSource, externalId: string): Promise<Title | null> {
    const { data, error } = await this.db
      .from(TABLE)
      .select("*")
      .eq("source", source)
      .eq("external_id", externalId)
      .maybeSingle();
    if (error) dbError(error, "Búsqueda");
    return data ? fromRow(data) : null;
  }

  async findByFranchise(franchiseKey: string): Promise<TitleCard[]> {
    const { data, error } = await this.db
      .from(TABLE)
      .select(CARD_COLUMNS)
      .eq("franchise_key", franchiseKey)
      .order("year", { ascending: true, nullsFirst: false })
      .order("title_display", { ascending: true });
    if (error) dbError(error, "Franquicia");
    return (data ?? []).map((r) => cardFromRow(r as unknown as Record<string, unknown>));
  }

  async create(input: TitleInsert): Promise<Title> {
    const row = { ...toRow(input), search_text: searchTextFor(input) };
    const { data, error } = await this.db.from(TABLE).insert(row).select("*").single();
    if (error) dbError(error, "Crear");
    return fromRow(data);
  }

  async update(id: string, patch: TitlePatch): Promise<Title> {
    const row = toRow(patch);
    if (Object.keys(patch).some((k) => TITLE_FIELDS.includes(k))) {
      const current = await this.getById(id);
      if (!current) throw new NotFoundError();
      row.search_text = searchTextFor({ ...current, ...patch });
    }
    const { data, error } = await this.db.from(TABLE).update(row).eq("id", id).select("*").maybeSingle();
    if (error) dbError(error, "Actualizar");
    if (!data) throw new NotFoundError();
    return fromRow(data);
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.db.from(TABLE).delete().eq("id", id);
    if (error) dbError(error, "Eliminar");
  }

  async insertSeed(entries: TitleInsert[]): Promise<number> {
    let inserted = 0;
    for (let i = 0; i < entries.length; i += 400) {
      const chunk = entries.slice(i, i + 400).map((e) => ({ ...toRow(e), search_text: searchTextFor(e) }));
      const { data, error } = await this.db
        .from(TABLE)
        .upsert(chunk, { onConflict: "seed_key", ignoreDuplicates: true })
        .select("id");
      if (error) dbError(error, "Carga inicial");
      inserted += data?.length ?? 0;
    }
    return inserted;
  }

  async nextUnprocessed(limit: number): Promise<Title[]> {
    const { data, error } = await this.db
      .from(TABLE)
      .select("*")
      .eq("match_status", "unprocessed")
      .order("status", { ascending: true })
      .order("sort_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) dbError(error, "Cola de importación");
    return (data ?? []).map(fromRow);
  }

  async requeue(from: Title["matchStatus"][]): Promise<number> {
    const { data, error } = await this.db
      .from(TABLE)
      .update({ match_status: "unprocessed" })
      .in("match_status", from)
      .select("id");
    if (error) dbError(error, "Reencolar");
    return data?.length ?? 0;
  }

  async anilistFranchiseNodes(): Promise<FranchiseNode[]> {
    const out: FranchiseNode[] = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      const { data, error } = await this.db
        .from(TABLE)
        .select("id, external_id, related_external_ids, franchise_key")
        .eq("source", "anilist")
        .not("external_id", "is", null)
        .order("id")
        .range(from, from + page - 1);
      if (error) dbError(error, "Franquicias");
      for (const r of data ?? []) {
        out.push({
          id: r.id,
          externalId: r.external_id,
          relatedExternalIds: r.related_external_ids ?? [],
          franchiseKey: r.franchise_key,
        });
      }
      if (!data || data.length < page) break;
    }
    return out;
  }

  async setFranchiseKeys(updates: { id: string; franchiseKey: string | null }[]): Promise<void> {
    const byKey = new Map<string | null, string[]>();
    for (const u of updates) byKey.set(u.franchiseKey, [...(byKey.get(u.franchiseKey) ?? []), u.id]);
    for (const [key, ids] of byKey) {
      for (let i = 0; i < ids.length; i += 200) {
        const { error } = await this.db.from(TABLE).update({ franchise_key: key }).in("id", ids.slice(i, i + 200));
        if (error) dbError(error, "Franquicias");
      }
    }
  }

  async seedRefs(): Promise<SeedRef[]> {
    const out: SeedRef[] = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      const { data, error } = await this.db
        .from(TABLE)
        .select("id, seed_key, merged_inputs, title_display, status, match_status")
        .order("id")
        .range(from, from + page - 1);
      if (error) dbError(error, "Verificación");
      for (const r of data ?? []) {
        out.push({
          id: r.id,
          seedKey: r.seed_key,
          mergedSeedKeys: ((r.merged_inputs ?? []) as { seedKey: string | null }[]).map((m) => m.seedKey).filter((k): k is string => Boolean(k)),
          titleDisplay: r.title_display,
          status: r.status,
          matchStatus: r.match_status,
        });
      }
      if (!data || data.length < page) break;
    }
    return out;
  }

  async stats(): Promise<LibraryStats> {
    const { data, error } = await this.db.rpc("library_stats");
    if (error) dbError(error, "Estadísticas");
    const base = emptyStats();
    const d = (data ?? {}) as Partial<LibraryStats>;
    return {
      ...base,
      ...d,
      byStatus: { ...base.byStatus, ...(d.byStatus ?? {}) },
      byMatch: { ...base.byMatch, ...(d.byMatch ?? {}) },
      byKind: { ...base.byKind, ...(d.byKind ?? {}) },
      averageScoreWatched: d.averageScoreWatched === null || d.averageScoreWatched === undefined ? null : Number(d.averageScoreWatched),
      averagePersonalRating:
        d.averagePersonalRating === null || d.averagePersonalRating === undefined ? null : Number(d.averagePersonalRating),
    };
  }
}
