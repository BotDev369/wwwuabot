/**
 * Проєкти — один домен шляхів.
 *
 * Роутер лишається списком доменів, а не переліком дій кожного з них
 * (`AGENTS.md` §3): три шляхи проєктів живуть тут, поруч зі своїм резолвером.
 *
 * @module api-dev/src/routes/tenants
 */

import type { Env } from "../shared/types";
import {
  handleCurrentTenant,
  handleMyTenants,
  handleTenantCreate,
  handleTenantJoinModeUpdate,
  handleTenantSelect,
  handleTenantsList,
} from "../controllers/tenants.controller";
import { handleTenantEntry, handleTenantJoin } from "../controllers/tenant-entry.controller";
import {
  handleTenantMembersList,
  handleTenantTariffUpdate,
} from "../controllers/tenant-tariff.controller";
import {
  handleTenantLeave,
  handleTenantMemberRemove,
  handleTenantOwnerTransfer,
} from "../controllers/tenant-membership.controller";

/** `null` — шлях не наш; інакше — готова відповідь. */
export function matchTenantsRoute(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response> | null {
  if (pathname === "/api/user/tenant" && request.method === "GET") {
    return handleCurrentTenant(request, env);
  }
  // Спільноти людини: список і вибір — те, без чого перемикача в хедері немає.
  if (pathname === "/api/user/tenants" && request.method === "GET") {
    return handleMyTenants(request, env);
  }
  if (pathname === "/api/user/tenant/select" && request.method === "POST") {
    return handleTenantSelect(request, env);
  }
  // Стан входу й сам вступ: без членства — стан, за режимом — дія
  // (`docs/ENTRY_MODES.md`).
  if (pathname === "/api/user/tenant/entry" && request.method === "GET") {
    return handleTenantEntry(request, env);
  }
  if (pathname === "/api/user/tenant/join" && request.method === "POST") {
    return handleTenantJoin(request, env);
  }
  // Тариф — дія власника проєкту, а не адміна платформи (D42).
  if (pathname === "/api/user/tenant/members" && request.method === "GET") {
    return handleTenantMembersList(request, env);
  }
  // Членство: вийти самому або прибрати учасника (власник). Обидві дії
  // пишуть журнал і не чіпають власника проєкту (`docs/ENTRY_MODES.md`).
  if (pathname === "/api/user/tenant/leave" && request.method === "DELETE") {
    return handleTenantLeave(request, env);
  }
  if (pathname === "/api/user/tenant/members" && request.method === "DELETE") {
    return handleTenantMemberRemove(request, env);
  }
  // Власність — окрема дія, не «прибрати/додати»: передавання атомарне.
  if (pathname === "/api/user/tenant/owner" && request.method === "PUT") {
    return handleTenantOwnerTransfer(request, env);
  }
  if (pathname === "/api/user/tenant/tariff" && request.method === "POST") {
    return handleTenantTariffUpdate(request, env);
  }
  if (pathname === "/api/admin/tenants" && request.method === "GET") {
    return handleTenantsList(env);
  }
  if (pathname === "/api/admin/tenants" && request.method === "POST") {
    return handleTenantCreate(request, env);
  }
  // Режим входу — властивість проєкту, а не загальний прапорець (D41).
  if (pathname === "/api/admin/tenants" && request.method === "PATCH") {
    return handleTenantJoinModeUpdate(request, env);
  }
  return null;
}
