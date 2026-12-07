import "server-only";
import type { Profile } from "../../shared/domain";
import type { AuthUser } from "../auth/gateway";
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from "../lib/errors";
import type { ProfileRepository } from "../repositories/ports";

export const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export function sanitizeUsername(input: string): string {
  const base = input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return base.length >= 3 ? base : `${base}user`.slice(0, 24);
}

export interface ViewContext {
  ownerId: string;
  owner: Profile;
  isOwner: boolean;
}

/** Profiles and who may see whose list. */
export class ProfileService {
  constructor(private readonly profiles: ProfileRepository) {}

  get(id: string) {
    return this.profiles.get(id);
  }

  async usernameTaken(username: string) {
    return Boolean(await this.profiles.getByUsername(username.trim().toLowerCase()));
  }

  /** Returns the user's profile, creating one on first use. */
  async ensure(user: AuthUser, preferred?: string): Promise<Profile> {
    const existing = await this.profiles.get(user.id);
    if (existing) return existing;
    const base = sanitizeUsername(preferred || user.email?.split("@")[0] || "usuario");
    for (let attempt = 0; attempt < 6; attempt++) {
      const username = attempt === 0 ? base : `${base.slice(0, 24)}${Math.floor(Math.random() * 9000 + 1000)}`;
      if (await this.profiles.getByUsername(username)) continue;
      try {
        return await this.profiles.create({ id: user.id, username, displayName: user.name ?? null, isPublic: true });
      } catch (e) {
        if (!(e instanceof ConflictError)) throw e;
      }
    }
    throw new ConflictError("No pude crear tu perfil, intenta de nuevo");
  }

  async update(id: string, patch: { username?: string; displayName?: string | null; isPublic?: boolean }) {
    if (patch.username !== undefined) {
      patch.username = patch.username.trim().toLowerCase();
      if (!USERNAME_RE.test(patch.username)) {
        throw new ValidationError("El usuario debe tener 3–30 caracteres: letras minúsculas, números o _");
      }
      const taken = await this.profiles.getByUsername(patch.username);
      if (taken && taken.id !== id) throw new ConflictError("Ese nombre de usuario ya está en uso");
    }
    return this.profiles.update(id, patch);
  }

  /**
   * Resolves whose list is being viewed: `username` (public profile) or the
   * signed-in user. Private profiles look like they don't exist to others.
   */
  async view(username: string | undefined, viewer: AuthUser | null): Promise<ViewContext> {
    if (!username) {
      if (!viewer) throw new UnauthorizedError("Inicia sesión para ver tu lista");
      const owner = await this.ensure(viewer);
      return { ownerId: viewer.id, owner, isOwner: true };
    }
    const owner = await this.profiles.getByUsername(username);
    if (!owner) throw new NotFoundError("Ese perfil no existe");
    const isOwner = viewer?.id === owner.id;
    if (!owner.isPublic && !isOwner) throw new NotFoundError("Ese perfil no existe o es privado");
    return { ownerId: owner.id, owner, isOwner };
  }

  /** Can `viewer` read entries that belong to `ownerId`? */
  async canRead(ownerId: string, viewer: AuthUser | null): Promise<boolean> {
    if (viewer?.id === ownerId) return true;
    const owner = await this.profiles.get(ownerId);
    return Boolean(owner?.isPublic);
  }
}
