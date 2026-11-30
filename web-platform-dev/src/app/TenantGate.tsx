import { useState, type ReactElement, type ReactNode } from "react";
import { useScreens } from "@/layout/useScreens";
import { TenantEntryPage } from "./TenantEntryPage";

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
  const [joined, setJoined] = useState(false);

  if (!screens.denied || joined) return <>{children}</>;

  return (
    <TenantEntryPage
      onJoined={() => {
        setJoined(true);
        screens.reload?.();
      }}
    />
  );
}
