import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  LibraryStats,
  MatchStatus,
  MediaMetadata,
  MetadataSource,
  Paginated,
  Profile,
  Title,
  TitleCard,
  TitleFilters,
} from "../../shared/domain";
import { AppError, ConflictError, NotFoundError } from "../lib/errors";
import { basicNormalize } from "../lib/text";
import { CARD_COLUMNS, cardFromRow, entrySearchText, entryToRow, mediaToRow, titleFromRow } from "./mappers";
import type {
  EntryInsert,
  EntryPatch,
  EntryRepository,
  FranchiseNode,
  ImportLine,
  ImportRef,
  ImportRepository,
  ImportSummary,
  LegacyRepository,
  MediaRepository,
  ProfileRepository,
} from "./ports";
import { emptyStats } from "./stats";

type DbError = { message: string; code?: string } | null;

function fail(e: DbError, context: string): never {
  if (e?.code === "23505") throw new ConflictError(`${context}: registro duplicado`);
  throw new AppError(`${context}: ${e?.message ?? "error de base de datos"}`, 500, "db_error");
}

/** Reads every page of a query (PostgREST caps responses at 1000 rows). */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: DbError }>, context: string) {
  const out: T[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) fail(error, context);
    out.push(...(data ?? []));
    if (!data || data.length < size) break;
  }
  return out;
}

const VIEW = "library_items";
const ENTRIES = "entries";

export class SupabaseEntryRepository implements EntryRepository {
  constructor(private readonly db: SupabaseClient) {}

  async list(userId: string, f: TitleFilters): Promise<Paginated<TitleCard>> {
    let q = this.db.from(VIEW).select(CARD_COLUMNS, { count: "exact" }).eq("user_id", userId);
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
    if (error) fail(error, "Listado");
    const total = count ?? 0;
    return {
      items: (data ?? []).map((r) => cardFromRow(r as unknown as Record<string, unknown>)),
      total,
      page: f.page,
      limit: f.limit,
      hasMore: from + f.limit < total,
    };
  }

  async get(id: string): Promise<Title | null> {
    const { data, error } = await this.db.from(VIEW).select("*").eq("id", id).maybeSingle();
    if (error) {
      if (error.code === "22P02") return null;
      fail(error, "Título");
    }
    return data ? titleFromRow(data) : null;
  }

  async findByMedia(userId: string, mediaId: string): Promise<Title | null> {
    const { data, error } = await this.db.from(VIEW).select("*").eq("user_id", userId).eq("media_id", mediaId).maybeSingle();
    if (error) fail(error, "Búsqueda");
    return data ? titleFromRow(data) : null;
  }

  async findByFranchise(userId: string, key: string): Promise<TitleCard[]> {
    const { data, error } = await this.db
      .from(VIEW)
      .select(CARD_COLUMNS)
      .eq("user_id", userId)
      .eq("franchise_key", key)
      .order("year", { ascending: true, nullsFirst: false })
      .order("title_display", { ascending: true });
    if (error) fail(error, "Franquicia");
    return (data ?? []).map((r) => cardFromRow(r as unknown as Record<string, unknown>));
  }

  async create(input: EntryInsert): Promise<Title> {
    const row = { ...entryToRow(input), search_text: entrySearchText(input) };
    const { data, error } = await this.db.from(ENTRIES).insert(row).select("id").single();
    if (error) fail(error, "Crear");
    return (await this.get(data.id)) as Title;
  }

  async update(id: string, patch: EntryPatch): Promise<Title> {
    const row = entryToRow(patch);
    if (patch.label !== undefined || patch.rawInput !== undefined || patch.titleOverride !== undefined) {
      const cur = await this.get(id);
      if (!cur) throw new NotFoundError();
      row.search_text = entrySearchText({ ...cur, ...patch });
    }
    const { data, error } = await this.db.from(ENTRIES).update(row).eq("id", id).select("id").maybeSingle();
    if (error) fail(error, "Actualizar");
    if (!data) throw new NotFoundError();
    return (await this.get(id)) as Title;
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.db.from(ENTRIES).delete().eq("id", id);
    if (error) fail(error, "Eliminar");
  }

  async insertMany(inputs: EntryInsert[]): Promise<number> {
    let inserted = 0;
    for (let i = 0; i < inputs.length; i += 400) {
      const chunk = inputs.slice(i, i + 400).map((e) => ({ ...entryToRow(e), search_text: entrySearchText(e) }));
      const { data, error } = await this.db
        .from(ENTRIES)
        .upsert(chunk, { onConflict: "user_id,import_key", ignoreDuplicates: true })
        .select("id");
      if (error) fail(error, "Importar");
      inserted += data?.length ?? 0;
    }
    return inserted;
  }

  async nextUnprocessed(userId: string, limit: number): Promise<Title[]> {
    const { data, error } = await this.db
      .from(VIEW)
      .select("*")
      .eq("user_id", userId)
      .eq("match_status", "unprocessed")
      .order("status", { ascending: true })
      .order("sort_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) fail(error, "Cola");
    return (data ?? []).map(titleFromRow);
  }

  async requeue(userId: string, from: MatchStatus[]): Promise<number> {
    const { data, error } = await this.db
      .from(ENTRIES)
      .update({ match_status: "unprocessed" })
      .eq("user_id", userId)
      .in("match_status", from)
      .select("id");
    if (error) fail(error, "Reencolar");
    return data?.length ?? 0;
  }

  async count(userId: string): Promise<number> {
    const { count, error } = await this.db.from(ENTRIES).select("id", { count: "exact", head: true }).eq("user_id", userId);
    if (error) fail(error, "Conteo");
    return count ?? 0;
  }

  async stats(userId: string): Promise<LibraryStats> {
    const { data, error } = await this.db.rpc("user_library_stats", { p_user: userId });
    if (error) fail(error, "Estadísticas");
    const base = emptyStats();
    const d = (data ?? {}) as Partial<LibraryStats>;
    const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    return {
      ...base,
      ...d,
      byStatus: { ...base.byStatus, ...(d.byStatus ?? {}) },
      byMatch: { ...base.byMatch, ...(d.byMatch ?? {}) },
      byKind: { ...base.byKind, ...(d.byKind ?? {}) },
      averageScoreWatched: n(d.averageScoreWatched),
      averagePersonalRating: n(d.averagePersonalRating),
    };
  }

  async importRefs(userId: string): Promise<ImportRef[]> {
    const rows = await fetchAll<Record<string, unknown>>(
      (from, to) =>
        this.db
          .from(VIEW)
          .select("id, import_key, merged_inputs, title_display, status, match_status")
          .eq("user_id", userId)
          .order("id")
          .range(from, to),
      "Verificación",
    );
    return rows.map((r) => ({
      id: String(r.id),
      importKey: (r.import_key as string) ?? null,
      mergedKeys: ((r.merged_inputs ?? []) as { importKey?: string | null }[])
        .map((m) => m.importKey)
        .filter((k): k is string => Boolean(k)),
      titleDisplay: String(r.title_display),
      status: r.status as Title["status"],
      matchStatus: r.match_status as MatchStatus,
    }));
  }
}

export class SupabaseMediaRepository implements MediaRepository {
  constructor(private readonly db: SupabaseClient) {}

  async upsert(meta: MediaMetadata, display: { title: string; secondary: string | null }): Promise<string> {
    const { data, error } = await this.db
      .from("media")
      .upsert(mediaToRow(meta, display), { onConflict: "source,external_id" })
      .select("id")
      .single();
    if (error) fail(error, "Catálogo");
    return data.id;
  }

  async upsertMany(items: { meta: MediaMetadata; display: { title: string; secondary: string | null } }[]) {
    const out = new Map<string, string>();
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200).map((x) => mediaToRow(x.meta, x.display));
      const { data, error } = await this.db
        .from("media")
        .upsert(chunk, { onConflict: "source,external_id" })
        .select("id, source, external_id");
      if (error) fail(error, "Catálogo");
      for (const r of data ?? []) out.set(`${r.source}:${r.external_id}`, r.id);
    }
    return out;
  }

  async findIdByExternal(source: MetadataSource, externalId: string): Promise<string | null> {
    const { data, error } = await this.db
      .from("media")
      .select("id")
      .eq("source", source)
      .eq("external_id", externalId)
      .maybeSingle();
    if (error) fail(error, "Catálogo");
    return data?.id ?? null;
  }

  async franchiseNodes(): Promise<FranchiseNode[]> {
    const rows = await fetchAll<Record<string, unknown>>(
      (from, to) =>
        this.db
          .from("media")
          .select("id, external_id, related_external_ids, franchise_key")
          .eq("source", "anilist")
          .order("id")
          .range(from, to),
      "Franquicias",
    );
    return rows.map((r) => ({
      id: String(r.id),
      externalId: String(r.external_id),
      relatedExternalIds: (r.related_external_ids as string[]) ?? [],
      franchiseKey: (r.franchise_key as string) ?? null,
    }));
  }

  async setFranchiseKeys(updates: { id: string; franchiseKey: string | null }[]): Promise<void> {
    const byKey = new Map<string | null, string[]>();
    for (const u of updates) byKey.set(u.franchiseKey, [...(byKey.get(u.franchiseKey) ?? []), u.id]);
    for (const [key, ids] of byKey) {
      for (let i = 0; i < ids.length; i += 200) {
        const { error } = await this.db.from("media").update({ franchise_key: key }).in("id", ids.slice(i, i + 200));
        if (error) fail(error, "Franquicias");
      }
    }
  }
}

function profileFromRow(r: Record<string, unknown>): Profile {
  return {
    id: String(r.id),
    username: String(r.username),
    displayName: (r.display_name as string) ?? null,
    isPublic: Boolean(r.is_public),
  };
}

export class SupabaseProfileRepository implements ProfileRepository {
  constructor(private readonly db: SupabaseClient) {}

  async get(id: string) {
    const { data, error } = await this.db.from("profiles").select("*").eq("id", id).maybeSingle();
    if (error) fail(error, "Perfil");
    return data ? profileFromRow(data) : null;
  }

  async getByUsername(username: string) {
    const { data, error } = await this.db.from("profiles").select("*").eq("username", username.toLowerCase()).maybeSingle();
    if (error) fail(error, "Perfil");
    return data ? profileFromRow(data) : null;
  }

  async create(p: Profile) {
    const { data, error } = await this.db
      .from("profiles")
      .insert({ id: p.id, username: p.username, display_name: p.displayName, is_public: p.isPublic })
      .select("*")
      .single();
    if (error) fail(error, "Perfil");
    return profileFromRow(data);
  }

  async update(id: string, patch: Partial<Omit<Profile, "id">>) {
    const row: Record<string, unknown> = {};
    if (patch.username !== undefined) row.username = patch.username;
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.isPublic !== undefined) row.is_public = patch.isPublic;
    const { data, error } = await this.db.from("profiles").update(row).eq("id", id).select("*").single();
    if (error) fail(error, "Perfil");
    return profileFromRow(data);
  }
}

export class SupabaseImportRepository implements ImportRepository {
  constructor(private readonly db: SupabaseClient) {}

  async create(userId: string, label: string, lines: ImportLine[]) {
    const { data: imp, error } = await this.db
      .from("imports")
      .insert({ user_id: userId, label, line_count: lines.length })
      .select("id")
      .single();
    if (error) fail(error, "Importación");
    let inserted = 0;
    for (let i = 0; i < lines.length; i += 400) {
      const chunk = lines.slice(i, i + 400).map((l) => ({
        user_id: userId,
        import_id: imp.id,
        list: l.list,
        raw_input: l.rawInput,
        import_key: l.importKey,
        payload: l.payload,
        sort_order: l.sortOrder,
      }));
      const { data, error: e2 } = await this.db
        .from("import_lines")
        .upsert(chunk, { onConflict: "user_id,import_key", ignoreDuplicates: true })
        .select("id");
      if (e2) fail(e2, "Importación");
      inserted += data?.length ?? 0;
    }
    return { id: imp.id as string, inserted };
  }

  async lines(userId: string): Promise<ImportLine[]> {
    const rows = await fetchAll<Record<string, unknown>>(
      (from, to) =>
        this.db
          .from("import_lines")
          .select("import_key, list, raw_input, payload, sort_order")
          .eq("user_id", userId)
          .order("created_at")
          .order("sort_order")
          .range(from, to),
      "Líneas",
    );
    return rows.map((r) => ({
      importKey: String(r.import_key),
      list: r.list as ImportLine["list"],
      rawInput: String(r.raw_input),
      payload: (r.payload as Record<string, unknown>) ?? {},
      sortOrder: (r.sort_order as number) ?? null,
    }));
  }

  async list(userId: string): Promise<ImportSummary[]> {
    const { data, error } = await this.db
      .from("imports")
      .select("id, label, line_count, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) fail(error, "Importaciones");
    return (data ?? []).map((r) => ({ id: r.id, label: r.label, lineCount: r.line_count, createdAt: r.created_at }));
  }
}

/** The pre-multiuser `titles` table (0001). Read-only. */
export class SupabaseLegacyRepository implements LegacyRepository {
  constructor(private readonly db: SupabaseClient) {}

  async hasData() {
    const { count, error } = await this.db.from("titles").select("id", { count: "exact", head: true });
    if (error) return false; // table may not exist
    return (count ?? 0) > 0;
  }

  async all() {
    return fetchAll<Record<string, unknown>>(
      (from, to) => this.db.from("titles").select("*").order("id").range(from, to),
      "Biblioteca anterior",
    );
  }
}
