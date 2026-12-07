// @vitest-environment jsdom
/**
 * Картки редагування користувача: що вони показують і що віддають назовні.
 *
 * Картки нічого не зберігають — уся їхня робота в тому, щоб намалювати
 * поточний стан і повернути зміну в `useUserEdit`. Тому й перевіряється саме
 * це: порожній набір додаткових полів не малює картку, «важке» поле дістає
 * чотири рядки, зміна селекта/поля/чіпа доходить до свого обробника, а
 * модалка показує завантаження, помилку й помилку поруч із завантаженими
 * даними — не замість них.
 *
 * @module web-admin-dev/src/pages/users/user-edit/user-edit-cards.dom.test
 */

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const useUserEdit = vi.hoisted(() => vi.fn());
vi.mock("./useUserEdit", () => ({ useUserEdit }));

import { ExtraFieldsCard } from "./ExtraFieldsCard";
import { PermissionFields } from "./PermissionFields";
import type { UserEditController } from "./useUserEdit";
import { UserEditModal } from "../UserEditModal";

/** Контролер із тими самими полями, що повертає хук: стан + обробники. */
function controller(overrides: Partial<UserEditController> = {}): UserEditController {
  return {
    user: null,
    loading: false,
    error: null,
    saving: false,
    savingAction: null,
    justSaved: false,
    success: false,
    role: "user",
    tariff: "free",
    status: "active",
    discount: 0,
    permissions: [],
    extraFields: {},
    setRole: vi.fn(),
    setTariff: vi.fn(),
    setStatus: vi.fn(),
    setDiscount: vi.fn(),
    setExtraField: vi.fn(),
    togglePermission: vi.fn(),
    handleSave: vi.fn(),
    ...overrides,
  };
}

describe("ExtraFieldsCard", () => {
  it("без полів не малює нічого", () => {
    const { container } = render(<ExtraFieldsCard fields={{}} onChange={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });

  it("«важке» поле дістає чотири рядки, решта — один, і зміна виходить назовні", () => {
    const onChange = vi.fn();
    render(<ExtraFieldsCard fields={{ data: "{}", note: "x" }} onChange={onChange} />);

    const [data, note] = screen.getAllByRole("textbox") as HTMLTextAreaElement[];
    expect(data.rows).toBe(4);
    expect(note.rows).toBe(1);

    fireEvent.change(note, { target: { value: "y" } });
    expect(onChange).toHaveBeenCalledWith("note", "y");
  });
});

describe("PermissionFields", () => {
  it("віддає зміну ролі, знижки й дозволу", () => {
    const onRole = vi.fn();
    const onDiscount = vi.fn();
    const onTogglePermission = vi.fn();
    render(
      <PermissionFields
        role="user"
        tariff="free"
        status="active"
        discount={10}
        permissions={["export"]}
        onRole={onRole}
        onTariff={vi.fn()}
        onStatus={vi.fn()}
        onDiscount={onDiscount}
        onTogglePermission={onTogglePermission}
      />,
    );

    fireEvent.change(screen.getByDisplayValue("user"), { target: { value: "admin" } });
    expect(onRole).toHaveBeenCalledWith("admin");

    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "25" } });
    expect(onDiscount).toHaveBeenCalledWith(25);

    fireEvent.click(screen.getByRole("button", { name: "export" }));
    expect(onTogglePermission).toHaveBeenCalledWith("export");
  });
});

describe("UserEditModal", () => {
  it("поки вантажиться — показує завантаження, а не порожні картки", () => {
    useUserEdit.mockReturnValue(controller({ loading: true }));
    render(<UserEditModal userId={7} onClose={vi.fn()} onSaved={vi.fn()} />);

    // Заголовок і тіло кажуть те саме — обидва законні, карток під ними немає.
    expect(screen.getAllByText("Завантаження…")).toHaveLength(2);
    expect(screen.queryByText("Профіль та права")).toBeNull();
  });

  it("без даних показує помилку замість карток", () => {
    useUserEdit.mockReturnValue(controller({ error: "boom" }));
    render(<UserEditModal userId={7} onClose={vi.fn()} onSaved={vi.fn()} />);

    expect(screen.getByText(/Помилка: boom/)).toBeTruthy();
    expect(screen.queryByText("Профіль та права")).toBeNull();
  });

  it("з даними показує картки й помилку поруч із ними", () => {
    const setExtraField = vi.fn();
    useUserEdit.mockReturnValue(
      controller({
        user: { user_id: 7, username: "olya" } as UserEditController["user"],
        extraFields: { note: "x" },
        error: "не збереглось",
        setExtraField,
      }),
    );
    render(<UserEditModal userId={7} onClose={vi.fn()} onSaved={vi.fn()} />);

    expect(screen.getByText("Профіль та права")).toBeTruthy();
    expect(screen.getByText(/Редагувати #7/)).toBeTruthy();
    expect(screen.getByText("не збереглось")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "y" } });
    expect(setExtraField).toHaveBeenCalledWith("note", "y");
  });

  it("обидва збереження й закриття ведуть у свій обробник", () => {
    const onClose = vi.fn();
    const handleSave = vi.fn();
    useUserEdit.mockReturnValue(
      controller({ user: { user_id: 7 } as UserEditController["user"], handleSave }),
    );
    render(<UserEditModal userId={7} onClose={onClose} onSaved={vi.fn()} />);

    fireEvent.click(screen.getByTitle("Зберегти поточні зміни без закриття"));
    expect(handleSave).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByTitle("Зберегти всі зміни та закрити"));
    expect(handleSave).toHaveBeenCalledWith(true);

    const close = document.querySelector(".wb-close-btn");
    expect(close).toBeTruthy();
    fireEvent.click(close as Element);
    expect(onClose).toHaveBeenCalled();
  });
});
