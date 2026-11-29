import { useUsersStore } from "../../features/users/store";
import { icons } from "@wwwuabot/shared";
import { useDialog } from "@wwwuabot/ui/dialog";
import { currentSessionSide } from "../../shared/api/session-side";

const ico = (name: keyof typeof icons) => (
  <span
    style={{ display: "inline-flex", alignItems: "center", width: 16, height: 16, flexShrink: 0 }}
  >
    {icons[name]}
  </span>
);

export function UserBulkBar() {
  const dialog = useDialog();
  const { selectedIds, clearSelection, bulk } = useUsersStore();
  const count = selectedIds.size;

  // Кожна дія смуги — `POST /api/admin/users/bulk`, а він для стола закритий:
  // показувати кнопки, що гарантовано дадуть 403, немає сенсу.
  if (count === 0 || currentSessionSide() === "buffy") return null;

  return (
    <div className="wb-bulk-bar">
      <span className="wb-bulk-count">Вибрано: {count}</span>
      <button className="wb-btn wb-btn-secondary wb-btn-sm" onClick={() => void bulk("block")}>
        {ico("lock")} Заблокувати
      </button>
      <button className="wb-btn wb-btn-secondary wb-btn-sm" onClick={() => void bulk("unblock")}>
        {ico("unlock")} Розблокувати
      </button>
      <button
        className="wb-btn wb-btn-danger wb-btn-sm"
        onClick={() => {
          void dialog
            .confirm(`Видалити ${count} користувачів?`, { tone: "danger", confirmText: "Видалити" })
            .then((ok) => {
              if (ok) void bulk("delete");
            });
        }}
      >
        {ico("trash")} Видалити
      </button>
      <button className="wb-btn wb-btn-secondary wb-btn-sm" onClick={clearSelection}>
        {icons["close"]} Скасувати
      </button>
    </div>
  );
}
