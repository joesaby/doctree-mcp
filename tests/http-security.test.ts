import { describe, test, expect } from "bun:test";
import {
  checkMcpRequest,
  guardOptionsFromEnv,
  isLoopbackHost,
  resolveHost,
  resolveMaxBodyBytes,
} from "../src/http-security";

const req = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/mcp", { method: "POST", headers });

describe("http-security", () => {
  test("binds to loopback by default", () => {
    expect(resolveHost({})).toBe("127.0.0.1");
    expect(resolveHost({ HOST: "0.0.0.0" })).toBe("0.0.0.0");
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("0.0.0.0")).toBe(false);
  });

  test("request body limit defaults to 1 MiB and can be overridden", () => {
    expect(resolveMaxBodyBytes({})).toBe(1024 * 1024);
    expect(resolveMaxBodyBytes({ MCP_MAX_BODY_BYTES: "2048" })).toBe(2048);
    expect(resolveMaxBodyBytes({ MCP_MAX_BODY_BYTES: "junk" })).toBe(1024 * 1024);
  });

  test("allows requests without Origin when no token is configured", () => {
    expect(checkMcpRequest(req(), guardOptionsFromEnv({}))).toBeNull();
  });

  test("rejects browser cross-origin requests unless allow-listed", () => {
    const opts = guardOptionsFromEnv({ MCP_ALLOWED_ORIGINS: "https://app.example.com" });
    expect(checkMcpRequest(req({ origin: "https://evil.example" }), opts)?.status).toBe(403);
    expect(checkMcpRequest(req({ origin: "https://app.example.com" }), opts)).toBeNull();
  });

  test("requires the bearer token when MCP_AUTH_TOKEN is set", () => {
    const opts = guardOptionsFromEnv({ MCP_AUTH_TOKEN: "s3cret-token" });
    expect(checkMcpRequest(req(), opts)?.status).toBe(401);
    expect(checkMcpRequest(req({ authorization: "Bearer wrong" }), opts)?.status).toBe(401);
    expect(checkMcpRequest(req({ authorization: "Bearer s3cret-token-longer" }), opts)?.status).toBe(401);
    expect(checkMcpRequest(req({ authorization: "Bearer s3cret-token" }), opts)).toBeNull();
  });
});
