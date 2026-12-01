// @vitest-environment jsdom
/**
 * «Фічі» — перемикач проєкту без SQL: стан приходить зі списку, зміна йде назад
 * одним шляхом і не перекидає екран.
 *
 * @module web-admin-dev/src/pages/features/FeaturesPage.dom.test
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = {
  list: vi.fn(),
  update: vi.fn(),
};

vi.mock("../../shared/api/features.api", () => ({
  listTenantFeatures: (...args: unknown[]) => api.list(...args),
  updateTenantFeature: (...args: unknown[]) => api.update(...args),
}));

const tenantsApi = { list: vi.fn() };
vi.mock("../../shared/api/tenants.api", () => ({
  listActiveTenants: tenantsApi.list,
  listAdminTenants: tenantsApi.list,
}));

const { FeaturesPage } = await import("./FeaturesPage");
const { useSelectedTenant } = await import("../tenant/selected-tenant.store");

const FEATURES = [
  { key: "day", title: "Мій день", enabled: true },
  { key: "shops", title: "Крамниці", enabled: false },
];

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useSelectedTenant.setState({ key: "main" });
  api.list.mockResolvedValue(FEATURES);
  api.update.mockResolvedValue(undefined);
  tenantsApi.list.mockResolvedValue([
    { id: 1, key: "main", name: "main", status: "active" },
    { id: 2, key: "shop-a", name: "Магазин", status: "active" },
  ]);
});

afterEach(() => {
  cleanup();
});

describe("FeaturesPage", () => {
  it("показує фічі проєкту з їхнім станом", async () => {
    render(<FeaturesPage />);

    expect(await screen.findByRole("switch", { name: "Крамниці" })).toHaveProperty(
      "ariaChecked",
      "false",
    );
    expect(screen.getByRole("switch", { name: "Мій день" })).toHaveProperty("ariaChecked", "true");
    expect(api.list).toHaveBeenCalledWith("main");
  });

  it("перемикач пише той самий проєкт і той самий ключ", async () => {
    render(<FeaturesPage />);
    const shops = await screen.findByRole("switch", { name: "Крамниці" });

    await userEvent.click(shops);

    await waitFor(() => expect(api.update).toHaveBeenCalledWith("main", "shops", true));
    await waitFor(() => expect(shops).toHaveProperty("ariaChecked", "true"));
  });

  it("інший проєкт — інший список", async () => {
    render(<FeaturesPage />);
    await screen.findByRole("switch", { name: "Крамниці" });

    await userEvent.selectOptions(await screen.findByLabelText("Спільнота"), "shop-a");

    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith("shop-a"));
  });

  it("⛔ збій запису показує причину, а не тихо перекидає перемикач", async () => {
    api.update.mockRejectedValueOnce(new Error("tenant_not_found"));

    render(<FeaturesPage />);
    const shops = await screen.findByRole("switch", { name: "Крамниці" });
    await userEvent.click(shops);

    expect(await screen.findByText(/Спільнота недоступна/)).toBeTruthy();
    expect(shops).toHaveProperty("ariaChecked", "false");
  });

  it("⛔ збій читання дає повторити", async () => {
    api.list.mockRejectedValueOnce(new Error("Немає доступу"));

    render(<FeaturesPage />);

    expect(await screen.findByText("Не вдалося завантажити фічі: Немає доступу")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще" }));
    expect(await screen.findByRole("switch", { name: "Крамниці" })).toBeTruthy();
  });
});
