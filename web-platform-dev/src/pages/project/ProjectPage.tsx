/**
 * «Проєкт» — хто я в проєкті й тариф його учасників.
 *
 * Керування тарифом бачить лише власник, і це не приховування кнопки замість
 * перевірки: сервер відповідає `403` (`isTenantOwner`, D42), а екран показує
 * відмову як стан, а не як поломку.
 * @module web-platform-dev/src/pages/project/ProjectPage
 */

import type { ReactElement } from "react";
import { Icon, SwitchRow } from "@wwwuabot/shared";
import { useDialog } from "@wwwuabot/ui/dialog";
import { useScreenChrome } from "@wwwuabot/ui/nav";
import type { TenantMember } from "@/shared/api/tenant-project.api";
import labels from "./project-labels.json";
import { CommunityAdminPanel } from "./CommunityAdminPanel";
import { useTenantProject } from "./useTenantProject";

function memberName(member: TenantMember): string {
  const name = [member.first_name, member.last_name].filter(Boolean).join(" ").trim();
  return name || (member.username ? `@${member.username}` : `#${member.user_id}`);
}

function RoleLine({ role }: { role: string }): ReactElement {
  return <p className="wb-text-muted">{role === "owner" ? labels.ownerLead : labels.memberLead}</p>;
}

export function ProjectPage(): ReactElement {
  useScreenChrome({ title: labels.title });
  const dialog = useDialog();
  const project = useTenantProject({
    failed: labels.failed,
    forbidden: labels.forbidden,
    removeFailed: labels.removeFailed,
    transferFailed: labels.transferFailed,
  });

  async function confirmRemove(member: TenantMember): Promise<void> {
    const ok = await dialog.confirm(labels.removeConfirm.replace("{name}", memberName(member)), {
      tone: "danger",
      confirmText: labels.removeAction,
    });
    if (ok) await project.removeMember(member.user_id);
  }

  async function confirmTransfer(member: TenantMember): Promise<void> {
    const name = memberName(member);
    const ok = await dialog.confirm(labels.transferConfirm.replace("{name}", name), {
      tone: "danger",
      confirmText: labels.transferAction,
    });
    if (ok) await project.transferOwner(member.user_id);
  }

  if (project.status === "loading") {
    return (
      <div className="wb-page">
        <div className="wb-empty">
          <div className="wb-skeleton" style={{ width: 160, height: 20 }} />
          <p className="wb-text-muted">{labels.loading}</p>
        </div>
      </div>
    );
  }

  if (project.status === "missing") {
    return (
      <div className="wb-page">
        <div className="wb-empty">
          <span className="wb-empty-icon">
            <Icon name="warning" size={32} />
          </span>
          <p className="wb-text-muted">{labels.missing}</p>
        </div>
      </div>
    );
  }

  if (project.status === "failed") {
    return (
      <div className="wb-page">
        <div className="wb-empty">
          <span className="wb-empty-icon">
            <Icon name="warning" size={32} />
          </span>
          <p className="wb-text-red">{project.error ?? labels.failed}</p>
          <button type="button" className="wb-btn wb-btn-secondary" onClick={project.retry}>
            {labels.retry}
          </button>
        </div>
      </div>
    );
  }

  const owner = project.entry?.owner === true && !project.forbidden;

  return (
    <div className="wb-page">
      <RoleLine role={owner ? "owner" : "member"} />

      {project.forbidden && <p className="wb-text-muted">{labels.forbidden}</p>}
      {project.error && <p className="wb-text-red">{project.error}</p>}

      {/* Власник веде спільноту: оголошення й фічі — тут, а не в адмінці. */}
      {owner && <CommunityAdminPanel />}

      {owner &&
        (project.members.length === 0 ? (
          <p className="wb-text-muted">{labels.empty}</p>
        ) : (
          <div className="wb-switch-group">
            {project.members.map((member) => (
              <div key={member.user_id}>
                <SwitchRow
                  label={memberName(member)}
                  hint={`${member.role === "owner" ? labels.ownerBadge : labels.memberBadge} · ${
                    member.tariff === "pro" ? labels.proLabel : labels.freeLabel
                  }`}
                  checked={member.tariff === "pro"}
                  disabled={project.busyUserId === member.user_id}
                  onToggle={(next) =>
                    void project.changeTariff(member.user_id, next ? "pro" : "free")
                  }
                />
                {/* Власника не прибирають видаленням — для нього є передавання. */}
                {member.role !== "owner" && (
                  <>
                    <button
                      type="button"
                      className="wb-btn wb-btn-secondary"
                      disabled={project.busyUserId === member.user_id}
                      onClick={() => void confirmRemove(member)}
                    >
                      {labels.removeAction}
                    </button>
                    <button
                      type="button"
                      className="wb-btn wb-btn-secondary"
                      disabled={project.busyUserId === member.user_id}
                      onClick={() => void confirmTransfer(member)}
                    >
                      {labels.transferAction}
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
