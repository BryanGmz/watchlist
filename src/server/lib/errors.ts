export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends AppError {
  constructor(message = "No encontrado") {
    super(message, 404, "not_found");
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, "validation_error", details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Necesitas iniciar sesión para hacer cambios") {
    super(message, 401, "unauthorized");
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 409, "conflict", details);
  }
}

export class RateLimitedError extends AppError {
  constructor(public readonly retryAfterMs: number, provider: string) {
    super(`Límite de peticiones de ${provider}. Reintentando en ${Math.ceil(retryAfterMs / 1000)}s`, 429, "rate_limited", {
      retryAfterMs,
    });
  }
}

export class ProviderError extends AppError {
  constructor(provider: string, message: string) {
    super(`${provider}: ${message}`, 502, "provider_error");
  }
}

export class ConfigError extends AppError {
  constructor(message: string) {
    super(message, 500, "config_error");
  }
}
