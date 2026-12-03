import type { Context, Next } from "hono";
import type { ServiceEnv } from "../../env.js";

const AM_HEADER = "x-am-email";

export interface AmContext {
  amEmail: string;
}

declare module "hono" {
  interface ContextVariableMap {
    am: AmContext;
    serviceEnv: ServiceEnv;
  }
}

/** Resolves mock AM identity from X-AM-Email (RBAC stub). */
export function amContextMiddleware(defaultAmEmail: string) {
  return async (c: Context, next: Next): Promise<Response | void> => {
    const header = c.req.header(AM_HEADER);
    c.set("am", {
      amEmail: (header ?? defaultAmEmail).toLowerCase(),
    });
    await next();
  };
}