/**
 * Клієнт пошти звернень: підтвердження прохання — окремий шлях із самим id.
 *
 * @module web-admin-dev/src/shared/api/access-requests.api.test
 */

import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("./client", () => ({ apiFetch: mocks.request }));

const {
  listAccessRequests,
  createAccessRequest,
  updateAccessRequest,
  deleteAccessRequest,
  approveAccessRequest,
  rejectAccessRequest,
} = await import("./access-requests.api");

beforeEach(() => {
  mocks.request.mockReset();
  mocks.request.mockResolvedValue({ ok: true });
});

describe("список і текст", () => {
  it("список — рядки з відповіді, а порожня відповідь — порожній список", async () => {
    mocks.request.mockResolvedValue({ ok: true, items: [{ id: 1 }] });
    expect(await listAccessRequests()).toEqual([{ id: 1 }]);

    mocks.request.mockResolvedValue({ ok: true });
    expect(await listAccessRequests()).toEqual([]);
  });

  it("створити й виправити — текст і id, автора не торкаємось", async () => {
    await createAccessRequest(555, "Привіт");
    expect(mocks.request).toHaveBeenCalledWith("/api/admin/access-requests", {
      method: "POST",
      body: JSON.stringify({ user_id: 555, text: "Привіт" }),
    });

    await updateAccessRequest(7, "Новий текст");
    expect(mocks.request).toHaveBeenCalledWith("/api/admin/access-requests/update", {
      method: "POST",
      body: JSON.stringify({ id: 7, text: "Новий текст" }),
    });
  });

  it("видалити — id у рядку запиту, а не в тілі", async () => {
    await deleteAccessRequest(7);
    expect(mocks.request).toHaveBeenCalledWith("/api/admin/access-requests?id=7", {
      method: "DELETE",
    });
  });
});

describe("підтвердження прохання", () => {
  it("надсилає id на approve, а не на update", async () => {
    await approveAccessRequest(7);

    expect(mocks.request).toHaveBeenCalledWith("/api/admin/access-requests/approve", {
      method: "POST",
      body: JSON.stringify({ id: 7 }),
    });
  });

  it("помилку сервера не ковтає — модалка покаже її", async () => {
    mocks.request.mockRejectedValue(new Error("HTTP 409"));

    await expect(approveAccessRequest(7)).rejects.toThrow("HTTP 409");
  });

  it("відмова — свій шлях із самим id, не видалення", async () => {
    await rejectAccessRequest(7);

    expect(mocks.request).toHaveBeenCalledWith("/api/admin/access-requests/reject", {
      method: "POST",
      body: JSON.stringify({ id: 7 }),
    });
  });
});
