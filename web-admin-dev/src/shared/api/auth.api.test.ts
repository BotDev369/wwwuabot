/**
 * Клієнт входу: стан сесії і те, що саме їде на сервер.
 *
 * @module web-admin-dev/src/shared/api/auth.api.test
 */

import { describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  seen: [] as Array<{ endpoint: string; body?: unknown; method?: string }>,
  reply: {} as Record<string, unknown>,
}));

vi.mock("./client", () => ({
  apiFetch: async (endpoint: string, options: RequestInit = {}) => {
    calls.seen.push({
      endpoint,
      method: options.method,
      body: options.body ? JSON.parse(String(options.body)) : undefined,
    });
    return calls.reply[endpoint] ?? { authenticated: false, expiresAt: null };
  },
}));

const { checkAuth, fetchAdminSession, login, logout } = await import("./auth.api");

describe("auth.api", () => {
  it("з сесією — authenticated true і термін", async () => {
    calls.reply["/auth/check"] = { authenticated: true, expiresAt: 123 };
    const session = await fetchAdminSession();
    expect(session).toEqual({ authenticated: true, expiresAt: 123 });
    expect(await checkAuth()).toBe(true);
  });

  it("без входу — false", async () => {
    calls.reply["/auth/check"] = { authenticated: false, expiresAt: null };
    expect(await checkAuth()).toBe(false);
  });

  it("вхід і вихід — POST із паролем", async () => {
    calls.seen = [];
    calls.reply["/auth/check"] = { authenticated: false, expiresAt: null };
    await login("пароль");
    await logout();

    expect(calls.seen[0]).toEqual({
      endpoint: "/auth/login",
      method: "POST",
      body: { password: "пароль" },
    });
    expect(calls.seen[1]).toMatchObject({ endpoint: "/auth/logout", method: "POST" });
  });
});
