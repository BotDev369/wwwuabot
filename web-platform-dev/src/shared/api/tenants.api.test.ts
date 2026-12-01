/**
 * Спільноти людини: список і вибір. Помилка вибору мусить дійти до перемикача
 * кодом, а не мовчазним «ок» — інакше людина думає, що вже в іншій спільноті.
 *
 * @module web-platform-dev/src/shared/api/tenants.api.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ raw: vi.fn() }));
vi.mock("./client", () => ({ apiFetchRaw: mocks.raw }));

const { fetchMyTenants, selectTenant } = await import("./tenants.api");

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SHOP = { id: 7, key: "shop", name: "Крамниця", role: "owner" };

beforeEach(() => {
  mocks.raw.mockReset();
});

describe("мої спільноти", () => {
  it("список і поточна спільнота приїжджають разом", async () => {
    mocks.raw.mockResolvedValue(response(200, { tenants: [SHOP], current: "shop" }));

    expect(await fetchMyTenants()).toEqual({ tenants: [SHOP], current: "shop" });
  });

  it("порожня відповідь — це простір, а не помилка", async () => {
    mocks.raw.mockResolvedValue(response(200, {}));

    expect(await fetchMyTenants()).toEqual({ tenants: [], current: "main" });
  });

  it("збій мережі — виняток: без списку перемикача немає", async () => {
    mocks.raw.mockResolvedValue(response(500, { error: "Internal error" }));

    await expect(fetchMyTenants()).rejects.toThrow("HTTP 500");
  });
});

describe("вибір спільноти", () => {
  it("успіх шле ключ на сервер", async () => {
    mocks.raw.mockResolvedValue(response(200, { tenant: SHOP }));

    await selectTenant("shop");

    expect(mocks.raw).toHaveBeenCalledWith(
      "/api/user/tenant/select",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ key: "shop" }) }),
    );
  });

  it("чужа спільнота — код відмови, а не тихий успіх", async () => {
    mocks.raw.mockResolvedValue(response(403, { error: "tenant_forbidden" }));

    await expect(selectTenant("shop")).rejects.toThrow("tenant_forbidden");
  });

  it("без коду в тілі лишається статус", async () => {
    mocks.raw.mockResolvedValue(new Response("nope", { status: 502 }));

    await expect(selectTenant("shop")).rejects.toThrow("HTTP 502");
  });
});
