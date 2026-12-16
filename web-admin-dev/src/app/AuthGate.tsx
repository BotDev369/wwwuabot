import { useEffect, useState, type ReactNode } from "react";
import { checkAuth } from "../shared/api/auth.api";
import { LoginScreen } from "./LoginScreen";

/** Вхід у панель: один пароль, один екран. */
export function AuthGate({ children }: { children: ReactNode }) {
  // `undefined` — ще перевіряємо, `false` — входу немає.
  const [authed, setAuthed] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    checkAuth()
      .then(setAuthed)
      .catch(() => setAuthed(false));
  }, []);

  if (authed === undefined) {
    return (
      <div className="wb-splash">
        <span className="wb-splash-icon">✦</span>
      </div>
    );
  }

  if (!authed) return <LoginScreen />;

  return <>{children}</>;
}
