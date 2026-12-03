// @vitest-environment jsdom
/**
 * Головна-сторіз: брендовий кадр першим, за ним афішні, і в кожного є
 * «Перейти» у свою адресу. Ламається мовчки двома способами: кадр без виходу
 * (людина не знає, куди йти далі) і «Перейти», що веде не туди, куди обіцяє.
 *
 * @module web-platform-dev/src/pages/entry/EntryPage.dom.test
 */

import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { EntryPage } from "./EntryPage";
import { HOME_STORIES } from "./home-stories";

function renderHome() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<EntryPage />} />
        <Route path="/communities" element={<div>каталог спільнот</div>} />
        <Route path="/project" element={<div>власна спільнота</div>} />
        <Route path="/contacts" element={<div>контакти</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("головна-сторіз", () => {
  it("називає продукт на першому кадрі", () => {
    renderHome();

    expect(screen.getByRole("heading", { name: "ПАЛЯНИЦЯ" })).toBeTruthy();
    expect(screen.getByText("платформа для своїх")).toBeTruthy();
  });

  it("ставить брендовий кадр першим, а афішні — за ним", () => {
    renderHome();

    const track = document.querySelector(".wb-stories-track");
    const slides = Array.from(document.querySelectorAll(".wb-story"));

    expect(slides).toHaveLength(HOME_STORIES.length + 1);
    expect(slides[0].classList.contains("wb-showcase-hero")).toBe(true);
    expect(slides[0].parentElement).toBe(track);
    expect(slides.slice(1).map((slide) => slide.getAttribute("aria-label"))).toEqual(
      HOME_STORIES.map(
        (story, index) => `${index + 2} з ${HOME_STORIES.length + 1}: ${story.title}`,
      ),
    );
  });

  it("дає кожному афішному кадру кнопку «Перейти»", () => {
    renderHome();

    expect(screen.getAllByRole("button", { name: /Перейти/ })).toHaveLength(
      HOME_STORIES.length + 1,
    );
  });

  it("веде «Перейти» туди, куди обіцяє кадр", () => {
    renderHome();

    const create = screen.getByRole("heading", {
      name: "Створюйте, керуйте, монетизуйте власні спільноти",
    });
    const slide = create.closest(".wb-story");
    const cta = slide?.querySelector(".wb-story-cta");
    expect(cta).not.toBeNull();

    fireEvent.click(cta as Element);
    expect(screen.getByText("власна спільнота")).toBeTruthy();
  });

  it("веде стрілку брендового кадру в каталог", () => {
    renderHome();

    fireEvent.click(screen.getByRole("button", { name: "Перейти до спільнот" }));
    expect(screen.getByText("каталог спільнот")).toBeTruthy();
  });
});
