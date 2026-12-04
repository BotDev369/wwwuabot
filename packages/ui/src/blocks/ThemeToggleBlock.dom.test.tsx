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
  it("показує всі три теми й позначає типову", () => {
    render(<ThemeToggleBlock {...block({})} />);

    const options = screen.getAllByRole("radio");
    expect(options).toHaveLength(3);
    expect(options[0].getAttribute("aria-checked")).toBe("true");
    expect(options[0].textContent).toContain("Палянична");
  });

  it("дотик ставить обрану тему", async () => {
    const user = userEvent.setup();
    render(<ThemeToggleBlock {...block({})} />);

    await user.click(screen.getByRole("radio", { name: "Світла" }));

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});
