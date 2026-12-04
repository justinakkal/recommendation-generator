import type { MiddlewareHandler } from "hono";
import { logInfo } from "./log.js";

export interface RequestLogOptions {
  /** Paths to omit from access logs (exact pathname match). */
  skipPaths?: string[];
}

const DEFAULT_SKIP = ["/health"];

export function requestLogMiddleware(
  options: RequestLogOptions = {},
): MiddlewareHandler {
  const skip = new Set(options.skipPaths ?? DEFAULT_SKIP);
  return async (c, next) => {
    const started = Date.now();
    await next();
    const path = new URL(c.req.url).pathname;
    if (skip.has(path)) return;
    logInfo("http", `${c.req.method} ${path}`, {
      status: c.res.status,
      ms: Date.now() - started,
    });
  };
}