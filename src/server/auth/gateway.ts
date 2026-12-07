/** Authentication port. One instance per request (it reads/writes cookies). */
export interface AuthUser {
  id: string;
  email: string | null;
  /** From the identity provider (e.g. Google), when available. */
  name?: string | null;
  avatarUrl?: string | null;
}

export interface AuthGateway {
  signUp(email: string, password: string, redirectTo: string): Promise<{ userId: string | null; needsConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  currentUser(): Promise<AuthUser | null>;
  oauthUrl(provider: "google", redirectTo: string): Promise<string>;
  exchangeCode(code: string): Promise<void>;
  /** Is this social provider switched on in the auth backend? */
  providerEnabled(provider: "google"): Promise<boolean>;
}
