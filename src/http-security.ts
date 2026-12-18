/**
 * Request guards for the HTTP transport.
 *
 * - Binds to loopback unless HOST says otherwise.
 * - Optional bearer-token auth (MCP_AUTH_TOKEN) on /mcp.
 * - Rejects browser cross-origin requests (Origin header not allow-listed),
 *   which blocks CSRF and DNS-rebinding against a local server.
 */

import { timingSafeEqual } from "node:crypto";

/** Hostnames that only accept connections from the local machine. */
export function isLoopbackHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  return h === "127.0.0.1" || h === "::1" || h === "[::1]" || h === "localhost";
}

export function resolveHost(env: Record<string, string | undefined>): string {
  return env.HOST?.trim() || "127.0.0.1";
}

/** Largest accepted request body, in bytes (default 1 MiB). */
export function resolveMaxBodyBytes(env: Record<string, string | undefined>): number {
  const n = parseInt(env.MCP_MAX_BODY_BYTES ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 1024 * 1024;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    // Compare against itself to keep timing roughly constant.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export interface GuardOptions {
  authToken?: string;
  /** Allowed values of the Origin header. Requests without Origin pass. */
  allowedOrigins?: string[];
}

export function guardOptionsFromEnv(env: Record<string, string | undefined>): GuardOptions {
  return {
    authToken: env.MCP_AUTH_TOKEN || undefined,
    allowedOrigins: (env.MCP_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

/** Returns a rejection Response, or null when the request may proceed. */
export function checkMcpRequest(req: Request, opts: GuardOptions): Response | null {
  const origin = req.headers.get("origin");
  if (origin && !(opts.allowedOrigins ?? []).includes(origin)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (opts.authToken) {
    const header = req.headers.get("authorization") ?? "";
    const m = /^Bearer\s+(.+)$/i.exec(header);
    if (!m || !safeEqual(m[1].trim(), opts.authToken)) {
      return new Response("Unauthorized", {
        status: 401,
        headers: { "WWW-Authenticate": "Bearer" },
      });
    }
  }
  return null;
}
