import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initTheme, reloadOnNewBuild } from "@wwwuabot/shared";
import { isWebEntryBlocked } from "@wwwuabot/shared/security/mini-app";
import { DialogProvider } from "@wwwuabot/ui/dialog";
import "./index.css";
import App from "./App.tsx";
import { installPreviewSession } from "./preview-session";
import { adoptStartParamTenant } from "./layout/tenant-selection";

// Гейт першого кадру стоїть в `index.html`; тут лише не малюємо продукт, якщо
// він сказав «це не Mini App». Поза Telegram — жодного запиту й жодного кадру.
if (!isWebEntryBlocked(document.documentElement)) {
  // Застосовуємо theme/style перед першим рендером (унікальний код)
  initTheme();
  // Деплой посеред сесії не має лишати вкладку на старому коді.
  reloadOnNewBuild({ enabled: import.meta.env.PROD });

  // Сесія прев'ю — **до** першого рендеру: `AuthGate` читає `initData` вже на
  // першому кадрі, тож пізніша ідентичність дала б порожній екран. Поза `dev`
  // запит віддає 404 і нічого не змінюється.
  void installPreviewSession().finally(() => {
    // Deep link сильніший за запам'ятований вибір: до першого запиту реєстру.
    adoptStartParamTenant();
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        {/* DialogProvider — нативні alert/confirm/prompt не працюють у Telegram
            Mini App на iOS (WebView не має для них в'юхи), тому весь UI питає
            користувача через спільний діалог. */}
        <DialogProvider>
          <App />
        </DialogProvider>
      </StrictMode>,
    );
  });
}
