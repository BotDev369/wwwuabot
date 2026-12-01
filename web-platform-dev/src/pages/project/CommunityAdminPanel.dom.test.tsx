// @vitest-environment jsdom
/**
 * Панель власника: поля, лічильник, збереження й перемикачі фіч.
 *
 * @module web-platform-dev/src/pages/project/CommunityAdminPanel.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const hook = {
  title: "",
  body: "",
  features: [{ key: "shops", title: "Крамниці", enabled: true }],
  limits: { title: 90, body: 4000 },
  loading: false,
  busyFeature: null as string | null,
  saving: false,
  saved: false,
  forbidden: false,
  error: null as string | null,
  setTitle: vi.fn(),
  setBody: vi.fn(),
  save: vi.fn(),
  toggleFeature: vi.fn(),
  retry: vi.fn(),
};

vi.mock("./useCommunityAdmin", () => ({
  useCommunityAdmin: () => hook,
}));

const { CommunityAdminPanel } = await import("./CommunityAdminPanel");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("панель власника", () => {
  it("показує поля, лічильник і перелік фіч", () => {
    render(<CommunityAdminPanel />);

    expect(screen.getByLabelText("Заголовок")).toBeTruthy();
    expect(screen.getByLabelText("Текст")).toBeTruthy();
    expect(screen.getByText("0 із 4000 символів")).toBeTruthy();
    expect(screen.getByText("Крамниці")).toBeTruthy();
  });

  it("друкування в полях іде в чернетку", () => {
    render(<CommunityAdminPanel />);

    fireEvent.change(screen.getByLabelText("Заголовок"), { target: { value: "Вітаю" } });
    fireEvent.change(screen.getByLabelText("Текст"), { target: { value: "Текст" } });

    expect(hook.setTitle).toHaveBeenCalledWith("Вітаю");
    expect(hook.setBody).toHaveBeenCalledWith("Текст");
  });

  it("кнопка збереження кличе збереження, а не рендер", () => {
    render(<CommunityAdminPanel />);

    fireEvent.click(screen.getByText("Зберегти оголошення"));

    expect(hook.save).toHaveBeenCalledTimes(1);
  });

  it("збережене показує підтвердження, а збереження в процесі — підпис", () => {
    hook.saved = true;
    render(<CommunityAdminPanel />);
    expect(screen.getByText(/Оголошення збережено/)).toBeTruthy();
    hook.saved = false;

    hook.saving = true;
    render(<CommunityAdminPanel />);
    expect(screen.getByText("Зберігаю…")).toBeTruthy();
    hook.saving = false;
  });

  it("порожній перелік — це завантаження, а не мовчазна панель", () => {
    hook.loading = true;
    render(<CommunityAdminPanel />);
    expect(screen.getByText("Завантаження спільноти…")).toBeTruthy();
    hook.loading = false;
  });
});
