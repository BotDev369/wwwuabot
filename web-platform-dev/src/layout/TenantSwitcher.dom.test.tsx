// @vitest-environment jsdom
/**
 * Перемикач спільнот: показується лише коли є що перемикати, пише вибір і
 * веде на головну обраної спільноти.
 *
 * @module web-platform-dev/src/layout/TenantSwitcher.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

const api = { fetchMyTenants: vi.fn(), selectTenant: vi.fn() };
const screens = { reload: vi.fn() };

vi.mock("@/shared/api/tenants.api", () => ({
  fetchMyTenants: () => api.fetchMyTenants(),
  selectTenant: (...args: unknown[]) => api.selectTenant(...args),
}));
vi.mock("./useScreens", () => ({ useScreens: () => ({ reload: screens.reload }) }));

const { TenantSwitcher } = await import("./TenantSwitcher");

const HERBS = { id: 7, key: "herbs", name: "Лікарські рослини", role: "owner" };
const PLANS = { id: 8, key: "plans", name: "Планування", role: "member" };

function Probe(): ReactElement {
  const location = useLocation();
  return <span data-testid="path">{location.pathname}</span>;
}

function renderSwitcher(path = "/notes") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <TenantSwitcher />
      <Probe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.fetchMyTenants.mockResolvedValue({ tenants: [HERBS, PLANS], current: "herbs" });
  api.selectTenant.mockResolvedValue(undefined);
});

describe("перемикач спільнот", () => {
  it("немає спільнот — немає смуги", async () => {
    api.fetchMyTenants.mockResolvedValue({ tenants: [], current: "main" });
    const { container } = renderSwitcher();

    await waitFor(() => expect(api.fetchMyTenants).toHaveBeenCalled());
    expect(container.querySelector(".wb-tenant-switch")).toBeNull();
  });

  it("показує простір і мої спільноти, поточна — обрана", async () => {
    renderSwitcher();

    const select = (await screen.findByLabelText("Спільнота")) as HTMLSelectElement;
    await waitFor(() => expect(select.value).toBe("herbs"));

    expect([...select.options].map((option) => option.textContent)).toEqual([
      "Простір",
      "Лікарські рослини",
      "Планування",
    ]);
  });

  it("вибір пише спільноту, перечитує екрани й веде на головну", async () => {
    renderSwitcher();
    const select = await screen.findByLabelText("Спільнота");
    await waitFor(() => expect((select as HTMLSelectElement).value).toBe("herbs"));

    fireEvent.change(select, { target: { value: "plans" } });

    await waitFor(() => expect(api.selectTenant).toHaveBeenCalledWith("plans"));
    expect(localStorage.getItem("wb.platform.tenant")).toBe("plans");
    expect(screens.reload).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/"));
  });

  it("відмова сервера лишає старий вибір і каже про це", async () => {
    api.selectTenant.mockRejectedValue(new Error("tenant_forbidden"));
    renderSwitcher();
    const select = await screen.findByLabelText("Спільнота");
    await waitFor(() => expect((select as HTMLSelectElement).value).toBe("herbs"));

    fireEvent.change(select, { target: { value: "plans" } });

    await screen.findByText("Не вдалося перемкнути спільноту. Спробуйте ще.");
    expect(localStorage.getItem("wb.platform.tenant")).toBeNull();
    expect((select as HTMLSelectElement).value).toBe("herbs");
  });
});
