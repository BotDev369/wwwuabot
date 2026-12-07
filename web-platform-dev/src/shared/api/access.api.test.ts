/**
 * Прохання про допуск: підпис у заголовку й «збереглося чи ні» замість винятку.
 *
 * Форма на сторінці відмови показує збій текстом, тож функція мусить
 * повертати `false`, а не кидати: непійманий виняток у браузері читається як
 * поломка сторінки. Друге — `initData` іде саме тим заголовком, що й решта
 * запитів, інакше `api-dev` відповів би 401.
 *
 * @module web-platform-dev/src/shared/api/access.api.test
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import { sendAccessRequest } from "./access.api";

/** Підписаний рядок у тому вигляді, у якому його бачить сторінка. */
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

describe("прохання про допуск", () => {
  it("пише текст і підпис у `/api/user/access-request`", async () => {
    initData("signed-payload");
    const fetchMock = stubFetch(new Response("{}", { status: 201 }));

    await expect(sendAccessRequest("пустіть, будь ласка")).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/user/access-request");
    expect(init.method).toBe("POST");
    expect(init.headers[INIT_DATA_HEADER]).toBe("signed-payload");
    expect(JSON.parse(init.body)).toEqual({ text: "пустіть, будь ласка" });
  });

  it("⛔ відмова сервера — це `false`, а не кинутий виняток", async () => {
    initData("signed-payload");
    stubFetch(new Response("{}", { status: 403 }));

    await expect(sendAccessRequest("пустіть")).resolves.toBe(false);
  });

  it("⛔ мережа впала — теж `false`", async () => {
    initData("signed-payload");
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendAccessRequest("пустіть")).resolves.toBe(false);
  });
});
