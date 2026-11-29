// @vitest-environment jsdom
/**
 * Гейт прямого маршруту: вимкнена фіча не малює сторінку за своєю адресою.
 *
 * @module web-platform-dev/src/layout/ScreenGate.dom.test
 */

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ScreenRow } from "@wwwuabot/shared/screens";
import { ScreenGate } from "./ScreenGate";
import { ScreensContext, type ScreensState } from "./useScreens";

/** Дерево, як його віддає `/api/screens`: лише дозволені проєктові екрани. */
function stateOf(keys: readonly string[], ready = true): ScreensState {
  const rows: ScreenRow[] = keys.map((key) => ({
    key,
    parentKey: null,
    title: key,
    icon: null,
    sortOrder: 10,
    inMenu: true,
    texts: {},
  }));
  return { rows, ready, byKey: new Map(rows.map((row) => [row.key, row])) };
}

function renderAt(screenKey: string, state: ScreensState): void {
  render(
    <MemoryRouter initialEntries={["/shops"]}>
      <ScreensContext.Provider value={state}>
        <Routes>
          <Route path="/" element={<p>home</p>} />
          <Route
            path="/shops"
            element={
              <ScreenGate screenKey={screenKey}>
                <p>shops screen</p>
              </ScreenGate>
            }
          />
        </Routes>
      </ScreensContext.Provider>
    </MemoryRouter>,
  );
}

describe("гейт маршруту", () => {
  it("пускає екран, який проєкт бачить", () => {
    renderAt("shops", stateOf(["shops"]));

    expect(screen.getByText("shops screen")).toBeTruthy();
    expect(screen.queryByText("home")).toBeNull();
  });

  it("вимкнений екран за прямим посиланням веде на головну", () => {
    renderAt("shops", stateOf(["entry", "messages"]));

    expect(screen.getByText("home")).toBeTruthy();
    expect(screen.queryByText("shops screen")).toBeNull();
  });

  it("підсторінка вимкненої фічі теж не рендериться", () => {
    renderAt("shops.orders", stateOf(["shops"]));

    expect(screen.getByText("home")).toBeTruthy();
    expect(screen.queryByText("shops screen")).toBeNull();
  });

  it("поки дерево не приїхало, сторінка не чекає й не блокується", () => {
    renderAt("shops", stateOf([], false));

    expect(screen.getByText("shops screen")).toBeTruthy();
    expect(screen.queryByText("home")).toBeNull();
  });
});
