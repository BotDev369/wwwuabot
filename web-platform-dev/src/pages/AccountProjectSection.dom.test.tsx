// @vitest-environment jsdom
/**
 * «Проєкт» в акаунті: член бачить вихід, власник — ні, головний проєкт мовчить.
 *
 * @module web-platform-dev/src/pages/AccountProjectSection.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { TenantEntry } from "@/shared/api/tenant-entry.api";

const entryApi = { fetchTenantEntry: vi.fn() };
const projectApi = { leaveTenant: vi.fn() };
const hooks = { confirm: vi.fn(), reload: vi.fn() };

vi.mock("@/shared/api/tenant-entry.api", () => ({
  fetchTenantEntry: (...args: unknown[]) => entryApi.fetchTenantEntry(...args),
}));
vi.mock("@/shared/api/tenant-project.api", () => ({
  leaveTenant: (...args: unknown[]) => projectApi.leaveTenant(...args),
}));
vi.mock("@wwwuabot/ui/dialog", () => ({ useDialog: () => ({ confirm: hooks.confirm }) }));
vi.mock("@/layout/useScreens", () => ({ useScreens: () => ({ reload: hooks.reload }) }));

const { AccountProjectSection } = await import("./AccountProjectSection");

const member: TenantEntry = {
  tenant: { id: 7, key: "shop", name: "Крамниця" },
  mode: "open",
  member: true,
  owner: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  hooks.confirm.mockResolvedValue(true);
  entryApi.fetchTenantEntry.mockResolvedValue(member);
  projectApi.leaveTenant.mockResolvedValue(undefined);
});

describe("вихід із проєкту в акаунті", () => {
  it("член виходить: підтвердження, запит і перечитування екранів", async () => {
    render(<AccountProjectSection />);

    const button = await screen.findByRole("button", { name: "Вийти зі спільноти" });
    button.click();

    await waitFor(() => expect(projectApi.leaveTenant).toHaveBeenCalledTimes(1));
    expect(hooks.confirm).toHaveBeenCalledTimes(1);
    await screen.findByText("Ви вийшли зі спільноти.");
    expect(hooks.reload).toHaveBeenCalledTimes(1);
  });

  it("скасоване підтвердження не виходить", async () => {
    hooks.confirm.mockResolvedValue(false);
    render(<AccountProjectSection />);

    (await screen.findByRole("button", { name: "Вийти зі спільноти" })).click();

    await waitFor(() => expect(hooks.confirm).toHaveBeenCalled());
    expect(projectApi.leaveTenant).not.toHaveBeenCalled();
  });

  it("власник бачить пояснення, а не кнопку", async () => {
    entryApi.fetchTenantEntry.mockResolvedValue({ ...member, owner: true });
    render(<AccountProjectSection />);

    await screen.findByText("Ви власник спільноти — вийти не можна.");
    expect(screen.queryByRole("button", { name: "Вийти зі спільноти" })).toBeNull();
  });

  it("у головному проєкті секції немає", async () => {
    entryApi.fetchTenantEntry.mockResolvedValue({
      ...member,
      tenant: { id: 1, key: "main", name: "main" },
    });
    const { container } = render(<AccountProjectSection />);

    await waitFor(() => expect(entryApi.fetchTenantEntry).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
