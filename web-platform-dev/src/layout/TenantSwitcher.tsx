/**
 * Перемикач спільнот у хедері: у якій я зараз і куди ще можу піти. Головний
 * простір стоїть окремим пунктом, а без спільнот смуги немає взагалі.
 *
 * @module web-platform-dev/src/layout/TenantSwitcher
 */

import { useEffect, useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { DEFAULT_TENANT_KEY } from "@wwwuabot/shared/tenants";
import { fetchMyTenants, selectTenant, type MyTenant } from "@/shared/api/tenants.api";
import labels from "./tenant-switcher-labels.json";
import { rememberTenantSelection } from "./tenant-selection";
import { useScreens } from "./useScreens";

export function TenantSwitcher(): ReactElement | null {
  const { reload } = useScreens();
  const navigate = useNavigate();
  const [tenants, setTenants] = useState<MyTenant[]>([]);
  const [current, setCurrent] = useState(DEFAULT_TENANT_KEY);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void fetchMyTenants()
      .then((data) => {
        if (!live) return;
        setTenants(data.tenants);
        setCurrent(data.current);
      })
      .catch(() => {
        // Без списку смуги немає: екран через це не ламається.
      });
    return () => {
      live = false;
    };
  }, []);

  if (tenants.length === 0) return null;

  async function pick(key: string): Promise<void> {
    if (key === current || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await selectTenant(key);
      rememberTenantSelection(key);
      setCurrent(key);
      // Реєстр і сторінки — дані обраної спільноти, а не попередньої.
      reload?.();
      navigate("/", { replace: true });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wb-tenant-switch">
      <label className="wb-tenant-switch__label" htmlFor="wb-tenant-switch-select">
        {labels.label}
      </label>
      <select
        id="wb-tenant-switch-select"
        className="wb-select wb-tenant-switch__select"
        value={current}
        disabled={busy}
        onChange={(event) => void pick(event.target.value)}
      >
        <option value={DEFAULT_TENANT_KEY}>{labels.space}</option>
        {tenants.map((tenant) => (
          <option key={tenant.key} value={tenant.key}>
            {tenant.name || tenant.key}
          </option>
        ))}
      </select>
      {failed && (
        <span className="wb-tenant-switch__error" role="status">
          {labels.failed}
        </span>
      )}
    </div>
  );
}
