/**
 * Реєстр екранів: один запит на сесію й один власник даних для каркаса.
 *
 * Закритий проєкт (`denied`) — окремий стан від збою мережі: перше дає екран
 * входу, друге лишає каркас як є (`docs/ENTRY_MODES.md`).
 *
 * @module web-platform-dev/src/layout/ScreensProvider
 */

import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { forgetScreens, loadScreens } from "./screens-cache";
import { EMPTY_SCREENS, ScreensContext, type ScreensState } from "./useScreens";

export function ScreensProvider({ children }: { children: ReactNode }): ReactElement {
  const [state, setState] = useState<ScreensState>(EMPTY_SCREENS);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void loadScreens().then((result) => {
      if (!live) return;
      if (result.denied) {
        setState({ rows: [], ready: false, byKey: new Map(), denied: true });
        return;
      }
      if (!result.ok) return;
      setState({
        rows: result.rows,
        ready: true,
        byKey: new Map(result.rows.map((row) => [row.key, row])),
      });
    });
    return () => {
      live = false;
    };
  }, [attempt]);

  // Після вступу проєкт уже відкритий: кеш відмови не існує, тож читаємо знову.
  const reload = useCallback(() => {
    forgetScreens();
    setState(EMPTY_SCREENS);
    setAttempt((value) => value + 1);
  }, []);

  return <ScreensContext.Provider value={{ ...state, reload }}>{children}</ScreensContext.Provider>;
}
