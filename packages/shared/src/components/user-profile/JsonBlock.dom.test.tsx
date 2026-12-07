// @vitest-environment jsdom
/**
 * Згорнутий JSON: короткий підсумок до кліку, повний текст — після.
 *
 * Тут ламається мовчки: досить показати весь текст згорнутим — і картка
 * користувача перетворюється на стіну символів; досить сховати вміст після
 * розгортання — і кнопка перестає бути перемикачем; досить кинути виняток на
 * битому рядку — і екран падає через одне поле.
 *
 * @module @wwwuabot/shared/components/user-profile/JsonBlock.dom.test
 */

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JsonBlock } from "./JsonBlock";

describe("JsonBlock", () => {
  it("згортає об'єкт у підсумок, розгортає до JSON і згортає назад", async () => {
    render(<JsonBlock label="extra" value={{ a: 1, b: 2 }} />);

    expect(screen.getByText("extra")).toBeTruthy();
    expect(screen.queryByText(/"a": 1/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /Об'єкт \{2\}/ }));
    expect(screen.getByText(/"a": 1/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /Об'єкт \{2\}/ }));
    expect(screen.queryByText(/"a": 1/)).toBeNull();
  });

  it("масив показує кількістю елементів", () => {
    render(<JsonBlock label="list" value={[1, 2, 3]} />);
    expect(screen.getByRole("button", { name: /Масив \[3\]/ })).toBeTruthy();
  });

  it("битий рядок показує як текст, а не винятком", () => {
    render(<JsonBlock label="raw" value="{oops" />);
    expect(screen.getByRole("button", { name: /▸ \{oops/ })).toBeTruthy();
  });
});
