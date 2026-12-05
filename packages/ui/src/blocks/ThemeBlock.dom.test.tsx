// @vitest-environment jsdom
/**
 * Блок теми — те, що ламається мовчки.
 *
 * У хромі стоїть **один знак** поточної теми, а вибір відкривається маленьким
 * меню: тому перевіряємо те, що видно очима й чути скрінрідером — три назви в
 * меню, позначений поточний вибір і `data-theme` на `<html>` після дотику. З
 * нього читають кольори всі стилі.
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
  it("один знак відкриває всі три теми назвами й позначає поточну", async () => {
    const user = userEvent.setup();
    render(<ThemeBlock {...block({ variant: "modal", showLabel: true })} />);

    // Закритий стан — лише іконка: три рядки більше не займають місця.
    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: /Тема/ }));

    const options = screen.getAllByRole("menuitemradio");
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

    await user.click(screen.getByRole("button", { name: /Тема/ }));
    await user.click(screen.getByRole("menuitemradio", { name: "Темна" }));

    expect(theme()).toBe("dark");
    expect(localStorage.getItem("wwwuabot-theme")).toBe("dark");
  });

  it("компактний варіант — той самий знак, без назв у хромі", () => {
    render(<ThemeBlock {...block({ variant: "compact" })} />);

    const trigger = screen.getByRole("button", { name: /Тема/ });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);
  });

  it("живе всередині власної коробки блока", () => {
    render(<ThemeBlock {...block()} />);

    expect(document.querySelector(".wb-block-theme")).not.toBeNull();
    expect(screen.getByRole("button", { name: /Тема/ })).toBeTruthy();
  });
});
