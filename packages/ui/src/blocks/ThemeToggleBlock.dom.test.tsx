// @vitest-environment jsdom
/**
 * Блок-«перемикач»: лишився заради сумісності сценаріїв, але показує той самий
 * **явний вибір** із трьох тем — і дотик ставить обрану тему, а не «наступну».
 *
 * @module packages/ui/src/blocks/ThemeToggleBlock.dom.test
 */

import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BlockComponentProps } from "@wwwuabot/shared/types/page-config";
import { ThemeToggleBlock } from "./ThemeToggleBlock";

function block(props: Record<string, unknown>): BlockComponentProps {
  return {
    block: { id: "b1", type: "theme-toggle", order: 0, props },
    zone: "footer",
    context: {} as BlockComponentProps["context"],
  };
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("ThemeToggleBlock", () => {
  it("за знаком теми ховає три варіанти й позначає типовий", async () => {
    const user = userEvent.setup();
    render(<ThemeToggleBlock {...block({})} />);

    await user.click(screen.getByRole("button", { name: /Тема/ }));

    const options = screen.getAllByRole("menuitemradio");
    expect(options).toHaveLength(3);
    expect(options[0].getAttribute("aria-checked")).toBe("true");
    expect(options[0].textContent).toContain("Палянична");
  });

  it("дотик ставить обрану тему", async () => {
    const user = userEvent.setup();
    render(<ThemeToggleBlock {...block({})} />);

    await user.click(screen.getByRole("button", { name: /Тема/ }));
    await user.click(screen.getByRole("menuitemradio", { name: "Світла" }));

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});
