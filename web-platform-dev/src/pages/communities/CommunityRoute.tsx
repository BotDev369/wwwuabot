/**
 * Адреса головної спільноти — `/c/<key>`. Стоїть окремо від реєстру екранів:
 * ключ довільний, це адреса спільноти, а не екран платформи.
 *
 * @module web-platform-dev/src/pages/communities/CommunityRoute
 */

import type { ReactElement } from "react";
import { useParams } from "react-router-dom";
import { CommunityLanding } from "./CommunityLanding";

export function CommunityRoute(): ReactElement {
  const { key } = useParams();
  return <CommunityLanding communityKey={key ?? ""} />;
}
