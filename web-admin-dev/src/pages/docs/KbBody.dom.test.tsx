// @vitest-environment jsdom
/**
 * Тіло запису: markdown стає розміткою — заголовки, списки, код, таблиця.
 *
 * @module web-admin-dev/src/pages/docs/KbBody.dom.test
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { KbBody } from "./KbBody";

afterEach(() => cleanup());

describe("KbBody", () => {
  it("перший заголовок повторює назву читача й не дублюється", () => {
    const { container } = render(<KbBody text={"# Основа\n\nТекст запису."} />);
    expect(container.textContent).not.toContain("Основа");
    expect(screen.getByText("Текст запису.")).toBeDefined();
  });

  it("заголовки стають h3 і h4 за рівнем", () => {
    const { container } = render(<KbBody text={"## Друге\n\n### Третє\n\n#### Четверте"} />);
    expect(container.querySelectorAll("h3")).toHaveLength(1);
    expect(container.querySelectorAll("h4")).toHaveLength(2);
  });

  it("код у чистих лапках лишається кодом, а не розміткою", () => {
    const { container } = render(<KbBody text={"```\nconst a = 1;\n```"} />);
    expect(container.querySelector("pre")?.textContent).toBe("const a = 1;");
  });

  it("маркований і нумерований списки стають списками", () => {
    const { container } = render(<KbBody text={"- один\n- два\n\n1. перший\n2. другий"} />);
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelectorAll("ol li")).toHaveLength(2);
  });

  it("таблиця бере шапку з другого рядка й показує комірки", () => {
    const { container } = render(
      <KbBody text={"| Код | Назва |\n|---|---|\n| GATE-01 | Гейт |"} />,
    );
    expect(container.textContent).toContain("Код");
    expect(container.textContent).toContain("GATE-01");
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("вбудований код, жирний текст і посилання малюються без HTML", () => {
    const { container } = render(
      <KbBody text={"Рядок `код`, **жирний** і [посилання](https://example.com)."} />,
    );
    expect(container.querySelector("code")?.textContent).toBe("код");
    expect(container.querySelector("strong")?.textContent).toBe("жирний");
    // Посилання лишається підписом: зовнішня адреса не стає тегом у розмітці.
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toContain("посилання");
  });

  it("порожній текст і розділювач не дають блоків", () => {
    const { container } = render(<KbBody text={"\n\n---\n\n"} />);
    expect(container.querySelectorAll("p, h3, h4, pre, table, ul, ol")).toHaveLength(0);
  });
});
