// @vitest-environment jsdom
/**
 * Модалка звернення: «Додати до проєкту» є лише там, де звернення прив'язане до
 * проєкту — інакше підтверджувати нічого (`docs/ENTRY_MODES.md`).
 *
 * @module web-admin-dev/src/pages/messages/RequestModal.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AccessRequestItem } from "@wwwuabot/shared/access-requests";

const mocks = vi.hoisted(() => ({ approve: vi.fn(), update: vi.fn(), remove: vi.fn() }));
vi.mock("../../features/access-requests/store", () => ({
  useAccessRequests: () => mocks,
}));
// Нативні діалоги заборонені: у модалці живе спільний `useDialog()`.
vi.mock("@wwwuabot/ui/dialog", () => ({
  useDialog: () => ({
    confirm: vi.fn(async () => true),
    alert: vi.fn(async () => {}),
    prompt: vi.fn(async () => null),
  }),
}));

const { RequestModal } = await import("./RequestModal");
const labels = (await import("./messages-labels.json")).default;

function item(over: Partial<AccessRequestItem> = {}): AccessRequestItem {
  return {
    id: 42,
    user_id: 555,
    text: "Хочу в проєкт",
    created_at: "2026-11-01 10:00:00",
    first_name: "Анна",
    last_name: null,
    username: null,
    platform_username: null,
    status: "pending",
    decided_at: null,
    ...over,
  };
}

beforeEach(() => {
  mocks.approve.mockReset();
  mocks.update.mockReset();
  mocks.remove.mockReset();
  mocks.approve.mockResolvedValue(undefined);
});

describe("підтвердження прохання", () => {
  it("проєктне звернення: кнопка є й додає людину саме в проєкт", async () => {
    const onClose = vi.fn();
    render(<RequestModal item={item({ tenant_id: 7, tenant_name: "Shop" })} onClose={onClose} />);

    expect(screen.getByText("Shop")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: labels.approve }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.approve).toHaveBeenCalledWith(42);
  });

  it("вирішене прохання — в історії: кнопок немає, видно коли вирішено", () => {
    render(
      <RequestModal
        item={item({
          tenant_id: 7,
          tenant_name: "Shop",
          status: "approved",
          decided_at: "2026-11-02 12:30:00",
        })}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: labels.approve })).toBeNull();
    expect(screen.queryByRole("button", { name: labels.reject })).toBeNull();
    expect(screen.getByText(labels.decidedHint)).toBeTruthy();
    expect(screen.getByText(new RegExp(labels.statuses.approved))).toBeTruthy();
  });

  it("повторне прохання: у черзі, але попереднє рішення видно з часом", () => {
    render(
      <RequestModal
        item={item({
          tenant_id: 7,
          tenant_name: "Shop",
          status: "pending",
          last_decision: {
            status: "rejected",
            decided_at: "2026-11-02 12:30:00",
            decided_by: 777,
          },
        })}
        onClose={vi.fn()}
      />,
    );

    // Кнопки є — прохання справді в черзі.
    expect(screen.getByRole("button", { name: labels.approve })).toBeTruthy();
    expect(screen.getByRole("button", { name: labels.reject })).toBeTruthy();
    expect(screen.getByText(labels.previousDecision)).toBeTruthy();
    expect(screen.getByText(new RegExp(labels.statuses.rejected))).toBeTruthy();
  });

  it("звернення про продукт: підтверджувати нічого", () => {
    render(<RequestModal item={item()} onClose={vi.fn()} />);

    expect(screen.queryByRole("button", { name: labels.approve })).toBeNull();
  });

  it("текст правиться й зберігається окремо від підтвердження", async () => {
    const onClose = vi.fn();
    mocks.update.mockResolvedValue(undefined);
    render(<RequestModal item={item({ tenant_id: 7 })} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText("Повідомлення"), {
      target: { value: "Хочу в проєкт, будь ласка" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.update).toHaveBeenCalledWith(42, "Хочу в проєкт, будь ласка");
    expect(mocks.approve).not.toHaveBeenCalled();
  });

  it("видалення питається спільним діалогом і прибирає рядок", async () => {
    const onClose = vi.fn();
    mocks.remove.mockResolvedValue(undefined);
    render(<RequestModal item={item()} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Видалити" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.remove).toHaveBeenCalledWith(42);
  });

  it("помилка збереження лишає модалку відкритою", async () => {
    const onClose = vi.fn();
    mocks.update.mockRejectedValue(new Error("HTTP 500"));
    render(<RequestModal item={item()} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText("Повідомлення"), { target: { value: "Інший текст" } });
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));

    expect(await screen.findByText("HTTP 500")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("відмова сервера лишає модалку відкритою з текстом помилки", async () => {
    const onClose = vi.fn();
    mocks.approve.mockRejectedValue(new Error("tenant_not_found"));
    render(<RequestModal item={item({ tenant_id: 7 })} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: labels.approve }));

    expect(await screen.findByText("tenant_not_found")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
