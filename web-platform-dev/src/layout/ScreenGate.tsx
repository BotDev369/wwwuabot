/**
 * Гейт прямого маршруту: екран, якого немає в дереві проєкту, не рендериться.
 *
 * Маршрут будується з реєстру (код), а видимість вирішує перемикач фіч і їде
 * лише в `/api/screens`. Поки дерево не приїхало — сторінка йде як є.
 *
 * @module web-platform-dev/src/layout/ScreenGate
 */

import type { ReactElement, ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useScreens } from "./useScreens";

interface ScreenGateProps {
  /** Ключ екрана з реєстру — той самий, що в дереві `/api/screens`. */
  screenKey: string;
  children: ReactNode;
}

export function ScreenGate({ screenKey, children }: ScreenGateProps): ReactElement {
  const { ready, byKey } = useScreens();
  if (ready && !byKey.has(screenKey)) return <Navigate to="/" replace />;
  return <>{children}</>;
}
