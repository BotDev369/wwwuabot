// @vitest-environment jsdom
/**
 * Гейт входу: `open` пускає в каркас одразу, `request` лише надсилає прохання,
 * неіснуючий проєкт каже про нього замість порожнього екрана.
 *
 * @module web-platform-dev/src/app/TenantGate.dom.test
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ScreensState } from "@/layout/useScreens";
import { ScreensContext } from "@/layout/useScreens";
import { TenantGate } from "./TenantGate";
import { fetchTenantEntry, joinTenant } from "@/shared/api/tenant-entry.api";

vi.mock("@/shared/api/tenant-entry.api", () => ({
  fetchTenantEntry: vi.fn(),
  joinTenant: vi.fn(),
}));

const fetchEntry = vi.mocked(fetchTenantEntry);
const join = vi.mocked(joinTenant);

const reload = vi.fn();

function state(denied: boolean): ScreensState {
  return { rows: [], ready: false, byKey: new Map(), denied, reload };
}

function renderGate(denied: boolean, path = "/"): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ScreensContext.Provider value={state(denied)}>
        <TenantGate>
          <p>platform shell</p>
        </TenantGate>
      </ScreensContext.Provider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchEntry.mockReset();
  join.mockReset();
  reload.mockReset();
});

describe("гейт входу", () => {
  it("дерево приїхало — каркас на місці", () => {
    renderGate(false);

    expect(screen.getByText("platform shell")).toBeTruthy();
    expect(fetchEntry).not.toHaveBeenCalled();
  });

  it("відкритий проєкт: «Вступити» пускає в каркас", async () => {
    fetchEntry.mockResolvedValue({
      tenant: { id: 7, key: "shop", name: "Shop" },
      mode: "open",
      member: false,
      owner: false,
    });
    join.mockResolvedValue("member");

    renderGate(true);

    expect(await screen.findByText("Shop")).toBeTruthy();
    expect(screen.queryByText("platform shell")).toBeNull();

    fireEvent.click(screen.getByText("Вступити"));

    expect(await screen.findByText("platform shell")).toBeTruthy();
    expect(join).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("проєкт за проханням: вступ лише надсилає прохання", async () => {
    fetchEntry.mockResolvedValue({
      tenant: { id: 7, key: "shop", name: "Shop" },
      mode: "request",
      member: false,
      owner: false,
    });
    join.mockResolvedValue("requested");

    renderGate(true);

    fireEvent.click(await screen.findByText("Запросити доступ"));

    expect(await screen.findByText("Прохання надіслано.")).toBeTruthy();
    expect(screen.queryByText("platform shell")).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });

  it("каталог доступний і без членства — це вихід із глухого кута", async () => {
    fetchEntry.mockResolvedValue({
      tenant: { id: 7, key: "shop", name: "Shop" },
      mode: "request",
      member: false,
      owner: false,
    });

    renderGate(true, "/communities");

    expect(screen.getByText("platform shell")).toBeTruthy();
    expect(screen.queryByText("Запросити доступ")).toBeNull();
  });

  it("з екрана входу є шлях до каталогу, а не лише одна кнопка", async () => {
    fetchEntry.mockResolvedValue({
      tenant: { id: 7, key: "shop", name: "Shop" },
      mode: "request",
      member: false,
      owner: false,
    });

    renderGate(true, "/");

    expect(await screen.findByText("Інші спільноти")).toBeTruthy();
  });

  it("неіснуючий проєкт каже про це, а не малює порожній каркас", async () => {
    fetchEntry.mockResolvedValue(null);

    renderGate(true);

    expect(await screen.findByText("Такої спільноти немає.")).toBeTruthy();
    expect(screen.queryByText("platform shell")).toBeNull();
  });
});
