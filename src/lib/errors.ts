import type { ErrorCode, ErrorInfo } from "./appStrings";

/** An error with a translatable code. The message is what gets logged. */
export class AppError extends Error {
  constructor(
    public code: ErrorCode | "generic",
    message: string = code,
    public params?: ErrorInfo["params"]
  ) {
    super(message);
  }
}

export function toErrorInfo(err: unknown): ErrorInfo {
  const detail = err instanceof Error ? err.message : undefined;
  return err instanceof AppError ? { code: err.code, params: err.params, detail } : { code: "generic", detail };
}

/** The error of a failed API response: {error, code?, params?}. */
export function apiError(body: { error?: string; code?: ErrorCode; params?: ErrorInfo["params"] }): AppError {
  return new AppError(body.code || "generic", body.error, body.params);
}
