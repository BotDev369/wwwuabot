// @vitest-environment jsdom
/**
 * «Проєкти» — перемикач режиму входу без SQL: стан приходить зі списку, зміна
 * йде назад одним шляхом і не перекидає екран.
 *
 * @module web-admin-dev/src/pages/projects/ProjectsPage.dom.test
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = {
  list: vi.fn(),
  update: vi.fn(),
};

vi.mock("../../shared/api/tenants.api", () => ({
  listAdminTenants: (...args: unknown[]) => api.list(...args),
  updateTenantJoinMode: (...args: unknown[]) => api.update(...args),
}));

const { ProjectsPage } = await import("./ProjectsPage");
const labels = (await import("./projects-labels.json")).default;

const SHOP = {
  id: 7,
  key: "shop",
  name: "Shop",
  status: "active",
  members: 3,
  join_mode: "request",
};
const OPEN = { ...SHOP, id: 8, key: "club", name: "Club", join_mode: "open", members: 0 };
const OLD = { ...SHOP, id: 9, key: "old", name: "Old", status: "archived" };

beforeEach(() => {
  api.list.mockReset();
  api.update.mockReset();
  api.list.mockResolvedValue([SHOP, OPEN, OLD]);
  api.update.mockImplementation(async (id: number, join_mode: string) => ({
    ...(id === 7 ? SHOP : OPEN),
    join_mode,
  }));
});

afterEach(cleanup);

describe("список проєктів", () => {
  it("показує режим кожного проєкту й кількість членів", async () => {
    render(<ProjectsPage />);

    const shop = await screen.findByRole("switch", { name: /Shop · shop/ });
    const club = screen.getByRole("switch", { name: /Club · club/ });

    expect(shop.getAttribute("aria-checked")).toBe("false");
    expect(club.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Членів: 3 · за проханням")).toBeTruthy();
  });

  it("перемикання пише `open` саме тому проєкту й показує новий стан", async () => {
    render(<ProjectsPage />);

    const shop = await screen.findByRole("switch", { name: /Shop · shop/ });
    await userEvent.click(shop);

    await waitFor(() => expect(api.update).toHaveBeenCalledWith(7, "open"));
    await waitFor(() => expect(shop.getAttribute("aria-checked")).toBe("true"));
    expect(api.update).toHaveBeenCalledTimes(1);
  });

  it("вимкнений проєкт перемикати не можна", async () => {
    render(<ProjectsPage />);

    const old = await screen.findByRole("switch", { name: /Old · old/ });

    expect((old as HTMLButtonElement).disabled).toBe(true);
  });

  it("помилка збереження не вдає успіх", async () => {
    api.update.mockRejectedValue(new Error("HTTP 500"));
    render(<ProjectsPage />);

    const shop = await screen.findByRole("switch", { name: /Shop · shop/ });
    await userEvent.click(shop);

    expect(await screen.findByText("HTTP 500")).toBeTruthy();
    expect(shop.getAttribute("aria-checked")).toBe("false");
  });

  it("збій завантаження каже про це й дає спробувати ще", async () => {
    api.list.mockRejectedValueOnce(new Error("HTTP 500"));
    api.list.mockResolvedValueOnce([SHOP]);
    render(<ProjectsPage />);

    expect(await screen.findByText(`${labels.loadFailed}: HTTP 500`)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: labels.retry }));

    expect(await screen.findByRole("switch", { name: /Shop · shop/ })).toBeTruthy();
  });
});
