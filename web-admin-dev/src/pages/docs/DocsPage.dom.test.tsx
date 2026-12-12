// @vitest-environment jsdom
/**
 * «Знання»: дерево записів, пошук і читання запису в аркуші.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage.dom.test
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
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
  { id: "osnova", parent_id: null, title: "Основа", body_bytes: 120, position: 1 },
  {
    id: "osnova-vektor",
    parent_id: "osnova",
    title: "Знання — вектор",
    body_bytes: 60,
    position: 1,
  },
  { id: "slovnyk", parent_id: null, title: "Словник", body_bytes: 80, position: 2 },
];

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

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.tree.mockResolvedValue(ROWS.map((row) => ({ ...row, updated_at: "2026-12-11" })));
  api.search.mockResolvedValue([]);
  api.read.mockResolvedValue(NODE);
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

  it("показує корені дерева, а діти з'являються після розгортання", async () => {
    render(<DocsPage />);

    expect(await screen.findByText("Основа")).toBeTruthy();
    expect(screen.getByText("Словник")).toBeTruthy();
    // Дитина схована, поки гілка закрита.
    expect(screen.queryByText("Знання — вектор")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: `${labels.expand}: Основа` }));

    expect(screen.getByText("Знання — вектор")).toBeTruthy();
    // Пункт без дітей не має перемикача.
    expect(screen.queryByRole("button", { name: /Знання — вектор/ })).not.toBeNull();
    expect(
      screen.queryByRole("button", { name: new RegExp(`${labels.expand}: Знання`) }),
    ).toBeNull();
  });

  it("відкриває запис аркушем: шлях від кореня і текст", async () => {
    render(<DocsPage />);
    await screen.findByText("Основа");
    await userEvent.click(screen.getByRole("button", { name: `${labels.expand}: Основа` }));
    await userEvent.click(screen.getByText("Знання — вектор"));

    expect(api.read).toHaveBeenCalledWith("osnova-vektor");
    expect(await screen.findByText(/Запис показує напрям/)).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Основа / Знання — вектор")).toBeTruthy();
    // Перший `# …` бази повторює заголовок аркуша — його не малюємо вдруге.
    expect(screen.getAllByRole("heading", { name: NODE.title })).toHaveLength(1);
  });

  it("закриває аркуш", async () => {
    render(<DocsPage />);
    await screen.findByText("Основа");
    await userEvent.click(screen.getByRole("button", { name: `${labels.expand}: Основа` }));
    await userEvent.click(screen.getByText("Знання — вектор"));
    await screen.findByText(/Запис показує напрям/);

    await userEvent.click(screen.getByRole("button", { name: "Закрити" }));

    expect(screen.queryByText(/Запис показує напрям/)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("пошук замінює дерево результатами й відкриває знайдений запис", async () => {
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

  it("порожній пошук каже про це, а не лишає старе дерево", async () => {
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
    await userEvent.click(screen.getByRole("button", { name: `${labels.expand}: Основа` }));
    await userEvent.click(screen.getByText("Знання — вектор"));

    expect(await screen.findByText(`${labels.openFailed}: not found`)).toBeTruthy();
  });
});
