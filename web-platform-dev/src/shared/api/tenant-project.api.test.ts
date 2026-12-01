/**
 * Клієнт тарифу: успіх, `403` як окремий стан і збій, який не плутається з відмовою.
 *
 * @module web-platform-dev/src/shared/api/tenant-project.api.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ raw: vi.fn() }));
vi.mock("./client", () => ({ apiFetchRaw: mocks.raw }));

const {
  fetchTenantMembers,
  removeTenantMember,
  setMemberTariff,
  transferTenantOwnership,
  TenantMembershipError,
  TenantOwnerRequiredError,
} = await import("./tenant-project.api");

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  mocks.raw.mockReset();
});

describe("учасники проєкту", () => {
  it("200 — список із тарифами", async () => {
    const members = [{ user_id: 2, role: "member", tariff: "free" }];
    mocks.raw.mockResolvedValue(response(200, { ok: true, members }));

    expect(await fetchTenantMembers()).toEqual(members);
    expect(mocks.raw).toHaveBeenCalledWith("/api/user/tenant/members");
  });

  it("403 — очікувана відмова, а не збій застосунку", async () => {
    mocks.raw.mockResolvedValue(response(403, { error: "tenant_owner_required" }));

    await expect(fetchTenantMembers()).rejects.toBeInstanceOf(TenantOwnerRequiredError);
  });

  it("500 — звичайна помилка", async () => {
    mocks.raw.mockResolvedValue(response(500, { error: "Internal error" }));

    await expect(fetchTenantMembers()).rejects.toThrow("HTTP 500");
  });
});

describe("зміна тарифу", () => {
  it("надсилає учасника й тариф, повертає новий стан", async () => {
    mocks.raw.mockResolvedValue(response(200, { ok: true, user_id: 2, tariff: "pro" }));

    expect(await setMemberTariff(2, "pro")).toMatchObject({ user_id: 2, tariff: "pro" });
    expect(mocks.raw).toHaveBeenCalledWith("/api/user/tenant/tariff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: 2, tariff: "pro" }),
    });
  });

  it("403 — та сама відмова, що й у списку", async () => {
    mocks.raw.mockResolvedValue(response(403, { error: "tenant_owner_required" }));

    await expect(setMemberTariff(2, "free")).rejects.toBeInstanceOf(TenantOwnerRequiredError);
  });

  it("400 називає причину з тіла", async () => {
    mocks.raw.mockResolvedValue(response(400, { error: "invalid_tariff" }));

    await expect(setMemberTariff(2, "pro")).rejects.toThrow("invalid_tariff");
  });
});

describe("членство", () => {
  it("відкликання шле DELETE з номером учасника", async () => {
    mocks.raw.mockResolvedValue(response(200, { ok: true }));

    await removeTenantMember(2);

    expect(mocks.raw).toHaveBeenCalledWith("/api/user/tenant/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: 2 }),
    });
  });

  it("відмова несе код сервера, щоб екран назвав причину", async () => {
    mocks.raw.mockResolvedValue(response(409, { error: "owner_cannot_remove" }));

    await expect(removeTenantMember(5)).rejects.toMatchObject({
      code: "owner_cannot_remove",
    });
  });

  it("передавання власності шле PUT і не вдає успіх на відмові", async () => {
    mocks.raw.mockResolvedValue(response(409, { error: "target_is_owner" }));

    await expect(transferTenantOwnership(5)).rejects.toBeInstanceOf(TenantMembershipError);
    expect(mocks.raw).toHaveBeenCalledWith("/api/user/tenant/owner", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: 5 }),
    });

    mocks.raw.mockResolvedValue(response(200, { ok: true }));
    await expect(transferTenantOwnership(5)).resolves.toBeUndefined();
  });
});
