/**
 * Каталог спільнот (`docs/COMMUNITIES.md`, P4–P5): назва, скільки людей, які
 * фічі підключені — і три дії: вступити, запросити друга, вийти. Екран стоїть
 * поза меню спільноти: це простір, а не розділ усередині; оголошення тут немає.
 *
 * @module web-platform-dev/src/pages/communities/CommunitiesPage
 */

import { useState, type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { useDialog } from "@wwwuabot/ui/dialog";
import { useScreenChrome } from "@wwwuabot/ui/nav";
import labels from "./communities-labels.json";
import { useCommunities, type CommunitiesLabels } from "./useCommunities";

const TEXTS: CommunitiesLabels = labels;

/** Скільком людям — стільки й слово: 1 людина, 2 людини, 5 людей. */
function membersLabel(count: number): string {
  const ten = count % 10;
  const hundred = count % 100;
  if (ten === 1 && hundred !== 11) return labels.membersOne.replace("{count}", String(count));
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) {
    return labels.membersFew.replace("{count}", String(count));
  }
  return labels.membersMany.replace("{count}", String(count));
}

export function CommunitiesPage(): ReactElement {
  useScreenChrome({ title: labels.title });
  const dialog = useDialog();
  const catalog = useCommunities(TEXTS);
  // «Скопійовано» належить конкретному лінку: новий лінк — новий стан, без
  // ефекту, який смикає state після рендера.
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  const onCopy = async (link: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(link);
    } catch {
      // Буфер недоступний — посилання вже виділене при фокусі, людина скопіює сама.
      setCopiedLink(null);
    }
  };

  const nameOf = (key: string): string =>
    catalog.communities.find((item) => item.key === key)?.name ?? key;

  const onLeave = async (key: string): Promise<void> => {
    const ok = await dialog.confirm(labels.leaveConfirm.replace("{name}", nameOf(key)), {
      tone: "danger",
      confirmText: labels.leave,
    });
    if (!ok) return;
    const community = catalog.communities.find((item) => item.key === key);
    if (community) await catalog.leave(community);
  };

  return (
    <div className="wb-page wb-page-scroll">
      <p className="wb-text-muted">{labels.hint}</p>

      {catalog.status === "loading" && (
        <div className="wb-empty">
          <p className="wb-text-muted">{labels.loading}</p>
        </div>
      )}

      {catalog.status === "failed" && (
        <div className="wb-empty">
          <span className="wb-empty-icon">
            <Icon name="warning" size={32} />
          </span>
          <p className="wb-text-red">{labels.failed}</p>
          <button type="button" className="wb-btn wb-btn-secondary" onClick={catalog.retry}>
            {labels.retry}
          </button>
        </div>
      )}

      {catalog.status === "ready" && catalog.communities.length === 0 && (
        <div className="wb-empty">
          <p className="wb-text-muted">{labels.empty}</p>
        </div>
      )}

      {catalog.notice && (
        <p className={catalog.notice.tone === "failed" ? "wb-text-red" : "wb-text-muted"}>
          {catalog.notice.text}
        </p>
      )}

      {catalog.communities.map((community) => {
        const busy = catalog.busyKey === community.key;
        const link = catalog.invite?.key === community.key ? catalog.invite.deepLink : null;

        return (
          <section key={community.key} className="wb-card">
            <div className="wb-card-header">
              <p className="wb-card-title">{community.name}</p>
            </div>
            <div className="wb-card-body">
              <p className="wb-text-muted">{membersLabel(community.members)}</p>
              <p className="wb-text-muted">
                {community.features.length === 0
                  ? labels.featuresNone
                  : community.features.join(" · ")}
              </p>

              {community.member ? (
                <>
                  <p className="wb-text-muted">{labels.member}</p>
                  <p className="wb-text-muted">
                    {community.invited > 0
                      ? labels.invitedSome.replace("{count}", String(community.invited))
                      : labels.invitedNone}
                  </p>

                  {link ? (
                    <div className="wb-field">
                      <p className="wb-label">{labels.inviteHint}</p>
                      <input
                        className="wb-input"
                        readOnly
                        value={link}
                        onFocus={(event) => event.currentTarget.select()}
                      />
                      <button
                        type="button"
                        className="wb-btn wb-btn-secondary"
                        onClick={() => void onCopy(link)}
                      >
                        {copiedLink === link ? labels.inviteCopied : labels.inviteCopy}
                      </button>
                    </div>
                  ) : null}

                  <div className="wb-save-actions">
                    <button
                      type="button"
                      className="wb-btn wb-btn-secondary"
                      disabled={busy}
                      onClick={() => void catalog.requestInvite(community)}
                    >
                      {labels.invite}
                    </button>
                    <button
                      type="button"
                      className="wb-btn wb-btn-secondary"
                      disabled={busy}
                      onClick={() => void onLeave(community.key)}
                    >
                      {busy ? labels.leaving : labels.leave}
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  className="wb-btn wb-btn-secondary"
                  disabled={busy}
                  onClick={() => void catalog.join(community)}
                >
                  {community.mode === "open" ? labels.join : labels.request}
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
