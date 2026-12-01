// @vitest-environment jsdom
/**
 * «Проєкт»: власник бачить і перемикає тариф, учасник не бачить керування, а
 * `403` від сервера читається як стан, а не як поломка.
 *
 * @module web-platform-dev/src/pages/project/ProjectPage.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { TenantEntry } from "@/shared/api/tenant-entry.api";

const entryApi = { fetchTenantEntry: vi.fn() };
const projectApi = {
  fetchTenantMembers: vi.fn(),
  setMemberTariff: vi.fn(),
  removeTenantMember: vi.fn(),
  transferTenantOwnership: vi.fn(),
  TenantOwnerRequiredError: class TenantOwnerRequiredError extends Error {},
  TenantMembershipError: class TenantMembershipError extends Error {},
};
const hooks = { confirm: vi.fn() };

vi.mock("@/shared/api/tenant-entry.api", () => ({
  fetchTenantEntry: (...args: unknown[]) => entryApi.fetchTenantEntry(...args),
}));
vi.mock("@/shared/api/tenant-project.api", () => ({
  fetchTenantMembers: (...args: unknown[]) => projectApi.fetchTenantMembers(...args),
  setMemberTariff: (...args: unknown[]) => projectApi.setMemberTariff(...args),
  removeTenantMember: (...args: unknown[]) => projectApi.removeTenantMember(...args),
  transferTenantOwnership: (...args: unknown[]) => projectApi.transferTenantOwnership(...args),
  TenantOwnerRequiredError: projectApi.TenantOwnerRequiredError,
  TenantMembershipError: projectApi.TenantMembershipError,
}));
vi.mock("@wwwuabot/ui/nav", () => ({ useScreenChrome: () => {} }));
vi.mock("@wwwuabot/ui/dialog", () => ({ useDialog: () => ({ confirm: hooks.confirm }) }));

const { ProjectPage } = await import("./ProjectPage");

const owner: TenantEntry = {
  tenant: { id: 7, key: "shop", name: "Крамниця" },
  mode: "open",
  member: true,
  owner: true,
};
const member: TenantEntry = { ...owner, owner: false };

const person = (id: number, tariff: "free" | "pro") => ({
  user_id: id,
  role: "member",
  first_name: `Людина ${id}`,
  last_name: "",
  username: null,
  tariff,
});

beforeEach(() => {
  vi.clearAllMocks();
  entryApi.fetchTenantEntry.mockResolvedValue(owner);
  projectApi.fetchTenantMembers.mockResolvedValue([person(2, "free")]);
  hooks.confirm.mockResolvedValue(true);
});

describe("екран «Проєкт»", () => {
  it("власник бачить перемикач і після зміни — новий стан без перезавантаження", async () => {
    projectApi.setMemberTariff.mockResolvedValue({ user_id: 2, tariff: "pro" });
    render(<ProjectPage />);

    const toggle = await screen.findByRole("switch", { name: "Людина 2" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");

    toggle.click();

    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    expect(projectApi.setMemberTariff).toHaveBeenCalledWith(2, "pro");
  });

  it("учасник не бачить керування тарифом і списку учасників", async () => {
    entryApi.fetchTenantEntry.mockResolvedValue(member);
    render(<ProjectPage />);

    await screen.findByText(/Ви — учасник спільноти/);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(projectApi.fetchTenantMembers).not.toHaveBeenCalled();
  });

  it("власник прибирає учасника: питає підтвердження і рядок зникає", async () => {
    projectApi.removeTenantMember.mockResolvedValue(undefined);
    render(<ProjectPage />);

    const remove = await screen.findByRole("button", { name: "Прибрати" });
    remove.click();

    await waitFor(() => expect(projectApi.removeTenantMember).toHaveBeenCalledWith(2));
    expect(hooks.confirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("switch", { name: "Людина 2" })).toBeNull());
  });

  it("скасоване підтвердження нічого не прибирає", async () => {
    hooks.confirm.mockResolvedValue(false);
    render(<ProjectPage />);

    (await screen.findByRole("button", { name: "Прибрати" })).click();

    await waitFor(() => expect(hooks.confirm).toHaveBeenCalled());
    expect(projectApi.removeTenantMember).not.toHaveBeenCalled();
    expect(screen.getByRole("switch", { name: "Людина 2" })).toBeTruthy();
  });

  it("403 від сервера — очікуваний стан, а не порожній екран", async () => {
    projectApi.fetchTenantMembers.mockRejectedValue(
      new projectApi.TenantOwnerRequiredError("tenant_owner_required"),
    );
    render(<ProjectPage />);

    await screen.findByText(/Керувати тарифом може лише власник/);
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("власник передає власність: питає підтвердження, перечитує проєкт і стає учасником", async () => {
    // Після передавання сервер віддає вже не власника — це і є новий стан екрана.
    entryApi.fetchTenantEntry.mockResolvedValueOnce(owner).mockResolvedValue(member);
    projectApi.transferTenantOwnership.mockResolvedValue(undefined);
    render(<ProjectPage />);

    const transfer = await screen.findByRole("button", { name: "Передати власність" });
    transfer.click();

    await waitFor(() => expect(projectApi.transferTenantOwnership).toHaveBeenCalledWith(2));
    expect(hooks.confirm).toHaveBeenCalledTimes(1);
    await screen.findByText(/Ви — учасник спільноти/);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: "Прибрати" })).toBeNull();
  });

  it("скасоване передавання не чіпає ролі", async () => {
    hooks.confirm.mockResolvedValue(false);
    render(<ProjectPage />);

    (await screen.findByRole("button", { name: "Передати власність" })).click();

    await waitFor(() => expect(hooks.confirm).toHaveBeenCalled());
    expect(projectApi.transferTenantOwnership).not.toHaveBeenCalled();
    expect(screen.getByRole("switch", { name: "Людина 2" })).toBeTruthy();
  });
});
