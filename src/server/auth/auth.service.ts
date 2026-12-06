import "server-only";
import { timingSafeEqual, createHash } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { UnauthorizedError } from "../lib/errors";

export const SESSION_COOKIE = "wl_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** Single-owner auth: one admin password, a signed JWT in an httpOnly cookie. */
export class AuthService {
  private readonly key: Uint8Array;

  constructor(
    private readonly adminPassword: string | undefined,
    sessionSecret: string | undefined,
  ) {
    this.key = new TextEncoder().encode(sessionSecret ?? "");
  }

  get configured() {
    return Boolean(this.adminPassword) && this.key.length >= 16;
  }

  private passwordMatches(input: string): boolean {
    if (!this.adminPassword) return false;
    const a = createHash("sha256").update(input).digest();
    const b = createHash("sha256").update(this.adminPassword).digest();
    return timingSafeEqual(a, b);
  }

  async login(password: string): Promise<string> {
    if (!this.configured || !this.passwordMatches(password)) {
      throw new UnauthorizedError("Contraseña incorrecta");
    }
    return new SignJWT({ role: "admin" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${SESSION_MAX_AGE}s`)
      .sign(this.key);
  }

  async isAdmin(token: string | undefined): Promise<boolean> {
    if (!token || !this.configured) return false;
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ["HS256"] });
      return payload.role === "admin";
    } catch {
      return false;
    }
  }
}
