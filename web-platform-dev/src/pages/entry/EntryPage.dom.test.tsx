// @vitest-environment jsdom
/**
 * Головна: обкладинка з назвою продукту, а під нею — вітрина спільнот.
 *
 * Ламається мовчки у двох місцях: обкладинка без назви продукту й каталог не
 * під нею (тоді перший екран обіцяє більше, ніж показує).
 *
 * @module web-platform-dev/src/pages/entry/EntryPage.dom.test
 */

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/pages/communities/CommunitiesPage", () => ({
  CommunitiesPage: ({ embedded }: { embedded?: boolean }) => (
    <div data-testid="communities" data-embedded={String(embedded)} />
  ),
}));

const { EntryPage } = await import("./EntryPage");

describe("головна", () => {
  it("називає продукт і обіцянку на обкладинці", () => {
    render(<EntryPage />);

    expect(screen.getByRole("heading", { name: "ПАЛЯНИЦЯ" })).toBeTruthy();
    expect(screen.getByText("платформа для своїх")).toBeTruthy();
  });

  it("ставить вітрину спільнот одразу під обкладинкою", () => {
    render(<EntryPage />);

    const hero = document.querySelector(".wb-showcase-hero");
    const catalog = screen.getByTestId("communities");

    expect(hero?.nextElementSibling).toBe(catalog);
    expect(catalog.getAttribute("data-embedded")).toBe("true");
  });

  it("веде підказку з обкладинки до вітрини", () => {
    render(<EntryPage />);

    expect(screen.getByRole("button", { name: "До спільнот" })).toBeTruthy();
  });
});
