// @vitest-environment jsdom
/**
 * Один вхід, один гейт: без сесії — екран пароля, з сесією — панель.
 *
 * @module web-admin-dev/src/app/AuthGate.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const auth = vi.hoisted(() => ({ ok: false }));

vi.mock("../shared/api/auth.api", () => ({
  checkAuth: async () => auth.ok,
  login: async () => undefined,
  logout: async () => undefined,
}));

const { AuthGate } = await import("./AuthGate");

describe("AuthGate", () => {
  beforeEach(() => {
    auth.ok = false;
    window.history.replaceState({}, "", "/");
  });

  it("без сесії показує екран пароля", async () => {
    render(
      <AuthGate>
        <p>панель</p>
      </AuthGate>,
    );

    await waitFor(() => expect(screen.getByText("Увійти")).toBeTruthy());
    expect(screen.queryByText("панель")).toBeNull();
  });

  it("з сесією показує панель", async () => {
    auth.ok = true;
    render(
      <AuthGate>
        <p>панель</p>
      </AuthGate>,
    );

    await waitFor(() => expect(screen.getByText("панель")).toBeTruthy());
  });
});
