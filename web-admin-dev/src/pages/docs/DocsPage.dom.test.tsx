// @vitest-environment jsdom
/**
 * «Знання»: групи записів, пошук і читання запису в аркуші.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage.dom.test
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = {
  tree: vi.fn(),
  search: vi.fn(),
  read: vi.fn(),
};

vi.mock("../../shared/api/kb.api", () => ({
  listKbTree: (...args: unknown[]) => api.tree(...args),
  searchKbTree: (...args: unknown[]) => api.search(...args),
  readKbNode: (...args: unknown[]) => api.read(...args),
}));

const { DocsPage } = await import("./DocsPage");
const labels = (await import("./docs-labels.json")).default;

const ROWS = [
  {
    id: "osnova",
    parent_id: null,
    title: "Основа",
    body_bytes: 120,
    position: 1,
    updated_at: "2026-12-11",
    note: "# Основа\n\nЗнання описують проєкт і показують напрям.",
  },
  {
    id: "osnova-vektor",
    parent_id: "osnova",
    title: "Знання — вектор",
    body_bytes: 60,
    position: 1,
    updated_at: "2026-12-11",
    note: "# Знання — вектор\n\nЗапис показує напрям.",
  },
  {
    id: "slovnyk",
    parent_id: null,
    title: "Словник",
    body_bytes: 80,
    position: 2,
    updated_at: "2026-12-11",
    note: "# Словник\n\nОдне слово — одне значення.",
  },
];

const ROOT = {
  id: "osnova",
  parent_id: null,
  title: "Основа",
  body: "# Основа\n\nЗнання описують проєкт і показують напрям.",
  body_bytes: 120,
  updated_at: "2026-12-11",
  path: ["Основа"],
  children: [ROWS[1]],
};

const NODE = {
  id: "osnova-vektor",
  parent_id: "osnova",
  title: "Знання — вектор",
  body: "# Знання — вектор\n\nЗапис показує напрям.",
  body_bytes: 60,
  updated_at: "2026-12-11",
  path: ["Основа", "Знання — вектор"],
  children: [],
};

const byId: Record<string, unknown> = { osnova: ROOT, "osnova-vektor": NODE };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.tree.mockResolvedValue(ROWS);
  api.search.mockResolvedValue([]);
  api.read.mockImplementation(async (id: string) => byId[id] ?? NODE);
});

afterEach(() => {
  cleanup();
});

describe("DocsPage", () => {
  it("тримає назву, рахунок записів і пошук", async () => {
    render(<DocsPage />);

    expect(await screen.findByRole("heading", { name: labels.title })).toBeTruthy();
    expect(screen.getByLabelText(labels.searchPlaceholder)).toBeTruthy();
    expect(document.querySelector(".wb-topbar .wb-count")?.textContent).toBe("3");
    expect(screen.queryByRole("button", { name: new RegExp(labels.clearChip) })).toBeNull();
  });

  it("показує групи з поясненням і кількістю записів", async () => {
    render(<DocsPage />);

    expect(await screen.findByText("Основа")).toBeTruthy();
    expect(screen.getByText("Словник")).toBeTruthy();
    // Пояснення береться з першого рядка тіла, без заголовка.
    expect(screen.getByText("Знання описують проєкт і показують напрям.")).toBeTruthy();
    expect(screen.getByText(`1 ${labels.countOne}`)).toBeTruthy();
    // Дитина схована, поки група не відкрита аркушем.
    expect(screen.queryByText("Знання — вектор")).toBeNull();
  });

  it("відкриває групу аркушем: текст і рядки дітей", async () => {
    render(<DocsPage />);
    await screen.findByText("Основа");
    await userEvent.click(screen.getByText("Основа"));

    expect(api.read).toHaveBeenCalledWith("osnova");
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByText(/Знання описують проєкт/)).toBeTruthy();

    await userEvent.click(screen.getByText("Знання — вектор"));

    expect(api.read).toHaveBeenCalledWith("osnova-vektor");
    expect(await screen.findByText("Основа / Знання — вектор")).toBeTruthy();
    // Перший `# …` бази повторює заголовок аркуша — його не малюємо вдруге.
    expect(screen.getAllByRole("heading", { name: NODE.title })).toHaveLength(1);
  });

  it("закриває аркуш", async () => {
    render(<DocsPage />);
    await screen.findByText("Основа");
    await userEvent.click(screen.getByText("Основа"));
    await within(screen.getByRole("dialog")).findByText(/Знання описують проєкт/);

    await userEvent.click(screen.getByRole("button", { name: "Закрити" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Знання описують проєкт і показують напрям.")).toBeTruthy();
  });

  it("пошук замінює список результатами й відкриває знайдений запис", async () => {
    api.search.mockResolvedValue([
      {
        id: "slovnyk",
        title: "Словник",
        parent_id: null,
        body_bytes: 80,
        snippet: "одне слово",
        score: 1,
      },
    ]);

    render(<DocsPage />);
    await screen.findByText("Основа");

    await userEvent.type(screen.getByLabelText(labels.searchPlaceholder), "словник");

    expect(await screen.findByText("одне слово")).toBeTruthy();
    expect(api.search).toHaveBeenCalledWith("словник");
    expect(screen.queryByText("Основа")).toBeNull();
    expect(screen.getByRole("button", { name: `${labels.clearChip}: «словник»` })).toBeTruthy();

    await userEvent.click(screen.getByText("Словник"));
    expect(api.read).toHaveBeenCalledWith("slovnyk");
  });

  it("порожній пошук каже про це, а не лишає старий список", async () => {
    render(<DocsPage />);
    await screen.findByText("Основа");

    await userEvent.type(screen.getByLabelText(labels.searchPlaceholder), "безглуздя");

    expect(await screen.findByText(labels.searchEmpty)).toBeTruthy();
  });

  it("⛔ збій дерева дає повторити", async () => {
    api.tree.mockRejectedValueOnce(new Error("kb_unreachable"));

    render(<DocsPage />);

    expect(await screen.findByText(`${labels.loadFailed}: kb_unreachable`)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: labels.retry }));
    expect(await screen.findByText("Основа")).toBeTruthy();
  });

  it("⛔ збій читання запису показує причину", async () => {
    api.read.mockRejectedValueOnce(new Error("not found"));

    render(<DocsPage />);
    await screen.findByText("Основа");
    await userEvent.click(screen.getByText("Основа"));

    expect(await screen.findByText(`${labels.openFailed}: not found`)).toBeTruthy();
  });
});
