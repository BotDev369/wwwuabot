/**
 * Гейт фіч в API: вимкнена фіча — `404`, чужий шлях не резолвить проєкт.
 *
 * @module api-dev/src/shared/features.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "./types";

interface Resolution {
  ok: boolean;
  tenant?: { id: number; key: string; name: string; status: string };
  response?: Response;
}

const state = vi.hoisted(() => ({
  featureEnabled: false,
  resolution: {
    ok: true,
    tenant: { id: 7, key: "qa", name: "qa", status: "active" },
  } as Resolution,
  resolves: 0,
}));

vi.mock("./tenant", () => ({
  resolveTenant: async () => {
    state.resolves += 1;
    return state.resolution;
  },
}));

const { enforceFeatureAccess } = await import("./features");

function makeEnv(): { env: Env; log: string[] } {
  const log: string[] = [];
  let sql = "";
  const statement = {
    bind: () => statement,
    first: async () => {
      if (/FROM tenant_features/.test(sql)) return state.featureEnabled ? null : { enabled: 0 };
      return null;
    },
    all: async () => ({ results: [] }),
    run: async () => ({ success: true }),
  };
  const db = {
    prepare(query: string) {
      sql = query;
      log.push(query);
      return statement;
    },
  };
  return { env: { DB: db } as unknown as Env, log };
}

const request = (path: string): Request => new Request(`https://api.test${path}`);

beforeEach(() => {
  state.featureEnabled = false;
  state.resolves = 0;
});

describe("enforceFeatureAccess", () => {
  it("вимкнена фіча — 404 із причиною, а не порожній список", async () => {
    const { env } = makeEnv();
    const response = await enforceFeatureAccess(
      request("/api/user/shop/products"),
      env,
      "/api/user/shop/products",
    );

    expect(response?.status).toBe(404);
    expect(await response?.json()).toEqual({ ok: false, error: "feature_disabled" });
  });

  it("увімкнена фіча проходить", async () => {
    state.featureEnabled = true;
    const { env } = makeEnv();
    const response = await enforceFeatureAccess(request("/api/user/shop"), env, "/api/user/shop");

    expect(response).toBeNull();
  });

  it("шлях поза фічами не резолвить проєкт", async () => {
    const { env } = makeEnv();
    const response = await enforceFeatureAccess(
      request("/api/user/profile"),
      env,
      "/api/user/profile",
    );

    expect(response).toBeNull();
    expect(state.resolves).toBe(0);
  });

  it("схожий, але не свій префікс — не фіча", async () => {
    const { env } = makeEnv();
    const response = await enforceFeatureAccess(
      request("/api/user/shopping"),
      env,
      "/api/user/shopping",
    );

    expect(response).toBeNull();
    expect(state.resolves).toBe(0);
  });

  it("відмова резолвера не підміняється 404 фічі", async () => {
    state.resolution = { ok: false, response: new Response(null, { status: 403 }) };
    const { env } = makeEnv();
    const response = await enforceFeatureAccess(request("/api/user/shop"), env, "/api/user/shop");

    expect(response).toBeNull();
  });
});
