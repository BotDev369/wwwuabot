// @vitest-environment jsdom
/**
 * Головна-сторіз: брендовий кадр першим, за ним афішні, а останній кадр —
 * центр дій. Ламається мовчки трьома способами: кадр без гортання (людина
 * застрягла), дія, що веде не туди, куди обіцяє, і вітання без імені — або
 * замість нього порожній рядок.
 *
 * @module web-platform-dev/src/pages/entry/EntryPage.dom.test
 */

import { afterEach, describe, expect, it } from "vitest";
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

afterEach(() => {
  delete (window as { Telegram?: unknown }).Telegram;
});

describe("головна-сторіз", () => {
  it("називає продукт на першому кадрі", () => {
    renderHome();

    expect(screen.getByRole("heading", { name: "ПАЛЯНИЦЯ" })).toBeTruthy();
    expect(screen.getByText("платформа для своїх")).toBeTruthy();
  });

  it("вітає людину її іменем із Telegram", () => {
    (window as { Telegram?: unknown }).Telegram = {
      WebApp: { initDataUnsafe: { user: { first_name: "Сергій" } } },
    };
    renderHome();

    expect(screen.getByText("Вітаємо, Сергій!")).toBeTruthy();
  });

  it("не малює вітання, коли імені немає", () => {
    renderHome();

    expect(screen.queryByText(/Вітаємо/)).toBeNull();
  });

  it("ставить брендовий кадр першим, а афішні — за ним", () => {
    renderHome();

    const track = document.querySelector(".wb-stories-track");
    const slides = Array.from(document.querySelectorAll(".wb-story"));

    expect(slides).toHaveLength(HOME_STORIES.length + 1);
    expect(slides[0].getAttribute("data-story")).toBe("hero");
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

  it("ставить останнім кадр дій із п'ятьма діями", () => {
    renderHome();

    const hub = document.querySelector('.wb-story[data-story="actions"]');
    expect(hub?.querySelectorAll(".wb-story-action")).toHaveLength(5);
    expect(hub?.querySelector(".wb-story-title")?.textContent).toBe("Готові почати?");
    expect(hub?.getAttribute("aria-label")).toBe(
      `${HOME_STORIES.length + 1} з ${HOME_STORIES.length + 1}: Готові почати?`,
    );
  });

  it("веде з кадру дій туди, куди обіцяє дія", () => {
    renderHome();

    fireEvent.click(screen.getByRole("button", { name: /Акаунт/ }));
    expect(screen.getByText("акаунт")).toBeTruthy();
  });

  it("гортає колоду стрілкою, номером і половиною кадру", () => {
    renderHome();

    const track = document.querySelector(".wb-stories-track") as HTMLDivElement;
    Object.defineProperty(track, "clientWidth", { value: 390, configurable: true });
    // jsdom не вміє плавно гортати: прибираємо `scrollTo`, щоб працював
    // звичайний `scrollLeft` — саме його й перевіряємо.
    (track as unknown as { scrollTo?: unknown }).scrollTo = undefined;

    fireEvent.click(screen.getAllByRole("button", { name: "Наступна сторінка" })[0]);
    expect(track.scrollLeft).toBe(390);

    fireEvent.click(screen.getAllByRole("button", { name: "Сторінка 3" })[0]);
    expect(track.scrollLeft).toBe(780);

    // Тикання в праву половину другого кадру веде на третій.
    fireEvent.click(screen.getAllByRole("button", { name: "Наступний кадр" })[1]);
    expect(track.scrollLeft).toBe(780);
  });

  it("рахує активний кадр від прокрутки, а не від кліку", () => {
    renderHome();

    const track = document.querySelector(".wb-stories-track") as HTMLDivElement;
    Object.defineProperty(track, "clientWidth", { value: 390, configurable: true });
    track.scrollLeft = 780;
    fireEvent.scroll(track);

    expect(
      screen.getAllByRole("button", { name: "Сторінка 3" })[0].getAttribute("aria-current"),
    ).toBe("page");
  });

  it("у горішньому рядку — тема, а не меню", () => {
    renderHome();

    // Меню в сторіз не живе зовсім: у розділи веде кадр дій, а в рядку стоїть
    // один знак — тема.
    expect(screen.queryByRole("button", { name: "Меню" })).toBeNull();
    expect(document.querySelector(".wb-stories-menu")).toBeNull();
    expect(document.querySelector(".wb-stories-top .wb-theme-btn")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Тема/ }));

    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent?.trim())).toEqual([
      "Палянична",
      "Світла",
      "Темна",
    ]);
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
