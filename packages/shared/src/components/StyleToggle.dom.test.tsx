// @vitest-environment jsdom
/**
 * Вибір теми має два вигляди: знак із випадайкою (хром адмінки, сторіз) і
 * рядок у самій поверхні (меню платформи). Обидва мусять ставити ту саму тему
 * й показувати, яка стоїть зараз, — інакше людина не знає, де вона.
 *
 * @module @wwwuabot/shared/components/StyleToggle.dom.test
 */

import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeButton, ThemePicker } from "./StyleToggle";

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("ThemePicker", () => {
  it("тримає три рівні варіанти й ставить вибрану тему", () => {
    render(<ThemePicker />);

    const options = screen.getAllByRole("radio");
    expect(options.map((option) => option.textContent)).toEqual(["Паляниця", "День", "Ніч"]);
    expect(options[0].getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByRole("radio", { name: "Ніч" }));

    expect(screen.getByRole("radio", { name: "Ніч" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Паляниця" }).getAttribute("aria-checked")).toBe(
      "false",
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
});

describe("ThemeButton", () => {
  it("відкриває список, ставить тему й повертає фокус на знак", () => {
    render(<ThemeButton compact />);

    const trigger = screen.getByRole("button", { name: /Тема/ });
    fireEvent.click(trigger);
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(3);

    fireEvent.click(screen.getByRole("menuitemradio", { name: "Ніч" }));

    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);
    expect(document.activeElement).toBe(trigger);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("Escape закриває список і повертає фокус", () => {
    render(<ThemeButton compact />);

    const trigger = screen.getByRole("button", { name: /Тема/ });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);
    expect(document.activeElement).toBe(trigger);
  });

  it("дотик повз список закриває його", () => {
    render(
      <div>
        <ThemeButton compact />
        <button type="button">зовні</button>
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Тема/ }));
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(3);

    fireEvent.mouseDown(screen.getByRole("button", { name: "зовні" }));

    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);
  });
});
