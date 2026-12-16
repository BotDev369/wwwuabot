// @vitest-environment jsdom
/**
 * «Знання»: ряд іконок фільтрів (випадаючі списки) і дерево записів.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage.dom.test
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = {
  list: vi.fn(),
  facets: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
};

vi.mock("../../shared/api/kb.api", () => ({
  listKnowledge: (...args: unknown[]) => api.list(...args),
  readKnowledgeFacets: (...args: unknown[]) => api.facets(...args),
  readKnowledge: (...args: unknown[]) => api.read(...args),
  saveKnowledge: (...args: unknown[]) => api.save(...args),
  createKnowledge: (...args: unknown[]) => api.create(...args),
  deleteKnowledge: (...args: unknown[]) => api.remove(...args),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useOutletContext: () => ({ setPageTitle: vi.fn() }) };
});

const { DocsPage } = await import("./DocsPage");
const labels = (await import("./docs-labels.json")).default;

const RECORD = {
  id: "agents",
  title: "PROJECT_RULES.md",
  kind: "fact",
  focus: 1,
  body_bytes: 340,
  updated_at: "2026-12-14",
  note: "# PROJECT_RULES.md\n\nПравила проєкту для агентів.",
  labels: {
    місце: ["база", "код"],
    тема: ["правила проєкту"],
    файл: ["docs/PROJECT_RULES.md"],
  },
};

const FULL = {
  ...RECORD,
  body: "# PROJECT_RULES.md\n\nПравила проєкту для агентів.",
  created_at: "",
};

const FACETS = {
  fields: [
    {
      field: "місце",
      values: [
        { value: "база", count: 2 },
        { value: "код", count: 1 },
      ],
    },
  ],
  kinds: [{ kind: "fact", count: 1 }],
  focus: [{ focus: 1, count: 1 }],
  total: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.list.mockResolvedValue({ total: 1, records: [RECORD] });
  api.facets.mockResolvedValue(FACETS);
  api.read.mockResolvedValue(FULL);
  api.save.mockImplementation(async (_id: string, input: typeof FULL) => ({ ...FULL, ...input }));
  api.create.mockResolvedValue(FULL);
  api.remove.mockResolvedValue({ ok: true, id: "agents" });
});

afterEach(() => {
  cleanup();
});

describe("DocsPage", () => {
  it("показує іконки фільтрів, кнопку нового запису і дерево груп", async () => {
    render(<DocsPage />);

    expect(await screen.findByLabelText(/^Тип:/)).toBeTruthy();
    expect(screen.getByLabelText(/^Фокус:/)).toBeTruthy();
    expect(screen.getByLabelText(/^Місце:/)).toBeTruthy();
    expect(screen.getByRole("button", { name: labels.newRecord })).toBeTruthy();
    expect(await screen.findByRole("button", { name: /база/ })).toBeTruthy();
  });

  it("вибір у випадаючому списку звужує список", async () => {
    render(<DocsPage />);
    await screen.findByRole("button", { name: /база/ });
    await userEvent.click(screen.getByLabelText(/^Місце:/));
    const dialog = await screen.findByRole("dialog", { name: "Місце" });
    await userEvent.click(within(dialog).getByRole("button", { name: /база/ }));

    await waitFor(() =>
      expect(api.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: [{ field: "місце", value: "база" }] }),
      ),
    );
  });

  it("знятий вибір прибирає фільтр", async () => {
    render(<DocsPage />);
    await screen.findByRole("button", { name: /база/ });
    await userEvent.click(screen.getByLabelText(/^Місце:/));
    let dialog = await screen.findByRole("dialog", { name: "Місце" });
    await userEvent.click(within(dialog).getByRole("button", { name: /база/ }));
    await waitFor(() =>
      expect(api.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: [{ field: "місце", value: "база" }] }),
      ),
    );

    await userEvent.click(screen.getByLabelText(/^Місце:/));
    dialog = await screen.findByRole("dialog", { name: "Місце" });
    await userEvent.click(within(dialog).getByRole("button", { name: labels.filterAll }));

    await waitFor(() =>
      expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ filters: [] })),
    );
  });

  it("відкриває запис і показує мітки й текст", async () => {
    render(<DocsPage />);
    await userEvent.click(await screen.findByText(RECORD.title));

    expect(api.read).toHaveBeenCalledWith("agents");
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByText(/Правила проєкту для агентів/)).toBeTruthy();
    expect(within(dialog).getByText("Місце: база")).toBeTruthy();
  });

  it("редагує запис і зберігає назву", async () => {
    render(<DocsPage />);
    await userEvent.click(await screen.findByText(RECORD.title));
    await screen.findByRole("dialog");

    await userEvent.click(screen.getByRole("button", { name: labels.edit }));
    const dialog = screen.getByRole("dialog");
    const title = within(dialog).getByLabelText(labels.titleField);
    await userEvent.clear(title);
    await userEvent.type(title, "Нова назва");
    await userEvent.click(screen.getByRole("button", { name: labels.save }));

    expect(api.save).toHaveBeenCalledWith(
      "agents",
      expect.objectContaining({ title: "Нова назва", kind: "fact", focus: 1 }),
    );
  });

  it("⛔ збій списку дає повторити", async () => {
    api.list.mockRejectedValueOnce(new Error("kb_unreachable"));
    render(<DocsPage />);
    expect(await screen.findByText(`${labels.loadFailed}: kb_unreachable`)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: labels.retry }));
    expect(await screen.findByRole("button", { name: /база/ })).toBeTruthy();
  });
});
