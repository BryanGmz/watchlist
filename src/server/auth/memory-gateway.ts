import "server-only";
import { randomUUID, scryptSync, timingSafeEqual, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { UnauthorizedError, ValidationError } from "../lib/errors";
import type { MemoryDb } from "../repositories/memory";
import type { AuthGateway, AuthUser } from "./gateway";

const COOKIE = "wl_dev_session";
const MAX_AGE = 60 * 60 * 24 * 30;

function hash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

function verify(password: string, stored: string) {
  const [salt, h] = stored.split(":");
  const a = scryptSync(password, salt, 32);
  return timingSafeEqual(a, Buffer.from(h, "hex"));
}

/** Local auth for DATA_DRIVER=memory: users in the memory DB, JWT cookie. */
export class MemoryAuthGateway implements AuthGateway {
  private readonly key: Uint8Array;
  constructor(
    private readonly db: MemoryDb,
    secret: string,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  private async setSession(user: AuthUser) {
    const token = await new SignJWT({ email: user.email })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setExpirationTime(`${MAX_AGE}s`)
      .sign(this.key);
    (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: MAX_AGE });
  }

  async signUp(email: string, password: string) {
    if (password.length < 6) throw new ValidationError("La contraseña debe tener al menos 6 caracteres");
    const normalized = email.trim().toLowerCase();
    if (this.db.t.users.some((u) => u.email === normalized)) throw new ValidationError("Ese correo ya tiene cuenta. Entra con él.");
    const user = { id: randomUUID(), email: normalized, passwordHash: hash(password) };
    this.db.t.users.push(user);
    this.db.save();
    await this.setSession(user);
    return { userId: user.id, needsConfirmation: false };
  }

  async signIn(email: string, password: string) {
    const user = this.db.t.users.find((u) => u.email === email.trim().toLowerCase());
    if (!user || !verify(password, user.passwordHash)) throw new UnauthorizedError("Correo o contraseña incorrectos");
    await this.setSession(user);
    return { id: user.id, email: user.email };
  }

  async signOut() {
    (await cookies()).delete(COOKIE);
  }

  async currentUser(): Promise<AuthUser | null> {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ["HS256"] });
      return payload.sub ? { id: payload.sub, email: (payload.email as string) ?? null } : null;
    } catch {
      return null;
    }
  }

  async oauthUrl(): Promise<string> {
    throw new ValidationError("Google no está disponible en modo local");
  }

  async exchangeCode() {}

  async providerEnabled() {
    return false;
  }
}
