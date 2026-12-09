// @vitest-environment jsdom
/**
 * «Документація»: список із кодами, пошук у базі й читання розділу.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage.dom.test
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = {
  list: vi.fn(),
  search: vi.fn(),
  read: vi.fn(),
};

vi.mock("../../shared/api/kb.api", () => ({
  listKbDocs: (...args: unknown[]) => api.list(...args),
  searchKb: (...args: unknown[]) => api.search(...args),
  readKbSection: (...args: unknown[]) => api.read(...args),
}));

const { DocsPage } = await import("./DocsPage");
const labels = (await import("./docs-labels.json")).default;

const DOCS = [
  {
    id: "gate",
    title: "Гейти якості",
    domain: "GATE",
    status: "active",
    updated_at: "2026-12-01",
    sections: [
      { code: "GATE-01", title: "Що перевіряє verify", section_no: 1 },
      { code: "GATE-02", title: "Коди виходу", section_no: 2 },
    ],
  },
  {
    id: "roadmap",
    title: "Черга ідей",
    domain: "OPS",
    status: "local",
    updated_at: "2026-12-02",
    sections: [{ code: "OPS-37", title: "База знань", section_no: 1 }],
  },
];

const SECTION = {
  code: "GATE-01",
  title: "Що перевіряє verify",
  doc_id: "gate",
  doc_title: "Гейти якості",
  domain: "GATE",
  tags: "",
  updated_at: "2026-12-01",
  body: "# Що перевіряє verify\n\nКроки й межі.",
  bytes: 40,
  links: ["GATE-02"],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.list.mockResolvedValue(DOCS);
  api.search.mockResolvedValue([]);
  api.read.mockResolvedValue(SECTION);
});

afterEach(() => {
  cleanup();
});

describe("DocsPage", () => {
  it("показує документи з кодами й локальну позначку", async () => {
    render(<DocsPage />);

    expect(await screen.findByRole("button", { name: /GATE-01/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /GATE-02/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /OPS-37/ })).toBeTruthy();
    expect(screen.getByText(labels.localDoc)).toBeTruthy();
  });

  it("відкриває розділ і його пов'язані коди", async () => {
    render(<DocsPage />);
    await userEvent.click(await screen.findByRole("button", { name: /GATE-01/ }));

    expect(api.read).toHaveBeenCalledWith("GATE-01");
    expect(await screen.findByText(/Кроки й межі/)).toBeTruthy();
    expect(screen.getByText(labels.linked)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "GATE-02" }));
    await waitFor(() => expect(api.read).toHaveBeenLastCalledWith("GATE-02"));
  });

  it("пошук іде в базу й показує результат замість реєстру", async () => {
    api.search.mockResolvedValue([
      {
        code: "DEPLOY-01",
        title: "Деплой",
        doc_id: "deploy",
        domain: "OPS",
        updated_at: "2026-12-03",
        snippet: "кроки деплою",
        score: 1,
      },
    ]);

    render(<DocsPage />);
    await screen.findByRole("button", { name: /GATE-01/ });

    await userEvent.type(screen.getByPlaceholderText(labels.searchPlaceholder), "деплой");

    expect(await screen.findByRole("button", { name: /DEPLOY-01/ })).toBeTruthy();
    expect(api.search).toHaveBeenCalledWith("деплой");
    expect(screen.queryByRole("button", { name: /GATE-01/ })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /DEPLOY-01/ }));
    await waitFor(() => expect(api.read).toHaveBeenLastCalledWith("DEPLOY-01"));
  });

  it("порожній пошук каже про це, а не лишає старий список", async () => {
    render(<DocsPage />);
    await screen.findByRole("button", { name: /GATE-01/ });

    await userEvent.type(screen.getByPlaceholderText(labels.searchPlaceholder), "безглуздя");

    expect(await screen.findByText(labels.searchEmpty)).toBeTruthy();
  });

  it("⛔ збій списку дає повторити", async () => {
    api.list.mockRejectedValueOnce(new Error("kb_unreachable"));

    render(<DocsPage />);

    expect(await screen.findByText(`${labels.loadFailed}: kb_unreachable`)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: labels.retry }));
    expect(await screen.findByRole("button", { name: /GATE-01/ })).toBeTruthy();
  });

  it("⛔ збій читання розділу показує причину", async () => {
    api.read.mockRejectedValueOnce(new Error("not found"));

    render(<DocsPage />);
    await userEvent.click(await screen.findByRole("button", { name: /GATE-01/ }));

    expect(await screen.findByText(`${labels.openFailed}: not found`)).toBeTruthy();
  });
});
