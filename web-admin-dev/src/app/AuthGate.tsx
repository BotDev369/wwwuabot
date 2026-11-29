import { useEffect, useState, type ReactNode } from "react";
import { checkAuth, type SessionSide } from "../shared/api/auth.api";
import { rememberSessionSide } from "../shared/api/session-side";
import { LoginScreen } from "./LoginScreen";

/**
 * Вхід у панель: два паролі, один екран. Обидва входи бачать панель —
 * різниця лише в тому, від чийого імені піде запис у стіл (див. `desk.api`),
 * а незворотні дії сервер лишає за адмінською сесією.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  // `undefined` — ще перевіряємо, `null` — входу немає.
  const [side, setSide] = useState<SessionSide | null | undefined>(undefined);

  useEffect(() => {
    checkAuth()
      .then((checked) => {
        rememberSessionSide(checked);
        setSide(checked);
      })
      .catch(() => setSide(null));
  }, []);

  if (side === undefined) {
    return (
      <div className="wb-splash">
        <span className="wb-splash-icon">✦</span>
      </div>
    );
  }

  if (side === null) return <LoginScreen />;

  return <>{children}</>;
}
