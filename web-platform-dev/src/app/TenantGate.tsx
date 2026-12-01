import { useState, type ReactElement, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useScreens } from "@/layout/useScreens";
import { TenantEntryPage } from "./TenantEntryPage";

/**
 * Каталог — не простір: він показує спільноти людини й доступний без членства.
 *
 * Без цього винятку людина з лінком у закритий проєкт бачила б одну кнопку
 * «Запросити доступ» — і жодного шляху до решти платформи (глухий кут).
 */
const CATALOG_PATH = "/communities";

/**
 * Гейт членства: каркас показується, доки `/api/screens` не сказав
 * `403 tenant_forbidden` — окремого запиту «чи я в проєкті» немає.
 *
 * «Ще не знаю» не дорівнює «закрито»: збій мережі лишає каркас як є.
 *
 * @module web-platform-dev/src/app/TenantGate
 */
export function TenantGate({ children }: { children: ReactNode }): ReactElement {
  const screens = useScreens();
  const { pathname } = useLocation();
  const [joined, setJoined] = useState(false);

  if (!screens.denied || joined || pathname === CATALOG_PATH) return <>{children}</>;

  return (
    <TenantEntryPage
      onJoined={() => {
        setJoined(true);
        screens.reload?.();
      }}
    />
  );
}
