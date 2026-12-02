// @vitest-environment jsdom
/**
 * Головна: обкладинка з назвою продукту, а під нею — вітрина спільнот.
 *
 * Ламається мовчки у двох місцях: обкладинка без назви продукту й каталог не
 * під нею (тоді перший екран обіцяє більше, ніж показує).
 *
 * @module web-platform-dev/src/pages/entry/EntryPage.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

// Вітрина тут замінена: перевіряємо лише те, що дає головна — обкладинку й
// ціль підказки. Смуга каталогу мусить бути на своєму місці, бо саме до неї
// веде стрілка.
vi.mock("@/pages/communities/CommunitiesPage", () => ({
  CommunitiesPage: ({ embedded }: { embedded?: boolean }) => (
    <>
      {embedded ? <header className="wb-disc-bar" /> : null}
      <div data-testid="communities" data-embedded={String(embedded)} />
    </>
  ),
}));

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
});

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

    // Під обкладинкою одразу каталог: першим у ньому йде його смуга.
    expect(hero?.nextElementSibling).toBe(document.querySelector(".wb-disc-bar"));
    expect(catalog.getAttribute("data-embedded")).toBe("true");
  });

  it("веде підказку до смуги каталогу, а не під неї", () => {
    render(<EntryPage />);

    fireEvent.click(screen.getByRole("button", { name: "До спільнот" }));

    // Смуга липка й стоїть над каталогом: ціль — вона, інакше заголовок
    // «Відкрийте спільноти» ховається під нею.
    const bar = document.querySelector(".wb-disc-bar");
    expect(scrollIntoView.mock.instances[0]).toBe(bar);
    expect(scrollIntoView.mock.calls[0][0]).toMatchObject({ block: "start" });
  });
});
