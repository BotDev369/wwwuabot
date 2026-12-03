// @vitest-environment jsdom
/**
 * Головна-сторіз: брендовий кадр першим, за ним афішні, а останній кадр —
 * меню платформи. Ламається мовчки двома способами: кадр без гортання (людина
 * застрягла) і пункт меню, що веде не туди, куди обіцяє.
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
        <Route path="/day" element={<div>мій день</div>} />
        <Route path="/account" element={<div>акаунт</div>} />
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

  it("гортає сторінки номерами й стрілками замість «Перейти»", () => {
    renderHome();

    expect(screen.queryByRole("button", { name: /Перейти/ })).toBeNull();
    // Номери й стрілки є на кожному кадрі: гортати можна з будь-якого місця.
    for (let page = 1; page <= HOME_STORIES.length + 1; page++) {
      expect(screen.getAllByRole("button", { name: `Сторінка ${page}` })).toHaveLength(
        HOME_STORIES.length + 1,
      );
    }
    expect(screen.getAllByRole("button", { name: "Попередня сторінка" })).toHaveLength(
      HOME_STORIES.length + 1,
    );
  });

  it("веде з кадру-меню туди, куди обіцяє пункт", () => {
    renderHome();

    fireEvent.click(screen.getByRole("button", { name: "Акаунт і налаштування" }));
    expect(screen.getByText("акаунт")).toBeTruthy();
  });

  it("ставить на останній кадр меню з п'яти пунктів", () => {
    renderHome();

    const menu = document.querySelector('.wb-story[data-story="menu"]');
    expect(menu?.querySelectorAll(".wb-story-tile")).toHaveLength(5);
    expect(menu?.querySelector(".wb-story-title")).toBeNull();
    expect(menu?.getAttribute("aria-label")).toBe(
      `${HOME_STORIES.length + 1} з ${HOME_STORIES.length + 1}: Меню`,
    );
  });

  it("гортає кадри тиканням у половину екрана", () => {
    renderHome();

    const slides = Array.from(document.querySelectorAll(".wb-story"));
    expect(slides).toHaveLength(HOME_STORIES.length + 1);
    for (const slide of slides.slice(1)) {
      expect(slide.querySelector(".wb-story-zone--prev")).not.toBeNull();
      expect(slide.querySelector(".wb-story-zone--next")).not.toBeNull();
    }

    // З брендового кадру є лише «вперед»; на останньому афішному — лише назад.
    expect(slides[0].querySelector(".wb-story-zone--prev")).toBeNull();
    const lastNext = slides[slides.length - 1].querySelector(".wb-story-zone--next");
    expect((lastNext as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByRole("button", { name: "Наступний кадр" })).toHaveLength(
      HOME_STORIES.length + 1,
    );
    expect(screen.getAllByRole("button", { name: "Попередній кадр" })).toHaveLength(
      HOME_STORIES.length,
    );
  });
});
