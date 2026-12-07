// @vitest-environment jsdom
/**
 * Допуск до платформи: три стани й жодного запиту поза Telegram.
 *
 * Поза ботом ми не знаємо, хто перед нами, тож питати не в кого й показувати
 * нічого — `outsideTelegram` стоїть першим, і запит не йде. З підписом
 * питання йде один раз, а будь-яка помилка читається як «доступу немає»:
 * показати продукт незнайомій людині гірше, ніж показати відмову.
 *
 * @module web-platform-dev/src/app/useAccess.dom.test
 */

import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAccess } from "./useAccess";

const initData = (value: string): void => {
  vi.stubGlobal("Telegram", { WebApp: { initData: value } });
};

function stubFetch(response: Response): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("допуск до платформи", () => {
  it("⛔ поза Telegram не питає сервер і не показує продукт", async () => {
    const fetchMock = stubFetch(new Response("{}"));

    const view = renderHook(() => useAccess());

    expect(view.result.current).toEqual({ outsideTelegram: true, allowed: false, ready: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("з підписом питає `/api/user/access` і відкриває продукт", async () => {
    initData("signed-payload");
    const fetchMock = stubFetch(new Response(JSON.stringify({ allowed: true })));

    const view = renderHook(() => useAccess());

    expect(view.result.current.ready).toBe(false);
    await waitFor(() => expect(view.result.current.ready).toBe(true));
    expect(view.result.current.allowed).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/user/access");
  });

  it("⛔ помилка запиту — це відмова, а не вічне «перевіряємо»", async () => {
    initData("signed-payload");
    stubFetch(new Response("{}", { status: 500 }));

    const view = renderHook(() => useAccess());

    await waitFor(() => expect(view.result.current.ready).toBe(true));
    expect(view.result.current.allowed).toBe(false);
  });
});
