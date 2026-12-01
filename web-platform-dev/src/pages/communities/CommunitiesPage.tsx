/**
 * Каталог спільнот (`docs/COMMUNITIES.md`, P4): назва, скільки людей, які фічі
 * підключені — і один дотик до вступу. Екран стоїть поза меню спільноти: це
 * простір, а не розділ усередині; оголошення тут немає — його бачить учасник.
 *
 * @module web-platform-dev/src/pages/communities/CommunitiesPage
 */

import type { ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { useScreenChrome } from "@wwwuabot/ui/nav";
import labels from "./communities-labels.json";
import { useCommunities } from "./useCommunities";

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
  const catalog = useCommunities({
    failed: labels.failed,
    joined: labels.joined,
    requested: labels.requested,
    joinFailed: labels.joinFailed,
    limitUser: labels.limitUser,
    limitCommunity: labels.limitCommunity,
  });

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

      {catalog.communities.map((community) => (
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
              <p className="wb-text-muted">{labels.member}</p>
            ) : (
              <button
                type="button"
                className="wb-btn wb-btn-secondary"
                disabled={catalog.busyKey === community.key}
                onClick={() => void catalog.join(community)}
              >
                {community.mode === "open" ? labels.join : labels.request}
              </button>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
