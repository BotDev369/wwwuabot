/**
 * Оголошення спільноти на «Моєму дні» (`docs/COMMUNITIES.md`, P2). Гість і збій
 * читання дають `null`: головна не має ламатися через оголошення.
 *
 * @module web-platform-dev/src/pages/day/useCommunityHome
 */

import { useEffect, useState } from "react";
import { fetchCommunityHome, type CommunityAnnouncement } from "@/shared/api/community.api";

export function useCommunityHome(): CommunityAnnouncement | null {
  const [announcement, setAnnouncement] = useState<CommunityAnnouncement | null>(null);

  useEffect(() => {
    let alive = true;
    fetchCommunityHome()
      .then((home) => {
        if (alive) setAnnouncement(home.member ? home.announcement : null);
      })
      .catch(() => {
        // Оголошення — не привід для помилки на головній: без нього екран живе.
      });
    return () => {
      alive = false;
    };
  }, []);

  return announcement;
}
