// @vitest-environment jsdom
/**
 * «Знання»: список записів і аркуш деталі.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage.dom.test
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = {
  all: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
};

vi.mock("../../shared/api/kb.api", () => ({
  listAllKnowledge: (...args: unknown[]) => api.all(...args),
  readKnowledge: (...args: unknown[]) => api.read(...args),
  saveKnowledge: (...args: unknown[]) => api.save(...args),
  createKnowledge: (...args: unknown[]) => api.create(...args),
  deleteKnowledge: (...args: unknown[]) => api.remove(...args),
  readKnowledgeFacets: vi.fn().mockResolvedValue({ fields: [], kinds: [], focus: [], total: 0 }),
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
  kind: "fact" as const,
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

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.all.mockResolvedValue({ total: 1, records: [FULL] });
  api.read.mockResolvedValue(FULL);
  api.save.mockImplementation(async (_id: string, input: typeof FULL) => ({ ...FULL, ...input }));
  api.create.mockResolvedValue(FULL);
  api.remove.mockResolvedValue({ ok: true, id: "agents" });
});

afterEach(() => {
  cleanup();
});

describe("DocsPage", () => {
  it("показує список із назвою запису та кнопку нового запису", async () => {
    render(<DocsPage />);
    expect(await screen.findByText(RECORD.title)).toBeTruthy();
  });

  it("відкриває запис і показує мітки й текст", async () => {
    render(<DocsPage />);
    await userEvent.click(await screen.findByText(RECORD.title));

    expect(api.read).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByText(/Правила проєкту для агентів/)).toBeTruthy();
    expect(within(dialog).getByText("Місце: База")).toBeTruthy();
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

  it("усі п'ять фільтрів стоять у ряду ще до відповіді бази", async () => {
    let release!: (value: { total: number; records: (typeof FULL)[] }) => void;
    api.all.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    render(<DocsPage />);

    for (const name of [
      "Місце: Усі",
      "Тип: Усі",
      "Фокус: Усі",
      "Тема: Усі",
      "Сортування: Оновлено ↓",
    ]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }

    release({ total: 1, records: [FULL] });
    expect(await screen.findByText(RECORD.title)).toBeTruthy();
  });

  it("новий запис не має кнопки видалення", async () => {
    render(<DocsPage />);
    await screen.findByText(RECORD.title);

    await userEvent.click(screen.getByRole("button", { name: labels.newRecord }));

    expect(screen.queryByRole("button", { name: labels.remove })).toBeNull();
  });

  it("фільтрує за темою (мітка «тема»)", async () => {
    render(<DocsPage />);
    await screen.findByText(RECORD.title);

    await userEvent.click(screen.getByRole("button", { name: "Тема: Усі" }));
    await userEvent.click(await screen.findByRole("button", { name: "правила проєкту (1)" }));

    expect(await screen.findByRole("button", { name: "Прибрати фільтр: Тема" })).toBeTruthy();
    expect(screen.getByText(RECORD.title)).toBeTruthy();
  });

  it("читає весь список одним запитом з рядка кеша", async () => {
    const second = { ...FULL, id: "second", title: "Другий запис" };
    api.all.mockResolvedValue({ total: 2, records: [FULL, second] });
    render(<DocsPage />);
    expect(await screen.findByText(RECORD.title)).toBeTruthy();
    expect(await screen.findByText(second.title)).toBeTruthy();
    expect(api.all).toHaveBeenCalledTimes(1);
  });

  it("збій списку дає повторити", async () => {
    api.all.mockRejectedValueOnce(new Error("kb_unreachable"));
    render(<DocsPage />);
    expect(await screen.findByText(`${labels.loadFailed}: kb_unreachable`)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: labels.retry }));
    expect(await screen.findByText(RECORD.title)).toBeTruthy();
  });
});
