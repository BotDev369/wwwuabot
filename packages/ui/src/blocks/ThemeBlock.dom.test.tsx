// @vitest-environment jsdom
/**
 * Блок теми — те, що ламається мовчки.
 *
 * Блок показує **явний вибір** із трьох тем, а не перемикач: тому перевіряємо
 * не розмітку заради розмітки, а те, що видно очима й чути скрінрідером —
 * три назви в списку, позначений поточний вибір і `data-theme` на `<html>`
 * після дотику. З нього читають кольори всі стилі.
 *
 * @module packages/ui/src/blocks/ThemeBlock.dom.test
 */

import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BlockComponentProps } from "@wwwuabot/shared/types/page-config";
import { ThemeBlock } from "./ThemeBlock";

function block(props: Record<string, unknown> = {}): BlockComponentProps {
  return {
    block: { id: "b1", type: "theme", order: 0, props },
    zone: "header",
    context: {} as BlockComponentProps["context"],
  };
}

/** Тема, яку бачать стилі: атрибут на корені документа. */
function theme(): string | null {
  return document.documentElement.getAttribute("data-theme");
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("блок теми", () => {
  it("показує всі три теми назвами й позначає поточну", () => {
    render(<ThemeBlock {...block({ variant: "modal", showLabel: true })} />);

    const options = screen.getAllByRole("radio");
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "Палянична",
      "Світла",
      "Темна",
    ]);
    expect(options.filter((option) => option.getAttribute("aria-checked") === "true")).toHaveLength(
      1,
    );
  });

  it("дотик по назві ставить саме цю тему", async () => {
    const user = userEvent.setup();
    render(<ThemeBlock {...block({ variant: "modal", showLabel: true })} />);

    await user.click(screen.getByRole("radio", { name: "Темна" }));

    expect(theme()).toBe("dark");
    expect(localStorage.getItem("wwwuabot-theme")).toBe("dark");
  });

  it("компактний варіант ховає назви, але лишає три варіанти", () => {
    render(<ThemeBlock {...block({ variant: "compact" })} />);

    const options = screen.getAllByRole("radio");
    expect(options).toHaveLength(3);
    expect(options[0].textContent).toBe("");
    // Без назви орієнтиром лишається підказка: вона й озвучує варіант.
    expect(options[2].getAttribute("title")).toContain("Темна");
  });

  it("живе всередині власної коробки блока", () => {
    render(<ThemeBlock {...block()} />);

    expect(document.querySelector(".wb-block-theme")).not.toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Тема" })).toBeTruthy();
  });
});
